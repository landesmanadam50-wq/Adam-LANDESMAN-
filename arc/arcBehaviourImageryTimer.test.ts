import test from "node:test";
import assert from "node:assert/strict";
import {
  createArcBehaviourImageryTimerRun,
  finishArcBehaviourImageryTimerRunEarly,
  getArcBehaviourImageryTimerStatus,
  pauseArcBehaviourImageryTimerRun,
  resumeArcBehaviourImageryTimerRun,
} from "./arcBehaviourImageryTimer.ts";

const START = "2026-11-10T12:00:00.000Z";
const startedMs = new Date(START).getTime();

test("createArcBehaviourImageryTimerRun starts running (not paused), not completed, with the given duration and taskId", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 5, START);
  assert.equal(run.taskId, "task-1");
  assert.equal(run.durationMinutes, 5);
  assert.equal(run.pausedAt, null);
  assert.equal(run.accumulatedPauseSeconds, 0);
  assert.equal(run.completedAt, null);
});

test("getArcBehaviourImageryTimerStatus computes elapsed/remaining purely from timestamps, never an accumulated tick counter", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 5, START);
  const status = getArcBehaviourImageryTimerStatus(run, startedMs + 120_000);
  assert.equal(status.elapsedSeconds, 120);
  assert.equal(status.remainingSeconds, 180);
  assert.equal(status.complete, false);
  assert.equal(status.paused, false);
});

test("getArcBehaviourImageryTimerStatus reports complete once elapsed reaches the full duration", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 2, START);
  const status = getArcBehaviourImageryTimerStatus(run, startedMs + 150_000);
  assert.equal(status.complete, true);
  assert.equal(status.remainingSeconds, 0);
});

test("pauseArcBehaviourImageryTimerRun freezes elapsed time regardless of how much real time passes while paused", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  const paused = pauseArcBehaviourImageryTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const statusRightAfterPause = getArcBehaviourImageryTimerStatus(paused, startedMs + 60_000);
  const statusMuchLater = getArcBehaviourImageryTimerStatus(paused, startedMs + 600_000);
  assert.equal(statusRightAfterPause.elapsedSeconds, 60);
  assert.equal(statusMuchLater.elapsedSeconds, 60, "elapsed time must not advance while paused");
  assert.equal(statusMuchLater.paused, true);
});

test("pauseArcBehaviourImageryTimerRun is a no-op when already paused", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  const firstPause = pauseArcBehaviourImageryTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const secondPauseAttempt = pauseArcBehaviourImageryTimerRun(firstPause, new Date(startedMs + 120_000).toISOString());
  assert.equal(secondPauseAttempt.pausedAt, firstPause.pausedAt);
});

test("resumeArcBehaviourImageryTimerRun folds the real pause duration into accumulatedPauseSeconds", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  const paused = pauseArcBehaviourImageryTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const resumed = resumeArcBehaviourImageryTimerRun(paused, new Date(startedMs + 360_000).toISOString());
  assert.equal(resumed.pausedAt, null);
  assert.equal(resumed.accumulatedPauseSeconds, 300);

  const statusAfterResume = getArcBehaviourImageryTimerStatus(resumed, startedMs + 360_000 + 60_000);
  assert.equal(statusAfterResume.elapsedSeconds, 120);
  assert.equal(statusAfterResume.paused, false);
});

test("resumeArcBehaviourImageryTimerRun is a no-op when not currently paused", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  const resumedAnyway = resumeArcBehaviourImageryTimerRun(run, new Date(startedMs + 60_000).toISOString());
  assert.deepEqual(resumedAnyway, run);
});

test("multiple pause/resume cycles accumulate correctly", () => {
  let run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  run = pauseArcBehaviourImageryTimerRun(run, new Date(startedMs + 60_000).toISOString());
  run = resumeArcBehaviourImageryTimerRun(run, new Date(startedMs + 120_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 60);
  run = pauseArcBehaviourImageryTimerRun(run, new Date(startedMs + 180_000).toISOString());
  run = resumeArcBehaviourImageryTimerRun(run, new Date(startedMs + 300_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 180, "60s (first pause) + 120s (second pause) = 180s");
});

test("finishArcBehaviourImageryTimerRunEarly sets completedAt and is idempotent", () => {
  const run = createArcBehaviourImageryTimerRun("task-1", 10, START);
  const finished = finishArcBehaviourImageryTimerRunEarly(run, new Date(startedMs + 30_000).toISOString());
  assert.equal(finished.completedAt, new Date(startedMs + 30_000).toISOString());
  const finishedAgain = finishArcBehaviourImageryTimerRunEarly(finished, new Date(startedMs + 90_000).toISOString());
  assert.equal(finishedAgain.completedAt, finished.completedAt, "the second call must never move the completion time");
});
