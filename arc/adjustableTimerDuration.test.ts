import test from "node:test";
import assert from "node:assert/strict";

import {
  ADJUSTABLE_TIMER_DEFAULT_MINUTES,
  ADJUSTABLE_TIMER_MAX_MINUTES,
  ADJUSTABLE_TIMER_MIN_MINUTES,
  ADJUSTABLE_TIMER_MAX_TOTAL_SECONDS,
  ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS,
  ADJUSTABLE_TIMER_SECONDS_STEP,
  decrementAdjustableTimerMinutes,
  decrementTimerTotalMinutes,
  decrementTimerTotalSeconds,
  incrementAdjustableTimerMinutes,
  incrementTimerTotalMinutes,
  incrementTimerTotalSeconds,
  splitTimerSeconds,
} from "./adjustableTimerDuration.ts";

test("the default duration is 1 minute", () => {
  assert.equal(ADJUSTABLE_TIMER_DEFAULT_MINUTES, 1);
});

test("incrementAdjustableTimerMinutes adds one minute", () => {
  assert.equal(incrementAdjustableTimerMinutes(1), 2);
  assert.equal(incrementAdjustableTimerMinutes(10), 11);
});

test("incrementAdjustableTimerMinutes clamps at the max, never overflows", () => {
  assert.equal(incrementAdjustableTimerMinutes(ADJUSTABLE_TIMER_MAX_MINUTES), ADJUSTABLE_TIMER_MAX_MINUTES);
  assert.equal(incrementAdjustableTimerMinutes(ADJUSTABLE_TIMER_MAX_MINUTES - 1), ADJUSTABLE_TIMER_MAX_MINUTES);
});

test("decrementAdjustableTimerMinutes subtracts one minute", () => {
  assert.equal(decrementAdjustableTimerMinutes(10), 9);
  assert.equal(decrementAdjustableTimerMinutes(2), 1);
});

test("decrementAdjustableTimerMinutes clamps at the min, never goes to zero or negative", () => {
  assert.equal(decrementAdjustableTimerMinutes(ADJUSTABLE_TIMER_MIN_MINUTES), ADJUSTABLE_TIMER_MIN_MINUTES);
  assert.equal(decrementAdjustableTimerMinutes(1), 1);
});

// --- ARC Urge replacement-action task: minutes + seconds ---

test("splitTimerSeconds splits a total into minutes and seconds", () => {
  assert.deepEqual(splitTimerSeconds(95), { minutes: 1, seconds: 35 });
  assert.deepEqual(splitTimerSeconds(60), { minutes: 1, seconds: 0 });
});

test("the minutes stepper changes only the minutes part, never going below the minimum total or above the maximum", () => {
  assert.equal(incrementTimerTotalMinutes(35), 95);
  assert.equal(decrementTimerTotalMinutes(95), 35);
  assert.equal(decrementTimerTotalMinutes(35), 35, "0:35 - 1 minute would be negative -- stays put");
  assert.equal(incrementTimerTotalMinutes(ADJUSTABLE_TIMER_MAX_TOTAL_SECONDS), ADJUSTABLE_TIMER_MAX_TOTAL_SECONDS);
});

test("the seconds stepper moves in ADJUSTABLE_TIMER_SECONDS_STEP steps within the current minute, wrapping 55<->0 without touching the minutes", () => {
  assert.equal(ADJUSTABLE_TIMER_SECONDS_STEP, 5);
  assert.equal(incrementTimerTotalSeconds(60), 65);
  assert.equal(incrementTimerTotalSeconds(115), 60, "1:55 + 5s wraps to 1:00");
  assert.equal(decrementTimerTotalSeconds(60), 115, "1:00 - 5s wraps to 1:55");
  assert.equal(decrementTimerTotalSeconds(65), 60);
});

test("the total never drops below ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS -- 0:05 - 5s and 0:55 + 5s both clamp instead of reaching 0:00", () => {
  assert.equal(decrementTimerTotalSeconds(5), ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS, "0:05 - 5s would be 0:00 -- stays at the minimum");
  assert.equal(decrementTimerTotalSeconds(0 * 60 + 10), 5);
  assert.equal(incrementTimerTotalSeconds(55), ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS, "0:55 + 5s would wrap to 0:00 -- clamps to the minimum");
});
