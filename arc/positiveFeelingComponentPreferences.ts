/**
 * arc/positiveFeelingComponentPreferences.ts
 *
 * Contextual Learning + ARC Urge task, Part A, item 2: a thin,
 * composite-id wrapper over arc/arcEnjoyPreferences.ts's own generic
 * accumulating-weight functions (incrementPreference/resolvePreference) --
 * never a second, parallel like-storage mechanism, and never a change
 * to that module's own functions. A deliberate SIBLING of
 * arc/feelingComponentPreferences.ts rather than a reuse of it: that
 * module's own `feelingKey` is explicitly the NEGATIVE feeling/sensation
 * (arc/arcFeel.ts's own resolveArcFeelKey), so reusing it literally for
 * the POSITIVE feeling the trainee actually chose this session would be
 * semantically misleading at every call site -- the exact same reason
 * arc/feelingComponentPreferences.ts's own header gives for being a
 * sibling of arc/taskComponentPreferences.ts rather than a reuse of it.
 * All three wrappers delegate to the exact same generic functions and
 * the exact same flat ArcEnjoyPreference[] storage list -- nothing here
 * is duplicated infrastructure, only duplicated (intentionally, for
 * clarity) naming.
 *
 * Every id passed through here is scoped to one POSITIVE FEELING, via
 * resolvePositiveFeelingKey below (falls back to
 * POSITIVE_FEELING_GENERAL_KEY when the trainee never chose/typed one),
 * via a plain `${positiveFeelingKey}:${componentId}` composite -- so a
 * body-language option/mantra accumulates independently for each
 * positive feeling, never shared globally and never colliding with the
 * task-scoped, negative-feeling-scoped, or plain global entries that
 * already live in the exact same flat ArcEnjoyPreference[] list.
 */

import { incrementPreference, resolveAutoSelectedByPreference, resolvePreference } from "./arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference, ArcEnjoyPreferenceCategory } from "./arcEnjoyPreferences.ts";

/** The general bucket used when the trainee never chose a catalog feeling nor typed a custom one -- same role as arc/arcFeel.ts's own ARC_FEEL_GENERAL_KEY, deliberately a separate constant so the two scope dimensions' general buckets never collide despite similar names. */
export const POSITIVE_FEELING_GENERAL_KEY = "positive_feeling_general";

/** Prefers the catalog selection; falls back to the trimmed custom text; falls back to the general bucket. Mirrors arc/arcFeel.ts's resolveArcFeelKey's own trim-and-fall-back discipline. */
export function resolvePositiveFeelingKey(selectedFeeling: string | null, customFeelingText: string | null): string {
  const selected = selectedFeeling?.trim();
  if (selected) return selected;
  const custom = customFeelingText?.trim();
  return custom ? custom : POSITIVE_FEELING_GENERAL_KEY;
}

export function positiveFeelingComponentPreferenceId(positiveFeelingKey: string, componentId: string): string {
  return `${positiveFeelingKey}:${componentId}`;
}

export function resolvePositiveFeelingPreferenceLikeCount(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  positiveFeelingKey: string,
  componentId: string
): number {
  return resolvePreference(prefs as ArcEnjoyPreference[], category, positiveFeelingComponentPreferenceId(positiveFeelingKey, componentId))?.likeCount ?? 0;
}

/** True iff this positive feeling's own (category, componentId) has ever been liked at least once. */
export function isPositiveFeelingPreferenceLiked(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  positiveFeelingKey: string,
  componentId: string
): boolean {
  return resolvePositiveFeelingPreferenceLikeCount(prefs, category, positiveFeelingKey, componentId) > 0;
}

/** +1 on this positive feeling's own (category, componentId), creating one at count 1 if it doesn't exist yet -- same ever-growing, never-reset semantics as the underlying incrementPreference. */
export function incrementPositiveFeelingPreference(
  prefs: ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  positiveFeelingKey: string,
  componentId: string,
  now: string
): ArcEnjoyPreference[] {
  return incrementPreference(prefs, category, positiveFeelingComponentPreferenceId(positiveFeelingKey, componentId), now);
}

/**
 * Positive-feeling-scoped counterpart of arc/arcEnjoyPreferences.ts's
 * own sortByPreferenceBoost -- a STABLE boost (liked-first by likeCount
 * desc, ties preserve the original catalog order), never a filter; the
 * returned array is always a permutation of `options`.
 */
export function sortPositiveFeelingScopedByPreferenceBoost<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  positiveFeelingKey: string,
  idOf: (option: T) => string
): T[] {
  return options
    .map((option, index) => ({ option, index, likeCount: resolvePositiveFeelingPreferenceLikeCount(prefs, category, positiveFeelingKey, idOf(option)) }))
    .sort((a, b) => (b.likeCount !== a.likeCount ? b.likeCount - a.likeCount : a.index - b.index))
    .map((entry) => entry.option);
}

/**
 * Positive-feeling-scoped counterpart of arc/arcEnjoyPreferences.ts's
 * own resolveAutoSelectedByPreference -- picks the single most-liked
 * option for THIS positive feeling (ties broken by the latest like), or
 * null when nothing has ever been liked for it. A pre-selection aid
 * only -- the caller still shows the normal selection screen with this
 * option pre-checked; it is never a skip mechanism.
 */
export function resolvePositiveFeelingAutoSelectedByPreference<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  positiveFeelingKey: string,
  idOf: (option: T) => string
): T | null {
  return resolveAutoSelectedByPreference(options, prefs, category, (option) => positiveFeelingComponentPreferenceId(positiveFeelingKey, idOf(option)));
}
