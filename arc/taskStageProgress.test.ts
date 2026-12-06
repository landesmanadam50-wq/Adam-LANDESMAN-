import test from "node:test";
import assert from "node:assert/strict";

import {
  advanceStageProgress,
  createTaskStageProgress,
  isStageCompleted,
  markStageCompleted,
  normalizeTaskStageProgress,
  resolveCompletedDurationMinutes,
  resolveEffectiveActionStages,
  type TaskStageProgress,
} from "./taskStageProgress.ts";
import { createTaskActionStage } from "./taskStage.ts";

test("createTaskStageProgress starts with no completed stages and the given active stage", () => {
  const progress = createTaskStageProgress("task-1", "s-trigger");
  assert.equal(progress.taskId, "task-1");
  assert.equal(progress.activeStageId, "s-trigger");
  assert.deepEqual(progress.completedStageIds, []);
});

// --- Idempotent ✓ completion (requirement 4: "repeated taps cannot complete multiple stages accidentally") ---

test("markStageCompleted adds the stage id once; tapping again (already completed) is a complete no-op, never appending a duplicate", () => {
  let progress = createTaskStageProgress("task-1", "s-trigger");
  progress = markStageCompleted(progress, "s-trigger");
  assert.deepEqual(progress.completedStageIds, ["s-trigger"]);
  const again = markStageCompleted(progress, "s-trigger");
  assert.deepEqual(again.completedStageIds, ["s-trigger"], "still exactly one entry after a second tap");
  assert.equal(again, progress, "a no-op returns the SAME object -- never even a new array/object for an already-completed stage");
});

test("isStageCompleted reflects exactly what markStageCompleted has recorded, for any stage id", () => {
  const progress = markStageCompleted(createTaskStageProgress("task-1", "s-trigger"), "s-trigger");
  assert.equal(isStageCompleted(progress, "s-trigger"), true);
  assert.equal(isStageCompleted(progress, "s-main"), false);
});

// --- Advancing to the next stage never touches completedStageIds ---

test("advanceStageProgress only changes activeStageId -- completedStageIds (the trace of what's actually done) is untouched by simply moving forward", () => {
  let progress = createTaskStageProgress("task-1", "s-trigger");
  progress = markStageCompleted(progress, "s-trigger");
  progress = advanceStageProgress(progress, "s-small");
  assert.equal(progress.activeStageId, "s-small");
  assert.deepEqual(progress.completedStageIds, ["s-trigger"]);
});

// --- Overall task progress (requirement: "preserve overall task progress") ---

test("resolveCompletedDurationMinutes sums only the COMPLETED stages' own durations -- the active (not-yet-confirmed) stage never counts toward it, even if its timer has been running", () => {
  const stages = [
    { id: "s-trigger", durationMinutes: 2 },
    { id: "s-small", durationMinutes: 3 },
    { id: "s-main", durationMinutes: 25 },
  ];
  let progress = createTaskStageProgress("task-1", "s-small");
  progress = markStageCompleted(progress, "s-trigger");
  assert.equal(resolveCompletedDurationMinutes(stages, progress), 2);
  progress = markStageCompleted(progress, "s-small");
  assert.equal(resolveCompletedDurationMinutes(stages, progress), 5);
});

// --- Backward compatibility ---

test("normalizeTaskStageProgress backfills a missing completedStageIds array without crashing", () => {
  const legacy = { taskId: "task-1", activeStageId: "s-trigger" } as unknown as TaskStageProgress;
  assert.deepEqual(normalizeTaskStageProgress(legacy).completedStageIds, []);
});

test("normalizeTaskStageProgress backfills a missing overrideStages to null (a record saved before ARC Enjoy existed)", () => {
  const legacy = { taskId: "task-1", activeStageId: "s-trigger", completedStageIds: [] } as unknown as TaskStageProgress;
  assert.equal(normalizeTaskStageProgress(legacy).overrideStages, null);
});

test("createTaskStageProgress starts with overrideStages: null", () => {
  assert.equal(createTaskStageProgress("task-1", "s-trigger").overrideStages, null);
});

test("ARCPlay Stage 7: createTaskStageProgress starts with overrideSource: null, and normalizeTaskStageProgress backfills a record saved before this field existed", () => {
  assert.equal(createTaskStageProgress("task-1", "s-trigger").overrideSource, null);
  const legacy = { taskId: "task-1", activeStageId: "s-trigger", completedStageIds: [] } as unknown as TaskStageProgress;
  assert.equal(normalizeTaskStageProgress(legacy).overrideSource, null);
});

// --- ARC Enjoy: resolveEffectiveActionStages ---

test("resolveEffectiveActionStages returns the stageProgress's own overrideStages when present, never the task's own actionStages", () => {
  const taskStages = [createTaskActionStage("s-main", "main", "המשימה המקורית", 25)];
  const overrideStages = [createTaskActionStage("enjoy_action", "small", "הפעולה המהנה", 5), createTaskActionStage("rest_of_task", "main", "שאר המשימה", 20)];
  const progress = { ...createTaskStageProgress("task-1", "enjoy_action"), overrideStages };
  assert.deepEqual(resolveEffectiveActionStages(progress, taskStages), overrideStages);
});

test("resolveEffectiveActionStages falls back to the task's own actionStages when overrideStages is absent/null", () => {
  const taskStages = [createTaskActionStage("s-main", "main", "המשימה המקורית", 25)];
  const progress = createTaskStageProgress("task-1", "s-main");
  assert.deepEqual(resolveEffectiveActionStages(progress, taskStages), taskStages);
  assert.equal(resolveEffectiveActionStages(null, taskStages), taskStages);
});

test("resolveEffectiveActionStages returns null when both the stageProgress's override and the task's own actionStages are absent (a legacy, unstaged task)", () => {
  assert.equal(resolveEffectiveActionStages(null, null), null);
  assert.equal(resolveEffectiveActionStages(createTaskStageProgress("task-1", "s-main"), null), null);
});
