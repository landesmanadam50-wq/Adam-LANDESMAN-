import test from "node:test";
import assert from "node:assert/strict";

import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  composeScopedPreferenceId,
  incrementScopedPreference,
  isScopedPreferenceLiked,
  POSITIVE_FEELING_GENERAL_KEY,
  resolvePositiveFeelingKey,
  resolveScopedAutoSelectedByPreference,
  resolveScopedPreferenceLikeCount,
  sortScopedByPreferenceBoost,
} from "./scopedPreferences.ts";
import type { PreferenceScope } from "./scopedPreferences.ts";

const NOW = "2026-01-05T12:00:00.000Z";

// MethodUnify task: this file replaces arc/taskComponentPreferences.test.ts,
// arc/feelingComponentPreferences.test.ts, and
// arc/positiveFeelingComponentPreferences.test.ts -- the same invariants
// those 3 near-identical files each verified for their own (now-deleted)
// wrapper module, parametrized here over a handful of concrete scope
// kinds instead of copy-pasted per module.

const SCOPE_CASES: { kind: string; a: string; b: string; category: ArcEnjoyPreference["category"] }[] = [
  { kind: "task", a: "identity-1", b: "identity-2", category: "task_body_language" },
  { kind: "feeling", a: "תסכול", b: "עצב", category: "feel_body_language" },
  { kind: "positiveFeeling", a: "ביטחון", b: "רוגע", category: "posfeel_body_language" },
  { kind: "ability", a: "identity-1", b: "identity-2", category: "ability_body_language" },
];

test("composeScopedPreferenceId builds a plain scopeId:componentId composite, ignoring scope.kind entirely -- load-bearing for backward compat with every id already accumulated under the 3 predecessor modules", () => {
  assert.equal(composeScopedPreferenceId({ kind: "task", id: "identity-1" }, "open_hands"), "identity-1:open_hands");
  assert.equal(composeScopedPreferenceId({ kind: "feeling", id: "תסכול" }, "open_hands"), "תסכול:open_hands");
  assert.equal(composeScopedPreferenceId({ kind: "anything-at-all", id: "x" }, "y"), "x:y", "scope.kind never changes the composed string");
});

