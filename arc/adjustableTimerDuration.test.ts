import test from "node:test";
import assert from "node:assert/strict";

import {
  ADJUSTABLE_TIMER_DEFAULT_MINUTES,
  ADJUSTABLE_TIMER_MAX_MINUTES,
  ADJUSTABLE_TIMER_MIN_MINUTES,
  decrementAdjustableTimerMinutes,
  incrementAdjustableTimerMinutes,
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
