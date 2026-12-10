import test from "node:test";
import assert from "node:assert/strict";
import { createActNowSession, setFeelingSelection, setFirstActionText, toggleBodyLanguageOption } from "./actNowFlow.ts";
import {
  applyActNowSnapshotToSession,
  captureActNowSnapshot,
  deleteActNowSnapshotFromList,
  findActNowSnapshotById,
  generateActNowSnapshotId,
  migrateLegacySelectedBodyLanguageOptionIds,
  updateActNowSnapshot,
  upsertActNowSnapshotInList,
} from "./actNowSaving.ts";

const NOW = "2026-11-10T08:00:00.000Z";

function buildCompletedSession() {
  let session = createActNowSession("task-1", NOW);
  session = setFeelingSelection(session, "courage", null);
  session = setFirstActionText(session, "פותח את ספר הלימוד");
  return session;
}

test("captureActNowSnapshot round-trips every remembered field from the session", () => {
  const session = buildCompletedSession();
  const snapshot = captureActNowSnapshot(session, generateActNowSnapshotId(), NOW);
  assert.equal(snapshot.taskId, "task-1");
  assert.equal(snapshot.selectedFeeling, "courage");
  assert.equal(snapshot.resolvedFeelingMantra, "אתה מאפשר לעצמך לפעול באומץ");
  assert.equal(snapshot.firstActionText, "פותח את ספר הלימוד");
});

test("applyActNowSnapshotToSession restores a fresh session to the saved snapshot's own values, without touching currentStep", () => {
  const session = buildCompletedSession();
  const snapshot = captureActNowSnapshot(session, generateActNowSnapshotId(), NOW);
  const fresh = createActNowSession("task-1", NOW);
  const applied = applyActNowSnapshotToSession(fresh, snapshot);
  assert.equal(applied.selectedFeeling, "courage");
  assert.equal(applied.firstActionText, "פותח את ספר הלימוד");
  assert.equal(applied.currentStep, fresh.currentStep, "applying a snapshot must never jump the step on its own");
});

test("capture/apply round-trip never mutates the snapshot when the session is later edited again", () => {
  const session = buildCompletedSession();
  const snapshot = captureActNowSnapshot(session, generateActNowSnapshotId(), NOW);
  setFirstActionText(session, "פעולה אחרת");
  assert.equal(snapshot.firstActionText, "פותח את ספר הלימוד", "capturing must never alias into a live-mutable session object");
});

test("upsertActNowSnapshotInList inserts a new snapshot and updates an existing one by id, leaving others untouched", () => {
  const session = buildCompletedSession();
  const snapshotA = captureActNowSnapshot(session, "snap-a", NOW);
  const snapshotB = captureActNowSnapshot(session, "snap-b", NOW);
  let list = upsertActNowSnapshotInList([], snapshotA);
  list = upsertActNowSnapshotInList(list, snapshotB);
  assert.equal(list.length, 2);

  const updatedA = updateActNowSnapshot(snapshotA, { firstActionText: "משהו חדש" }, "2026-11-10T09:00:00.000Z");
  list = upsertActNowSnapshotInList(list, updatedA);
  assert.equal(list.length, 2, "updating an existing id must never add a duplicate");
  assert.equal(findActNowSnapshotById(list, "snap-a")?.firstActionText, "משהו חדש");
  assert.equal(findActNowSnapshotById(list, "snap-b")?.firstActionText, snapshotB.firstActionText, "updating snap-a must never affect snap-b");
});

test("deleteActNowSnapshotFromList removes only the matching id", () => {
  const session = buildCompletedSession();
  const snapshotA = captureActNowSnapshot(session, "snap-a", NOW);
  const snapshotB = captureActNowSnapshot(session, "snap-b", NOW);
  const list = deleteActNowSnapshotFromList([snapshotA, snapshotB], "snap-a");
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "snap-b");
});

test("findActNowSnapshotById returns null for a missing id, never throws", () => {
  assert.equal(findActNowSnapshotById([], "missing"), null);
});

test("captureActNowSnapshot carries selectedBodyLanguageOptionIds through verbatim", () => {
  let session = buildCompletedSession();
  session = toggleBodyLanguageOption(session, "regulation", "straighten_back");
  const snapshot = captureActNowSnapshot(session, generateActNowSnapshotId(), NOW);
  assert.deepEqual(snapshot.selectedBodyLanguageOptionIds, ["straighten_back"]);
});

test("applyActNowSnapshotToSession restores selectedBodyLanguageOptionIds along with everything else", () => {
  let session = buildCompletedSession();
  session = toggleBodyLanguageOption(session, "regulation", "open_chest");
  session = toggleBodyLanguageOption(session, "regulation", "relax_shoulders");
  const snapshot = captureActNowSnapshot(session, generateActNowSnapshotId(), NOW);
  const applied = applyActNowSnapshotToSession(createActNowSession("task-1", NOW), snapshot);
  assert.deepEqual(applied.selectedBodyLanguageOptionIds, ["open_chest", "relax_shoulders"]);
});

test("migrateLegacySelectedBodyLanguageOptionIds reconstructs a 0-or-1-element array from a legacy single-option openingRegions shape, and never throws on an empty/unmatched shape", () => {
  const openChestKeys = captureActNowSnapshot(toggleBodyLanguageOption(buildCompletedSession(), "regulation", "open_chest"), generateActNowSnapshotId(), NOW).openingRegions;
  assert.deepEqual(migrateLegacySelectedBodyLanguageOptionIds(openChestKeys), ["open_chest"]);
  assert.deepEqual(migrateLegacySelectedBodyLanguageOptionIds([]), []);
  assert.deepEqual(migrateLegacySelectedBodyLanguageOptionIds([{ region: "scanJaw", side: null, role: "opening_and_supportive" }]), ["relax_jaw"]);
});
