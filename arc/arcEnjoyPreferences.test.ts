import test from "node:test";
import assert from "node:assert/strict";

import {
  incrementPreference,
  isLiked,
  pickWeightedBehavior,
  resolveAutoSelectedByPreference,
  resolvePreference,
  sortByPreferenceBoost,
  toggleLike,
  type ArcEnjoyPreference,
  type ArcEnjoyPreferenceCategory,
} from "./arcEnjoyPreferences.ts";

test("toggleLike creates a fresh entry at likeCount 1 when liking something with no prior entry, and leaves an unliked never-recorded entry simply absent", () => {
  const liked = toggleLike([], "task", "task-A", true, "2026-11-10T08:00:00.000Z");
  assert.equal(liked.length, 1);
  assert.equal(liked[0].likeCount, 1);
  assert.equal(isLiked(liked, "task", "task-A"), true);

  const stillEmpty = toggleLike([], "task", "task-B", false, "2026-11-10T08:00:00.000Z");
  assert.equal(stillEmpty.length, 0);
});

test("toggleLike flips an existing entry between likeCount 1 and 0, never removing the entry itself", () => {
  let prefs: ArcEnjoyPreference[] = toggleLike([], "exercise_session", "need_arc", true, "2026-11-10T08:00:00.000Z");
  assert.equal(isLiked(prefs, "exercise_session", "need_arc"), true);
  prefs = toggleLike(prefs, "exercise_session", "need_arc", false, "2026-11-11T08:00:00.000Z");
  assert.equal(isLiked(prefs, "exercise_session", "need_arc"), false);
  assert.equal(resolvePreference(prefs, "exercise_session", "need_arc")?.likeCount, 0, "unliking flips the count to 0, it does not delete the record");
  prefs = toggleLike(prefs, "exercise_session", "need_arc", true, "2026-11-12T08:00:00.000Z");
  assert.equal(isLiked(prefs, "exercise_session", "need_arc"), true, "re-liking after unliking must work (never a one-way toggle)");
});

test("toggleLike/isLiked never mix categories or ids -- liking one (category, id) pair never affects another", () => {
  let prefs: ArcEnjoyPreference[] = toggleLike([], "body_language", "open_hands", true, "2026-11-10T08:00:00.000Z");
  assert.equal(isLiked(prefs, "body_language", "open_chest"), false);
  assert.equal(isLiked(prefs, "manifest_behavior", "open_hands"), false, "same id, different category, must stay independent");
  prefs = toggleLike(prefs, "task", "task-A", true, "2026-11-10T08:00:00.000Z");
  assert.equal(isLiked(prefs, "body_language", "open_hands"), true, "liking an unrelated (category, id) must never affect an existing one");
});

test("incrementPreference never removes/zeroes an entry -- it only ever grows, creating a fresh entry at 1 if none exists", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPreference(prefs, "manifest_behavior", "b1", "2026-11-10T08:00:00.000Z");
  assert.equal(resolvePreference(prefs, "manifest_behavior", "b1")?.likeCount, 1);
  prefs = incrementPreference(prefs, "manifest_behavior", "b1", "2026-11-11T08:00:00.000Z");
  prefs = incrementPreference(prefs, "manifest_behavior", "b1", "2026-11-12T08:00:00.000Z");
  assert.equal(resolvePreference(prefs, "manifest_behavior", "b1")?.likeCount, 3);
  assert.equal(prefs.length, 1, "repeated increments of the SAME id must never create duplicate entries");
});

// --- sortByPreferenceBoost: never drops/duplicates, liked-first, ties preserve original order ---

test("sortByPreferenceBoost never drops, duplicates, or invents an entry -- the result is always a permutation of the input", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const prefs: ArcEnjoyPreference[] = incrementPreference([], "body_language", "c", "2026-11-10T08:00:00.000Z");
  const sorted = sortByPreferenceBoost(options, prefs, "body_language");
  assert.deepEqual(
    sorted.map((o) => o.id).slice().sort(),
    options.map((o) => o.id).slice().sort()
  );
  assert.equal(sorted.length, options.length);
});

test("sortByPreferenceBoost puts liked-more entries first, by likeCount desc", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "body_language", "c", "2026-11-10T08:00:00.000Z");
  prefs = incrementPreference(prefs, "body_language", "c", "2026-11-10T08:00:01.000Z");
  prefs = incrementPreference(prefs, "body_language", "a", "2026-11-10T08:00:02.000Z");
  const sorted = sortByPreferenceBoost(options, prefs, "body_language");
  assert.deepEqual(sorted.map((o) => o.id), ["c", "a", "b"]);
});

test("sortByPreferenceBoost preserves original catalog order among ties (including the all-never-liked case) -- 'keep allowing new options to be tried'", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(
    sortByPreferenceBoost(options, [], "body_language").map((o) => o.id),
    ["a", "b", "c"]
  );
});

