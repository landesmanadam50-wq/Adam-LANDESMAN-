import test from "node:test";
import assert from "node:assert/strict";

import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  incrementPositiveFeelingPreference,
  isPositiveFeelingPreferenceLiked,
  POSITIVE_FEELING_GENERAL_KEY,
  positiveFeelingComponentPreferenceId,
  resolvePositiveFeelingAutoSelectedByPreference,
  resolvePositiveFeelingKey,
  resolvePositiveFeelingPreferenceLikeCount,
  sortPositiveFeelingScopedByPreferenceBoost,
} from "./positiveFeelingComponentPreferences.ts";
import { incrementFeelingPreference } from "./feelingComponentPreferences.ts";
import { incrementTaskPreference } from "./taskComponentPreferences.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("resolvePositiveFeelingKey prefers the catalog selection, falls back to trimmed custom text, falls back to the general bucket", () => {
  assert.equal(resolvePositiveFeelingKey("ביטחון", "משהו אחר"), "ביטחון");
  assert.equal(resolvePositiveFeelingKey(null, "  רוגע  "), "רוגע");
  assert.equal(resolvePositiveFeelingKey(null, "   "), POSITIVE_FEELING_GENERAL_KEY);
  assert.equal(resolvePositiveFeelingKey(null, null), POSITIVE_FEELING_GENERAL_KEY);
});

test("positiveFeelingComponentPreferenceId builds a plain positiveFeelingKey:componentId composite", () => {
  assert.equal(positiveFeelingComponentPreferenceId("ביטחון", "open_hands"), "ביטחון:open_hands");
});

test("incrementPositiveFeelingPreference/resolvePositiveFeelingPreferenceLikeCount/isPositiveFeelingPreferenceLiked accumulate independently per positive feeling, never colliding across feelings for the SAME componentId", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "open_hands", NOW);
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "open_hands", NOW);
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "רוגע", "open_hands", NOW);

  assert.equal(resolvePositiveFeelingPreferenceLikeCount(prefs, "posfeel_body_language", "ביטחון", "open_hands"), 2);
  assert.equal(resolvePositiveFeelingPreferenceLikeCount(prefs, "posfeel_body_language", "רוגע", "open_hands"), 1);
  assert.equal(isPositiveFeelingPreferenceLiked(prefs, "posfeel_body_language", "ביטחון", "open_hands"), true);
  assert.equal(isPositiveFeelingPreferenceLiked(prefs, "posfeel_body_language", "שמחה", "open_hands"), false, "a positive feeling that never liked this component must read as not liked, never inventing a zero-count entry");
});

test("the general bucket (no positive feeling given) accumulates its own likes, independent of any specifically-chosen positive feeling", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_mantra", POSITIVE_FEELING_GENERAL_KEY, "m1", NOW);
  assert.equal(resolvePositiveFeelingPreferenceLikeCount(prefs, "posfeel_mantra", POSITIVE_FEELING_GENERAL_KEY, "m1"), 1);
  assert.equal(resolvePositiveFeelingPreferenceLikeCount(prefs, "posfeel_mantra", "ביטחון", "m1"), 0);
});

test("positive-feeling-scoped preferences never collide with the pre-existing plain, task-scoped, or NEGATIVE-feeling-scoped categories, despite sharing the same flat list and even an identical raw key string", () => {
  let prefs: ArcEnjoyPreference[] = [{ category: "body_language", id: "ביטחון:open_hands", likeCount: 99, updatedAt: NOW }];
  prefs = incrementTaskPreference(prefs, "task_body_language", "ביטחון", "open_hands", NOW);
  prefs = incrementFeelingPreference(prefs, "feel_body_language", "ביטחון", "open_hands", NOW);
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "open_hands", NOW);
  assert.equal(
    resolvePositiveFeelingPreferenceLikeCount(prefs, "posfeel_body_language", "ביטחון", "open_hands"),
    1,
    "the positive-feeling-scoped category's own entry must be independent of same-id entries under any other category"
  );
});

test("sortPositiveFeelingScopedByPreferenceBoost boosts liked-first by likeCount desc, ties preserve original catalog order -- a stable permutation, never a filter", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "c", NOW);
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "c", NOW);
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "a", NOW);

  const sorted = sortPositiveFeelingScopedByPreferenceBoost(options, prefs, "posfeel_body_language", "ביטחון", (option) => option.id);
  assert.deepEqual(sorted.map((option) => option.id), ["c", "a", "b"]);
  assert.equal(sorted.length, options.length, "must always be a permutation, never a filter");
});

test("resolvePositiveFeelingAutoSelectedByPreference returns null for this positive feeling when nothing has ever been liked, even when a DIFFERENT positive feeling has a clear winner", () => {
  const options = [{ id: "a" }, { id: "b" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "רוגע", "b", NOW);
  assert.equal(resolvePositiveFeelingAutoSelectedByPreference(options, prefs, "posfeel_body_language", "ביטחון", (o) => o.id), null);
});

test("resolvePositiveFeelingAutoSelectedByPreference picks this positive feeling's own highest-likeCount option, ties broken by the latest like", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "a", "2026-01-05T12:00:00.000Z");
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "b", "2026-01-05T12:00:01.000Z");
  assert.deepEqual(resolvePositiveFeelingAutoSelectedByPreference(options, prefs, "posfeel_body_language", "ביטחון", (o) => o.id), { id: "b" }, "tied at likeCount 1, but b's like is the more recent one");

  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "c", "2026-01-05T12:00:02.000Z");
  prefs = incrementPositiveFeelingPreference(prefs, "posfeel_body_language", "ביטחון", "c", "2026-01-05T12:00:03.000Z");
  assert.deepEqual(resolvePositiveFeelingAutoSelectedByPreference(options, prefs, "posfeel_body_language", "ביטחון", (o) => o.id), { id: "c" }, "c now strictly leads with likeCount 2");
});
