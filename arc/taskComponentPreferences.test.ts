import test from "node:test";
import assert from "node:assert/strict";

import type { ArcEnjoyPreference } from "./arcEnjoyPreferences.ts";
import {
  incrementTaskPreference,
  isTaskPreferenceLiked,
  resolveTaskAutoSelectedByPreference,
  resolveTaskPreferenceLikeCount,
  sortTaskScopedByPreferenceBoost,
  taskComponentPreferenceId,
} from "./taskComponentPreferences.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("taskComponentPreferenceId builds a plain taskIdentityId:componentId composite", () => {
  assert.equal(taskComponentPreferenceId("identity-1", "open_hands"), "identity-1:open_hands");
});

test("incrementTaskPreference/resolveTaskPreferenceLikeCount/isTaskPreferenceLiked accumulate independently per task identity, never colliding across identities for the SAME componentId", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "open_hands", NOW);
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "open_hands", NOW);
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-2", "open_hands", NOW);

  assert.equal(resolveTaskPreferenceLikeCount(prefs, "task_body_language", "identity-1", "open_hands"), 2);
  assert.equal(resolveTaskPreferenceLikeCount(prefs, "task_body_language", "identity-2", "open_hands"), 1);
  assert.equal(isTaskPreferenceLiked(prefs, "task_body_language", "identity-1", "open_hands"), true);
  assert.equal(isTaskPreferenceLiked(prefs, "task_body_language", "identity-3", "open_hands"), false, "an identity that never liked this component must read as not liked, never inventing a zero-count entry");
});

test("task-scoped preferences never collide with the pre-existing, non-task-scoped 'body_language' category sharing the same flat list", () => {
  let prefs: ArcEnjoyPreference[] = [{ category: "body_language", id: "identity-1:open_hands", likeCount: 99, updatedAt: NOW }];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "open_hands", NOW);
  assert.equal(resolveTaskPreferenceLikeCount(prefs, "task_body_language", "identity-1", "open_hands"), 1, "the task-scoped category's own entry must be independent of a same-id entry under the plain, global category");
});

test("sortTaskScopedByPreferenceBoost boosts liked-first by likeCount desc, ties preserve original catalog order -- a stable permutation, never a filter", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "c", NOW);
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "c", NOW);
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "a", NOW);

  const sorted = sortTaskScopedByPreferenceBoost(options, prefs, "task_body_language", "identity-1", (option) => option.id);
  assert.deepEqual(sorted.map((option) => option.id), ["c", "a", "b"]);
});

test("sortTaskScopedByPreferenceBoost is scoped per identity -- the SAME component's likes for a different task identity never bleed into this identity's own ordering", () => {
  const options = [{ id: "a" }, { id: "b" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-2", "b", NOW);
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-2", "b", NOW);

  const sorted = sortTaskScopedByPreferenceBoost(options, prefs, "task_body_language", "identity-1", (option) => option.id);
  assert.deepEqual(sorted.map((option) => option.id), ["a", "b"], "identity-1 never liked anything, so the original order must be preserved regardless of identity-2's own likes");
});

test("sortTaskScopedByPreferenceBoost accepts a custom idOf extractor -- e.g. a catalog entry keyed by .key rather than .id", () => {
  const feelings = [{ key: "calm" }, { key: "hope" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_positive_feeling", "identity-1", "hope", NOW);

  const sorted = sortTaskScopedByPreferenceBoost(feelings, prefs, "task_positive_feeling", "identity-1", (entry) => entry.key);
  assert.deepEqual(sorted.map((entry) => entry.key), ["hope", "calm"]);
});

test("resolveTaskAutoSelectedByPreference returns null for this identity when nothing has ever been liked, even when a DIFFERENT identity has a clear winner", () => {
  const options = [{ id: "a" }, { id: "b" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-2", "b", NOW);
  assert.equal(resolveTaskAutoSelectedByPreference(options, prefs, "task_body_language", "identity-1", (o) => o.id), null);
});

test("resolveTaskAutoSelectedByPreference picks this identity's own highest-likeCount option, ties broken by the latest like", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "a", "2026-01-05T12:00:00.000Z");
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "b", "2026-01-05T12:00:01.000Z");
  assert.deepEqual(resolveTaskAutoSelectedByPreference(options, prefs, "task_body_language", "identity-1", (o) => o.id), { id: "b" }, "tied at likeCount 1, but b's like is the more recent one");

  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "c", "2026-01-05T12:00:02.000Z");
  prefs = incrementTaskPreference(prefs, "task_body_language", "identity-1", "c", "2026-01-05T12:00:03.000Z");
  assert.deepEqual(resolveTaskAutoSelectedByPreference(options, prefs, "task_body_language", "identity-1", (o) => o.id), { id: "c" }, "c now strictly leads with likeCount 2");
});
