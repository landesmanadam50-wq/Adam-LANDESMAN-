import test from "node:test";
import assert from "node:assert/strict";

import { createEmptyTaskDraft, buildTaskFromDraft, emptyTaskBase } from "./taskDraft.ts";
import { filterTaskIdentityLibrary, resolveTaskIdentityLibrary } from "./taskIdentityLibrary.ts";
import { archiveTask, createEmptyTask, generateTaskId } from "./tasks.ts";
import {
  createTaskEnjoyableAction,
  enjoyableActionsForTask,
  resolvePreferredEnjoyableAction,
  setEnjoyableActionLiked,
  upsertEnjoyableActionInList,
} from "./taskEnjoyableAction.ts";
import type { TaskEnjoyableAction } from "./taskEnjoyableAction.ts";
import { incrementScopedPreference, isScopedPreferenceLiked, resolveScopedPreferenceLikeCount } from "./scopedPreferences.ts";
import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  advanceGameLevel,
  createArcPlayGame,
  generateArcPlayGameId,
  resolveArcPlayGameForTaskIdentity,
  resolveLevelBreakdown,
} from "./arcPlayGame.ts";

/**
 * arc/taskIdentityCarryover.test.ts
 *
 * Stage 9 of the Persistent Task Identity / ARC Play plan: an
 * end-to-end integration test proving the user's own "קריאת ספר"
 * worked example -- removing a recurring task for today (archived,
 * never hard-deleted, per Stage 1's own fix), then re-adding "the same
 * task" later by picking it from the task library, carries its FULL
 * learned history forward: every saved enjoyable action (Stage 2's own
 * re-keying), every per-identity like (Stage 4's taskComponentPreferences.ts),
 * and its ARC Play game/level progress (Stage 5-7) -- all re-keyed to
 * `taskIdentityId` rather than the row's own `id`, so a BRAND-NEW
 * occurrence (fresh id, same identity) sees everything immediately,
 * by construction, with no migration or copy-forward step needed.
 *
 * This stage introduces no new product code (per the plan's own
 * decision 9) -- every function exercised here already exists from
 * Stages 1-7; this file only proves the end-to-end wiring.
 */

const NOW = "2026-02-01T09:00:00.000Z";
const LATER = "2026-02-05T09:00:00.000Z";

test("end-to-end: archiving a recurring task for today, then re-adding it from the task library, produces a NEW row (fresh id) that shares the OLD row's taskIdentityId -- 'the same task twice,' never a second copy of its learned history", () => {
  // 1. The original task, "קריאת ספר" (reading a book), already has an
  // enjoyable action, a per-identity like, and an ARC Play game with
  // some level progress -- all keyed by its own taskIdentityId, which
  // (being a brand-new task) equals its own id.
  const original = { ...createEmptyTask("book-task-1", "קריאת ספר", "לפתוח את הספר", NOW), recurrence: { kind: "recurring" as const, daysOfWeek: [0, 2, 4] } };
  assert.equal(original.taskIdentityId, "book-task-1");

  let enjoyableActions: TaskEnjoyableAction[] = [];
  const musicAction = createTaskEnjoyableAction("ea-1", original.taskIdentityId, "להדליק מוזיקה נעימה", 5, NOW);
  enjoyableActions = upsertEnjoyableActionInList(enjoyableActions, musicAction);
  enjoyableActions = upsertEnjoyableActionInList(enjoyableActions, setEnjoyableActionLiked(musicAction, true, NOW));

  let preferences: ArcEnjoyPreference[] = [];
  preferences = incrementScopedPreference(preferences, "task_body_language", { kind: "task", id: original.taskIdentityId }, "hands_on_hips", NOW);
  preferences = incrementScopedPreference(preferences, "task_body_language", { kind: "task", id: original.taskIdentityId }, "hands_on_hips", LATER);

  let game = createArcPlayGame(
    generateArcPlayGameId(),
    original.taskIdentityId,
    "קריאת ספר",
    { label: "הליכה", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 5, incrementMinutes: 1 },
    NOW
  );
  game = advanceGameLevel(game, NOW);
  game = advanceGameLevel(game, LATER);
  assert.equal(game.currentLevel, 3);
  assert.equal(game.highestLevelReached, 3);

  // 2. Removing the task for today archives it -- the row survives
  // (Stage 1's own fix: archiveTask, never deleteTask), just hidden
  // from today's schedule.
  const archived = archiveTask(original, LATER);
  assert.equal(archived.status, "archived");
  assert.equal(archived.taskIdentityId, original.taskIdentityId, "archiving never changes the identity");

  // 3. Later, the trainee re-adds "the same task" from the library --
  // resolveTaskIdentityLibrary groups the (now-archived) row by its
  // own taskIdentityId, offering it as one pickable entry.
  const allTasks = [archived];
  const library = resolveTaskIdentityLibrary(allTasks);
  assert.equal(library.length, 1);
  assert.equal(library[0].taskIdentityId, original.taskIdentityId);
  assert.equal(library[0].representative.id, archived.id);
  const matches = filterTaskIdentityLibrary(library, "קריאת");
  assert.equal(matches.length, 1, "the search box's own substring match must find it by title");

  // 4. Picking it pre-fills a fresh draft from the representative's
  // identity-like fields, then builds a BRAND-NEW Task row (fresh id)
  // whose taskIdentityId is explicitly carried over from the picked
  // entry -- mirrors build/TaskEditorScreen.tsx's own handleSave
  // exactly (base spreads pickedTaskIdentityId LAST, after emptyTaskBase's
  // own default).
  const freshDraft = { ...createEmptyTaskDraft(), title: library[0].representative.title, firstAction: library[0].representative.firstAction };
  const newId = generateTaskId();
  const base = { ...emptyTaskBase(newId, LATER), taskIdentityId: library[0].taskIdentityId };
  const readded = buildTaskFromDraft(freshDraft, base, LATER);

  assert.notEqual(readded.id, original.id, "a NEW occurrence always gets its own fresh id -- what actually lets the same task appear more than once");
  assert.equal(readded.taskIdentityId, original.taskIdentityId, "but shares the SAME identity, so its learned history carries forward");

  // 5. Every per-identity side table, queried by the NEW row's own
  // taskIdentityId (not its id, which has never been seen by any of
  // them), resolves exactly as it did for the original row -- the
  // full carryover the spec asks for.
  const carriedActions = enjoyableActionsForTask(enjoyableActions, readded.taskIdentityId);
  assert.equal(carriedActions.length, 1);
  assert.equal(resolvePreferredEnjoyableAction(carriedActions)?.text, "להדליק מוזיקה נעימה");

  assert.equal(isScopedPreferenceLiked(preferences, "task_body_language", { kind: "task", id: readded.taskIdentityId }, "hands_on_hips"), true);
  assert.equal(resolveScopedPreferenceLikeCount(preferences, "task_body_language", { kind: "task", id: readded.taskIdentityId }, "hands_on_hips"), 2);

  const carriedGame = resolveArcPlayGameForTaskIdentity([game], readded.taskIdentityId);
  assert.ok(carriedGame);
  assert.equal(carriedGame!.currentLevel, 3, "the level the trainee had already reached is never reset by re-adding the task");
  assert.equal(carriedGame!.highestLevelReached, 3);
  assert.equal(resolveLevelBreakdown(carriedGame!, 3).totalMinutes, 3, "the exact same level math applies unchanged -- level 3 of a 1->5-by-1 single part is 3 minutes");
});

