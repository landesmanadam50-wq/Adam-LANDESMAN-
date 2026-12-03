import test from "node:test";
import assert from "node:assert/strict";
import { createActNowSmallActionTimerRun, finishActNowSmallActionTimerRunEarly, getActNowSmallActionTimerStatus } from "./actNowSmallActionTimer.ts";

const START = "2026-11-10T08:00:00.000Z";
const startedMs = new Date(START).getTime();

test("createActNowSmallActionTimerRun starts not completed, with the given duration, taskId, and firstActionText", () => {
  const run = createActNowSmallActionTimerRun("task-1", 2, START, "לקום ולפתוח את הספר");
  assert.equal(run.taskId, "task-1");
  assert.equal(run.durationMinutes, 2);
  assert.equal(run.firstActionText, "לקום ולפתוח את הספר");
  assert.equal(run.completedAt, null);
});

test("getActNowSmallActionTimerStatus computes elapsed/remaining purely from real timestamps, never an interval counter", () => {
  const run = createActNowSmallActionTimerRun(null, 2, START, "");
  const status = getActNowSmallActionTimerStatus(run, startedMs + 30_000);
  assert.equal(status.elapsedSeconds, 30);
  assert.equal(status.remainingSeconds, 90);
  assert.equal(status.complete, false);
});

test("the run is complete once elapsed time reaches the full duration", () => {
  const run = createActNowSmallActionTimerRun(null, 2, START, "");
  const status = getActNowSmallActionTimerStatus(run, startedMs + 120_000);
  assert.equal(status.remainingSeconds, 0);
  assert.equal(status.complete, true);
});

test("finishActNowSmallActionTimerRunEarly marks completedAt and is idempotent", () => {
  const run = createActNowSmallActionTimerRun(null, 5, START, "");
  const finished = finishActNowSmallActionTimerRunEarly(run, "2026-11-10T08:01:00.000Z");
  assert.equal(finished.completedAt, "2026-11-10T08:01:00.000Z");
  const finishedAgain = finishActNowSmallActionTimerRunEarly(finished, "2026-11-10T08:02:00.000Z");
  assert.equal(finishedAgain.completedAt, "2026-11-10T08:01:00.000Z", "already-finished completedAt must never be overwritten");
});

test("a finished run reports complete even before its duration would naturally elapse", () => {
  const run = finishActNowSmallActionTimerRunEarly(createActNowSmallActionTimerRun(null, 10, START, ""), "2026-11-10T08:00:10.000Z");
  const status = getActNowSmallActionTimerStatus(run, startedMs + 10_000);
  assert.equal(status.complete, true);
});
