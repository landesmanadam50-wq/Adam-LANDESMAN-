/**
 * arc/feelingComponentPreferences.ts
 *
 * ARC Feel task: a thin, composite-id wrapper over
 * arc/arcEnjoyPreferences.ts's own generic accumulating-weight
 * functions (incrementPreference/resolvePreference) -- never a
 * second, parallel like-storage mechanism, and never a change to that
 * module's own functions. A deliberate SIBLING of
 * arc/taskComponentPreferences.ts rather than a reuse of it: that
 * module's own exported names/docs are explicitly "per task identity"
 * throughout, so reusing it literally for a feeling key would be
 * semantically misleading at every call site. Both wrappers delegate
 * to the exact same generic functions and the exact same flat
 * ArcEnjoyPreference[] storage list -- nothing here is duplicated
 * infrastructure, only duplicated (intentionally, for clarity) naming.
 *
 * Every id passed through here is scoped to one FEELING/SENSATION (per
 * arc/arcFeel.ts's own resolveArcFeelKey, which falls back to
 * ARC_FEEL_GENERAL_KEY when the trainee never named one), via a plain
 * `${feelingKey}:${componentId}` composite -- so a body-language
 * option/positive feeling/whole-exercise like accumulates
 * independently for each feeling, never shared globally and never
 * colliding with the task-scoped or plain global entries that already
 * live in the exact same flat ArcEnjoyPreference[] list.
 *
 * Safe specifically because every existing consumer of the generic
 * functions always passes its own explicit (category, id) -- nothing
 * in this codebase ever iterates "all entries of a category" blind to
 * a composite id sneaking in.
 */

import { incrementPreference, resolveAutoSelectedByPreference, resolvePreference } from "./arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference, ArcEnjoyPreferenceCategory } from "./arcEnjoyPreferences.ts";

export function feelingComponentPreferenceId(feelingKey: string, componentId: string): string {
  return `${feelingKey}:${componentId}`;
}

export function resolveFeelingPreferenceLikeCount(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  feelingKey: string,
  componentId: string
): number {
  return resolvePreference(prefs as ArcEnjoyPreference[], category, feelingComponentPreferenceId(feelingKey, componentId))?.likeCount ?? 0;
}

/** True iff this feeling's own (category, componentId) has ever been liked at least once. */
export function isFeelingPreferenceLiked(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  feelingKey: string,
  componentId: string
): boolean {
  return resolveFeelingPreferenceLikeCount(prefs, category, feelingKey, componentId) > 0;
}

/** +1 on this feeling's own (category, componentId), creating one at count 1 if it doesn't exist yet -- same ever-growing, never-reset semantics as the underlying incrementPreference. */
export function incrementFeelingPreference(
  prefs: ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  feelingKey: string,
  componentId: string,
  now: string
): ArcEnjoyPreference[] {
  return incrementPreference(prefs, category, feelingComponentPreferenceId(feelingKey, componentId), now);
}

/**
 * Feeling-scoped counterpart of arc/arcEnjoyPreferences.ts's own
 * sortByPreferenceBoost / arc/taskComponentPreferences.ts's own
 * sortTaskScopedByPreferenceBoost -- a STABLE boost (liked-first by
 * likeCount desc, ties preserve the original catalog order), never a
 * filter; the returned array is always a permutation of `options`.
 * `idOf` extracts each option's own natural id, same explicit-
 * parameter convention as the task-scoped sibling (its two current
 * catalogs don't share one common id field name).
 */
export function sortFeelingScopedByPreferenceBoost<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  feelingKey: string,
  idOf: (option: T) => string
): T[] {
  return options
    .map((option, index) => ({ option, index, likeCount: resolveFeelingPreferenceLikeCount(prefs, category, feelingKey, idOf(option)) }))
    .sort((a, b) => (b.likeCount !== a.likeCount ? b.likeCount - a.likeCount : a.index - b.index))
    .map((entry) => entry.option);
}

/**
 * Automatic Preference Learning task: feeling-scoped counterpart of
 * arc/arcEnjoyPreferences.ts's own resolveAutoSelectedByPreference --
 * picks the single most-liked option for THIS feeling (ties broken by
 * the latest like), or null when nothing has ever been liked for it.
 * A pre-selection aid only -- the caller still shows the normal
 * selection screen with this option pre-checked; it is never a skip
 * mechanism.
 */
export function resolveFeelingAutoSelectedByPreference<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  feelingKey: string,
  idOf: (option: T) => string
): T | null {
  return resolveAutoSelectedByPreference(options, prefs, category, (option) => feelingComponentPreferenceId(feelingKey, idOf(option)));
}
