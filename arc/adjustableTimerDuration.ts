/**
 * arc/adjustableTimerDuration.ts
 *
 * ARC Manifest step task, section 4/5: a shared, freely-adjustable
 * duration-stepper mechanism used identically by the Need ARC flow's
 * short-action timer (which previously had no picker at all, fixed at
 * 5 minutes) and its dwelling-stage timer (which previously offered
 * only a fixed [2, 5, 10]-minute preset-chip picker) -- never a second,
 * duplicated mechanism between the two. Always starts fresh at
 * ADJUSTABLE_TIMER_DEFAULT_MINUTES every time it's shown; nothing here
 * persists or auto-escalates a duration between practices, per the
 * user's own explicit "never force an automatic lengthening between
 * practices."
 *
 * No React, no AsyncStorage -- pure functions only, same split as every
 * other arc/*.ts module.
 */

export const ADJUSTABLE_TIMER_DEFAULT_MINUTES = 1;
export const ADJUSTABLE_TIMER_MIN_MINUTES = 1;
export const ADJUSTABLE_TIMER_MAX_MINUTES = 60;

/** Clamps at ADJUSTABLE_TIMER_MAX_MINUTES -- never silently wraps or overflows. */
export function incrementAdjustableTimerMinutes(minutes: number): number {
  return Math.min(ADJUSTABLE_TIMER_MAX_MINUTES, minutes + 1);
}

/** Clamps at ADJUSTABLE_TIMER_MIN_MINUTES -- never goes to zero or negative. */
export function decrementAdjustableTimerMinutes(minutes: number): number {
  return Math.max(ADJUSTABLE_TIMER_MIN_MINUTES, minutes - 1);
}
