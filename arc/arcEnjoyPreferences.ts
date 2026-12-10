/**
 * arc/arcEnjoyPreferences.ts
 *
 * ARC Enjoy task: one shared preference-storage shape for every
 * "liked" signal this feature introduces -- the task-level like, all 6
 * ARC exercises' own session-level like, body-language-option likes,
 * and ARC Manifest behavior likes -- never 4+ parallel like-storage
 * mechanisms. Two usage patterns share the one shape:
 *   - toggleLike/isLiked: a plain boolean toggle ("task"/"exercise_session").
 *   - incrementPreference/sortByPreferenceBoost/pickWeightedBehavior:
 *     an accumulating weight ("body_language"/"manifest_behavior"),
 *     used only to BOOST, never to exclude -- every option/behavior
 *     keeps nonzero visibility/probability regardless of likeCount, and
 *     mandatory step order is never touched by anything in this file.
 *
 * Pure, no React/AsyncStorage -- same split as every other arc/*.ts
 * module; the caller loads/saves the whole list via data/storage.ts.
 */

export type ArcEnjoyPreferenceCategory =
  | "body_language"
  | "manifest_behavior"
  | "exercise_session"
  | "task"
  /**
   * Likes Stage 4 (Persistent Task Identity task, spec section 6/7/9):
   * the SAME accumulating-weight usage as "body_language"/
   * "manifest_behavior" above, but scoped PER TASK IDENTITY -- a body-
   * language option or positive feeling that helps for one task
   * identity isn't necessarily the one that helps for another. Never
   * iterated "all entries of a category" blind -- every consumer
   * always goes through arc/taskComponentPreferences.ts's own
   * composite-id wrapper functions, which pass an explicit, already-
   * scoped id, so these entries never collide with the global,
   * non-task-scoped "body_language" entries above despite sharing this
   * one flat list.
   */
  | "task_body_language"
  | "task_positive_feeling"
  /**
   * The per-task-identity whole-exercise like (arc/taskComponentPreferences.ts),
   * superseding the former global, fixed-id "exercise_session" Need ARC
   * toggle -- reaching exactly 2 likes for a task identity promotes
   * that run's SavedArcExercise to "preferred" (live/ActNowFlowScreen.tsx's
   * own startSmallActionTimer).
   */
  | "task_exercise_session"
  /**
   * ARC Feel task: the SAME accumulating-weight/per-identity pattern as
   * the task_* categories above, but scoped PER FEELING/SENSATION
   * (arc/arcFeel.ts's own resolveArcFeelKey) instead of per task
   * identity, since ARC Feel is never linked to a task at all. Every
   * consumer goes through arc/feelingComponentPreferences.ts's own
   * composite-id wrapper functions -- a deliberately SEPARATE module
   * from arc/taskComponentPreferences.ts (whose own exports/docs are
   * explicitly task-identity-flavored throughout), even though both
   * wrappers delegate to the exact same generic functions below. Never
   * collides with the task_* or plain global categories despite
   * sharing this one flat list, for the same "every consumer passes an
   * explicit, already-scoped id" reason those never collide with each
   * other.
   */
  | "feel_body_language"
  | "feel_positive_feeling"
  /** The per-feeling whole-exercise like -- reaching exactly 2 likes for a feeling key promotes that run's SavedArcExercise (source "arc_feel") to "preferred", mirroring task_exercise_session's own 2nd-like rule exactly. */
  | "feel_exercise_session"
  /**
   * Presence/Encoding Upgrade task, Part C: the SAME accumulating-
   * weight usage as "body_language"/"manifest_behavior" above, but for
   * a personal mantra (arc/arcMantra.ts) chosen at the `encoding` step
   * of the shared Need ARC / ARC Feel flow. Deliberately UNSCOPED --
   * never prefixed by a taskIdentityId or feelingKey like the task_
   * and feel_ categories above -- since a mantra's history and like count
   * are explicitly shared between Need ARC and ARC Feel (the spec's
   * own "the history will be shared between Need ARC and ARC Feel").
   * `id` here is always a plain ArcMantra.id, read/written directly via
   * the generic incrementPreference/sortByPreferenceBoost/isLiked
   * below -- never through a composite-id wrapper module.
   */
  | "mantra"
  /**
   * Contextual Learning + ARC Urge task, Part A: the ARC Urge
   * capability track's own positive-feeling like, scoped PER TRACK
   * only (not per taskIdentityId/feelingKey) -- the spec names exactly
   * one flat emotional context for this track ("ההקשר הרגשי במסלול
   * המסוגלות"), so this is read/written directly via the generic
   * incrementPreference/resolveAutoSelectedByPreference below, same
   * "mantra"-style unscoped usage, never through a composite-id
   * wrapper module.
   */
  | "urge_capability_positive_feeling"
  /**
   * Contextual Learning + ARC Urge task, Part A: the ARC Urge
   * self-acceptance track's own positive-feeling like, scoped by that
   * track's own negative/self-criticism feeling key (the SAME
   * resolveArcFeelKey convention "feel_positive_feeling" already uses,
   * just a separate category so the two tracks' rankings never mix) --
   * every consumer goes through arc/feelingComponentPreferences.ts's
   * existing composite-id wrapper, passing this category instead of
   * "feel_positive_feeling".
   */
  | "urge_acceptance_positive_feeling"
  /**
   * Contextual Learning + ARC Urge task, Part A, item 2: body language
   * liked in the context of the POSITIVE feeling the trainee actually
   * chose this session (session.selectedFeeling ?? customFeelingText,
   * trimmed) -- a NEW key dimension, distinct from "task_body_language"
   * (per task identity) and "feel_body_language" (per NEGATIVE
   * feeling/sensation). Every consumer goes through the new
   * arc/positiveFeelingComponentPreferences.ts composite-id wrapper
   * (a deliberate sibling of feelingComponentPreferences.ts, never a
   * reuse of it, for the same "would be semantically misleading at
   * every call site" reason that module's own header gives). Applies
   * uniformly across Need ARC, ARC Feel, and both ARC Urge tracks.
   */
  | "posfeel_body_language"
  /**
   * Contextual Learning + ARC Urge task, Part A, item 2: the personal
   * mantra's own like, scoped the SAME way as "posfeel_body_language"
   * above (by the chosen positive feeling) -- this is the mantra
   * category's first-ever scoped tier; the existing plain "mantra"
   * category above remains the final, unscoped fallback tier.
   */
  | "posfeel_mantra"
  /**
   * ARC Method Upgrade task, Part B: ARC Act's own action-mantra like
   * when encoding is reached WITHOUT ever reinforcing a positive
   * feeling (so "posfeel_mantra" above can never apply -- there is no
   * positive feeling to scope it by) -- scoped PER TASK IDENTITY,
   * exactly like "task_body_language"/"task_positive_feeling" above,
   * via the same arc/taskComponentPreferences.ts composite-id wrapper.
   * Deliberately never creates an artificial link to an unchosen
   * feeling; falls back to the plain, unscoped "mantra" category when
   * no real taskIdentityId is known either (a task-less session).
   */
  | "task_mantra"
  /**
   * MethodUnify task, Phase 1/2: ARC Act's own ability-encoding likes --
   * scoped PER TASK IDENTITY, exactly like "task_body_language"/
   * "task_mantra" above, via the same generic scoped-preference
   * wrapper (arc/scopedPreferences.ts). Independent of every other
   * body-language/mantra category -- a like on the ability body
   * language/mantra never affects or is affected by the regulation,
   * positive-feeling, or action-mantra likes.
   */
  | "ability_body_language"
  | "ability_mantra";

