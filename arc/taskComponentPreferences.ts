/**
 * arc/taskComponentPreferences.ts
 *
 * Likes Stage 4 (Persistent Task Identity task, spec sections 6/7/9):
 * a thin, composite-id wrapper over arc/arcEnjoyPreferences.ts's own
 * generic accumulating-weight functions (incrementPreference/
 * resolvePreference) -- never a second, parallel like-storage
 * mechanism, and never a change to that module's own 5 functions.
 * Every id passed through here is scoped to one task IDENTITY (per
 * arc/tasks.ts's taskIdentityId), via a plain `${taskIdentityId}:${componentId}`
 * composite -- so a body-language option/positive feeling/whole-
 * exercise like accumulates independently for each real-world task,
 * never shared globally and never colliding with the pre-existing,
 * non-task-scoped "body_language"/"manifest_behavior" entries that
 * already live in the exact same flat ArcEnjoyPreference[] list.
 *
 * Safe specifically because every existing consumer of the 5 generic
 * functions always passes its own explicit (category, id) -- nothing
 * in this codebase ever iterates "every entry of a category" blind to
 * a composite id sneaking in.
 */

import { incrementPreference, resolveAutoSelectedByPreference, resolvePreference } from "./arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference, ArcEnjoyPreferenceCategory } from "./arcEnjoyPreferences.ts";

export function taskComponentPreferenceId(taskIdentityId: string, componentId: string): string {
  return `${taskIdentityId}:${componentId}`;
}

export function resolveTaskPreferenceLikeCount(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  taskIdentityId: string,
  componentId: string
): number {
  return resolvePreference(prefs as ArcEnjoyPreference[], category, taskComponentPreferenceId(taskIdentityId, componentId))?.likeCount ?? 0;
}

/** True iff this task identity's own (category, componentId) has ever been liked at least once. */
export function isTaskPreferenceLiked(
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  taskIdentityId: string,
  componentId: string
): boolean {
  return resolveTaskPreferenceLikeCount(prefs, category, taskIdentityId, componentId) > 0;
}

/** +1 on this task identity's own (category, componentId), creating one at count 1 if it doesn't exist yet -- same ever-growing, never-reset semantics as the underlying incrementPreference. */
export function incrementTaskPreference(
  prefs: ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  taskIdentityId: string,
  componentId: string,
  now: string
): ArcEnjoyPreference[] {
  return incrementPreference(prefs, category, taskComponentPreferenceId(taskIdentityId, componentId), now);
}

/**
 * Task-scoped counterpart of arc/arcEnjoyPreferences.ts's own
 * sortByPreferenceBoost -- a STABLE boost (liked-first by likeCount
 * desc, ties preserve the original catalog order), never a filter;
 * the returned array is always a permutation of `options`. `idOf`
 * extracts each option's own natural id (e.g. `.id` for a
 * BodyLanguageOption, `.key` for a SupportiveFeelingEntry -- the two
 * catalogs this is used for don't share one common id field name, so
 * this stays an explicit parameter rather than a generic `{id: string}`
 * constraint).
 */
export function sortTaskScopedByPreferenceBoost<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  taskIdentityId: string,
  idOf: (option: T) => string
): T[] {
  return options
    .map((option, index) => ({ option, index, likeCount: resolveTaskPreferenceLikeCount(prefs, category, taskIdentityId, idOf(option)) }))
    .sort((a, b) => (b.likeCount !== a.likeCount ? b.likeCount - a.likeCount : a.index - b.index))
    .map((entry) => entry.option);
}

/**
 * Automatic Preference Learning task: task-identity-scoped counterpart
 * of arc/arcEnjoyPreferences.ts's own resolveAutoSelectedByPreference
 * -- picks the single most-liked option for THIS task identity (ties
 * broken by the latest like), or null when nothing has ever been
 * liked for it. A pre-selection aid only -- the caller still shows the
 * normal selection screen with this option pre-checked; it is never a
 * skip mechanism.
 */
export function resolveTaskAutoSelectedByPreference<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  taskIdentityId: string,
  idOf: (option: T) => string
): T | null {
  return resolveAutoSelectedByPreference(options, prefs, category, (option) => taskComponentPreferenceId(taskIdentityId, idOf(option)));
}
