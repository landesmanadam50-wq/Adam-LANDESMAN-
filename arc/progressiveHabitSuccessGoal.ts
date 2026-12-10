/**
 * MethodUnify task, Stage 16: the success-goal stepper for the
 * progressive habit-focus picker (arc/progressiveHabitFocus.ts). Same
 * clamped increment/decrement split as arc/adjustableTimerDuration.ts --
 * pure functions only, no React, no AsyncStorage.
 */

export const PROGRESSIVE_HABIT_SUCCESS_GOAL_DEFAULT = 5;
export const PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN = 1;
export const PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX = 30;

/** Clamps at PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX -- never silently wraps or overflows. */
export function incrementProgressiveHabitSuccessGoal(goal: number): number {
  return Math.min(PROGRESSIVE_HABIT_SUCCESS_GOAL_MAX, goal + 1);
}

/** Clamps at PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN -- never goes to zero or negative. */
export function decrementProgressiveHabitSuccessGoal(goal: number): number {
  return Math.max(PROGRESSIVE_HABIT_SUCCESS_GOAL_MIN, goal - 1);
}