test("Contextual Learning + ARC Urge task, Part C step 5: sortByPreferenceBoost's new 4th idOf parameter is optional, defaulting to the original .id-field read -- every pre-existing 3-arg call (the 3 tests above) is unaffected -- and a .key-keyed catalog (like CAPABILITY_FEELINGS) can pass an explicit idOf to sort correctly without an .id field at all", () => {
  const keyedOptions = [{ key: "a" }, { key: "b" }, { key: "c" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "urge_capability_positive_feeling", "b", "2026-11-10T08:00:00.000Z");
  prefs = incrementPreference(prefs, "urge_capability_positive_feeling", "b", "2026-11-10T08:00:01.000Z");
  const sorted = sortByPreferenceBoost(keyedOptions, prefs, "urge_capability_positive_feeling", (entry) => entry.key);
  assert.deepEqual(sorted.map((o) => o.key), ["b", "a", "c"]);
});

// --- resolveAutoSelectedByPreference: pick ONE winner for pre-selection, never a skip mechanism ---

test("resolveAutoSelectedByPreference returns null when nothing in the list has ever been liked -- the caller must fall back to whatever it already had, never inventing a winner", () => {
  const options = [{ id: "a" }, { id: "b" }];
  assert.equal(resolveAutoSelectedByPreference(options, [], "body_language", (o) => o.id), null);
});

test("resolveAutoSelectedByPreference picks the strictly highest likeCount", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "body_language", "b", "2026-11-10T08:00:00.000Z");
  prefs = incrementPreference(prefs, "body_language", "c", "2026-11-10T08:00:01.000Z");
  prefs = incrementPreference(prefs, "body_language", "c", "2026-11-10T08:00:02.000Z");
  assert.deepEqual(resolveAutoSelectedByPreference(options, prefs, "body_language", (o) => o.id), { id: "c" });
});

test("resolveAutoSelectedByPreference breaks a likeCount tie by the LATEST updatedAt -- 'the last option that received a like,' never catalog order", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "body_language", "a", "2026-11-10T08:00:05.000Z");
  prefs = incrementPreference(prefs, "body_language", "b", "2026-11-10T08:00:01.000Z");
  // a and b are now tied at likeCount 1, but a's own like came LATER -- a must win, even though b sits earlier in the catalog.
  assert.deepEqual(resolveAutoSelectedByPreference(options, prefs, "body_language", (o) => o.id), { id: "a" });
});