export interface ArcEnjoyPreference {
  category: ArcEnjoyPreferenceCategory;
  id: string;
  likeCount: number;
  updatedAt: string;
}

export function resolvePreference(prefs: ArcEnjoyPreference[], category: ArcEnjoyPreferenceCategory, id: string): ArcEnjoyPreference | null {
  return prefs.find((pref) => pref.category === category && pref.id === id) ?? null;
}

/** True iff this exact (category, id) has a strictly positive likeCount -- absent entirely counts as not liked. */
export function isLiked(prefs: ArcEnjoyPreference[], category: ArcEnjoyPreferenceCategory, id: string): boolean {
  return (resolvePreference(prefs, category, id)?.likeCount ?? 0) > 0;
}

/**
 * The simple boolean-toggle usage ("task"/"exercise_session"): sets the
 * matching entry's likeCount to 1 when liked, 0 when unliked -- creates
 * a fresh entry when liking something with no prior entry at all, and
 * leaves a not-yet-liked, not-yet-recorded (category, id) simply absent
 * when asked to unlike it (never invents a zero-count entry for
 * something that was never liked in the first place).
 */
export function toggleLike(prefs: ArcEnjoyPreference[], category: ArcEnjoyPreferenceCategory, id: string, liked: boolean, now: string): ArcEnjoyPreference[] {
  const index = prefs.findIndex((pref) => pref.category === category && pref.id === id);
  if (index === -1) {
    if (!liked) return prefs;
    return [...prefs, { category, id, likeCount: 1, updatedAt: now }];
  }
  const next = [...prefs];
  next[index] = { ...next[index], likeCount: liked ? 1 : 0, updatedAt: now };
  return next;
}

/**
 * The accumulating-weight usage ("body_language"/"manifest_behavior"):
 * +1 on the matching entry, creating one at count 1 if it doesn't exist
 * yet. Never removes/zeroes an entry -- there is no "unlike" for this
 * usage pattern, only ever-growing preference signal.
 */
