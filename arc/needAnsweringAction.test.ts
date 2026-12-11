import test from "node:test";
import assert from "node:assert/strict";

import {
  createNeedAnsweringAction,
  incrementNeedAnsweringActionLike,
  incrementNeedAnsweringActionUsage,
  needAnsweringActionsForNeed,
  normalizeNeedAnsweringAction,
  NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS,
  removeNeedAnsweringActionFromList,
  resolveAutoSelectedNeedAnsweringAction,
  upsertNeedAnsweringActionInList,
  type NeedAnsweringAction,
} from "./needAnsweringAction.ts";

test("createNeedAnsweringAction starts at zero likes/usage, no last-used/last-liked timestamps, and timestamps both created/updated the same", () => {
  const action = createNeedAnsweringAction("a1", "calm", "הליכה בחוץ", 95, "2026-11-10T08:00:00.000Z");
  assert.equal(action.needKey, "calm");
  assert.equal(action.text, "הליכה בחוץ");
  assert.equal(action.durationSeconds, 95);
  assert.equal(action.likeCount, 0);
  assert.equal(action.usageCount, 0);
  assert.equal(action.lastUsedAt, null);
  assert.equal(action.lastLikedAt, null);
  assert.equal(action.createdAt, "2026-11-10T08:00:00.000Z");
  assert.equal(action.updatedAt, "2026-11-10T08:00:00.000Z");
});

test("needAnsweringActionsForNeed never mixes actions between different needs -- each need's own list is independent", () => {
  const all: NeedAnsweringAction[] = [
    createNeedAnsweringAction("a1", "calm", "א", 5, "2026-11-10T08:00:00.000Z"),
    createNeedAnsweringAction("a2", "relief", "ב", 5, "2026-11-10T09:00:00.000Z"),
    createNeedAnsweringAction("a3", "calm", "ג", 5, "2026-11-10T10:00:00.000Z"),
  ];
  assert.deepEqual(needAnsweringActionsForNeed(all, "calm").map((a) => a.id), ["a1", "a3"]);
  assert.deepEqual(needAnsweringActionsForNeed(all, "relief").map((a) => a.id), ["a2"]);
});

test("incrementNeedAnsweringActionUsage bumps usageCount and stamps lastUsedAt/updatedAt, never touching likeCount/lastLikedAt", () => {
  const action = createNeedAnsweringAction("a1", "calm", "הליכה", 10, "2026-11-10T08:00:00.000Z");
  const used = incrementNeedAnsweringActionUsage(action, "2026-11-10T09:00:00.000Z");
  assert.equal(used.usageCount, 1);
  assert.equal(used.lastUsedAt, "2026-11-10T09:00:00.000Z");
  assert.equal(used.updatedAt, "2026-11-10T09:00:00.000Z");
  assert.equal(used.likeCount, 0);
  assert.equal(used.lastLikedAt, null);
});

test("incrementNeedAnsweringActionLike bumps likeCount and stamps lastLikedAt/updatedAt, never resetting, never touching usageCount/lastUsedAt", () => {
  const action = createNeedAnsweringAction("a1", "calm", "הליכה", 10, "2026-11-10T08:00:00.000Z");
  let liked = incrementNeedAnsweringActionLike(action, "2026-11-10T09:00:00.000Z");
  assert.equal(liked.likeCount, 1);
  assert.equal(liked.lastLikedAt, "2026-11-10T09:00:00.000Z");
  liked = incrementNeedAnsweringActionLike(liked, "2026-11-10T10:00:00.000Z");
  assert.equal(liked.likeCount, 2);
  assert.equal(liked.lastLikedAt, "2026-11-10T10:00:00.000Z");
  assert.equal(liked.usageCount, 0);
  assert.equal(liked.lastUsedAt, null);
});

test("upsertNeedAnsweringActionInList replaces an existing action by id, and appends when the id is new", () => {
  const all: NeedAnsweringAction[] = [createNeedAnsweringAction("a1", "calm", "מקורי", 5, "2026-11-10T08:00:00.000Z")];
  const corrected = upsertNeedAnsweringActionInList(all, { ...all[0], text: "מתוקן" });
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].text, "מתוקן");

  const appended = upsertNeedAnsweringActionInList(all, createNeedAnsweringAction("a2", "calm", "נוסף", 5, "2026-11-11T08:00:00.000Z"));
  assert.equal(appended.length, 2);
});

