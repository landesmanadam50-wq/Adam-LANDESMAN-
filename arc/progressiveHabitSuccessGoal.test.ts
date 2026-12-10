import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX,
  PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN,
  decrementProgressiveHabitSuccessGoal,
  incrementProgressiveHabitSuccessGoal,
} from "./progressiveHabitSuccessGoal.ts";

test("incrementProgressiveHabitSuccessGoal increments by 1 and clamps at the max", () => {
  assert.equal(incrementProgressiveHabitSuccessGoal(5), 6);
  assert.equal(incrementProgressiveHabitSuccessGoal(PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX), PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX);
  assert.equal(incrementProgressiveHabitSuccessGoal(PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX - 1), PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX);
});

test("decrementProgressiveHabitSuccessGoal decrements by 1 and clamps at the min, never zero or negative", () => {
  assert.equal(decrementProgressiveHabitSuccessGoal(5), 4);
  assert.equal(decrementProgressiveHabitSuccessGoal(PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN), PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN);
  assert.equal(decrementProgressiveHabitSuccessGoal(PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN + 1), PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN);
});
