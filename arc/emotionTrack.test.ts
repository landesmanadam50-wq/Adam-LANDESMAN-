import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmotionTrack,
  createInterferingEmotion,
  deleteEmotionTrackFromList,
  normalizeEmotionTrack,
  resolveEmotionTrackStepPreferences,
  updateEmotionTrack,
  upsertEmotionTrackInList,
  validateEmotionTrack,
} from "./emotionTrack.ts";
import type { EmotionTrack } from "./emotionTrack.ts";

const NOW = "2026-11-29T10:00:00.000Z";

function track(overrides: Partial<EmotionTrack> = {}): EmotionTrack {
  return { ...createEmotionTrack("t1", { name: "רוגע", targetPositiveEmotion: "רוגע" }, NOW), ...overrides };
}

test("createEmotionTrack: trims name/positive emotion, starts with no interferers and null step preferences", () => {
  const t = createEmotionTrack("t1", { name: "  שמחה  ", targetPositiveEmotion: " שמחה " }, NOW);
  assert.equal(t.name, "שמחה");
  assert.equal(t.targetPositiveEmotion, "שמחה");
  assert.deepEqual(t.interferingEmotions, []);
  assert.equal(t.stepPreferences, null);
  assert.equal(t.ownedManifestId, null);
  assert.equal(t.archived, false);
  assert.equal(t.createdAt, NOW);
  assert.equal(t.updatedAt, NOW);
});

// --- ARC Emotion / ARC Motivation Phase 2 task: ownedManifestId ---

test("updateEmotionTrack can set ownedManifestId via the generic patch -- no dedicated setter needed", () => {
  const original = track();
  const updated = updateEmotionTrack(original, { ownedManifestId: "purpose-manifest-1" }, "2026-11-29T11:00:00.000Z");
  assert.equal(updated.ownedManifestId, "purpose-manifest-1");
});

test("normalizeEmotionTrack backfills ownedManifestId to null when missing, and preserves a real one unchanged", () => {
  const legacy = normalizeEmotionTrack({ name: "רוגע" } as unknown as EmotionTrack);
  assert.equal(legacy.ownedManifestId, null);
  const withOwned = normalizeEmotionTrack({ ...track(), ownedManifestId: "purpose-manifest-1" });
  assert.equal(withOwned.ownedManifestId, "purpose-manifest-1");
});

test("createEmotionTrack: filters out blank mantras and trims the rest", () => {
  const t = createEmotionTrack("t1", { name: "x", customMantras: ["  אני בטוח  ", "   ", ""] }, NOW);
  assert.deepEqual(t.customMantras, ["אני בטוח"]);
});

test("validateEmotionTrack: requires a non-blank name", () => {
  assert.equal(validateEmotionTrack({ name: "רוגע" }).valid, true);
  const result = validateEmotionTrack({ name: "   " });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
});

test("updateEmotionTrack: preserves id/createdAt, bumps updatedAt, normalizes the patch", () => {
  const original = track();
  const updated = updateEmotionTrack(original, { name: "  ביטחון  " }, "2026-11-29T11:00:00.000Z");
  assert.equal(updated.id, original.id);
  assert.equal(updated.createdAt, original.createdAt);
  assert.equal(updated.updatedAt, "2026-11-29T11:00:00.000Z");
  assert.equal(updated.name, "ביטחון");
});

test("resolveEmotionTrackStepPreferences: null interfererId falls back to the track-level default", () => {
  const t = track({ stepPreferences: { outsideView: false } });
  assert.deepEqual(resolveEmotionTrackStepPreferences(t, null), { outsideView: false });
});

test("resolveEmotionTrackStepPreferences: an interferer's own preferences win over the track default", () => {
  const interferer = { ...createInterferingEmotion("i1", "חרדה"), stepPreferences: { thoughtAcceptance: false } };
  const t = track({ stepPreferences: { outsideView: false }, interferingEmotions: [interferer] });
  assert.deepEqual(resolveEmotionTrackStepPreferences(t, "i1"), { thoughtAcceptance: false });
});

test("resolveEmotionTrackStepPreferences: an interferer with no own preferences falls back to the track default", () => {
  const interferer = createInterferingEmotion("i1", "חרדה");
  const t = track({ stepPreferences: { outsideView: false }, interferingEmotions: [interferer] });
  assert.deepEqual(resolveEmotionTrackStepPreferences(t, "i1"), { outsideView: false });
});

test("resolveEmotionTrackStepPreferences: unknown interfererId falls back to the track default", () => {
  const t = track({ stepPreferences: { outsideView: false } });
  assert.deepEqual(resolveEmotionTrackStepPreferences(t, "does-not-exist"), { outsideView: false });
});

test("normalizeEmotionTrack: fills missing fields, drops malformed interferers/sensations, generates an id if missing", () => {
  const normalized = normalizeEmotionTrack({
    name: "רוגע",
    interferingEmotions: [
      { id: "i1", label: "חרדה", bodySensations: [{ region: "chest", side: "left", label: "לחץ" }, { label: "" }, "junk"] },
      { label: "" }, // dropped: blank label
      "junk", // dropped: not an object
    ],
  } as unknown as EmotionTrack);
  assert.ok(normalized.id.length > 0);
  assert.equal(normalized.interferingEmotions.length, 1);
  assert.equal(normalized.interferingEmotions[0].bodySensations.length, 1);
  assert.equal(normalized.archived, false);
});

// --- ARC Emotion / ARC Motivation personal-track settings task: real
// contraction/heaviness/opening region fields (arc/bodyScanSelection.ts),
// additive alongside the legacy TrackBodySensation-based fields. ---

