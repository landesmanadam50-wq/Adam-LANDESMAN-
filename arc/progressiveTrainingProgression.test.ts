import test from "node:test";
import assert from "node:assert/strict";

import {
  clampTrainingDurationSeconds,
  clampTrainingStepSeconds,
  computeNextDurationTarget,
  MAX_TRAINING_DURATION_SECONDS,
  MIN_TRAINING_DURATION_SECONDS,
  normalizeTrainingProgression,
  shortenDurationTarget,
} from "./progressiveTrainingProgression.ts";

test("computeNextDurationTarget: 'increase' mode grows the target by exactly one step after a round completed without a shortcut", () => {
  assert.equal(computeNextDurationTarget(20, { mode: "increase", stepSeconds: 5 }, true), 25);
});

test("computeNextDurationTarget: never changes on 'hold' mode, regardless of completion", () => {
  assert.equal(computeNextDurationTarget(20, { mode: "hold", stepSeconds: 5 }, true), 20);
  assert.equal(computeNextDurationTarget(20, { mode: "hold", stepSeconds: 5 }, false), 20);
});

test("computeNextDurationTarget: never grows the target for a round that was shortened/ended early, even in 'increase' mode -- a difficult day never silently raises the bar", () => {
  assert.equal(computeNextDurationTarget(20, { mode: "increase", stepSeconds: 5 }, false), 20);
});

test("computeNextDurationTarget clamps at the maximum", () => {
  assert.equal(computeNextDurationTarget(MAX_TRAINING_DURATION_SECONDS - 2, { mode: "increase", stepSeconds: 10 }, true), MAX_TRAINING_DURATION_SECONDS);
});

test("shortenDurationTarget: the only way a target moves backwards, always by at least 1 second, clamped at the minimum", () => {
  assert.equal(shortenDurationTarget(20, 5), 15);
  assert.equal(shortenDurationTarget(MIN_TRAINING_DURATION_SECONDS + 1, 100), MIN_TRAINING_DURATION_SECONDS);
  assert.equal(shortenDurationTarget(20, 0.2), 19, "even a sub-1-second request still moves by at least 1 second");
});

test("clampTrainingDurationSeconds / clampTrainingStepSeconds: round, clamp to bounds, and fall back to the minimum for non-finite input", () => {
  assert.equal(clampTrainingDurationSeconds(10.6), 11);
  assert.equal(clampTrainingDurationSeconds(-50), MIN_TRAINING_DURATION_SECONDS);
  assert.equal(clampTrainingDurationSeconds(999999), MAX_TRAINING_DURATION_SECONDS);
  assert.equal(clampTrainingDurationSeconds(NaN), MIN_TRAINING_DURATION_SECONDS);
  assert.equal(clampTrainingStepSeconds(0), 1);
});

test("normalizeTrainingProgression: defensive defaults -- 'increase' unless explicitly 'hold', step falls back to the given default when missing/invalid", () => {
  assert.deepEqual(normalizeTrainingProgression(undefined, 10), { mode: "increase", stepSeconds: 10 });
  assert.deepEqual(normalizeTrainingProgression({ mode: "hold", stepSeconds: 20 }, 10), { mode: "hold", stepSeconds: 20 });
  assert.deepEqual(normalizeTrainingProgression({ mode: "bogus", stepSeconds: "nope" }, 15), { mode: "increase", stepSeconds: 15 });
});
