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
