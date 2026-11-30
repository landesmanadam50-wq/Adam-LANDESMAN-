import test from "node:test";
import assert from "node:assert/strict";
import {
  createMotivationDifficulty,
  createMotivationTrack,
  deleteMotivationTrackFromList,
  isTaskLinkedToMotivationTrack,
  linkTaskToMotivationTrack,
  normalizeMotivationTrack,
  resolveMotivationTrackStepPreferences,
  unlinkTaskFromMotivationTrack,
  updateMotivationTrack,
  upsertMotivationTrackInList,
  validateMotivationTrack,
} from "./motivationTrack.ts";
import type { MotivationTrack } from "./motivationTrack.ts";

const NOW = "2026-11-29T10:00:00.000Z";

function track(overrides: Partial<MotivationTrack> = {}): MotivationTrack {
  return { ...createMotivationTrack("m1", { name: "פעילות גופנית" }, NOW), ...overrides };
}

test("createMotivationTrack: trims strings, starts with no difficulties/links and null step preferences", () => {
  const t = createMotivationTrack("m1", { name: "  למידה  ", supportiveActions: ["  לשתות מים  ", ""] }, NOW);
  assert.equal(t.name, "למידה");
  assert.deepEqual(t.linkedTaskIds, []);
  assert.deepEqual(t.difficulties, []);
  assert.deepEqual(t.supportiveActions, ["לשתות מים"]);
  assert.equal(t.stepPreferences, null);
  assert.equal(t.ownedManifestId, null);
  assert.equal(t.archived, false);
});

// --- ARC Emotion / ARC Motivation Phase 2 task: ownedManifestId ---

test("updateMotivationTrack can set ownedManifestId via the generic patch -- no dedicated setter needed", () => {
  const original = track();
  const updated = updateMotivationTrack(original, { ownedManifestId: "purpose-manifest-1" }, "2026-11-29T12:00:00.000Z");
  assert.equal(updated.ownedManifestId, "purpose-manifest-1");
});

test("normalizeMotivationTrack backfills ownedManifestId to null when missing, and preserves a real one unchanged", () => {
  const legacy = normalizeMotivationTrack({ name: "עבודה" } as unknown as MotivationTrack);
  assert.equal(legacy.ownedManifestId, null);
  const withOwned = normalizeMotivationTrack({ ...track(), ownedManifestId: "purpose-manifest-1" });
  assert.equal(withOwned.ownedManifestId, "purpose-manifest-1");
});

test("validateMotivationTrack: requires a non-blank name", () => {
  assert.equal(validateMotivationTrack({ name: "עבודה" }).valid, true);
  assert.equal(validateMotivationTrack({ name: "" }).valid, false);
});

test("updateMotivationTrack: preserves id/createdAt, bumps updatedAt", () => {
  const original = track();
  const updated = updateMotivationTrack(original, { name: "ניקיון" }, "2026-11-29T12:00:00.000Z");
  assert.equal(updated.id, original.id);
  assert.equal(updated.createdAt, original.createdAt);
  assert.equal(updated.updatedAt, "2026-11-29T12:00:00.000Z");
  assert.equal(updated.name, "ניקיון");
});

test("resolveMotivationTrackStepPreferences: difficulty override wins, else falls back to track default", () => {
  const difficulty = { ...createMotivationDifficulty("d1", "קושי להתחיל"), stepPreferences: { outsideView: false } };
  const t = track({ stepPreferences: { thoughtAcceptance: false }, difficulties: [difficulty] });
  assert.deepEqual(resolveMotivationTrackStepPreferences(t, "d1"), { outsideView: false });
  assert.deepEqual(resolveMotivationTrackStepPreferences(t, null), { thoughtAcceptance: false });
  assert.deepEqual(resolveMotivationTrackStepPreferences(t, "unknown"), { thoughtAcceptance: false });
});

test("link/unlink/isTaskLinkedToMotivationTrack are idempotent", () => {
  const t = track();
  const linked = linkTaskToMotivationTrack(t, "task-1");
  assert.equal(isTaskLinkedToMotivationTrack(linked, "task-1"), true);
  const linkedAgain = linkTaskToMotivationTrack(linked, "task-1");
  assert.equal(linkedAgain.linkedTaskIds.length, 1);
  const unlinked = unlinkTaskFromMotivationTrack(linkedAgain, "task-1");
  assert.equal(isTaskLinkedToMotivationTrack(unlinked, "task-1"), false);
  const unlinkedAgain = unlinkTaskFromMotivationTrack(unlinked, "task-1");
  assert.equal(unlinkedAgain, unlinked);
});

test("normalizeMotivationTrack: fills missing fields, drops malformed entries, generates an id if missing", () => {
  const normalized = normalizeMotivationTrack({
    name: "עבודה",
    linkedTaskIds: ["t1", 42, "t2"],
    difficulties: [{ id: "d1", label: "קושי" }, { label: "" }, "junk"],
  } as unknown as MotivationTrack);
  assert.ok(normalized.id.length > 0);
  assert.deepEqual(normalized.linkedTaskIds, ["t1", "t2"]);
  assert.equal(normalized.difficulties.length, 1);
  assert.equal(normalized.archived, false);
});

