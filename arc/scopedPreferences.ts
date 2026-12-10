/**
 * arc/scopedPreferences.ts
 *
 * MethodUnify task: one generic composite-id wrapper over
 * arc/arcEnjoyPreferences.ts's own accumulating-weight functions,
 * replacing the 3 near-identical wrapper modules
 * (taskComponentPreferences.ts/feelingComponentPreferences.ts/
 * positiveFeelingComponentPreferences.ts) that each reimplemented the
 * exact same 5 function shapes under a different name. Never a second,
 * parallel like-storage mechanism -- still the same flat
 * ArcEnjoyPreference[] list, same generic incrementPreference/
 * resolvePreference/resolveAutoSelectedByPreference underneath.
 *
 * `scope.kind` is purely documentation/clarity (which dimension a call
 * site is scoping by -- "task", "feeling", "positiveFeeling", "ability",
 * ...) -- it is NEVER embedded in the composite id string itself, only
 * `scope.id` is, in the EXACT SAME `${scopeId}:${componentId}` format
 * the three predecessor modules already used. This is deliberate and
 * load-bearing for migration safety: every ArcEnjoyPreference already
 * accumulated under the old per-module composite ids must keep
 * resolving to the exact same stored entry after this migration --
 * changing the id format would silently orphan every trainee's
 * existing like history.
 */

import { incrementPreference, resolveAutoSelectedByPreference, resolvePreference } from "./arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference, ArcEnjoyPreferenceCategory } from "./arcEnjoyPreferences.ts";

export interface PreferenceScope {
  /** Documentation only -- which dimension this scope is ("task", "feeling", "positiveFeeling", "ability", ...). Never part of the stored id string. */
  kind: string;
  id: string;
}

export function composeScopedPreferenceId(scope: PreferenceScope, componentId: string): string {
  return `${scope.id}:${componentId}`;
}

export function resolveScopedPreferenceLikeCount(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  scope: PreferenceScope,
  componentId: string
): number {
  return resolvePreference(prefs as ArcEnjoyPreference[], category, composeScopedPreferenceId(scope, componentId))?.likeCount ?? 0;
}

/** True iff this scope's own (category, componentId) has ever been liked at least once. */
export function isScopedPreferenceLiked(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  scope: PreferenceScope,
  componentId: string
): boolean {
  return resolveScopedPreferenceLikeCount(prefs, category, scope, componentId) > 0;
}

/** +1 on this scope's own (category, componentId), creating one at count 1 if it doesn't exist yet -- same ever-growing, never-reset semantics as the underlying incrementPreference. */
export function incrementScopedPreference(
  prefs: ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  scope: PreferenceScope,
  componentId: string,
  now: string
): ArcEnjoyPreference[] {
  return incrementPreference(prefs, category, composeScopedPreferenceId(scope, componentId), now);
}

/**
 * Scoped counterpart of arc/arcEnjoyPreferences.ts's own
 * sortByPreferenceBoost -- a STABLE boost (liked-first by likeCount
 * desc, ties preserve the original catalog order), never a filter; the
 * returned array is always a permutation of `options`. `idOf` extracts
 * each option's own natural id (e.g. `.id` for a BodyLanguageOption,
 * `.key` for a catalog entry keyed differently).
 */
export function sortScopedByPreferenceBoost<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  scope: PreferenceScope,
  idOf: (option: T) => string
): T[] {
  return options
    .map((option, index) => ({ option, index, likeCount: resolveScopedPreferenceLikeCount(prefs, category, scope, idOf(option)) }))
    .sort((a, b) => (b.likeCount !== a.likeCount ? b.likeCount - a.likeCount : a.index - b.index))
    .map((entry) => entry.option);
}

/**
 * Automatic Preference Learning task: scoped counterpart of
 * arc/arcEnjoyPreferences.ts's own resolveAutoSelectedByPreference --
 * picks the single most-liked option for THIS scope (ties broken by
 * the latest like), or null when nothing has ever been liked for it. A
 * pre-selection aid only -- the caller still shows the normal selection
 * screen with this option pre-checked; it is never a skip mechanism.
 */
export function resolveScopedAutoSelectedByPreference<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  scope: PreferenceScope,
  idOf: (option: T) => string
): T | null {
  return resolveAutoSelectedByPreference(options, prefs, category, (option) => composeScopedPreferenceId(scope, idOf(option)));
}

/**
 * Relocated from the now-deleted arc/positiveFeelingComponentPreferences.ts.
 * The general bucket used when the trainee never chose a catalog
 * feeling nor typed a custom one -- same role as arc/arcFeel.ts's own
 * ARC_FEEL_GENERAL_KEY, deliberately a separate constant so the two
 * scope dimensions' general buckets never collide despite similar
 * names.
 */
export const POSITIVE_FEELING_GENERAL_KEY = "positive_feeling_general";

/** Prefers the catalog selection; falls back to the trimmed custom text; falls back to the general bucket. Mirrors arc/arcFeel.ts's resolveArcFeelKey's own trim-and-fall-back discipline. */
export function resolvePositiveFeelingKey(selectedFeeling: string | null, customFeelingText: string | null): string {
  const selected = selectedFeeling?.trim();
  if (selected) return selected;
  const custom = customFeelingText?.trim();
  return custom ? custom : POSITIVE_FEELING_GENERAL_KEY;
}
