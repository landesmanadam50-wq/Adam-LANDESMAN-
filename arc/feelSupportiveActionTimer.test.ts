import test from "node:test";
import assert from "node:assert/strict";
import { createArcFeelSession } from "./arcFeel.ts";
import {
  createFeelSupportiveActionTimerRun,
  finishFeelSupportiveActionTimerRunEarly,
  getFeelSupportiveActionTimerStatus,
  pauseFeelSupportiveActionTimerRun,
  resumeFeelSupportiveActionTimerRun,
} from "./feelSupportiveActionTimer.ts";

const START = "2026-11-10T12:00:00.000Z";
const startedMs = new Date(START).getTime();
const completedSession = createArcFeelSession(START);

test("createFeelSupportiveActionTimerRun starts running (not paused), not completed, with the given feelingKey/actionId/actionText/duration/completedSession", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה בחוץ", 20, START, completedSession);
  assert.equal(run.feelingKey, "עצב");
  assert.equal(run.actionId, "a1");
  assert.equal(run.actionText, "הליכה בחוץ");
  assert.equal(run.durationMinutes, 20);
  assert.equal(run.pausedAt, null);
  assert.equal(run.accumulatedPauseSeconds, 0);
  assert.equal(run.completedAt, null);
  assert.equal(run.completedSession, completedSession, "carried verbatim -- this run is never re-created for the same practice, so finishArcFeelFlow reads exactly the session the practice actually produced");
});

test("createFeelSupportiveActionTimerRun accepts a null actionId for a one-off action never saved as a reusable entry", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", null, "פעולה חד פעמית", 5, START, completedSession);
  assert.equal(run.actionId, null);
});

test("getFeelSupportiveActionTimerStatus computes elapsed/remaining purely from timestamps, never an accumulated tick counter", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 5, START, completedSession);
  const status = getFeelSupportiveActionTimerStatus(run, startedMs + 120_000);
  assert.equal(status.elapsedSeconds, 120);
  assert.equal(status.remainingSeconds, 180);
  assert.equal(status.complete, false);
  assert.equal(status.paused, false);
});

test("getFeelSupportiveActionTimerStatus reports complete once elapsed reaches the full duration", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 2, START, completedSession);
  const status = getFeelSupportiveActionTimerStatus(run, startedMs + 150_000);
  assert.equal(status.complete, true);
  assert.equal(status.remainingSeconds, 0);
});

test("pauseFeelSupportiveActionTimerRun freezes elapsed time regardless of how much real time passes while paused", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  const paused = pauseFeelSupportiveActionTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const statusRightAfterPause = getFeelSupportiveActionTimerStatus(paused, startedMs + 60_000);
  const statusMuchLater = getFeelSupportiveActionTimerStatus(paused, startedMs + 600_000);
  assert.equal(statusRightAfterPause.elapsedSeconds, 60);
  assert.equal(statusMuchLater.elapsedSeconds, 60, "elapsed time must not advance while paused");
  assert.equal(statusMuchLater.paused, true);
});

test("pauseFeelSupportiveActionTimerRun is a no-op when already paused", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  const firstPause = pauseFeelSupportiveActionTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const secondPauseAttempt = pauseFeelSupportiveActionTimerRun(firstPause, new Date(startedMs + 120_000).toISOString());
  assert.equal(secondPauseAttempt.pausedAt, firstPause.pausedAt);
});

test("resumeFeelSupportiveActionTimerRun folds the real pause duration into accumulatedPauseSeconds", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  const paused = pauseFeelSupportiveActionTimerRun(run, new Date(startedMs + 60_000).toISOString());
  const resumed = resumeFeelSupportiveActionTimerRun(paused, new Date(startedMs + 360_000).toISOString());
  assert.equal(resumed.pausedAt, null);
  assert.equal(resumed.accumulatedPauseSeconds, 300);

  const statusAfterResume = getFeelSupportiveActionTimerStatus(resumed, startedMs + 360_000 + 60_000);
  assert.equal(statusAfterResume.elapsedSeconds, 120);
  assert.equal(statusAfterResume.paused, false);
});

test("resumeFeelSupportiveActionTimerRun is a no-op when not currently paused", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  const resumedAnyway = resumeFeelSupportiveActionTimerRun(run, new Date(startedMs + 60_000).toISOString());
  assert.deepEqual(resumedAnyway, run);
});

test("multiple pause/resume cycles accumulate correctly", () => {
  let run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  run = pauseFeelSupportiveActionTimerRun(run, new Date(startedMs + 60_000).toISOString());
  run = resumeFeelSupportiveActionTimerRun(run, new Date(startedMs + 120_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 60);
  run = pauseFeelSupportiveActionTimerRun(run, new Date(startedMs + 180_000).toISOString());
  run = resumeFeelSupportiveActionTimerRun(run, new Date(startedMs + 300_000).toISOString());
  assert.equal(run.accumulatedPauseSeconds, 180, "60s (first pause) + 120s (second pause) = 180s");
});

test("finishFeelSupportiveActionTimerRunEarly sets completedAt and is idempotent", () => {
  const run = createFeelSupportiveActionTimerRun("עצב", "a1", "הליכה", 10, START, completedSession);
  const finished = finishFeelSupportiveActionTimerRunEarly(run, new Date(startedMs + 30_000).toISOString());
  assert.equal(finished.completedAt, new Date(startedMs + 30_000).toISOString());
  const finishedAgain = finishFeelSupportiveActionTimerRunEarly(finished, new Date(startedMs + 90_000).toISOString());
  assert.equal(finishedAgain.completedAt, finished.completedAt, "the second call must never move the completion time");
});
