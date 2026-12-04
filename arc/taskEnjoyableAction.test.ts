import test from "node:test";
import assert from "node:assert/strict";

import {
  createTaskEnjoyableAction,
  enjoyableActionsForTask,
  incrementEnjoyableActionUsage,
  normalizeTaskEnjoyableAction,
  removeEnjoyableActionFromList,
  resolvePreferredEnjoyableAction,
  setEnjoyableActionLiked,
  upsertEnjoyableActionInList,
  type TaskEnjoyableAction,
} from "./taskEnjoyableAction.ts";

test("createTaskEnjoyableAction starts not liked, zero usage, and timestamps both created/updated the same", () => {
  const action = createTaskEnjoyableAction("a1", "task-A", "לגלות קשר מעניין", 5, "2026-11-10T08:00:00.000Z");
  assert.equal(action.taskId, "task-A");
  assert.equal(action.text, "לגלות קשר מעניין");
  assert.equal(action.durationMinutes, 5);
  assert.equal(action.liked, false);
  assert.equal(action.usageCount, 0);
  assert.equal(action.createdAt, "2026-11-10T08:00:00.000Z");
  assert.equal(action.updatedAt, "2026-11-10T08:00:00.000Z");
});

test("enjoyableActionsForTask never mixes actions between different tasks -- each task's own list is independent", () => {
  const all: TaskEnjoyableAction[] = [
    createTaskEnjoyableAction("a1", "task-A", "א", 3, "2026-11-10T08:00:00.000Z"),
    createTaskEnjoyableAction("a2", "task-B", "ב", 3, "2026-11-10T09:00:00.000Z"),
    createTaskEnjoyableAction("a3", "task-A", "ג", 3, "2026-11-10T10:00:00.000Z"),
  ];
  assert.deepEqual(enjoyableActionsForTask(all, "task-A").map((a) => a.id), ["a1", "a3"]);
  assert.deepEqual(enjoyableActionsForTask(all, "task-B").map((a) => a.id), ["a2"]);
});

// --- resolvePreferredEnjoyableAction's tie-breaking order (ARC Enjoy, section 3) ---

test("resolvePreferredEnjoyableAction returns null for an empty list", () => {
  assert.equal(resolvePreferredEnjoyableAction([]), null);
});

test("resolvePreferredEnjoyableAction prefers a LIKED action over an unliked one, regardless of usage/recency", () => {
  const liked = setEnjoyableActionLiked(createTaskEnjoyableAction("a1", "task-A", "פחות שימוש אבל אהוב", 5, "2026-11-01T08:00:00.000Z"), true, "2026-11-01T08:00:00.000Z");
  const unlikedButUsedMore = { ...createTaskEnjoyableAction("a2", "task-A", "יותר שימוש אבל לא אהוב", 5, "2026-11-05T08:00:00.000Z"), usageCount: 10 };
  const preferred = resolvePreferredEnjoyableAction([unlikedButUsedMore, liked]);
  assert.equal(preferred?.id, "a1");
});

test("among equally-liked (or equally-unliked) actions, resolvePreferredEnjoyableAction prefers higher usageCount", () => {
  const lessUsed = { ...createTaskEnjoyableAction("a1", "task-A", "פחות", 5, "2026-11-01T08:00:00.000Z"), usageCount: 2 };
  const moreUsed = { ...createTaskEnjoyableAction("a2", "task-A", "יותר", 5, "2026-11-01T08:00:00.000Z"), usageCount: 7 };
  assert.equal(resolvePreferredEnjoyableAction([lessUsed, moreUsed])?.id, "a2");
});

test("when liked and usageCount both tie, resolvePreferredEnjoyableAction prefers the most recently updated", () => {
  const older = createTaskEnjoyableAction("a1", "task-A", "ישן", 5, "2026-11-01T08:00:00.000Z");
  const newer = { ...createTaskEnjoyableAction("a2", "task-A", "חדש", 5, "2026-11-01T08:00:00.000Z"), updatedAt: "2026-11-05T08:00:00.000Z" };
  assert.equal(resolvePreferredEnjoyableAction([older, newer])?.id, "a2");
});

// --- Editing / deleting / liking / usage (ARC Enjoy, section 2-3) ---

test("upsertEnjoyableActionInList replaces an existing action by id, and appends when the id is new", () => {
  const all: TaskEnjoyableAction[] = [createTaskEnjoyableAction("a1", "task-A", "מקורי", 5, "2026-11-10T08:00:00.000Z")];
  const corrected = upsertEnjoyableActionInList(all, { ...all[0], text: "מתוקן" });
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].text, "מתוקן");

  const appended = upsertEnjoyableActionInList(all, createTaskEnjoyableAction("a2", "task-A", "נוסף", 5, "2026-11-11T08:00:00.000Z"));
  assert.equal(appended.length, 2);
});

test("removeEnjoyableActionFromList deletes exactly the one action by id, leaving every other one (including other tasks') untouched", () => {
  const all: TaskEnjoyableAction[] = [
    createTaskEnjoyableAction("a1", "task-A", "א", 5, "2026-11-10T08:00:00.000Z"),
    createTaskEnjoyableAction("a2", "task-B", "ב", 5, "2026-11-10T09:00:00.000Z"),
  ];
  assert.deepEqual(removeEnjoyableActionFromList(all, "a1").map((a) => a.id), ["a2"]);
});

test("setEnjoyableActionLiked toggles liked and bumps updatedAt, leaving every other field untouched", () => {
  const action = createTaskEnjoyableAction("a1", "task-A", "טקסט", 5, "2026-11-10T08:00:00.000Z");
  const liked = setEnjoyableActionLiked(action, true, "2026-11-11T08:00:00.000Z");
  assert.equal(liked.liked, true);
  assert.equal(liked.updatedAt, "2026-11-11T08:00:00.000Z");
  assert.equal(liked.text, "טקסט");
  const unliked = setEnjoyableActionLiked(liked, false, "2026-11-12T08:00:00.000Z");
  assert.equal(unliked.liked, false);
});

test("incrementEnjoyableActionUsage increases usageCount by exactly 1 each call and bumps updatedAt", () => {
  let action = createTaskEnjoyableAction("a1", "task-A", "טקסט", 5, "2026-11-10T08:00:00.000Z");
  action = incrementEnjoyableActionUsage(action, "2026-11-11T08:00:00.000Z");
  assert.equal(action.usageCount, 1);
  action = incrementEnjoyableActionUsage(action, "2026-11-12T08:00:00.000Z");
  assert.equal(action.usageCount, 2);
  assert.equal(action.updatedAt, "2026-11-12T08:00:00.000Z");
});

// --- Backward compatibility ---

test("normalizeTaskEnjoyableAction backfills missing liked/usageCount on a record saved before those fields existed", () => {
  const legacy = { id: "a1", taskId: "task-A", text: "טקסט", durationMinutes: 5, createdAt: "2026-11-10T08:00:00.000Z", updatedAt: "2026-11-10T08:00:00.000Z" } as unknown as TaskEnjoyableAction;
  const normalized = normalizeTaskEnjoyableAction(legacy);
  assert.equal(normalized.liked, false);
  assert.equal(normalized.usageCount, 0);
});
