import test from "node:test";
import assert from "node:assert/strict";
import {
  createActNowDwellTimerRun,
  finishActNowDwellTimerRunEarly,
  getActNowDwellTimerStatus,
  pauseActNowDwellTimerRun,
  resumeActNowDwellTimerRun,
} from "./actNowDwellTimer.ts";

const START = "2026-11-10T12:00:00.000Z";
const startedMs = new Date(START).getTime();

test("createActNowDwellTimerRun starts running (not paused), not completed, with the given duration and taskId", () => {
  const run = createActNowDwellTimerRun("task-1", 5, START);
  assert.equal(run.taskId, "task-1");
  assert.equal(run.durationMinutes, 5);
  assert.equal(run.pausedAt, null);
  assert.equal(run.accumulatedPauseSeconds, 0);
  assert.equal(run.completedAt, null);
});

test("getActNowDwellTimerStatus computes elapsed/remaining purely from timestamps, never an accumulated tick counter", () => {
  const run = createActNowDwellTimerRun(null, 5, START);
  const status = getActNowDwellTimerStatus(run, startedMs + 120_000);
  assert.equal(status.elapsedSeconds, 120);
  assert.equal(status.remainingSeconds, 180);
  assert.equal(status.complete, false);
  assert.equal(status.paused, false);
});

test("getActNowDwellTimerStatus reports complete once elapsed reaches the full duration", () => {
  const run = createActNowDwellTimerRun(null, 2, START);
  const status = getActNowDwellTimerStatus(run, startedMs + 150_000);
  assert.equal(status.complete, true);
  assert.equal(status.remainingSeconds, 0);
});

test("pauseActNowDwellTimerRun freezes elapsed time regardless of how much real time passes while paused", () => {
  const run = createActNowDwellTimerRun(null, 10, START);
  const paused = pauseActNowDwellTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const statusRightAfterPause = getActNowDwellTimerStatus(paused, startedMs + 60_000);
  const statusMuchLater = getActNowDwellTimerStatus(paused, startedMs + 600_000);
  assert.equal(statusRightAfterPause.elapsedSeconds, 60);
  assert.equal(statusMuchLater.elapsedSeconds, 60, "elapsed time must not advance while paused");
  assert.equal(statusMuchLater.paused, true);
});

test("pauseActNowDwellTimerRun is a no-op when already paused", () => {
  const run = createActNowDwellTimerRun(null, 10, START);
  const firstPause = pauseActNowDwellTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const secondPauseAttempt = pauseActNowDwellTimerRun(firstPause, new Date(startedMs + 120_000).toISOString());
  assert.equal(secondPauseAttempt.pausedAt, firstPause.pausedAt);
});

test("resumeActNowDwellTimerRun folds the real pause duration into accumulatedPauseSeconds", () => {
  const run = createActNowDwellTimerRun(null, 10, START);
  const paused = pauseActNowDwellTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const resumed = resumeActNowDwellTimerRun(paused, new Date(startedMs + 360_000).toISOString());
  assert.equal(resumed.pausedAt, null);
  assert.equal(resumed.accumulatedPauseSeconds, 300);

  const statusAfterResume = getActNowDwellTimerStatus(resumed, startedMs + 360_000 + 60_000);
  assert.equal(statusAfterResume.elapsedSeconds, 120);
  assert.equal(statusAfterResume.paused, false);
});

test("resumeActNowDwellTimerRun is a no-op when not currently paused", () => {
  const run = createActNowDwellTimerRun(null, 10, START);
  const resumedAnyway = resumeActNowDwellTimerRun(run, new Date(startedMs + 60_000).toISOString());
  assert.deepEqual(resumedAnyway, run);
});

test("multiple pause/resume cycles accumulate correctly", () => {
  let run = createActNowDwellTimerRun(null, 10, START);
  run = pauseActNowDwellTimerRun(run, new Date(startedMs + 60_000).toISOString());
  run = resumeActNowDwellTimerRun(run, new Date(startedMs + 120_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 60);
  run = pauseActNowDwellTimerRun(run, new Date(startedMs + 180_000).toISOString());
  run = resumeActNowDwellTimerRun(run, new Date(startedMs + 300_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 180, "60s (first pause) + 120s (second pause) = 180s");
});

test("finishActNowDwellTimerRunEarly sets completedAt and is idempotent", () => {
  const run = createActNowDwellTimerRun(null, 10, START);
  const finished = finishActNowDwellTimerRunEarly(run, new Date(startedMs + 30_000).toISOString());
  assert.equal(finished.completedAt, new Date(startedMs + 30_000).toISOString());
  const finishedAgain = finishActNowDwellTimerRunEarly(finished, new Date(startedMs + 90_000).toISOString());
  assert.equal(finishedAgain.completedAt, finished.completedAt, "the second call must never move the completion time");
});