// --- ARC Emotion / ARC Motivation personal-track settings task: real
// contraction/heaviness/opening region fields (arc/bodyScanSelection.ts),
// additive alongside the legacy TrackBodySensation-based fields. ---

test("createMotivationTrack defaults supportiveOpeningRegions to []; createMotivationDifficulty defaults contractionRegions/heavinessRegions to []", () => {
  const t = createMotivationTrack("m1", { name: "פעילות גופנית" }, NOW);
  assert.deepEqual(t.supportiveOpeningRegions, []);
  const d = createMotivationDifficulty("d1", "קשה לי להתחיל");
  assert.deepEqual(d.contractionRegions, []);
  assert.deepEqual(d.heavinessRegions, []);
});

test("createMotivationTrack/createMotivationDifficulty accept real region selections verbatim", () => {
  const t = createMotivationTrack("m1", { name: "פעילות גופנית", supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening_and_supportive" }] }, NOW);
  assert.deepEqual(t.supportiveOpeningRegions, [{ region: "scanChest", side: "left", role: "opening_and_supportive" }]);
  const d = createMotivationDifficulty("d1", "קשה לי להתחיל", [], [{ region: "palms", side: null }], [{ region: "feet", side: "right", state: "closedness" }]);
  assert.deepEqual(d.contractionRegions, [{ region: "palms", side: null }]);
  assert.deepEqual(d.heavinessRegions, [{ region: "feet", side: "right", state: "closedness" }]);
});

test("normalizeMotivationTrack backfills supportiveOpeningRegions to [] when missing, drops malformed entries, and normalizes each difficulty's own contractionRegions/heavinessRegions", () => {
  const legacy = normalizeMotivationTrack({ name: "פעילות גופנית" } as unknown as MotivationTrack);
  assert.deepEqual(legacy.supportiveOpeningRegions, []);
  const normalized = normalizeMotivationTrack({
    name: "פעילות גופנית",
    supportiveOpeningRegions: [{ region: "scanChest", side: "left", role: "opening" }, { region: "bad", role: "opening" }],
    difficulties: [{ id: "d1", label: "קשה לי להתחיל", contractionRegions: [{ region: "palms", side: null }], heavinessRegions: [{ region: "bad", state: "heaviness" }] }],
  } as unknown as MotivationTrack);
  assert.deepEqual(normalized.supportiveOpeningRegions, [{ region: "scanChest", side: "left", role: "opening" }]);
  assert.deepEqual(normalized.difficulties[0].contractionRegions, [{ region: "palms", side: null }]);
  assert.deepEqual(normalized.difficulties[0].heavinessRegions, []);
});

// --- ARC Act progressive training task: actActionText/actCurrentDurationSeconds/actProgression fields ---

test("createMotivationTrack defaults actActionText to '', actCurrentDurationSeconds/actProgression to their defaults", () => {
  const t = createMotivationTrack("m1", { name: "פעילות גופנית" }, NOW);
  assert.equal(t.actActionText, "");
  assert.equal(t.actCurrentDurationSeconds, 60);
  assert.deepEqual(t.actProgression, { mode: "increase", stepSeconds: 15 });
});

test("createMotivationTrack accepts explicit act* fields verbatim (trimmed/clamped/normalized)", () => {
  const t = createMotivationTrack(
    "m1",
    { name: "פעילות גופנית", actActionText: "  לפתוח את המחשב  ", actCurrentDurationSeconds: 90, actProgression: { mode: "hold", stepSeconds: 20 } },
    NOW
  );
  assert.equal(t.actActionText, "לפתוח את המחשב");
  assert.equal(t.actCurrentDurationSeconds, 90);
  assert.deepEqual(t.actProgression, { mode: "hold", stepSeconds: 20 });
});

test("normalizeMotivationTrack backfills act* fields to their defaults when missing, and preserves real ones", () => {
  const legacy = normalizeMotivationTrack({ name: "פעילות גופנית" } as unknown as MotivationTrack);
  assert.equal(legacy.actActionText, "");
  assert.equal(legacy.actCurrentDurationSeconds, 60);
  assert.deepEqual(legacy.actProgression, { mode: "increase", stepSeconds: 15 });
  const withReal = normalizeMotivationTrack({ ...track(), actActionText: "לפתוח את המחשב", actCurrentDurationSeconds: 75, actProgression: { mode: "hold", stepSeconds: 30 } });
  assert.equal(withReal.actActionText, "לפתוח את המחשב");
  assert.equal(withReal.actCurrentDurationSeconds, 75);
  assert.deepEqual(withReal.actProgression, { mode: "hold", stepSeconds: 30 });
});

test("upsertMotivationTrackInList / deleteMotivationTrackFromList", () => {
  const a = track({ id: "a" });
  const b = track({ id: "b" });
  const list = upsertMotivationTrackInList([a], b);
  assert.equal(list.length, 2);
  const deleted = deleteMotivationTrackFromList(list, "a");
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].id, "b");
});