export function incrementPreference(prefs: ArcEnjoyPreference[], category: ArcEnjoyPreferenceCategory, id: string, now: string): ArcEnjoyPreference[] {
  const index = prefs.findIndex((pref) => pref.category === category && pref.id === id);
  if (index === -1) return [...prefs, { category, id, likeCount: 1, updatedAt: now }];
  const next = [...prefs];
  next[index] = { ...next[index], likeCount: next[index].likeCount + 1, updatedAt: now };
  return next;
}

/**
 * "Give priority... when they fit" -- a STABLE boost, never a filter:
 * liked-first by likeCount desc, ties preserve the original catalog
 * order exactly (so an option never liked at all still appears, in its
 * same relative place among other never-liked options, satisfying
 * "keep allowing new options to be tried"). Never drops, duplicates, or
 * invents an entry -- the returned array is always a permutation of
 * `options` itself.
 *
 * Contextual Learning + ARC Urge task, Part C step 5: `idOf` is
 * optional, defaulting to the original `.id`-field read, so every
 * pre-existing call site (BodyLanguageOption/ArcMantra, both genuinely
 * `.id`-bearing) is untouched -- only a `.key`-keyed catalog like
 * arc/capabilityFeelingCatalog.ts's own CAPABILITY_FEELINGS needs to
 * pass one explicitly, same idOf convention as
 * resolveAutoSelectedByPreference/sortFeelingScopedByPreferenceBoost/
 * sortTaskScopedByPreferenceBoost below/in the sibling modules.
 */
export function sortByPreferenceBoost<T>(
  options: readonly T[],
  prefs: ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  idOf: (option: T) => string = (option) => (option as { id: string }).id
): T[] {
  return options
    .map((option, index) => ({ option, index, likeCount: resolvePreference(prefs, category, idOf(option))?.likeCount ?? 0 }))
    .sort((a, b) => (b.likeCount !== a.likeCount ? b.likeCount - a.likeCount : a.index - b.index))
    .map((entry) => entry.option);
}

/**
 * Automatic Preference Learning task: picks the single strongest
 * learned option -- the highest likeCount -- for PRE-SELECTING it on a
 * selection screen that is still always shown (never a skip
 * mechanism): the caller applies this as the screen's starting
 * selection, and the trainee still confirms it (or picks something
 * else) before continuing, exactly like today. Ties go to whichever
 * tied option's own ArcEnjoyPreference.updatedAt is later -- every
 * like bumps updatedAt, so this is exactly "the option that most
 * recently received a like," per spec. An option with likeCount 0 can
 * never win -- returns null when nothing in `options` has ever been
 * liked at all, so the caller falls back to whatever it already had
 * (a SavedArcExercise prefill, or nothing).
 */
export function resolveAutoSelectedByPreference<T>(
  options: readonly T[],
  prefs: readonly ArcEnjoyPreference[],
  category: ArcEnjoyPreferenceCategory,
  idOf: (option: T) => string
): T | null {
  let best: { option: T; likeCount: number; updatedAt: string } | null = null;
  for (const option of options) {
    const pref = resolvePreference(prefs as ArcEnjoyPreference[], category, idOf(option));
    const likeCount = pref?.likeCount ?? 0;
    if (likeCount === 0) continue;
    if (!best || likeCount > best.likeCount || (likeCount === best.likeCount && pref!.updatedAt > best.updatedAt)) {
      best = { option, likeCount, updatedAt: pref!.updatedAt };
    }
  }
  return best?.option ?? null;
}

/**
 * Picks one behavior, weighted toward previously-liked ones but NEVER
 * exclusively -- weight = likeCount + 1, so even a never-liked behavior
 * (likeCount 0) keeps a real, nonzero share of the draw. Same
 * injectable-random idiom as arc/arcManifestStep.ts's own
 * pickRandomBehavior (default `pickIndex` draws uniformly over the
 * total weight), so this stays deterministically testable. null for an
 * empty list -- never invented, matching pickRandomBehavior's own
 * convention.
 */
export function pickWeightedBehavior<T extends { id: string }>(
  behaviors: readonly T[],
  prefs: ArcEnjoyPreference[],
  pickIndex: (max: number) => number = (max) => Math.floor(Math.random() * max)
): T | null {
  if (behaviors.length === 0) return null;
  const weights = behaviors.map((behavior) => (resolvePreference(prefs, "manifest_behavior", behavior.id)?.likeCount ?? 0) + 1);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const draw = pickIndex(totalWeight);
  let cumulative = 0;
  for (let i = 0; i < behaviors.length; i++) {
    cumulative += weights[i];
    if (draw < cumulative) return behaviors[i];
  }
  return behaviors[behaviors.length - 1];
}
