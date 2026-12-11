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

// ---------------------------------------------------------------------------
// ARC Urge replacement-action task: a minutes + seconds duration, set at
// the end of the ARC Urge right before the replacement action's own
// timer runs. Same "clamp, never wrap" convention as the minutes-only
// helpers above. Total is always kept between
// ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS and ADJUSTABLE_TIMER_MAX_MINUTES.
// ---------------------------------------------------------------------------

export const ADJUSTABLE_TIMER_SECONDS_STEP = 5;
export const ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS = ADJUSTABLE_TIMER_SECONDS_STEP;
export const ADJUSTABLE_TIMER_MAX_TOTAL_SECONDS = ADJUSTABLE_TIMER_MAX_MINUTES * 60;

function clampTotalSeconds(totalSeconds: number): number {
  return Math.min(ADJUSTABLE_TIMER_MAX_TOTAL_SECONDS, Math.max(ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS, Math.round(totalSeconds)));
}

/** Splits a total into its minutes/seconds parts for display. */
export function splitTimerSeconds(totalSeconds: number): { minutes: number; seconds: number } {
  const total = Math.max(0, Math.round(totalSeconds));
  return { minutes: Math.floor(total / 60), seconds: total % 60 };
}

/** +1 minute, seconds part unchanged. */
export function incrementTimerTotalMinutes(totalSeconds: number): number {
  return clampTotalSeconds(totalSeconds + 60);
}

/** -1 minute, seconds part unchanged (never below the minimum total). */
export function decrementTimerTotalMinutes(totalSeconds: number): number {
  return totalSeconds - 60 < ADJUSTABLE_TIMER_MIN_TOTAL_SECONDS ? clampTotalSeconds(totalSeconds) : clampTotalSeconds(totalSeconds - 60);
}

/** +ADJUSTABLE_TIMER_SECONDS_STEP seconds within the current minute -- 55 wraps to 0 without changing the minutes part (the minutes have their own stepper). */
export function incrementTimerTotalSeconds(totalSeconds: number): number {
  const { minutes, seconds } = splitTimerSeconds(totalSeconds);
  const nextSeconds = seconds + ADJUSTABLE_TIMER_SECONDS_STEP >= 60 ? 0 : seconds + ADJUSTABLE_TIMER_SECONDS_STEP;
  return clampTotalSeconds(minutes * 60 + nextSeconds);
}

/** -ADJUSTABLE_TIMER_SECONDS_STEP seconds within the current minute -- 0 wraps to 55 without changing the minutes part. */
export function decrementTimerTotalSeconds(totalSeconds: number): number {
  const { minutes, seconds } = splitTimerSeconds(totalSeconds);
  const nextSeconds = seconds - ADJUSTABLE_TIMER_SECONDS_STEP < 0 ? 60 - ADJUSTABLE_TIMER_SECONDS_STEP : seconds - ADJUSTABLE_TIMER_SECONDS_STEP;
  return clampTotalSeconds(minutes * 60 + nextSeconds);
}