test("removeNeedAnsweringActionFromList deletes exactly the one action by id, leaving every other one (including other needs') untouched", () => {
  const all: NeedAnsweringAction[] = [
    createNeedAnsweringAction("a1", "calm", "א", 5, "2026-11-10T08:00:00.000Z"),
    createNeedAnsweringAction("a2", "relief", "ב", 5, "2026-11-10T09:00:00.000Z"),
  ];
  assert.deepEqual(removeNeedAnsweringActionFromList(all, "a1").map((a) => a.id), ["a2"]);
});

test("normalizeNeedAnsweringAction backfills every count/timestamp field a record saved before it existed is missing", () => {
  const legacy = { id: "a1", needKey: "calm", text: "הליכה", durationMinutes: 10, createdAt: "2026-11-10T08:00:00.000Z", updatedAt: "2026-11-10T08:00:00.000Z" } as unknown as NeedAnsweringAction;
  const normalized = normalizeNeedAnsweringAction(legacy);
  assert.equal(normalized.durationSeconds, 600, "ARC Urge replacement-action task: a legacy whole-minutes duration converts to seconds");
  assert.equal("durationMinutes" in normalized, false, "the legacy field is dropped once converted");
  assert.equal(normalized.likeCount, 0);
  assert.equal(normalized.usageCount, 0);
  assert.equal(normalized.lastUsedAt, null);
  assert.equal(normalized.lastLikedAt, null);
});

// --- resolveAutoSelectedNeedAnsweringAction's auto-select rule (highest likeCount, ties -> latest lastLikedAt) ---

test("resolveAutoSelectedNeedAnsweringAction returns null for an empty list, and for a list where nothing has ever been liked", () => {
  assert.equal(resolveAutoSelectedNeedAnsweringAction([]), null);
  const neverLiked = [createNeedAnsweringAction("a1", "calm", "הליכה", 10, "2026-11-10T08:00:00.000Z")];
  assert.equal(resolveAutoSelectedNeedAnsweringAction(neverLiked), null);
});

test("resolveAutoSelectedNeedAnsweringAction picks the strictly highest likeCount", () => {
  const walk = incrementNeedAnsweringActionLike(createNeedAnsweringAction("a1", "calm", "הליכה בחוץ", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:00.000Z");
  let music = createNeedAnsweringAction("a2", "calm", "האזנה למוזיקה", 10, "2026-11-10T08:00:00.000Z");
  music = incrementNeedAnsweringActionLike(music, "2026-11-10T09:00:00.000Z");
  music = incrementNeedAnsweringActionLike(music, "2026-11-10T10:00:00.000Z");
  assert.equal(resolveAutoSelectedNeedAnsweringAction([walk, music])?.id, "a2");
});

test("resolveAutoSelectedNeedAnsweringAction breaks a likeCount tie by the LATEST lastLikedAt -- 'the last action that received a like'", () => {
  const walk = incrementNeedAnsweringActionLike(createNeedAnsweringAction("a1", "calm", "הליכה בחוץ", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:05.000Z");
  const music = incrementNeedAnsweringActionLike(createNeedAnsweringAction("a2", "calm", "האזנה למוזיקה", 10, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:01.000Z");
  assert.equal(resolveAutoSelectedNeedAnsweringAction([walk, music])?.id, "a1");
});

test("resolveAutoSelectedNeedAnsweringAction never considers a different need's own actions -- the caller must already have filtered via needAnsweringActionsForNeed", () => {
  const calmWalk = incrementNeedAnsweringActionLike(createNeedAnsweringAction("a1", "calm", "הליכה", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:00.000Z");
  const reliefMusic = incrementNeedAnsweringActionLike(createNeedAnsweringAction("a2", "relief", "מוזיקה", 10, "2026-11-10T08:00:00.000Z"), "2026-11-10T09:00:00.000Z");
  assert.equal(resolveAutoSelectedNeedAnsweringAction(needAnsweringActionsForNeed([calmWalk, reliefMusic], "calm"))?.id, "a1");
});

test("ARC Urge replacement-action task: normalizeNeedAnsweringAction keeps a real durationSeconds, and falls back to the default when no duration was ever stored", () => {
  const withSeconds = normalizeNeedAnsweringAction(createNeedAnsweringAction("a1", "calm", "הליכה", 75, "2026-11-10T08:00:00.000Z"));
  assert.equal(withSeconds.durationSeconds, 75);
  const none = normalizeNeedAnsweringAction({ id: "a2", needKey: "calm", text: "הליכה", createdAt: "2026-11-10T08:00:00.000Z", updatedAt: "2026-11-10T08:00:00.000Z" } as unknown as NeedAnsweringAction);
  assert.equal(none.durationSeconds, NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS);
});
