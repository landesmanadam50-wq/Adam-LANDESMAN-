import test from "node:test";
import assert from "node:assert/strict";

import { resolveNextArcRoutineTasks } from "./nextThreeArcRoutineTasks.ts";
import type { DailyPlanEntry } from "./dailyPlan.ts";
import { applyScheduleMode } from "./dailyPlan.ts";
import { createEmptyTask } from "./tasks.ts";

const NOW = "2026-01-01T00:00:00.000Z";
const MONDAY_LOCAL = "2026-01-05";
const AT_START_OF_DAY = new Date("2026-01-05T00:00:00");

function flexibleEntry(taskId: string, overrides: Partial<ReturnType<typeof createEmptyTask>> = {}): DailyPlanEntry {
  return {
    task: { ...createEmptyTask(taskId, taskId, "להתחיל", NOW), ...overrides },
    occurrenceDateLocal: MONDAY_LOCAL,
    origin: "weekly",
    scheduledTime: null,
    expectedDurationMinutes: 10,
    timeIsManual: false,
    isModifiedForToday: false,
    isCompletedToday: false,
  };
}

test("resolveNextArcRoutineTasks returns the first 3 not-yet-completed, non-archived, real (non break/arc) tasks in schedule order", () => {
  const entries: DailyPlanEntry[] = [
    flexibleEntry("t1"),
    { ...flexibleEntry("t2"), task: { ...createEmptyTask("t2", "t2", "להתחיל", NOW), calendarEntryKind: "break" } },
    flexibleEntry("t3"),
    flexibleEntry("t4"),
    flexibleEntry("t5"),
  ];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  const result = resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY);
  assert.deepEqual(result.map((r) => r.task.id), ["t1", "t3", "t4"]);
});

test("resolveNextArcRoutineTasks excludes already-completed-today and archived entries", () => {
  const entries: DailyPlanEntry[] = [
    { ...flexibleEntry("t1"), isCompletedToday: true },
    { ...flexibleEntry("t2"), task: { ...createEmptyTask("t2", "t2", "להתחיל", NOW), status: "archived" } },
    flexibleEntry("t3"),
    flexibleEntry("t4"),
  ];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  const result = resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY);
  assert.deepEqual(result.map((r) => r.task.id), ["t3", "t4"]);
});

test("resolveNextArcRoutineTasks excludes a bare ARC-created calendar entry (never counted as one of the 3 real tasks)", () => {
  const entries: DailyPlanEntry[] = [
    { ...flexibleEntry("t1"), task: { ...createEmptyTask("t1", "t1", "להתחיל", NOW), calendarEntryKind: "arc" } },
    flexibleEntry("t2"),
    flexibleEntry("t3"),
  ];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  const result = resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY);
  assert.deepEqual(result.map((r) => r.task.id), ["t2", "t3"]);
});

test("resolveNextArcRoutineTasks respects excludeTaskId (a caller's own just-finished task is dropped)", () => {
  const entries: DailyPlanEntry[] = [flexibleEntry("t1"), flexibleEntry("t2"), flexibleEntry("t3"), flexibleEntry("t4")];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  const result = resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY, "t1");
  assert.deepEqual(result.map((r) => r.task.id), ["t2", "t3", "t4"]);
});

test("resolveNextArcRoutineTasks returns fewer than 3 when fewer than 3 real tasks remain, and empty when none remain", () => {
  const entries: DailyPlanEntry[] = [flexibleEntry("t1"), { ...flexibleEntry("t2"), isCompletedToday: true }];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  assert.deepEqual(resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY).map((r) => r.task.id), ["t1"]);
  assert.deepEqual(resolveNextArcRoutineTasks([], AT_START_OF_DAY), []);
});

test("resolveNextArcRoutineTasks stays correct after a reorder (no caching -- purely a function of its current input)", () => {
  const entries: DailyPlanEntry[] = [flexibleEntry("t1"), flexibleEntry("t2"), flexibleEntry("t3")];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  const first = resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY);
  assert.deepEqual(first.map((r) => r.task.id), ["t1", "t2", "t3"]);

  const reordered = applyScheduleMode([entries[2], entries[0], entries[1]], { mode: "continuous" });
  const second = resolveNextArcRoutineTasks(reordered, AT_START_OF_DAY);
  assert.deepEqual(second.map((r) => r.task.id), ["t3", "t1", "t2"], "a reorder of the input must be reflected immediately, with no stale cached result");
});

// --- ARC Routine task, Stage 6 regression item 4/5: exactly-1/exactly-2 remaining, and a combined reorder + postpone (retime) + out-of-order completion scenario ---

test("resolveNextArcRoutineTasks: exactly 1 real task remaining today", () => {
  const entries: DailyPlanEntry[] = [
    { ...flexibleEntry("t1"), isCompletedToday: true },
    { ...flexibleEntry("t2"), isCompletedToday: true },
    flexibleEntry("t3"),
  ];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  assert.deepEqual(resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY).map((r) => r.task.id), ["t3"]);
});

test("resolveNextArcRoutineTasks: exactly 2 real tasks remaining today", () => {
  const entries: DailyPlanEntry[] = [{ ...flexibleEntry("t1"), isCompletedToday: true }, flexibleEntry("t2"), flexibleEntry("t3")];
  const scheduled = applyScheduleMode(entries, { mode: "continuous" });
  assert.deepEqual(resolveNextArcRoutineTasks(scheduled, AT_START_OF_DAY).map((r) => r.task.id), ["t2", "t3"]);
});

test("resolveNextArcRoutineTasks: a combined reorder + postpone (retime, modeled as a position change in the already-resolved plan) + out-of-order completion all land correctly in one pass", () => {
  // Start: t1, t2, t3, t4 in order, nothing completed.
  const t1 = flexibleEntry("t1");
  const t2 = flexibleEntry("t2");
  const t3 = flexibleEntry("t3");
  const t4 = flexibleEntry("t4");
  const before = applyScheduleMode([t1, t2, t3, t4], { mode: "continuous" });
  assert.deepEqual(resolveNextArcRoutineTasks(before, AT_START_OF_DAY).map((r) => r.task.id), ["t1", "t2", "t3"]);

  // t2 is completed out of order (before t1), and t1 is postponed to after t3 (retimed later in the day) -- resolveDailyPlan/applyScheduleMode would re-sort t1 after t3 in the real pipeline; simulated here by reordering the already-resolved entries, since resolveNextArcRoutineTasks only ever reads the given order.
  const after = applyScheduleMode([{ ...t2, isCompletedToday: true }, t3, t1, t4], { mode: "continuous" });
  assert.deepEqual(
    resolveNextArcRoutineTasks(after, AT_START_OF_DAY).map((r) => r.task.id),
    ["t3", "t1", "t4"],
    "the completed t2 is excluded, and the postponed t1 now appears after t3, with no stale result from the earlier call"
  );
});
