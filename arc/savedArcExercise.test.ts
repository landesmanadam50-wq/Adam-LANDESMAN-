import test from "node:test";
import assert from "node:assert/strict";

import { createActNowSession, togglePositiveBodyLanguageOption } from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import type { ActNowSnapshot } from "./actNowSaving.ts";
import {
  applySavedArcExerciseToSession,
  createSavedArcExerciseFromSession,
  fromLegacyActNowSnapshot,
  incrementSavedArcExerciseUsage,
  normalizeSavedArcExercise,
  removeSavedArcExerciseFromList,
  resolvePreferredSavedArcExercise,
  savedArcExercisesForFeeling,
  savedArcExercisesForTask,
  savedArcExercisesStandalone,
  setSavedArcExerciseLiked,
  upsertSavedArcExerciseInList,
  type SavedArcExercise,
} from "./savedArcExercise.ts";

function seededSession(taskId: string | null = "task-A"): ActNowSessionState {
  const session = createActNowSession(taskId, "2026-11-10T08:00:00.000Z");
  return {
    ...session,
    selectedFeeling: "שלווה",
    customFeelingText: null,
    resolvedFeelingMantra: "אני מרגיש שלווה",
    firstActionText: "לכתוב פרק",
    desiredSuccessText: "לסיים את הפרק",
    contractionRegions: [{ region: "scanJaw", side: null }],
    openingRegions: [{ region: "scanChest", side: null, role: "opening" }],
    selectedBodyLanguageOptionIds: ["open_chest", "light_smile"],
  };
}

// --- createSavedArcExerciseFromSession / applySavedArcExerciseToSession round-trip ---

test("createSavedArcExerciseFromSession captures every session field for a need_arc-sourced record, taskId defaulting to the session's own", () => {
  const session = seededSession("task-A");
  const exercise = createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  assert.equal(exercise.taskId, "task-A");
  assert.equal(exercise.source, "need_arc");
  assert.equal(exercise.selectedFeeling, "שלווה");
  assert.equal(exercise.resolvedFeelingMantra, "אני מרגיש שלווה");
  assert.equal(exercise.firstActionText, "לכתוב פרק");
  assert.equal(exercise.desiredSuccessText, "לסיים את הפרק");
  assert.deepEqual(exercise.contractionRegions, [{ region: "scanJaw", side: null }]);
  assert.deepEqual(exercise.openingRegions, [{ region: "scanChest", side: null, role: "opening" }]);
  assert.deepEqual(exercise.selectedBodyLanguageOptionIds, ["open_chest", "light_smile"]);
  assert.equal(exercise.triggerText, null);
  assert.equal(exercise.reactionText, null);
  assert.equal(exercise.componentStepIds, null);
  assert.equal(exercise.liked, false);
  assert.equal(exercise.usageCount, 0);
  assert.equal(exercise.createdAt, "2026-11-10T08:00:00.000Z");
  assert.equal(exercise.updatedAt, "2026-11-10T08:00:00.000Z");
  assert.equal(exercise.feelingKey, null, "a need_arc-sourced record never carries a feelingKey");
});

// ARC Feel task: the exact mirror of the arc_behaviour test above, for an arc_feel-sourced record -- taskId stays null (ARC Feel is never linked to a task), feelingKey is carried through extra instead.
test("createSavedArcExerciseFromSession for an arc_feel-sourced record carries feelingKey through extra, taskId staying null", () => {
  const session = seededSession(null);
  const exercise = createSavedArcExerciseFromSession(session, "ex3", "arc_feel", "2026-11-10T08:00:00.000Z", { feelingKey: "תסכול" });
  assert.equal(exercise.source, "arc_feel");
  assert.equal(exercise.taskId, null);
  assert.equal(exercise.feelingKey, "תסכול");
  assert.equal(exercise.triggerText, null);
  assert.equal(exercise.reactionText, null);
});

