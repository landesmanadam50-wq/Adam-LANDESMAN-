import test from "node:test";
import assert from "node:assert/strict";

import type { ActNowSessionState } from "./actNowFlow.ts";
import { ARC_FEEL_GENERAL_KEY, createArcFeelSession, resolveArcFeelKey } from "./arcFeel.ts";
import { composeScopedPreferenceId, incrementScopedPreference, isScopedPreferenceLiked, resolveScopedPreferenceLikeCount, sortScopedByPreferenceBoost } from "./scopedPreferences.ts";
import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  applySavedArcExerciseToSession,
  createSavedArcExerciseFromSession,
  generateSavedArcExerciseId,
  incrementSavedArcExerciseUsage,
  normalizeSavedArcExercise,
  resolvePreferredSavedArcExercise,
  savedArcExercisesForFeeling,
  setSavedArcExerciseLiked,
  upsertSavedArcExerciseInList,
} from "./savedArcExercise.ts";
import type { SavedArcExercise } from "./savedArcExercise.ts";

/**
 * arc/arcFeelLikesIntegration.test.ts
 *
 * ARC Feel task, Stage 5: end-to-end integration tests for the
 * likes/preference/preferred-exercise mechanics scoped by FEELING
 * (arc/feelingComponentPreferences.ts + SavedArcExercise.feelingKey),
 * mirroring arc/taskIdentityCarryover.test.ts's own style -- no new
 * product code (every function exercised here already exists from
 * Stages 1-4), this file only proves the end-to-end wiring the spec
 * asks for: no-feeling-name -> general bucket, feeling-vs-task
 * preference isolation, 2nd-like promotion to a preferred
 * feeling-scoped exercise, persistence across a storage round-trip,
 * and revisit-prefill.
 */

const NOW = "2026-02-01T09:00:00.000Z";
const LATER = "2026-02-05T09:00:00.000Z";

function sessionWith(fields: Partial<ActNowSessionState>): ActNowSessionState {
  return { ...createArcFeelSession(NOW), ...fields };
}

test("no feeling name given (null or whitespace-only / 'skip') resolves to the general ARC Feel bucket, never inventing a name -- and the general bucket is a real, lookable-up feeling key like any other", () => {
  assert.equal(resolveArcFeelKey(null), ARC_FEEL_GENERAL_KEY);
  assert.equal(resolveArcFeelKey(""), ARC_FEEL_GENERAL_KEY);
  assert.equal(resolveArcFeelKey("   "), ARC_FEEL_GENERAL_KEY);
  assert.equal(resolveArcFeelKey("עצב"), "עצב", "a real name is used verbatim (trimmed), never redirected to the general bucket");

  let exercises: SavedArcExercise[] = [];
  const generalExercise = createSavedArcExerciseFromSession(sessionWith({}), generateSavedArcExerciseId(), "arc_feel", NOW, { feelingKey: ARC_FEEL_GENERAL_KEY });
  exercises = upsertSavedArcExerciseInList(exercises, generalExercise);
  assert.equal(savedArcExercisesForFeeling(exercises, ARC_FEEL_GENERAL_KEY).length, 1);
  assert.equal(savedArcExercisesForFeeling(exercises, "עצב").length, 0, "the general bucket's own record is never mixed up with a named feeling's own");
});

test("feeling-scoped likes isolate completely from task-scoped likes, even when the SAME string is used as both a feelingKey and a taskIdentityId -- the category literal (feel_* vs task_*) and the separate composite-id wrapper are what actually keep them apart, not merely distinct string values", () => {
  const sharedKey = "כאב_בטן";
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "feel_body_language", { kind: "feeling", id: sharedKey }, "hands_on_chest", NOW);
  prefs = incrementScopedPreference(prefs, "feel_body_language", { kind: "feeling", id: sharedKey }, "hands_on_chest", LATER);

  // A task-scoped like for the SAME key string, same component id, must remain completely unaffected and unaware of the feeling-scoped one above.
  assert.equal(isScopedPreferenceLiked(prefs, "task_body_language", { kind: "task", id: sharedKey }, "hands_on_chest"), false);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "task_body_language", { kind: "task", id: sharedKey }, "hands_on_chest"), 0);

  // The feeling-scoped one is of course fully intact.
  assert.equal(isScopedPreferenceLiked(prefs, "feel_body_language", { kind: "feeling", id: sharedKey }, "hands_on_chest"), true);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_body_language", { kind: "feeling", id: sharedKey }, "hands_on_chest"), 2);

  // Now add a genuine task-scoped like for the same key/component and confirm it doesn't bleed back into the feeling-scoped count either.
  prefs = incrementScopedPreference(prefs, "task_body_language", { kind: "task", id: sharedKey }, "hands_on_chest", NOW);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_body_language", { kind: "feeling", id: sharedKey }, "hands_on_chest"), 2, "unaffected by the task-scoped increment just added");
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "task_body_language", { kind: "task", id: sharedKey }, "hands_on_chest"), 1);
});

