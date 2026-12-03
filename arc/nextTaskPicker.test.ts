import test from "node:test";
import assert from "node:assert/strict";

import { createEmptyTask } from "./tasks.ts";
import type { DailyPlanEntry } from "./dailyPlan.ts";
import { applyScheduleMode, resolveCurrentTaskState } from "./dailyPlan.ts";
import { resolveNextTaskPickerCandidates } from "./nextTaskPicker.ts";

const NOW_DATE_LOCAL = "2026-01-05";

function fixedEntry(taskId: string, scheduledTime: string, durationMinutes: number | null, cumulativeWorkedMinutes = 0): DailyPlanEntry {
  return {
    task: { ...createEmptyTask(taskId, taskId, "להתחיל", "2026-01-01T00:00:00.000Z"), cumulativeWorkedMinutes },
    occurrenceDateLocal: NOW_DATE_LOCAL,
    origin: "weekly",
    scheduledTime,
    expectedDurationMinutes: durationMinutes,
    timeIsManual: true,
    isModifiedForToday: false,
    isCompletedToday: false,
  };
}

test("resolveNextTaskPickerCandidates includes the current task and every overdue one, each with isOverdue set correctly", () => {
  const overdue = fixedEntry("overdue-1", "05:00", 30);
  const current = fixedEntry("current-1", "06:00", 60);
  const scheduled = applyScheduleMode([overdue, current], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:30:00"), null);
  assert.ok(state.current && state.overdue.length === 1, "sanity check on the fixture before testing the picker itself");

  const candidates = resolveNextTaskPickerCandidates(state);
  assert.equal(candidates.length, 2);
  assert.ok(candidates.some((c) => c.entry.task.id === "current-1" && !c.isOverdue));
  assert.ok(candidates.some((c) => c.entry.task.id === "overdue-1" && c.isOverdue));
});

test("resolveNextTaskPickerCandidates excludes a task worked on for >= 5 cumulative minutes, boundary-tested exactly", () => {
  const underThreshold = fixedEntry("under", "06:00", 60, 4);
  const atThreshold = fixedEntry("at", "05:00", 30, 5);
  const scheduled = applyScheduleMode([underThreshold, atThreshold], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:30:00"), null);

  const candidates = resolveNextTaskPickerCandidates(state);
  assert.ok(candidates.some((c) => c.entry.task.id === "under"), "4 worked minutes is still under the 5-minute threshold -- included");
  assert.ok(!candidates.some((c) => c.entry.task.id === "at"), "exactly 5 worked minutes already meets/exceeds the threshold -- excluded");
});

test("resolveNextTaskPickerCandidates computes remainingMinutes as expectedDurationMinutes minus cumulativeWorkedMinutes, floored at 0", () => {
  // cumulativeWorkedMinutes must itself stay under the 5-minute exclusion
  // threshold, or this candidate would be filtered out entirely before
  // remainingMinutes is ever computed.
  const entry = fixedEntry("t1", "06:00", 30, 4);
  const scheduled = applyScheduleMode([entry], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:10:00"), null);

  const candidates = resolveNextTaskPickerCandidates(state);
  assert.equal(candidates[0].remainingMinutes, 26);
});

test("resolveNextTaskPickerCandidates floors remainingMinutes at 0 rather than going negative when worked minutes exceed the expected duration", () => {
  const entry = fixedEntry("t1", "06:00", 3, 4);
  const scheduled = applyScheduleMode([entry], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:02:00"), null);

  const candidates = resolveNextTaskPickerCandidates(state);
  assert.equal(candidates[0].remainingMinutes, 0);
});

test("resolveNextTaskPickerCandidates reports remainingMinutes as null when the entry has no expectedDurationMinutes at all", () => {
  const entry = fixedEntry("t1", "06:00", null);
  const scheduled = applyScheduleMode([entry], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:00:00"), null);

  const candidates = resolveNextTaskPickerCandidates(state);
  assert.equal(candidates[0].remainingMinutes, null);
});

test("resolveNextTaskPickerCandidates returns an empty list when there is nothing current or overdue", () => {
  const futureOnly = fixedEntry("future", "08:00", 30);
  const scheduled = applyScheduleMode([futureOnly], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:00:00"), null);
  assert.equal(state.current, null);
  assert.deepEqual(state.overdue, []);

  assert.deepEqual(resolveNextTaskPickerCandidates(state), []);
});

test("resolveNextTaskPickerCandidates never mutates the input state's own current/overdue arrays", () => {
  const overdue = fixedEntry("overdue-1", "05:00", 30);
  const current = fixedEntry("current-1", "06:00", 60);
  const scheduled = applyScheduleMode([overdue, current], { mode: "continuous" });
  const state = resolveCurrentTaskState(scheduled, new Date("2026-01-05T06:30:00"), null);
  const snapshotOverdueLength = state.overdue.length;
  const snapshotCurrentId = state.current?.task.id;

  resolveNextTaskPickerCandidates(state);

  assert.equal(state.overdue.length, snapshotOverdueLength, "the real schedule state is never filtered/mutated in place");
  assert.equal(state.current?.task.id, snapshotCurrentId);
});
