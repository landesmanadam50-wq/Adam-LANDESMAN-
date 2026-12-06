import test from "node:test";
import assert from "node:assert/strict";

import { createArcStrategyStage, type ArcStrategyStage } from "./arcStrategy.ts";
import {
  createArcStrategyTodoCompletion,
  createArcStrategyTodoItem,
  deleteArcStrategyTodoItemFromList,
  normalizeArcStrategyTodoItem,
  resolveArcStrategyStageProgress,
  resolveArcStrategyStagesForDate,
  resolveArcStrategyTasksOutsideStageRange,
  resolveArcStrategyTodosForDateRange,
  resolveTodoItemsForStage,
  upsertArcStrategyTodoItemInList,
  type ArcStrategyTodoCompletion,
  type ArcStrategyTodoItem,
} from "./arcStrategyTodo.ts";
import { createEmptyTask, type Task } from "./tasks.ts";

const NOW = "2026-01-01T00:00:00.000Z";

function makeStage(overrides: Partial<ArcStrategyStage> = {}): ArcStrategyStage {
  return { ...createArcStrategyStage("stage-1", "strategy-1", "פיילוט אישי", "התנסות", "2026-02-01", "2026-02-28", "#388E3C", 0, NOW), ...overrides };
}

function makeItem(overrides: Partial<ArcStrategyTodoItem> = {}): ArcStrategyTodoItem {
  return { ...createArcStrategyTodoItem(`item-${Math.random()}`, "stage-1", "strategy-1", "להשתמש ב-ARCHI מדי יום", "recurring", null, 5, 5, 10, null, 7, NOW), ...overrides };
}

function makeCompletion(overrides: Partial<ArcStrategyTodoCompletion> = {}): ArcStrategyTodoCompletion {
  return { ...createArcStrategyTodoCompletion(`completion-${Math.random()}`, "item-1", "task-1", NOW), ...overrides };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return { ...createEmptyTask("task-1", "לבנות APK", "", NOW), ...overrides };
}

// --- ArcStrategyTodoItem CRUD ---

test("createArcStrategyTodoItem sets every field exactly as given, and starts with no linked identity/completion", () => {
  const item = createArcStrategyTodoItem("i1", "stage-1", "strategy-1", "לבנות APK", "one_time", "תיאור", 8, 9, 60, "2026-02-15", null, NOW);
  assert.equal(item.stageId, "stage-1");
  assert.equal(item.strategyId, "strategy-1");
  assert.equal(item.name, "לבנות APK");
  assert.equal(item.kind, "one_time");
  assert.equal(item.description, "תיאור");
  assert.equal(item.urgency, 8);
  assert.equal(item.importance, 9);
  assert.equal(item.estimatedDurationMinutes, 60);
  assert.equal(item.dueDate, "2026-02-15");
  assert.equal(item.desiredFrequencyPerWeek, null);
  assert.equal(item.linkedTaskIdentityId, null);
  assert.equal(item.completedAt, null);
});

test("upsertArcStrategyTodoItemInList inserts new and updates existing by id, never touching other items", () => {
  const i1 = makeItem({ id: "i1" });
  const i2 = makeItem({ id: "i2" });
  let list = upsertArcStrategyTodoItemInList([], i1);
  list = upsertArcStrategyTodoItemInList(list, i2);
  const renamed = { ...i1, name: "שם מעודכן" };
  list = upsertArcStrategyTodoItemInList(list, renamed);
  assert.equal(list.length, 2);
  assert.equal(list.find((item) => item.id === "i1")?.name, "שם מעודכן");
});

test("deleteArcStrategyTodoItemFromList removes only the matching item", () => {
  const list = [makeItem({ id: "i1" }), makeItem({ id: "i2" })];
  assert.deepEqual(deleteArcStrategyTodoItemFromList(list, "i1").map((item) => item.id), ["i2"]);
});

test("resolveTodoItemsForStage filters by stageId only", () => {
  const items = [makeItem({ id: "i1", stageId: "stage-1" }), makeItem({ id: "i2", stageId: "stage-2" }), makeItem({ id: "i3", stageId: "stage-1" })];
  assert.deepEqual(resolveTodoItemsForStage(items, "stage-1").map((item) => item.id), ["i1", "i3"]);
});