test("resolveAutoSelectedByPreference: a later like on the previously-trailing option flips the winner, even without changing likeCount", () => {
  const options = [{ id: "a" }, { id: "b" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "body_language", "a", "2026-11-10T08:00:00.000Z");
  prefs = incrementPreference(prefs, "body_language", "b", "2026-11-10T08:00:01.000Z");
  assert.deepEqual(resolveAutoSelectedByPreference(options, prefs, "body_language", (o) => o.id), { id: "b" }, "both at likeCount 1, but b's like is the more recent one");
});

test("resolveAutoSelectedByPreference never considers a likeCount-0 entry a candidate, even when every other entry is also 0 -- stays null rather than picking the first catalog item", () => {
  const options = [{ id: "a" }, { id: "b" }];
  const prefs: ArcEnjoyPreference[] = [
    { category: "body_language", id: "a", likeCount: 0, updatedAt: "2026-11-10T08:00:00.000Z" },
    { category: "body_language", id: "b", likeCount: 0, updatedAt: "2026-11-10T08:00:01.000Z" },
  ];
  assert.equal(resolveAutoSelectedByPreference(options, prefs, "body_language", (o) => o.id), null);
});

test("resolveAutoSelectedByPreference accepts a custom idOf extractor and respects the category boundary -- never picks up a same-id entry from a different category", () => {
  const feelings = [{ key: "calm" }, { key: "hope" }];
  let prefs: ArcEnjoyPreference[] = incrementPreference([], "manifest_behavior", "hope", "2026-11-10T08:00:00.000Z");
  assert.equal(resolveAutoSelectedByPreference(feelings, prefs, "body_language", (f) => f.key), null, "the like was recorded under a different category -- body_language must see no winner");
  prefs = incrementPreference(prefs, "body_language", "hope", "2026-11-10T08:00:01.000Z");
  assert.deepEqual(resolveAutoSelectedByPreference(feelings, prefs, "body_language", (f) => f.key), { key: "hope" });
});

// --- pickWeightedBehavior: boosted but never exclusive ---

test("pickWeightedBehavior returns null for an empty list", () => {
  assert.equal(pickWeightedBehavior([], []), null);
});

test("pickWeightedBehavior with no preferences at all picks uniformly -- every behavior has an equal, nonzero share", () => {
  const behaviors = [{ id: "b1" }, { id: "b2" }];
  // Weight is 1 each (likeCount 0 + 1), total weight 2 -- draw 0 -> b1, draw 1 -> b2.
  assert.equal(pickWeightedBehavior(behaviors, [], () => 0)?.id, "b1");
  assert.equal(pickWeightedBehavior(behaviors, [], () => 1)?.id, "b2");
});

test("pickWeightedBehavior gives a liked behavior a larger share of the draw while an unliked one keeps a real, nonzero share", () => {
  const behaviors = [{ id: "liked" }, { id: "unliked" }];
  let prefs: ArcEnjoyPreference[] = [];
  for (let i = 0; i < 4; i++) prefs = incrementPreference(prefs, "manifest_behavior", "liked", "2026-11-10T08:00:00.000Z");
  // weights: liked = 4 + 1 = 5, unliked = 0 + 1 = 1, total = 6.
  let pickedUnlikedTotal = 0;
  const totalTrials = 6;
  for (let draw = 0; draw < totalTrials; draw++) {
    const picked = pickWeightedBehavior(behaviors, prefs, () => draw);
    if (picked?.id === "unliked") pickedUnlikedTotal++;
  }
  assert.equal(pickedUnlikedTotal, 1, "exactly one of the 6 possible draws (the last one) should land on the unliked behavior, matching its 1-of-6 weight share");

  // The unliked behavior must still be reachable -- never a zero-probability option.
  assert.equal(pickWeightedBehavior(behaviors, prefs, () => 5)?.id, "unliked");
});

// --- Presence/Encoding Upgrade task, Part C: the new "mantra" category is a plain, UNSCOPED user of the SAME generic functions, confirming nothing here needed to change for it ---

test("incrementPreference/sortByPreferenceBoost/isLiked all work for the new \"mantra\" category exactly like every other category -- this is confirmation, not new logic", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPreference(prefs, "mantra", "m1", "2026-11-10T08:00:00.000Z");
  prefs = incrementPreference(prefs, "mantra", "m1", "2026-11-11T08:00:00.000Z");
  prefs = incrementPreference(prefs, "mantra", "m2", "2026-11-12T08:00:00.000Z");
  assert.equal(resolvePreference(prefs, "mantra", "m1")?.likeCount, 2);
  assert.equal(isLiked(prefs, "mantra", "m1"), true);
  assert.equal(isLiked(prefs, "mantra", "m3"), false, "a mantra never liked has no entry at all, and is correctly reported as not liked");

  const sorted = sortByPreferenceBoost([{ id: "m2" }, { id: "m1" }, { id: "m3" }], prefs, "mantra");
  assert.deepEqual(sorted.map((entry) => entry.id), ["m1", "m2", "m3"], "ranked strictly by likeCount desc (m1=2, m2=1, m3=0), ties broken by original order");
});

test("mantra likes never collide with any other category's own entries, even for the SAME literal id", () => {
  let prefs: ArcEnjoyPreference[] = [];
  prefs = incrementPreference(prefs, "mantra", "shared-id", "2026-11-10T08:00:00.000Z");
  assert.equal(isLiked(prefs, "manifest_behavior", "shared-id"), false);
  assert.equal(isLiked(prefs, "mantra", "shared-id"), true);
});

// --- Contextual Learning + ARC Urge task, Part A: the 4 new categories are plain users of the SAME generic functions, confirming nothing here needed to change for them ---
// ARC Method Upgrade task, Part B: task_mantra joins the same coverage -- a 5th plain user of the exact same generic functions.

test("urge_capability_positive_feeling / urge_acceptance_positive_feeling / posfeel_body_language / posfeel_mantra / task_mantra all work with the existing generic functions and never collide with each other or any pre-existing category, even for the SAME literal id", () => {
  const newCategories: ArcEnjoyPreferenceCategory[] = [
    "urge_capability_positive_feeling",
    "urge_acceptance_positive_feeling",
    "posfeel_body_language",
    "posfeel_mantra",
    "task_mantra",
  ];
  let prefs: ArcEnjoyPreference[] = [];
  for (const category of newCategories) {
    prefs = incrementPreference(prefs, category, "shared-id", "2026-11-10T08:00:00.000Z");
  }
  for (const category of newCategories) {
    assert.equal(isLiked(prefs, category, "shared-id"), true);
    assert.equal(resolvePreference(prefs, category, "shared-id")?.likeCount, 1);
  }
  assert.equal(isLiked(prefs, "mantra", "shared-id"), false, "none of the 4 new categories' likes leak into the pre-existing unscoped mantra category");

  const sorted = sortByPreferenceBoost([{ id: "a" }, { id: "b" }], prefs, "posfeel_mantra");
  assert.deepEqual(sorted.map((entry) => entry.id), ["a", "b"], "neither option has a posfeel_mantra entry yet, so original order is preserved");
});
