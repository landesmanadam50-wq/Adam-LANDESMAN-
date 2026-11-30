/**
 * arc/progressiveTrainingProgression.ts
 *
 * ARC Feel / ARC Act progressive training task ("turn ARCHI from a
 * system that helps cope with momentary difficulty into a system that
 * gradually trains emotional, behavioral, and urge-coping
 * capabilities"): the SAME increase/hold/explicit-shorten progression
 * RULE arc/arcAddictionProgression.ts already established for ARC
 * Addiction's wait/duration targets -- generalized here, once, over a
 * plain duration-in-seconds, so ARC Feel's body-language-hold timer and
 * ARC Act's action-performance timer share one small module instead of
 * each reimplementing the same rule. ARC Addiction's own module/profile/
 * behavior is completely untouched by this file -- it is never imported
 * here, and this module is never imported there.
 *
 * Core rule, identical in spirit to ARC Addiction's own: nothing here
 * ever lowers a target automatically. Completing a training round at
 * "increase" mode grows the next target by one step; "hold" mode leaves
 * it exactly where it was. Only an explicit user edit (shortenDurationTarget)
 * ever moves a target the other way -- "never force... an option to
 * shorten the duration or leave it unchanged."
 */

export type TrainingProgressionMode = "increase" | "hold";

export interface TrainingProgression {
  mode: TrainingProgressionMode;
  stepSeconds: number;
}

export const MIN_TRAINING_DURATION_SECONDS = 5;
export const MAX_TRAINING_DURATION_SECONDS = 3600;
export const MIN_TRAINING_STEP_SECONDS = 1;
export const MAX_TRAINING_STEP_SECONDS = 600;

export function clampTrainingDurationSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return MIN_TRAINING_DURATION_SECONDS;
  return Math.min(MAX_TRAINING_DURATION_SECONDS, Math.max(MIN_TRAINING_DURATION_SECONDS, Math.round(seconds)));
}

export function clampTrainingStepSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return MIN_TRAINING_STEP_SECONDS;
  return Math.min(MAX_TRAINING_STEP_SECONDS, Math.max(MIN_TRAINING_STEP_SECONDS, Math.round(seconds)));
}

/**
 * The next hold/action-duration target after a training round completes.
 * `completedWithoutShortcut` mirrors ARC Addiction's own
 * isEpisodeWaitTargetMet -- true only when the trainee actually held the
 * full duration this round (never grown after a round the trainee ended
 * early, which would otherwise quietly raise the bar on a difficult
 * day). "hold" mode and an unmet round both leave the target unchanged.
 */
export function computeNextDurationTarget(currentSeconds: number, progression: TrainingProgression, completedWithoutShortcut: boolean): number {
  if (!completedWithoutShortcut || progression.mode === "hold") return currentSeconds;
  return clampTrainingDurationSeconds(currentSeconds + progression.stepSeconds);
}

/** Explicit, user-driven shorten -- the only way a target moves backwards, same precedent as arc/arcAddictionProgression.ts's own decreaseWaitTarget. */
export function shortenDurationTarget(currentSeconds: number, bySeconds: number): number {
  return clampTrainingDurationSeconds(currentSeconds - Math.max(1, Math.round(bySeconds)));
}

export function normalizeTrainingProgression(raw: unknown, fallbackStepSeconds: number): TrainingProgression {
  const value = (raw ?? {}) as Partial<TrainingProgression>;
  const mode = value.mode === "hold" ? "hold" : "increase";
  const stepSeconds = typeof value.stepSeconds === "number" ? clampTrainingStepSeconds(value.stepSeconds) : clampTrainingStepSeconds(fallbackStepSeconds);
  return { mode, stepSeconds };
}