test("createSavedArcExerciseFromSession for an arc_behaviour-sourced record carries triggerText/reactionText/componentStepIds through extra, and extra.taskId overrides the session's own", () => {
  const session = seededSession(null);
  const exercise = createSavedArcExerciseFromSession(session, "ex2", "arc_behaviour", "2026-11-10T08:00:00.000Z", {
    taskId: "task-B",
    triggerText: "כשאני פותח את הטלפון",
    reactionText: "אני שם אותו בצד",
    componentStepIds: ["widen_field", "sound_awareness"],
  });
  assert.equal(exercise.source, "arc_behaviour");
  assert.equal(exercise.taskId, "task-B");
  assert.equal(exercise.triggerText, "כשאני פותח את הטלפון");
  assert.equal(exercise.reactionText, "אני שם אותו בצד");
  assert.deepEqual(exercise.componentStepIds, ["widen_field", "sound_awareness"]);
});

test("applySavedArcExerciseToSession reapplies only the FIXED settings (feeling/body-language) -- never firstActionText/desiredSuccessText any more (Need ARC: Adaptive Habit Preparation & Task Support task: the action is always auto-derived fresh from the task's own current title instead), and leaves currentStep/timestamps untouched", () => {
  const original = seededSession("task-A");
  const exercise = createSavedArcExerciseFromSession(original, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  const fresh = createActNowSession("task-A", "2026-11-12T08:00:00.000Z");
  const applied = applySavedArcExerciseToSession(fresh, exercise);
  assert.equal(applied.selectedFeeling, original.selectedFeeling);
  assert.equal(applied.resolvedFeelingMantra, original.resolvedFeelingMantra);
  assert.equal(applied.firstActionText, fresh.firstActionText, "must stay whatever the fresh session already had, never overwritten from the exercise");
  assert.equal(applied.desiredSuccessText, fresh.desiredSuccessText);
  assert.deepEqual(applied.contractionRegions, original.contractionRegions);
  assert.deepEqual(applied.openingRegions, original.openingRegions);
  assert.deepEqual(applied.selectedBodyLanguageOptionIds, original.selectedBodyLanguageOptionIds);
  // currentStep/startedAt are the fresh session's own, never overwritten by the exercise (which has no such fields anyway).
  assert.equal(applied.currentStep, fresh.currentStep);
  assert.equal(applied.startedAt, "2026-11-12T08:00:00.000Z");
});

// --- ARC Method Upgrade task, Part A: selectedPositiveBodyLanguageOptionIds round-trip ---

test("createSavedArcExerciseFromSession captures the session's own selectedPositiveBodyLanguageOptionIds too, independent of the regulation field", () => {
  const session = togglePositiveBodyLanguageOption(seededSession("task-A"), "relax_shoulders");
  const exercise = createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  assert.deepEqual(exercise.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders"]);
  assert.deepEqual(exercise.selectedBodyLanguageOptionIds, ["open_chest", "light_smile"], "the regulation field must stay exactly what it was, never conflated with the positive one");
});

test("applySavedArcExerciseToSession applies selectedPositiveBodyLanguageOptionIds onto the fresh session and re-derives positiveOpeningRegions from it (never stored on the record itself), independent of the regulation openingRegions it applies alongside it", () => {
  const original = togglePositiveBodyLanguageOption(seededSession("task-A"), "relax_shoulders");
  const exercise = createSavedArcExerciseFromSession(original, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  const fresh = createActNowSession("task-A", "2026-11-12T08:00:00.000Z");
  const applied = applySavedArcExerciseToSession(fresh, exercise);
  assert.deepEqual(applied.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders"]);
  assert.deepEqual(applied.positiveOpeningRegions, original.positiveOpeningRegions);
  assert.deepEqual(applied.selectedBodyLanguageOptionIds, original.selectedBodyLanguageOptionIds);
  assert.deepEqual(applied.openingRegions, original.openingRegions);
});

test("applySavedArcExerciseToSession applies an EMPTY selectedPositiveBodyLanguageOptionIds for a pre-existing record that never had the field (normalizeSavedArcExercise's own default) -- never pre-filled from nothing, leaving choose_positive_body_language's own auto-select-by-likes free to run", () => {
  const legacy = {
    id: "ex1",
    source: "need_arc",
    taskId: "task-A",
    resolvedFeelingMantra: "מנטרה",
    firstActionText: "פעולה",
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-10T08:00:00.000Z",
  } as unknown as SavedArcExercise;
  const normalized = normalizeSavedArcExercise(legacy);
  assert.deepEqual(normalized.selectedPositiveBodyLanguageOptionIds, []);
  const fresh = createActNowSession("task-A", "2026-11-12T08:00:00.000Z");
  const applied = applySavedArcExerciseToSession(fresh, normalized);
  assert.deepEqual(applied.selectedPositiveBodyLanguageOptionIds, []);
  assert.deepEqual(applied.positiveOpeningRegions, []);
});

// --- normalizeSavedArcExercise backfill ---

test("normalizeSavedArcExercise backfills every newer field on a record saved before they existed", () => {
  const legacy = {
    id: "ex1",
    source: "need_arc",
    taskId: "task-A",
    resolvedFeelingMantra: "מנטרה",
    firstActionText: "פעולה",
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-10T08:00:00.000Z",
  } as unknown as SavedArcExercise;
  const normalized = normalizeSavedArcExercise(legacy);
  assert.equal(normalized.selectedFeeling, null);
  assert.equal(normalized.customFeelingText, null);
  assert.equal(normalized.desiredSuccessText, null);
  assert.deepEqual(normalized.contractionRegions, []);
  assert.deepEqual(normalized.openingRegions, []);
  assert.deepEqual(normalized.selectedBodyLanguageOptionIds, []);
  assert.deepEqual(normalized.selectedPositiveBodyLanguageOptionIds, [], "ARC Method Upgrade task, Part A: backfills to [] for a record saved before this field existed");
  assert.equal(normalized.triggerText, null);
  assert.equal(normalized.reactionText, null);
  assert.equal(normalized.componentStepIds, null);
  assert.equal(normalized.liked, false);
  assert.equal(normalized.usageCount, 0);
  assert.equal(normalized.feelingKey, null, "ARC Feel task: backfills to null for a record saved before this field existed");
});

// --- Filtering ---

test("savedArcExercisesForTask never mixes exercises between different tasks", () => {
  const session = seededSession("task-A");
  const all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z", { taskId: "task-A" }),
    createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-10T09:00:00.000Z", { taskId: "task-B" }),
    createSavedArcExerciseFromSession(session, "ex3", "arc_behaviour", "2026-11-10T10:00:00.000Z", { taskId: "task-A" }),
  ];
  assert.deepEqual(savedArcExercisesForTask(all, "task-A").map((e) => e.id), ["ex1", "ex3"]);
  assert.deepEqual(savedArcExercisesForTask(all, "task-B").map((e) => e.id), ["ex2"]);
});

// ARC Feel task: the exact mirror of the task-scoped test above, for feelingKey.
test("savedArcExercisesForFeeling never mixes exercises between different feelings, and never picks up a task-scoped (feelingKey: null) record", () => {
  const session = seededSession(null);
  const all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(session, "ex1", "arc_feel", "2026-11-10T08:00:00.000Z", { feelingKey: "תסכול" }),
    createSavedArcExerciseFromSession(session, "ex2", "arc_feel", "2026-11-10T09:00:00.000Z", { feelingKey: "עצב" }),
    createSavedArcExerciseFromSession(session, "ex3", "arc_feel", "2026-11-10T10:00:00.000Z", { feelingKey: "תסכול" }),
    createSavedArcExerciseFromSession(session, "ex4", "need_arc", "2026-11-10T11:00:00.000Z", { taskId: "task-A" }),
  ];
  assert.deepEqual(savedArcExercisesForFeeling(all, "תסכול").map((e) => e.id), ["ex1", "ex3"]);
  assert.deepEqual(savedArcExercisesForFeeling(all, "עצב").map((e) => e.id), ["ex2"]);
  assert.deepEqual(savedArcExercisesForFeeling(all, "task-A"), [], "a task-scoped record's feelingKey is null, never the task id -- can never be accidentally picked up here");
});

test("savedArcExercisesStandalone returns only taskId:null, source:arc_behaviour records -- a need_arc-sourced taskId:null record (which should never genuinely occur) is excluded, never crashes", () => {
  const session = seededSession(null);
  const all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(session, "ex1", "arc_behaviour", "2026-11-10T08:00:00.000Z", { taskId: null }),
    createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-10T09:00:00.000Z", { taskId: null }),
    createSavedArcExerciseFromSession(session, "ex3", "arc_behaviour", "2026-11-10T10:00:00.000Z", { taskId: "task-A" }),
  ];
  assert.deepEqual(savedArcExercisesStandalone(all).map((e) => e.id), ["ex1"]);
});

// --- Upsert / remove / like / usage ---

test("upsertSavedArcExerciseInList replaces an existing exercise by id, and appends when the id is new", () => {
  const session = seededSession("task-A");
  const all: SavedArcExercise[] = [createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z")];
  const corrected = upsertSavedArcExerciseInList(all, { ...all[0], firstActionText: "מתוקן" });
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].firstActionText, "מתוקן");

  const appended = upsertSavedArcExerciseInList(all, createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-11T08:00:00.000Z"));
  assert.equal(appended.length, 2);
});

test("removeSavedArcExerciseFromList deletes exactly the one exercise by id, leaving every other one untouched", () => {
  const session = seededSession("task-A");
  const all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z"),
    createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-10T09:00:00.000Z"),
  ];
  assert.deepEqual(removeSavedArcExerciseFromList(all, "ex1").map((e) => e.id), ["ex2"]);
});

