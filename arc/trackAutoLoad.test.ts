import test from "node:test";
import assert from "node:assert/strict";

import { resolveTrackAutoLoad } from "./trackAutoLoad.ts";
import { createEmotionTrack, createInterferingEmotion } from "./emotionTrack.ts";
import { createMotivationDifficulty, createMotivationTrack } from "./motivationTrack.ts";

const NOW = "2026-11-30T10:00:00.000Z";

test("resolveTrackAutoLoad: neither track set -- every field is empty/blank, never inventing data", () => {
  const result = resolveTrackAutoLoad(null, null, null, null);
  assert.deepEqual(result, { contractionRegions: [], heavinessRegions: [], openingRegions: [], positiveEmotionText: "", mantraText: "" });
});

// --- end-to-end sequence: a fully-defined EmotionTrack -> the exact
// fields a practice session should auto-load, for both the negative-
// interferer path and the positive-reinforcement path. ---

test("resolveTrackAutoLoad (EmotionTrack, interferer path): pulls the CHOSEN interferer's own contraction/heaviness regions, the track's supportiveOpeningRegions, the track's positive emotion, and its first custom mantra", () => {
  const anxietyInterferer = createInterferingEmotion(
    "i-anxiety",
    "חרדה",
    [],
    [{ region: "scanChest", side: "left" }],
    [{ region: "feet", side: "right", state: "closedness" }]
  );
  const sadnessInterferer = createInterferingEmotion("i-sadness", "עצב", [], [{ region: "palms", side: null }], []);
  const track = createEmotionTrack(
    "t1",
    {
      name: "רוגע",
      targetPositiveEmotion: "רוגע",
      interferingEmotions: [anxietyInterferer, sadnessInterferer],
      customMantras: ["אני בטוח ורגוע", "אני נושם עמוק"],
      supportiveOpeningRegions: [{ region: "scanChest", side: "right", role: "opening_and_supportive" }],
    },
    NOW
  );

  const result = resolveTrackAutoLoad(track, "i-anxiety", null, null);
  assert.deepEqual(result.contractionRegions, [{ region: "scanChest", side: "left" }]);
  assert.deepEqual(result.heavinessRegions, [{ region: "feet", side: "right", state: "closedness" }]);
  assert.deepEqual(result.openingRegions, [{ region: "scanChest", side: "right", role: "opening_and_supportive" }]);
  assert.equal(result.positiveEmotionText, "רוגע");
  assert.equal(result.mantraText, "אני בטוח ורגוע");

  // Choosing the OTHER interferer swaps only the body-region fields --
  // the track-level positive emotion/mantra/supportive regions are the
  // same regardless of which negative emotion was picked.
  const otherResult = resolveTrackAutoLoad(track, "i-sadness", null, null);
  assert.deepEqual(otherResult.contractionRegions, [{ region: "palms", side: null }]);
  assert.deepEqual(otherResult.heavinessRegions, []);
  assert.equal(otherResult.positiveEmotionText, "רוגע");
});

test("resolveTrackAutoLoad (EmotionTrack, positive-reinforcement path -- emotionInterfererId null): resolves ONLY the track-level supportive regions/positive emotion/mantra, never any interferer's own contraction/heaviness data", () => {
  const interferer = createInterferingEmotion("i1", "חרדה", [], [{ region: "scanChest", side: "left" }], [{ region: "feet", side: "right", state: "heaviness" }]);
  const track = createEmotionTrack(
    "t1",
    {
      name: "רוגע",
      targetPositiveEmotion: "רוגע",
      interferingEmotions: [interferer],
      customMantras: ["אני בטוח ורגוע"],
      supportiveOpeningRegions: [{ region: "scanChest", side: "right", role: "opening_and_supportive" }],
    },
    NOW
  );
  const result = resolveTrackAutoLoad(track, null, null, null);
  assert.deepEqual(result.contractionRegions, []);
  assert.deepEqual(result.heavinessRegions, []);
  assert.deepEqual(result.openingRegions, [{ region: "scanChest", side: "right", role: "opening_and_supportive" }]);
  assert.equal(result.positiveEmotionText, "רוגע");
  assert.equal(result.mantraText, "אני בטוח ורגוע");
});

test("resolveTrackAutoLoad: a track with no positive emotion/mantra defined leaves those fields blank, never inventing one", () => {
  const track = createEmotionTrack("t1", { name: "רוגע" }, NOW);
  const result = resolveTrackAutoLoad(track, null, null, null);
  assert.equal(result.positiveEmotionText, "");
  assert.equal(result.mantraText, "");
});

// --- end-to-end sequence: a fully-defined MotivationTrack -> the exact
// fields a practice session should auto-load, mirroring the EmotionTrack
// coverage above. ---

test("resolveTrackAutoLoad (MotivationTrack, difficulty path): pulls the CHOSEN difficulty's own contraction/heaviness regions, the track's supportiveOpeningRegions, its first supportiveEmotionLabel as the positive emotion, and its first mantra", () => {
  const difficulty = createMotivationDifficulty(
    "d-start",
    "קשה לי להתחיל",
    [],
    [{ region: "palms", side: "left" }],
    [{ region: "feet", side: null, state: "heaviness_and_closedness" }]
  );
  const track = createMotivationTrack(
    "m1",
    {
      name: "פעילות גופנית",
      difficulties: [difficulty],
      supportiveEmotionLabels: ["גאווה", "סיפוק"],
      supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening" }],
      mantras: ["אני מתחיל בקטן", "כל צעד סופר"],
    },
    NOW
  );
  const result = resolveTrackAutoLoad(null, null, track, "d-start");
  assert.deepEqual(result.contractionRegions, [{ region: "palms", side: "left" }]);
  assert.deepEqual(result.heavinessRegions, [{ region: "feet", side: null, state: "heaviness_and_closedness" }]);
  assert.deepEqual(result.openingRegions, [{ region: "scanChest", side: "left", role: "opening" }]);
  assert.equal(result.positiveEmotionText, "גאווה");
  assert.equal(result.mantraText, "אני מתחיל בקטן");
});

test("resolveTrackAutoLoad (MotivationTrack, positive-reinforcement path -- motivationDifficultyId null): resolves ONLY the track-level fields, never a difficulty's own body-region data", () => {
  const difficulty = createMotivationDifficulty("d1", "קשה לי להתחיל", [], [{ region: "palms", side: "left" }], []);
  const track = createMotivationTrack(
    "m1",
    { name: "פעילות גופנית", difficulties: [difficulty], supportiveEmotionLabels: ["גאווה"], supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening" }] },
    NOW
  );
  const result = resolveTrackAutoLoad(null, null, track, null);
  assert.deepEqual(result.contractionRegions, []);
  assert.deepEqual(result.openingRegions, [{ region: "scanChest", side: "left", role: "opening" }]);
  assert.equal(result.positiveEmotionText, "גאווה");
});

test("resolveTrackAutoLoad: an unknown interfererId/difficultyId (deleted in the meantime) falls back to no body-region data, never a crash or invented selection", () => {
  const track = createEmotionTrack("t1", { name: "רוגע", targetPositiveEmotion: "רוגע" }, NOW);
  const result = resolveTrackAutoLoad(track, "does-not-exist", null, null);
  assert.deepEqual(result.contractionRegions, []);
  assert.deepEqual(result.heavinessRegions, []);
  assert.equal(result.positiveEmotionText, "רוגע");
});