for (const { kind, a, b, category } of SCOPE_CASES) {
  test(`[${kind}] incrementScopedPreference/resolveScopedPreferenceLikeCount/isScopedPreferenceLiked accumulate independently per scope id, never colliding across scope ids for the SAME componentId`, () => {
    const scopeA: PreferenceScope = { kind, id: a };
    const scopeB: PreferenceScope = { kind, id: b };
    let prefs: ArcEnjoyPreference[] = [];
    prefs = incrementScopedPreference(prefs, category, scopeA, "open_hands", NOW);
    prefs = incrementScopedPreference(prefs, category, scopeA, "open_hands", NOW);
    prefs = incrementScopedPreference(prefs, category, scopeB, "open_hands", NOW);

    assert.equal(resolveScopedPreferenceLikeCount(prefs, category, scopeA, "open_hands"), 2);
    assert.equal(resolveScopedPreferenceLikeCount(prefs, category, scopeB, "open_hands"), 1);
    assert.equal(isScopedPreferenceLiked(prefs, category, scopeA, "open_hands"), true);
    assert.equal(isScopedPreferenceLiked(prefs, category, { kind, id: "never-liked-anything" }, "open_hands"), false, "a scope that never liked this component must read as not liked, never inventing a zero-count entry");
  });

  test(`[${kind}] scoped preferences never collide with the pre-existing, non-scoped 'body_language' category sharing the same flat list, even with an identical raw id string`, () => {
    const scope: PreferenceScope = { kind, id: a };
    let prefs: ArcEnjoyPreference[] = [{ category: "body_language", id: `${a}:open_hands`, likeCount: 99, updatedAt: NOW }];
    prefs = incrementScopedPreference(prefs, category, scope, "open_hands", NOW);
    assert.equal(resolveScopedPreferenceLikeCount(prefs, category, scope, "open_hands"), 1, "the scoped category's own entry must be independent of a same-id entry under the plain, global category");
  });

  test(`[${kind}] sortScopedByPreferenceBoost boosts liked-first by likeCount desc, ties preserve original catalog order -- a stable permutation, never a filter, and scoped per id`, () => {
    const scope: PreferenceScope = { kind, id: a };
    const otherScope: PreferenceScope = { kind, id: b };
    const options = [{ id: "x" }, { id: "y" }, { id: "z" }];
    let prefs: ArcEnjoyPreference[] = [];
    prefs = incrementScopedPreference(prefs, category, scope, "z", NOW);
    prefs = incrementScopedPreference(prefs, category, scope, "z", NOW);
    prefs = incrementScopedPreference(prefs, category, scope, "x", NOW);
    prefs = incrementScopedPreference(prefs, category, otherScope, "y", NOW);
    prefs = incrementScopedPreference(prefs, category, otherScope, "y", NOW);

    const sorted = sortScopedByPreferenceBoost(options, prefs, category, scope, (option) => option.id);
    assert.deepEqual(sorted.map((option) => option.id), ["z", "x", "y"], "this scope's own likes decide the order; the OTHER scope's heavier like on 'y' must never bleed in");
    assert.equal(sorted.length, options.length, "must always be a permutation, never a filter");
  });

  test(`[${kind}] resolveScopedAutoSelectedByPreference returns null when nothing has ever been liked for this scope, even when a DIFFERENT scope id has a clear winner, and otherwise picks the highest-likeCount option (ties broken by the latest like)`, () => {
    const scope: PreferenceScope = { kind, id: a };
    const otherScope: PreferenceScope = { kind, id: b };
    const options = [{ id: "x" }, { id: "y" }, { id: "z" }];
    let prefs: ArcEnjoyPreference[] = [];
    prefs = incrementScopedPreference(prefs, category, otherScope, "y", NOW);
    assert.equal(resolveScopedAutoSelectedByPreference(options, prefs, category, scope, (o) => o.id), null);

    prefs = incrementScopedPreference(prefs, category, scope, "x", "2026-01-05T12:00:00.000Z");
    prefs = incrementScopedPreference(prefs, category, scope, "y", "2026-01-05T12:00:01.000Z");
    assert.deepEqual(resolveScopedAutoSelectedByPreference(options, prefs, category, scope, (o) => o.id), { id: "y" }, "tied at likeCount 1, but y's like is the more recent one");

    prefs = incrementScopedPreference(prefs, category, scope, "z", "2026-01-05T12:00:02.000Z");
    prefs = incrementScopedPreference(prefs, category, scope, "z", "2026-01-05T12:00:03.000Z");
    assert.deepEqual(resolveScopedAutoSelectedByPreference(options, prefs, category, scope, (o) => o.id), { id: "z" }, "z now strictly leads with likeCount 2");
  });
}

test("sortScopedByPreferenceBoost accepts a custom idOf extractor -- e.g. a catalog entry keyed by .key rather than .id", () => {
  const feelings = [{ key: "calm" }, { key: "hope" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "task_positive_feeling", { kind: "task", id: "identity-1" }, "hope", NOW);

  const sorted = sortScopedByPreferenceBoost(feelings, prefs, "task_positive_feeling", { kind: "task", id: "identity-1" }, (entry) => entry.key);
  assert.deepEqual(sorted.map((entry) => entry.key), ["hope", "calm"]);
});

test("two different scope KINDS with the exact same raw scope id and componentId never collide, since the category itself (not the kind label) is what actually separates every consumer's data in the one flat list", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementScopedPreference(prefs, "task_body_language", { kind: "task", id: "ביטחון" }, "open_hands", NOW);
  prefs = incrementScopedPreference(prefs, "feel_body_language", { kind: "feeling", id: "ביטחון" }, "open_hands", NOW);
  prefs = incrementScopedPreference(prefs, "posfeel_body_language", { kind: "positiveFeeling", id: "ביטחון" }, "open_hands", NOW);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "task_body_language", { kind: "task", id: "ביטחון" }, "open_hands"), 1);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "feel_body_language", { kind: "feeling", id: "ביטחון" }, "open_hands"), 1);
  assert.equal(resolveScopedPreferenceLikeCount(prefs, "posfeel_body_language", { kind: "positiveFeeling", id: "ביטחון" }, "open_hands"), 1);
});

test("resolvePositiveFeelingKey prefers the catalog selection, falls back to trimmed custom text, falls back to the general bucket", () => {
  assert.equal(resolvePositiveFeelingKey("ביטחון", "משהו אחר"), "ביטחון");
  assert.equal(resolvePositiveFeelingKey(null, "  רוגע  "), "רוגע");
  assert.equal(resolvePositiveFeelingKey(null, "   "), POSITIVE_FEELING_GENERAL_KEY);
  assert.equal(resolvePositiveFeelingKey(null, null), POSITIVE_FEELING_GENERAL_KEY);
});