test("setSavedArcExerciseLiked toggles liked and bumps updatedAt, leaving every other field untouched", () => {
  const session = seededSession("task-A");
  const exercise = createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  const liked = setSavedArcExerciseLiked(exercise, true, "2026-11-11T08:00:00.000Z");
  assert.equal(liked.liked, true);
  assert.equal(liked.updatedAt, "2026-11-11T08:00:00.000Z");
  assert.equal(liked.firstActionText, exercise.firstActionText);
});

test("incrementSavedArcExerciseUsage increases usageCount by exactly 1 each call and bumps updatedAt", () => {
  const session = seededSession("task-A");
  let exercise = createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z");
  exercise = incrementSavedArcExerciseUsage(exercise, "2026-11-11T08:00:00.000Z");
  assert.equal(exercise.usageCount, 1);
  exercise = incrementSavedArcExerciseUsage(exercise, "2026-11-12T08:00:00.000Z");
  assert.equal(exercise.usageCount, 2);
  assert.equal(exercise.updatedAt, "2026-11-12T08:00:00.000Z");
});

// --- resolvePreferredSavedArcExercise tie-breaking order ---

test("resolvePreferredSavedArcExercise returns null for an empty list", () => {
  assert.equal(resolvePreferredSavedArcExercise([]), null);
});