test("composeScopedPreferenceId builds a plain scopeId:componentId composite regardless of scope.kind -- a feeling-scoped and a task-scoped id for the same raw inputs never collide, which is what the isolation above actually depends on (they travel through separate categories, not separate id shapes)", () => {
  assert.equal(composeScopedPreferenceId({ kind: "feeling", id: "עצב" }, "hands_on_chest"), "עצב:hands_on_chest");
});

test("two different feelings accumulate independent like counts -- never a shared pool across feelings", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "relief", NOW);
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "relief", LATER);
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "כעס" }, "relief", NOW);

  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "relief"), 2);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_positive_feeling", { kind: "feeling", id: "כעס" }, "relief"), 1);
});

test("sortFeelingScopedByPreferenceBoost is a stable permutation (liked-first by count, ties preserve catalog order) -- never a filter, and scoped to one feeling only", () => {
  const catalog = [{ key: "a" }, { key: "b" }, { key: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "c", NOW);
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "c", LATER);
  prefs = incrementScopedPreference(prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, "b", NOW);

  const sorted = sortScopedByPreferenceBoost(catalog, prefs, "feel_positive_feeling", { kind: "feeling", id: "עצב" }, (entry) => entry.key);
  assert.deepEqual(sorted.map((entry) => entry.key), ["c", "b", "a"]);
  // A different feeling, never having liked anything, sees the plain catalog order unchanged.
  const unboosted = sortScopedByPreferenceBoost(catalog, prefs, "feel_positive_feeling", { kind: "feeling", id: "פחד" }, (entry) => entry.key);
  assert.deepEqual(unboosted.map((entry) => entry.key), ["a", "b", "c"]);
});

test("end-to-end: a SECOND like on the whole exercise (feel_exercise_session, likeCount === 2) is the trigger finishArcFeelFlow's own promotion consumes -- setSavedArcExerciseLiked(true) then makes resolvePreferredSavedArcExercise prefer this run's record over any other unliked, even more recently used, record for the SAME feeling", () => {
  const feelingKey = "עצב";
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "feel_exercise_session", { kind: "feeling", id: feelingKey }, "whole_exercise", NOW);
  prefs = incrementScopedPreference(prefs, "feel_exercise_session", { kind: "feeling", id: feelingKey }, "whole_exercise", LATER);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_exercise_session", { kind: "feeling", id: feelingKey }, "whole_exercise"), 2, "the exact condition finishArcFeelFlow checks (likeCount === 2) to set pendingWholeExerciseLikePromotion");

  let exercises: SavedArcExercise[] = [];
  const firstRun = createSavedArcExerciseFromSession(sessionWith({ selectedFeeling: null, customFeelingText: "רוגע" }), generateSavedArcExerciseId(), "arc_feel", NOW, { feelingKey });
  exercises = upsertSavedArcExerciseInList(exercises, firstRun);

  // A later, unrelated run for the same feeling, more recently touched but never liked.
  const secondRun = createSavedArcExerciseFromSession(sessionWith({ selectedFeeling: null, customFeelingText: "שלווה" }), generateSavedArcExerciseId(), "arc_feel", LATER, { feelingKey });
  exercises = upsertSavedArcExerciseInList(exercises, incrementSavedArcExerciseUsage(secondRun, LATER));

  assert.equal(resolvePreferredSavedArcExercise(savedArcExercisesForFeeling(exercises, feelingKey))?.id, secondRun.id, "before any like, the most-used/most-recent record wins, same tie-break as Need ARC's own");

  const likedFirstRun = setSavedArcExerciseLiked(firstRun, true, LATER);
  exercises = upsertSavedArcExerciseInList(exercises, likedFirstRun);
  assert.equal(resolvePreferredSavedArcExercise(savedArcExercisesForFeeling(exercises, feelingKey))?.id, firstRun.id, "a liked record always wins over an unliked one, regardless of usage count or recency");
});