test("createEmotionTrack defaults supportiveOpeningRegions to []; createInterferingEmotion defaults contractionRegions/heavinessRegions to []", () => {
  const t = createEmotionTrack("t1", { name: "רוגע" }, NOW);
  assert.deepEqual(t.supportiveOpeningRegions, []);
  const i = createInterferingEmotion("i1", "חרדה");
  assert.deepEqual(i.contractionRegions, []);
  assert.deepEqual(i.heavinessRegions, []);
});

test("createEmotionTrack/createInterferingEmotion accept real region selections verbatim", () => {
  const t = createEmotionTrack("t1", { name: "רוגע", supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening_and_supportive" }] }, NOW);
  assert.deepEqual(t.supportiveOpeningRegions, [{ region: "scanChest", side: "left", role: "opening_and_supportive" }]);
  const i = createInterferingEmotion("i1", "חרדה", [], [{ region: "palms", side: null }], [{ region: "feet", side: "right", state: "closedness" }]);
  assert.deepEqual(i.contractionRegions, [{ region: "palms", side: null }]);
  assert.deepEqual(i.heavinessRegions, [{ region: "feet", side: "right", state: "closedness" }]);
});

test("normalizeEmotionTrack backfills supportiveOpeningRegions to [] when missing, drops malformed entries, and normalizes each interferer's own contractionRegions/heavinessRegions", () => {
  const legacy = normalizeEmotionTrack({ name: "רוגע" } as unknown as EmotionTrack);
  assert.deepEqual(legacy.supportiveOpeningRegions, []);
  const normalized = normalizeEmotionTrack({
    name: "רוגע",
    supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening" }, { region: "bad", role: "opening" }],
    interferingEmotions: [{ id: "i1", label: "חרדה", contractionRegions: [{ region: "palms", side: null }], heavinessRegions: [{ region: "bad", state: "heaviness" }] }],
  } as unknown as EmotionTrack);
  assert.deepEqual(normalized.supportiveOpeningRegions, [{ region: "scanChest", side: "left", role: "opening" }]);
  assert.deepEqual(normalized.interferingEmotions[0].contractionRegions, [{ region: "palms", side: null }]);
  assert.deepEqual(normalized.interferingEmotions[0].heavinessRegions, []);
});

// --- ARC Feel progressive training task: feelHold*/feelSupportiveAction* fields ---

test("createEmotionTrack defaults feelHoldCurrentDurationSeconds/feelHoldProgression, and leaves feelSupportiveActionText/Duration null when no action was given", () => {
  const t = createEmotionTrack("t1", { name: "רוגע" }, NOW);
  assert.equal(t.feelHoldCurrentDurationSeconds, 20);
  assert.deepEqual(t.feelHoldProgression, { mode: "increase", stepSeconds: 5 });
  assert.equal(t.feelSupportiveActionText, null);
  assert.equal(t.feelSupportiveActionDurationSeconds, null);
});

test("createEmotionTrack accepts explicit feelHold*/feelSupportiveAction* fields verbatim (clamped/normalized), and blanks the action duration back to null if the action text is blank", () => {
  const t = createEmotionTrack(
    "t1",
    { name: "רוגע", feelHoldCurrentDurationSeconds: 45, feelHoldProgression: { mode: "hold", stepSeconds: 10 }, feelSupportiveActionText: "לצאת להליכה", feelSupportiveActionDurationSeconds: 90 },
    NOW
  );
  assert.equal(t.feelHoldCurrentDurationSeconds, 45);
  assert.deepEqual(t.feelHoldProgression, { mode: "hold", stepSeconds: 10 });
  assert.equal(t.feelSupportiveActionText, "לצאת להליכה");
  assert.equal(t.feelSupportiveActionDurationSeconds, 90);

  const withoutAction = createEmotionTrack("t2", { name: "רוגע", feelSupportiveActionText: "   ", feelSupportiveActionDurationSeconds: 90 }, NOW);
  assert.equal(withoutAction.feelSupportiveActionText, null);
  assert.equal(withoutAction.feelSupportiveActionDurationSeconds, null);
});

test("normalizeEmotionTrack backfills feelHold*/feelSupportiveAction* fields to their defaults when missing, and preserves real ones", () => {
  const legacy = normalizeEmotionTrack({ name: "רוגע" } as unknown as EmotionTrack);
  assert.equal(legacy.feelHoldCurrentDurationSeconds, 20);
  assert.deepEqual(legacy.feelHoldProgression, { mode: "increase", stepSeconds: 5 });
  assert.equal(legacy.feelSupportiveActionText, null);
  const withReal = normalizeEmotionTrack({
    ...track(),
    feelHoldCurrentDurationSeconds: 30,
    feelHoldProgression: { mode: "hold", stepSeconds: 8 },
    feelSupportiveActionText: "לצאת להליכה",
    feelSupportiveActionDurationSeconds: 60,
  });
  assert.equal(withReal.feelHoldCurrentDurationSeconds, 30);
  assert.deepEqual(withReal.feelHoldProgression, { mode: "hold", stepSeconds: 8 });
  assert.equal(withReal.feelSupportiveActionDurationSeconds, 60);
});

test("upsertEmotionTrackInList / deleteEmotionTrackFromList", () => {
  const a = track({ id: "a" });
  const b = track({ id: "b" });
  const list = upsertEmotionTrackInList([a], b);
  assert.equal(list.length, 2);
  const replaced = upsertEmotionTrackInList(list, { ...a, name: "changed" });
  assert.equal(replaced.length, 2);
  assert.equal(replaced.find((t) => t.id === "a")?.name, "changed");
  const deleted = deleteEmotionTrackFromList(replaced, "a");
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].id, "b");
});
