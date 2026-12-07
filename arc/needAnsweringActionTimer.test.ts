import test from "node:test";
import assert from "node:assert/strict";
import { createNeedAnsweringActionTimerRun, finishNeedAnsweringActionTimerRunEarly, getNeedAnsweringActionTimerStatus } from "./needAnsweringActionTimer.ts";

const START = "2026-11-10T08:00:00.000Z";
const startedMs = new Date(START).getTime();

test("createNeedAnsweringActionTimerRun starts not completed, with the given duration, needAnsweringActionId, and actionText", () => {
  const run = createNeedAnsweringActionTimerRun("need-answering-action-1", 10, START, "ללכת להליכה קצרה");
  assert.equal(run.needAnsweringActionId, "need-answering-action-1");
  assert.equal(run.durationMinutes, 10);
  assert.equal(run.actionText, "ללכת להליכה קצרה");
  assert.equal(run.completedAt, null);
});

test("getNeedAnsweringActionTimerStatus computes elapsed/remaining purely from real timestamps, never an interval counter", () => {
  const run = createNeedAnsweringActionTimerRun(null, 2, START, "");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 30_000);
  assert.equal(status.elapsedSeconds, 30);
  assert.equal(status.remainingSeconds, 90);
  assert.equal(status.complete, false);
});

test("the run is complete once elapsed time reaches the full duration", () => {
  const run = createNeedAnsweringActionTimerRun(null, 2, START, "");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 120_000);
  assert.equal(status.remainingSeconds, 0);
  assert.equal(status.complete, true);
});

test("finishNeedAnsweringActionTimerRunEarly marks completedAt and is idempotent", () => {
  const run = createNeedAnsweringActionTimerRun(null, 5, START, "");
  const finished = finishNeedAnsweringActionTimerRunEarly(run, "2026-11-10T08:01:00.000Z");
  assert.equal(finished.completedAt, "2026-11-10T08:01:00.000Z");
  const finishedAgain = finishNeedAnsweringActionTimerRunEarly(finished, "2026-11-10T08:02:00.000Z");
  assert.equal(finishedAgain.completedAt, "2026-11-10T08:01:00.000Z", "already-finished completedAt must never be overwritten");
});

test("a finished run reports complete even before its duration would naturally elapse", () => {
  const run = finishNeedAnsweringActionTimerRunEarly(createNeedAnsweringActionTimerRun(null, 10, START, ""), "2026-11-10T08:00:10.000Z");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 10_000);
  assert.equal(status.complete, true);
});