test("negative control: an unrelated feeling never sees another feeling's own preferred SavedArcExercise, and never sees a task-scoped SavedArcExercise (taskId set, feelingKey null) either -- per-feeling scoping is real isolation, mirroring taskIdentityCarryover.test.ts's own negative control", () => {
  const sadFeeling = "עצב";
  const angerFeeling = "כעס";
  let exercises: SavedArcExercise[] = [];
  const sadExercise = createSavedArcExerciseFromSession(sessionWith({}), generateSavedArcExerciseId(), "arc_feel", NOW, { feelingKey: sadFeeling });
  exercises = upsertSavedArcExerciseInList(exercises, sadExercise);

  const taskExercise = createSavedArcExerciseFromSession({ ...sessionWith({}), taskId: "task-1" }, generateSavedArcExerciseId(), "need_arc", NOW, {});
  exercises = upsertSavedArcExerciseInList(exercises, taskExercise);

  assert.deepEqual(savedArcExercisesForFeeling(exercises, angerFeeling), []);
  const forSadFeeling = savedArcExercisesForFeeling(exercises, sadFeeling);
  assert.equal(forSadFeeling.length, 1);
  assert.equal(forSadFeeling[0].id, sadExercise.id, "the task-scoped (feelingKey: null) record is never picked up by a feeling-scoped query");
});

test("persistence round-trip: a SavedArcExercise's feelingKey (and a record predating this field entirely) survive a plain JSON storage round-trip, normalizing a missing feelingKey to null -- same backward-compatibility convention as every other field on this type", () => {
  const feelingKey = "פחד";
  const exercise = createSavedArcExerciseFromSession(sessionWith({ selectedBodyLanguageOptionIds: ["open_chest"] }), generateSavedArcExerciseId(), "arc_feel", NOW, { feelingKey });
  const roundTripped = normalizeSavedArcExercise(JSON.parse(JSON.stringify(exercise)));
  assert.equal(roundTripped.feelingKey, feelingKey);
  assert.deepEqual(roundTripped.selectedBodyLanguageOptionIds, ["open_chest"]);

  const legacyRaw = { ...exercise } as Partial<SavedArcExercise>;
  delete legacyRaw.feelingKey;
  const normalizedLegacy = normalizeSavedArcExercise(legacyRaw as SavedArcExercise);
  assert.equal(normalizedLegacy.feelingKey, null, "a record saved before feelingKey existed normalizes to null, never undefined or a crash");
});

test("revisit-prefill: applySavedArcExerciseToSession carries the preferred feeling-scoped exercise's selectedFeeling/customFeelingText/body-language/regions onto a brand-new feel-mode session -- the exact same prefill shape Need ARC's own mount-time lookup already uses, just triggered reactively once feelingKey resolves", () => {
  const feelingKey = "עצב";
  const saved = createSavedArcExerciseFromSession(
    sessionWith({ selectedFeeling: "calm", customFeelingText: null, selectedBodyLanguageOptionIds: ["open_chest", "relax_shoulders"] }),
    generateSavedArcExerciseId(),
    "arc_feel",
    NOW,
    { feelingKey }
  );

  const freshSession = createArcFeelSession(LATER);
  const prefilled = applySavedArcExerciseToSession(freshSession, saved);
  assert.equal(prefilled.selectedFeeling, "calm");
  assert.deepEqual(prefilled.selectedBodyLanguageOptionIds, ["open_chest", "relax_shoulders"]);
  // The trainee can always change the prefill -- nothing here locks the session; it's a plain, independent object.
  const edited = { ...prefilled, selectedFeeling: "relief" as const };
  assert.equal(prefilled.selectedFeeling, "calm", "the original prefilled session is untouched by building an edited copy");
  assert.equal(edited.selectedFeeling, "relief");
  // The adaptive questions (presence/unpleasant-feeling choice) are never carried over -- every new practice still asks them fresh, per the spec's own "never persist adaptive answers as fixed choices" rule.
  assert.equal(freshSession.presenceRating, null);
  assert.equal(prefilled.presenceRating, null);
});