test("resolvePreferredSavedArcExercise prefers a LIKED exercise over an unliked one, regardless of usage/recency", () => {
  const session = seededSession("task-A");
  const liked = setSavedArcExerciseLiked(createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-01T08:00:00.000Z"), true, "2026-11-01T08:00:00.000Z");
  const unlikedButUsedMore = { ...createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-05T08:00:00.000Z"), usageCount: 10 };
  assert.equal(resolvePreferredSavedArcExercise([unlikedButUsedMore, liked])?.id, "ex1");
});

test("among equally-liked (or equally-unliked) exercises, resolvePreferredSavedArcExercise prefers higher usageCount", () => {
  const session = seededSession("task-A");
  const lessUsed = { ...createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-01T08:00:00.000Z"), usageCount: 2 };
  const moreUsed = { ...createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-01T08:00:00.000Z"), usageCount: 7 };
  assert.equal(resolvePreferredSavedArcExercise([lessUsed, moreUsed])?.id, "ex2");
});

test("when liked and usageCount both tie, resolvePreferredSavedArcExercise prefers the most recently updated", () => {
  const session = seededSession("task-A");
  const older = createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-01T08:00:00.000Z");
  const newer = { ...createSavedArcExerciseFromSession(session, "ex2", "need_arc", "2026-11-01T08:00:00.000Z"), updatedAt: "2026-11-05T08:00:00.000Z" };
  assert.equal(resolvePreferredSavedArcExercise([older, newer])?.id, "ex2");
});

// --- fromLegacyActNowSnapshot migration ---

test("fromLegacyActNowSnapshot converts a task-linked snapshot with every field mapped, source need_arc, fresh liked/usageCount", () => {
  const snapshot: ActNowSnapshot = {
    id: "snap1",
    taskId: "task-A",
    selectedFeeling: "שלווה",
    customFeelingText: null,
    resolvedFeelingMantra: "אני מרגיש שלווה",
    firstActionText: "לכתוב פרק",
    desiredSuccessText: "לסיים את הפרק",
    contractionRegions: [{ region: "scanJaw", side: null }],
    openingRegions: [{ region: "scanChest", side: null, role: "opening" }],
    selectedBodyLanguageOptionIds: ["open_chest"],
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-05T08:00:00.000Z",
  };
  const exercise = fromLegacyActNowSnapshot(snapshot, "2026-11-10T08:00:00.000Z");
  assert.ok(exercise);
  assert.equal(exercise?.id, "snap1");
  assert.equal(exercise?.source, "need_arc");
  assert.equal(exercise?.taskId, "task-A");
  assert.equal(exercise?.selectedFeeling, "שלווה");
  assert.equal(exercise?.firstActionText, "לכתוב פרק");
  assert.deepEqual(exercise?.selectedBodyLanguageOptionIds, ["open_chest"]);
  assert.deepEqual(exercise?.selectedPositiveBodyLanguageOptionIds, [], "ARC Method Upgrade task, Part A: a legacy snapshot predates the regulation/positive split entirely");
  assert.equal(exercise?.triggerText, null);
  assert.equal(exercise?.reactionText, null);
  assert.equal(exercise?.componentStepIds, null);
  assert.equal(exercise?.liked, false);
  assert.equal(exercise?.usageCount, 0);
  assert.equal(exercise?.createdAt, "2026-10-01T08:00:00.000Z");
  assert.equal(exercise?.updatedAt, "2026-10-05T08:00:00.000Z");
});

test("fromLegacyActNowSnapshot returns null for a taskId:null legacy snapshot -- no stable identity worth preserving", () => {
  const snapshot: ActNowSnapshot = {
    id: "snap2",
    taskId: null,
    selectedFeeling: null,
    customFeelingText: null,
    resolvedFeelingMantra: "",
    firstActionText: "פעולה חופשית",
    desiredSuccessText: null,
    contractionRegions: [],
    openingRegions: [],
    selectedBodyLanguageOptionIds: [],
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-01T08:00:00.000Z",
  };
  assert.equal(fromLegacyActNowSnapshot(snapshot, "2026-11-10T08:00:00.000Z"), null);
});

// --- Stage 11: cross-cutting coverage the plan calls for explicitly ---

test("multiple SavedArcExercises saved for the SAME task (one need_arc-sourced, one arc_behaviour-sourced, one more arc_behaviour-sourced) all coexist, remain independently addressable by id, and liking/using one never touches the others -- this module links records purely by the task's own stable id (never a schedule field), so nothing here needs updating across a recurring task's reschedule", () => {
  const session = seededSession("task-A");
  let all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(session, "ex1", "need_arc", "2026-11-10T08:00:00.000Z", { taskId: "task-A" }),
    createSavedArcExerciseFromSession(session, "ex2", "arc_behaviour", "2026-11-10T09:00:00.000Z", { taskId: "task-A", triggerText: "טריגר 1", reactionText: "תגובה 1" }),
    createSavedArcExerciseFromSession(session, "ex3", "arc_behaviour", "2026-11-10T10:00:00.000Z", { taskId: "task-A", triggerText: "טריגר 2", reactionText: "תגובה 2" }),
  ];
  assert.deepEqual(savedArcExercisesForTask(all, "task-A").map((e) => e.id), ["ex1", "ex2", "ex3"]);

  // Liking + using ex2 only.
  const liked = setSavedArcExerciseLiked(all.find((e) => e.id === "ex2")!, true, "2026-11-10T11:00:00.000Z");
  const used = incrementSavedArcExerciseUsage(liked, "2026-11-10T11:00:00.000Z");
  all = upsertSavedArcExerciseInList(all, used);

  const forTask = savedArcExercisesForTask(all, "task-A");
  assert.deepEqual(forTask.map((e) => e.id), ["ex1", "ex2", "ex3"], "the list is neither reordered nor pruned by an in-place update");
  const ex1 = forTask.find((e) => e.id === "ex1")!;
  const ex2 = forTask.find((e) => e.id === "ex2")!;
  const ex3 = forTask.find((e) => e.id === "ex3")!;
  assert.equal(ex2.liked, true);
  assert.equal(ex2.usageCount, 1);
  assert.equal(ex1.liked, false, "ex1 must be untouched by ex2's own update");
  assert.equal(ex1.usageCount, 0, "ex1 must be untouched by ex2's own update");
  assert.equal(ex3.liked, false, "ex3 must be untouched by ex2's own update");
  assert.equal(ex3.usageCount, 0, "ex3 must be untouched by ex2's own update");
  // Removing one leaves the other two exactly as they were.
  const afterRemoval = removeSavedArcExerciseFromList(all, "ex1");
  assert.deepEqual(savedArcExercisesForTask(afterRemoval, "task-A").map((e) => e.id), ["ex2", "ex3"]);
});

test("savedArcExercisesForTask and savedArcExercisesStandalone are mutually exclusive over the SAME mixed list -- a standalone (taskId: null) arc_behaviour record is excluded from every task-scoped query, and every task-linked record (any source, any task) is excluded from the standalone query", () => {
  const taskSession = seededSession("task-A");
  const standaloneSession = seededSession(null);
  const all: SavedArcExercise[] = [
    createSavedArcExerciseFromSession(taskSession, "linked-need-arc", "need_arc", "2026-11-10T08:00:00.000Z", { taskId: "task-A" }),
    createSavedArcExerciseFromSession(taskSession, "linked-behaviour", "arc_behaviour", "2026-11-10T09:00:00.000Z", { taskId: "task-A" }),
    createSavedArcExerciseFromSession(taskSession, "linked-other-task", "arc_behaviour", "2026-11-10T10:00:00.000Z", { taskId: "task-B" }),
    createSavedArcExerciseFromSession(standaloneSession, "standalone-1", "arc_behaviour", "2026-11-10T11:00:00.000Z", { taskId: null }),
  ];

  assert.deepEqual(savedArcExercisesForTask(all, "task-A").map((e) => e.id).sort(), ["linked-behaviour", "linked-need-arc"]);
  assert.ok(!savedArcExercisesForTask(all, "task-A").some((e) => e.id === "standalone-1"), "a standalone record must never appear in any task-scoped query");

  assert.deepEqual(savedArcExercisesStandalone(all).map((e) => e.id), ["standalone-1"]);
  assert.ok(!savedArcExercisesStandalone(all).some((e) => e.taskId !== null), "every task-linked record (own task or any other) must be excluded from the standalone query");
});