test("normalizeArcStrategyTodoItem backfills every optional field for a pre-field round-tripped record", () => {
  const stripped = { ...makeItem() } as Partial<ArcStrategyTodoItem>;
  delete stripped.description;
  delete stripped.estimatedDurationMinutes;
  delete stripped.dueDate;
  delete stripped.desiredFrequencyPerWeek;
  delete stripped.linkedTaskIdentityId;
  delete stripped.completedAt;
  const normalized = normalizeArcStrategyTodoItem(stripped as ArcStrategyTodoItem);
  assert.equal(normalized.description, null);
  assert.equal(normalized.estimatedDurationMinutes, null);
  assert.equal(normalized.dueDate, null);
  assert.equal(normalized.desiredFrequencyPerWeek, null);
  assert.equal(normalized.linkedTaskIdentityId, null);
  assert.equal(normalized.completedAt, null);
});

// --- resolveArcStrategyStagesForDate ---

test("resolveArcStrategyStagesForDate returns every stage covering the given date, inclusive of both endpoints", () => {
  const stages = [makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" }), makeStage({ id: "s2", startDate: "2026-02-20", endDate: "2026-03-10" })];
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2026-02-01").map((s) => s.id), ["s1"]);
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2026-02-25").map((s) => s.id), ["s1", "s2"], "two concurrent strategies' stages can both cover the same day");
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2026-03-10").map((s) => s.id), ["s2"]);
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2026-01-01"), []);
});

test("resolveArcStrategyStagesForDate handles a stage spanning multiple months/years", () => {
  const stages = [makeStage({ id: "s1", startDate: "2026-11-15", endDate: "2027-02-10" })];
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2026-12-25").map((s) => s.id), ["s1"]);
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2027-01-15").map((s) => s.id), ["s1"]);
  assert.deepEqual(resolveArcStrategyStagesForDate(stages, "2027-03-01"), []);
});

// --- resolveArcStrategyTodosForDateRange ---

test("resolveArcStrategyTodosForDateRange returns todos whose stage overlaps the range at all, not merely contained within it", () => {
  const stage = makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1", stageId: "s1" });
  // Range is just the first week of the stage's own month-long span -- the stage still overlaps it.
  assert.deepEqual(resolveArcStrategyTodosForDateRange([item], [stage], "2026-02-01", "2026-02-07").map((i) => i.id), ["i1"]);
});

test("resolveArcStrategyTodosForDateRange excludes a stage whose range doesn't overlap at all", () => {
  const stage = makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1", stageId: "s1" });
  assert.deepEqual(resolveArcStrategyTodosForDateRange([item], [stage], "2026-03-01", "2026-03-07"), []);
});

test("resolveArcStrategyTodosForDateRange excludes an already-completed one_time item -- nothing left to schedule", () => {
  const stage = makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1", stageId: "s1", kind: "one_time", completedAt: "2026-02-10T00:00:00.000Z" });
  assert.deepEqual(resolveArcStrategyTodosForDateRange([item], [stage], "2026-02-01", "2026-02-28"), []);
});

test("resolveArcStrategyTodosForDateRange keeps a recurring item regardless of how many completions it already has -- it is never 'done'", () => {
  const stage = makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1", stageId: "s1", kind: "recurring" });
  assert.deepEqual(resolveArcStrategyTodosForDateRange([item], [stage], "2026-02-01", "2026-02-28").map((i) => i.id), ["i1"]);
});

// --- resolveArcStrategyStageProgress ---

test("resolveArcStrategyStageProgress reports one-time completed/total from the items' own completedAt, never re-derived from completions", () => {
  const stage = makeStage();
  const items = [
    makeItem({ id: "i1", kind: "one_time", completedAt: NOW }),
    makeItem({ id: "i2", kind: "one_time", completedAt: null }),
    makeItem({ id: "i3", kind: "one_time", completedAt: NOW }),
  ];
  const progress = resolveArcStrategyStageProgress(stage, items, []);
  assert.deepEqual(progress.oneTime, { completed: 2, total: 3 });
});

test("resolveArcStrategyStageProgress reports each recurring item's own completions-total and desired weekly frequency, never a permanently-completed count", () => {
  const stage = makeStage();
  const items = [makeItem({ id: "i1", kind: "recurring", name: "פעילות גופנית", desiredFrequencyPerWeek: 3 })];
  const completions = [makeCompletion({ todoItemId: "i1" }), makeCompletion({ todoItemId: "i1" }), makeCompletion({ todoItemId: "other" })];
  const progress = resolveArcStrategyStageProgress(stage, items, completions);
  assert.equal(progress.recurring.length, 1);
  assert.equal(progress.recurring[0].completionsTotal, 2, "only this item's own completions count, never another item's");
  assert.equal(progress.recurring[0].desiredFrequencyPerWeek, 3);
});

test("resolveArcStrategyStageProgress only considers items belonging to THIS stage", () => {
  const stage = makeStage({ id: "s1" });
  const items = [makeItem({ id: "i1", stageId: "s1", kind: "one_time", completedAt: NOW }), makeItem({ id: "i2", stageId: "s2", kind: "one_time", completedAt: NOW })];
  const progress = resolveArcStrategyStageProgress(stage, items, []);
  assert.deepEqual(progress.oneTime, { completed: 1, total: 1 });
});

// --- resolveArcStrategyTasksOutsideStageRange (ARC Strategy task, Stage 12) ---

test("resolveArcStrategyTasksOutsideStageRange flags a one-off linked task whose scheduledDate falls before the stage's own startDate", () => {
  const stage = makeStage({ startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1" });
  const task = makeTask({ arcStrategyTodoItemId: "i1", scheduledDate: "2026-01-15", recurrence: { kind: "once" } });
  const result = resolveArcStrategyTasksOutsideStageRange(stage, [item], [task]);
  assert.deepEqual(result.map((t) => t.id), ["task-1"]);
});

test("resolveArcStrategyTasksOutsideStageRange flags a one-off linked task whose scheduledDate falls after the stage's own endDate", () => {
  const stage = makeStage({ startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1" });
  const task = makeTask({ arcStrategyTodoItemId: "i1", scheduledDate: "2026-03-05", recurrence: { kind: "once" } });
  const result = resolveArcStrategyTasksOutsideStageRange(stage, [item], [task]);
  assert.deepEqual(result.map((t) => t.id), ["task-1"]);
});

test("resolveArcStrategyTasksOutsideStageRange never flags a linked task whose scheduledDate still falls inside the stage's own range", () => {
  const stage = makeStage({ startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1" });
  const task = makeTask({ arcStrategyTodoItemId: "i1", scheduledDate: "2026-02-15", recurrence: { kind: "once" } });
  assert.deepEqual(resolveArcStrategyTasksOutsideStageRange(stage, [item], [task]), []);
});

test("resolveArcStrategyTasksOutsideStageRange never flags a task linked to a DIFFERENT stage's own todo item, even if its own scheduledDate is outside this stage's range", () => {
  const stage = makeStage({ id: "s1", startDate: "2026-02-01", endDate: "2026-02-28" });
  const otherStageItem = makeItem({ id: "i-other", stageId: "s2" });
  const task = makeTask({ arcStrategyTodoItemId: "i-other", scheduledDate: "2026-05-01", recurrence: { kind: "once" } });
  assert.deepEqual(resolveArcStrategyTasksOutsideStageRange(stage, [otherStageItem], [task]), []);
});

test("resolveArcStrategyTasksOutsideStageRange never flags an unlinked task (arcStrategyTodoItemId === null), regardless of its own scheduledDate", () => {
  const stage = makeStage({ startDate: "2026-02-01", endDate: "2026-02-28" });
  const task = makeTask({ arcStrategyTodoItemId: null, scheduledDate: "2026-06-01", recurrence: { kind: "once" } });
  assert.deepEqual(resolveArcStrategyTasksOutsideStageRange(stage, [], [task]), []);
});

test("resolveArcStrategyTasksOutsideStageRange never flags a recurring Task (recurrence.kind !== \"once\") -- documented v1 scope limit, a recurring Task has no single scheduledDate to compare against a stage's own range", () => {
  const stage = makeStage({ startDate: "2026-02-01", endDate: "2026-02-28" });
  const item = makeItem({ id: "i1" });
  const task = makeTask({ arcStrategyTodoItemId: "i1", scheduledDate: null, recurrence: { kind: "recurring", daysOfWeek: [1, 3, 5] } });
  assert.deepEqual(resolveArcStrategyTasksOutsideStageRange(stage, [item], [task]), []);
});