test("negative control: an UNRELATED task identity never sees any of another identity's enjoyable actions, likes, or ARC Play game -- per-identity scoping is real isolation, not a shared pool", () => {
  const taskA = createEmptyTask("task-a", "קריאת ספר", "לפתוח את הספר", NOW);
  const taskC = createEmptyTask("task-c", "לקפל כביסה", "לפתוח את המגירה", NOW);

  let enjoyableActions: TaskEnjoyableAction[] = [];
  enjoyableActions = upsertEnjoyableActionInList(enjoyableActions, createTaskEnjoyableAction("ea-1", taskA.taskIdentityId, "להדליק מוזיקה נעימה", 5, NOW));

  let preferences: ArcEnjoyPreference[] = [];
  preferences = incrementScopedPreference(preferences, "task_body_language", { kind: "task", id: taskA.taskIdentityId }, "hands_on_hips", NOW);

  const game = createArcPlayGame(
    generateArcPlayGameId(),
    taskA.taskIdentityId,
    "קריאת ספר",
    { label: "הליכה", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 5, incrementMinutes: 1 },
    NOW
  );

  assert.deepEqual(enjoyableActionsForTask(enjoyableActions, taskC.taskIdentityId), []);
  assert.equal(isScopedPreferenceLiked(preferences, "task_body_language", { kind: "task", id: taskC.taskIdentityId }, "hands_on_hips"), false);
  assert.equal(resolveArcPlayGameForTaskIdentity([game], taskC.taskIdentityId), null);

  // taskA's own identity is of course still fully intact.
  assert.equal(enjoyableActionsForTask(enjoyableActions, taskA.taskIdentityId).length, 1);
  assert.equal(isScopedPreferenceLiked(preferences, "task_body_language", { kind: "task", id: taskA.taskIdentityId }, "hands_on_hips"), true);
  assert.ok(resolveArcPlayGameForTaskIdentity([game], taskA.taskIdentityId));
});

test("picking the SAME library entry twice produces two independent occurrences (two different fresh ids), both sharing the one identity -- 'the same task twice in one day,' per the spec's own explicit requirement", () => {
  const original = createEmptyTask("book-task-1", "קריאת ספר", "לפתוח את הספר", NOW);
  const library = resolveTaskIdentityLibrary([original]);
  const draft = createEmptyTaskDraft();

  const firstReoccurrence = buildTaskFromDraft(draft, { ...emptyTaskBase(generateTaskId(), LATER), taskIdentityId: library[0].taskIdentityId }, LATER);
  const secondReoccurrence = buildTaskFromDraft(draft, { ...emptyTaskBase(generateTaskId(), LATER), taskIdentityId: library[0].taskIdentityId }, LATER);

  assert.notEqual(firstReoccurrence.id, secondReoccurrence.id);
  assert.equal(firstReoccurrence.taskIdentityId, secondReoccurrence.taskIdentityId);
  assert.equal(firstReoccurrence.taskIdentityId, original.taskIdentityId);
});
