import test from "node:test";
import assert from "node:assert/strict";

import { ARC_ROUTINE_SIZE, resolveArcRoutineProgressToday } from "./arcRoutineProgress.ts";
import type { DailyPlanEntry } from "./dailyPlan.ts";
import { applyScheduleMode } from "./dailyPlan.ts";
import { createEmptyTask } from "./tasks.ts";

const NOW = "2026-01-01T00:00:00.000Z";
const MONDAY_LOCAL = "2026-01-05";

function entry(taskId: string, completed: boolean, calendarEntryKind: "task" | "break" | "arc" | null = "task"): DailyPlanEntry {
  return {
    task: { ...createEmptyTask(taskId, taskId, "להתחיל", NOW), calendarEntryKind },
    occurrenceDateLocal: MONDAY_LOCAL,
    origin: "weekly",
    scheduledTime: null,
    expectedDurationMinutes: 10,
    timeIsManual: false,
    isModifiedForToday: false,
    isCompletedToday: completed,
  };
}

test("resolveArcRoutineProgressToday: zero completions -> everything at its true empty state", () => {
  const scheduled = applyScheduleMode([entry("t1", false), entry("t2", false)], { mode: "continuous" });
  const progress = resolveArcRoutineProgressToday(scheduled, MONDAY_LOCAL);
  assert.equal(progress.realTasksCompletedToday, 0);
  assert.equal(progress.routineSize, ARC_ROUTINE_SIZE);
  assert.equal(progress.completedInCurrentRoutine, 0);
  assert.equal(progress.justFinishedRoutineOfThree, false);
  assert.equal(progress.routineNumberToday, 0);
});

test("resolveArcRoutineProgressToday: 1 and 2 real completions -> in-progress first routine, never flagged as just-finished", () => {
  const oneDone = applyScheduleMode([entry("t1", true), entry("t2", false), entry("t3", false)], { mode: "continuous" });
  const oneProgress = resolveArcRoutineProgressToday(oneDone, MONDAY_LOCAL);
  assert.equal(oneProgress.realTasksCompletedToday, 1);
  assert.equal(oneProgress.completedInCurrentRoutine, 1);
  assert.equal(oneProgress.justFinishedRoutineOfThree, false);
  assert.equal(oneProgress.routineNumberToday, 1);

  const twoDone = applyScheduleMode([entry("t1", true), entry("t2", true), entry("t3", false)], { mode: "continuous" });
  const twoProgress = resolveArcRoutineProgressToday(twoDone, MONDAY_LOCAL);
  assert.equal(twoProgress.realTasksCompletedToday, 2);
  assert.equal(twoProgress.completedInCurrentRoutine, 2);
  assert.equal(twoProgress.justFinishedRoutineOfThree, false);
});

test("resolveArcRoutineProgressToday: exactly 3 real completions -> justFinishedRoutineOfThree, completedInCurrentRoutine=3, routineNumberToday=1", () => {
  const scheduled = applyScheduleMode([entry("t1", true), entry("t2", true), entry("t3", true)], { mode: "continuous" });
  const progress = resolveArcRoutineProgressToday(scheduled, MONDAY_LOCAL);
  assert.equal(progress.realTasksCompletedToday, 3);
  assert.equal(progress.completedInCurrentRoutine, 3);
  assert.equal(progress.justFinishedRoutineOfThree, true);
  assert.equal(progress.routineNumberToday, 1);
});

test("resolveArcRoutineProgressToday: the 4th completion starts a fresh second routine -- never flagged as just-finished, counter resets to 1", () => {
  const scheduled = applyScheduleMode(
    [entry("t1", true), entry("t2", true), entry("t3", true), entry("t4", true), entry("t5", false)],
    { mode: "continuous" }
  );
  const progress = resolveArcRoutineProgressToday(scheduled, MONDAY_LOCAL);
  assert.equal(progress.realTasksCompletedToday, 4);
  assert.equal(progress.completedInCurrentRoutine, 1);
  assert.equal(progress.justFinishedRoutineOfThree, false);
  assert.equal(progress.routineNumberToday, 2);
});

test("resolveArcRoutineProgressToday: 6 real completions -> second routine also just finished", () => {
  const scheduled = applyScheduleMode(
    [entry("t1", true), entry("t2", true), entry("t3", true), entry("t4", true), entry("t5", true), entry("t6", true)],
    { mode: "continuous" }
  );
  const progress = resolveArcRoutineProgressToday(scheduled, MONDAY_LOCAL);
  assert.equal(progress.realTasksCompletedToday, 6);
  assert.equal(progress.completedInCurrentRoutine, 3);
  assert.equal(progress.justFinishedRoutineOfThree, true);
  assert.equal(progress.routineNumberToday, 2);
});

test("resolveArcRoutineProgressToday: a completed break/ARC calendar entry is never counted as a real task completion", () => {
  const scheduled = applyScheduleMode(
    [entry("t1", true), entry("break1", true, "break"), entry("arc1", true, "arc"), entry("t2", true)],
    { mode: "continuous" }
  );
  const progress = resolveArcRoutineProgressToday(scheduled, MONDAY_LOCAL);
  assert.equal(progress.realTasksCompletedToday, 2, "only t1/t2 are real task completions -- the break/arc entries must never inflate the count");
});

test("resolveArcRoutineProgressToday: gives identical output across two independently-constructed equivalent inputs (simulating an app restart) -- the derived-not-persisted design", () => {
  const buildScheduled = () => applyScheduleMode([entry("t1", true), entry("t2", true), entry("t3", true), entry("t4", false)], { mode: "continuous" });
  const before = resolveArcRoutineProgressToday(buildScheduled(), MONDAY_LOCAL);
  const afterRestart = resolveArcRoutineProgressToday(buildScheduled(), MONDAY_LOCAL);
  assert.deepEqual(before, afterRestart);
});
