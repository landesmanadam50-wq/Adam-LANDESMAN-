/**
 * arc/practiceTimeFallback.ts
 *
 * ARCHI -- Body-Sensation Discovery & Four-Component Learning task,
 * section 9: when time is short and further practice won't fit, the
 * trainee must never be trapped in forced repeated practice before
 * being "allowed" to start. This module is the one pure decision of
 * which quick-exit options apply -- the action itself (act anyway =
 * arc/newArcLiveSteps.ts's bailToComplete; shrink the task = the
 * already-existing /tasks/[id]/adapt route) lives elsewhere, reused
 * as-is, never duplicated here.
 */

export type TimeConstrainedOption = "accept" | "act_anyway";

/**
 * "Accept the unpleasant feeling" is always offered -- it is simply the
 * normal short-depth path continuing on its own, never a special case.
 * "Act anyway without improvement" is always offered -- the whole point
 * of this fallback. "Focus on available support" is deliberately NOT a
 * third option here -- it is exactly the suggested-sensation chip row
 * already shown during the body-work step itself
 * (arc/supportiveBodySensation.ts's resolveSuggestedBodySensations),
 * not a separate action.
 */
export function resolveTimeConstrainedOptions(arcPracticeDepth: "full" | "short" | null): TimeConstrainedOption[] {
  if (arcPracticeDepth !== "short") return [];
  return ["accept", "act_anyway"];
}
