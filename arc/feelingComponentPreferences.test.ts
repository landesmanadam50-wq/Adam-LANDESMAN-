import test from "node:test";
import assert from "node:assert/strict";

import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  feelingComponentPreferenceId,
  incrementFeelingPreference,
  isFeelingPreferenceLiked,
  resolveFeelingAutoSelectedByPreference,
  resolveFeelingPreferenceLikeCount,
  sortFeelingScopedByPreferenceBoost,
} from "./feelingComponentPreferences.ts";
import { ARC_FEEL_GENERAL_KEY } from "./arcFeel.ts";
import { incrementTaskPreference } from "./taskComponentPreferences.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("feelingComponentPreferenceId builds a plain feelingKey:componentId composite", () => {
  assert.equal(feelingComponentPreferenceId("תסכול", "open_hands"), "תסכול:open_hands");
});

test("incrementFeelingPreference/resolveFeelingPreferenceLikeCount/isFeelingPreferenceLiked accumulate independently per feeling, never colliding across feelings for the SAME componentId", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "open_hands", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "open_hands", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "עצב", "open_hands", NOW);

  assert.equal(resolveFeelingPreferenceLikeCount(prefs, "feel_body_language", "תסכול", "open_hands"), 2);
  assert.equal(resolveFeelingPreferenceLikeCount(prefs, "feel_body_language", "עצב", "open_hands"), 1);
  assert.equal(isFeelingPreferenceLiked(prefs, "feel_body_language", "תסכול", "open_hands"), true);
  assert.equal(isFeelingPreferenceLiked(prefs, "feel_body_language", "שמחה", "open_hands"), false, "a feeling that never liked this component must read as not liked, never inventing a zero-count entry");
});

test("the general ARC Feel bucket (no feeling name given) accumulates its own likes, independent of any specifically-named feeling", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementFeelingPreference(prefs, "feel_positive_feeling", ARC_FEEL_GENERAL_KEY, "calm", NOW);
  assert.equal(resolveFeelingPreferenceLikeCount(prefs, "feel_positive_feeling", ARC_FEEL_GENERAL_KEY, "calm"), 1);
  assert.equal(resolveFeelingPreferenceLikeCount(prefs, "feel_positive_feeling", "תסכול", "calm"), 0);
});

test("feeling-scoped preferences never collide with the pre-existing, non-feeling-scoped 'body_language' category OR the task-scoped 'task_body_language' category, despite sharing the same flat list and even an identical raw key string", () => {
  let prefs: ArcEnjoyPreference[] = [{ category: "body_language", id: "תסכול:open_hands", likeCount: 99, updatedAt: NOW }];
  prefs = incrementTaskPreference(prefs, "task_body_language", "תסכול", "open_hands", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "open_hands", NOW);
  assert.equal(resolveFeelingPreferenceLikeCount(prefs, "feel_body_language", "תסכול", "open_hands"), 1, "the feeling-scoped category's own entry must be independent of same-id entries under the plain or task-scoped categories");
});

test("sortFeelingScopedByPreferenceBoost boosts liked-first by likeCount desc, ties preserve original catalog order -- a stable permutation, never a filter", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "c", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "c", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "a", NOW);

  const sorted = sortFeelingScopedByPreferenceBoost(options, prefs, "feel_body_language", "תסכול", (option) => option.id);
  assert.deepEqual(sorted.map((option) => option.id), ["c", "a", "b"]);
  assert.equal(sorted.length, options.length, "must always be a permutation, never a filter");
});

test("resolveFeelingAutoSelectedByPreference returns null for this feeling when nothing has ever been liked, even when a DIFFERENT feeling has a clear winner", () => {
  const options = [{ id: "a" }, { id: "b" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "עצב", "b", NOW);
  assert.equal(resolveFeelingAutoSelectedByPreference(options, prefs, "feel_body_language", "תסכול", (o) => o.id), null);
});

test("resolveFeelingAutoSelectedByPreference picks this feeling's own highest-likeCount option, ties broken by the latest like -- 'the last option that received a like'", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "a", "2026-01-05T12:00:00.000Z");
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "b", "2026-01-05T12:00:01.000Z");
  assert.deepEqual(resolveFeelingAutoSelectedByPreference(options, prefs, "feel_body_language", "תסכול", (o) => o.id), { id: "b" }, "tied at likeCount 1, but b's like is the more recent one");

  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "c", "2026-01-05T12:00:02.000Z");
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "תסכול", "c", "2026-01-05T12:00:03.000Z");
  assert.deepEqual(resolveFeelingAutoSelectedByPreference(options, prefs, "feel_body_language", "תסכול", (o) => o.id), { id: "c" }, "c now strictly leads with likeCount 2");
});
