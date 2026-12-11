import test from "node:test";
import assert from "node:assert/strict";
import {
  createNeedAnsweringActionTimerRun,
  finishNeedAnsweringActionTimerRunEarly,
  formatNeedAnsweringActionRemaining,
  getNeedAnsweringActionTimerStatus,
  type NeedAnsweringActionTimerRun,
} from "./needAnsweringActionTimer.ts";

const START = "2026-11-10T08:00:00.000Z";
const startedMs = new Date(START).getTime();

test("createNeedAnsweringActionTimerRun starts not completed, with the given duration, needAnsweringActionId, and actionText", () => {
  const run = createNeedAnsweringActionTimerRun("need-answering-action-1", 95, START, "ללכת להליכה קצרה");
  assert.equal(run.needAnsweringActionId, "need-answering-action-1");
  assert.equal(run.durationSeconds, 95);
  assert.equal(run.actionText, "ללכת להליכה קצרה");
  assert.equal(run.completedAt, null);
});

test("getNeedAnsweringActionTimerStatus computes elapsed/remaining purely from real timestamps, never an interval counter", () => {
  const run = createNeedAnsweringActionTimerRun(null, 120, START, "");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 30_000);
  assert.equal(status.elapsedSeconds, 30);
  assert.equal(status.remainingSeconds, 90);
  assert.equal(status.complete, false);
});

test("the run is complete once elapsed time reaches the full duration", () => {
  const run = createNeedAnsweringActionTimerRun(null, 120, START, "");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 120_000);
  assert.equal(status.remainingSeconds, 0);
  assert.equal(status.complete, true);
});

test("finishNeedAnsweringActionTimerRunEarly marks completedAt and is idempotent", () => {
  const run = createNeedAnsweringActionTimerRun(null, 300, START, "");
  const finished = finishNeedAnsweringActionTimerRunEarly(run, "2026-11-10T08:01:00.000Z");
  assert.equal(finished.completedAt, "2026-11-10T08:01:00.000Z");
  const finishedAgain = finishNeedAnsweringActionTimerRunEarly(finished, "2026-11-10T08:02:00.000Z");
  assert.equal(finishedAgain.completedAt, "2026-11-10T08:01:00.000Z", "already-finished completedAt must never be overwritten");
});

test("a finished run reports complete even before its duration would naturally elapse", () => {
  const run = finishNeedAnsweringActionTimerRunEarly(createNeedAnsweringActionTimerRun(null, 600, START, ""), "2026-11-10T08:00:10.000Z");
  const status = getNeedAnsweringActionTimerStatus(run, startedMs + 10_000);
  assert.equal(status.complete, true);
});

test("ARC Urge replacement-action task: a minutes+seconds duration (1:30) completes at exactly 90 seconds", () => {
  const run = createNeedAnsweringActionTimerRun(null, 90, START, "");
  assert.equal(getNeedAnsweringActionTimerStatus(run, startedMs + 89_000).complete, false);
  assert.equal(getNeedAnsweringActionTimerStatus(run, startedMs + 90_000).complete, true);
});

test("ARC Urge replacement-action task: a run persisted before seconds existed (durationMinutes) still times correctly", () => {
  const legacy = { needAnsweringActionId: null, startedAt: START, durationMinutes: 2, actionText: "", completedAt: null } as unknown as NeedAnsweringActionTimerRun;
  assert.equal(getNeedAnsweringActionTimerStatus(legacy, startedMs + 30_000).remainingSeconds, 90);
});

test("formatNeedAnsweringActionRemaining shows M:SS, rounding up so it never reads 0:00 while time is left", () => {
  assert.equal(formatNeedAnsweringActionRemaining(90), "1:30");
  assert.equal(formatNeedAnsweringActionRemaining(5.2), "0:06");
  assert.equal(formatNeedAnsweringActionRemaining(0), "0:00");
  assert.equal(formatNeedAnsweringActionRemaining(-3), "0:00");
});
