import test from "node:test";
import assert from "node:assert/strict";

import {
  createFeelSupportiveAction,
  feelSupportiveActionsForFeeling,
  incrementFeelSupportiveActionLike,
  incrementFeelSupportiveActionUsage,
  normalizeFeelSupportiveAction,
  removeFeelSupportiveActionFromList,
  resolveAutoSelectedSupportiveAction,
  upsertFeelSupportiveActionInList,
  type FeelSupportiveAction,
} from "./feelSupportiveAction.ts";

test("createFeelSupportiveAction starts at zero likes/usage, no last-used/last-liked timestamps, and timestamps both created/updated the same", () => {
  const action = createFeelSupportiveAction("a1", "עצב", "הליכה בחוץ", 10, "2026-11-10T08:00:00.000Z");
  assert.equal(action.feelingKey, "עצב");
  assert.equal(action.text, "הליכה בחוץ");
  assert.equal(action.durationMinutes, 10);
  assert.equal(action.likeCount, 0);
  assert.equal(action.usageCount, 0);
  assert.equal(action.lastUsedAt, null);
  assert.equal(action.lastLikedAt, null);
  assert.equal(action.createdAt, "2026-11-10T08:00:00.000Z");
  assert.equal(action.updatedAt, "2026-11-10T08:00:00.000Z");
});

test("feelSupportiveActionsForFeeling never mixes actions between different feelings -- each feeling's own list is independent", () => {
  const all: FeelSupportiveAction[] = [
    createFeelSupportiveAction("a1", "עצב", "א", 5, "2026-11-10T08:00:00.000Z"),
    createFeelSupportiveAction("a2", "כעס", "ב", 5, "2026-11-10T09:00:00.000Z"),
    createFeelSupportiveAction("a3", "עצב", "ג", 5, "2026-11-10T10:00:00.000Z"),
  ];
  assert.deepEqual(feelSupportiveActionsForFeeling(all, "עצב").map((a) => a.id), ["a1", "a3"]);
  assert.deepEqual(feelSupportiveActionsForFeeling(all, "כעס").map((a) => a.id), ["a2"]);
});

test("incrementFeelSupportiveActionUsage bumps usageCount and stamps lastUsedAt/updatedAt, never touching likeCount/lastLikedAt", () => {
  const action = createFeelSupportiveAction("a1", "עצב", "הליכה", 10, "2026-11-10T08:00:00.000Z");
  const used = incrementFeelSupportiveActionUsage(action, "2026-11-10T09:00:00.000Z");
  assert.equal(used.usageCount, 1);
  assert.equal(used.lastUsedAt, "2026-11-10T09:00:00.000Z");
  assert.equal(used.updatedAt, "2026-11-10T09:00:00.000Z");
  assert.equal(used.likeCount, 0);
  assert.equal(used.lastLikedAt, null);
});

test("incrementFeelSupportiveActionLike bumps likeCount and stamps lastLikedAt/updatedAt, never resetting, never touching usageCount/lastUsedAt", () => {
  const action = createFeelSupportiveAction("a1", "עצב", "הליכה", 10, "2026-11-10T08:00:00.000Z");
  let liked = incrementFeelSupportiveActionLike(action, "2026-11-10T09:00:00.000Z");
  assert.equal(liked.likeCount, 1);
  assert.equal(liked.lastLikedAt, "2026-11-10T09:00:00.000Z");
  liked = incrementFeelSupportiveActionLike(liked, "2026-11-10T10:00:00.000Z");
  assert.equal(liked.likeCount, 2);
  assert.equal(liked.lastLikedAt, "2026-11-10T10:00:00.000Z");
  assert.equal(liked.usageCount, 0);
  assert.equal(liked.lastUsedAt, null);
});

test("upsertFeelSupportiveActionInList replaces an existing action by id, and appends when the id is new", () => {
  const all: FeelSupportiveAction[] = [createFeelSupportiveAction("a1", "עצב", "מקורי", 5, "2026-11-10T08:00:00.000Z")];
  const corrected = upsertFeelSupportiveActionInList(all, { ...all[0], text: "מתוקן" });
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].text, "מתוקן");

  const appended = upsertFeelSupportiveActionInList(all, createFeelSupportiveAction("a2", "עצב", "נוסף", 5, "2026-11-11T08:00:00.000Z"));
  assert.equal(appended.length, 2);
});

test("removeFeelSupportiveActionFromList deletes exactly the one action by id, leaving every other one (including other feelings') untouched", () => {
  const all: FeelSupportiveAction[] = [
    createFeelSupportiveAction("a1", "עצב", "א", 5, "2026-11-10T08:00:00.000Z"),
    createFeelSupportiveAction("a2", "כעס", "ב", 5, "2026-11-10T09:00:00.000Z"),
  ];
  assert.deepEqual(removeFeelSupportiveActionFromList(all, "a1").map((a) => a.id), ["a2"]);
});

test("normalizeFeelSupportiveAction backfills every count/timestamp field a record saved before it existed is missing", () => {
  const legacy = { id: "a1", feelingKey: "עצב", text: "הליכה", durationMinutes: 10, createdAt: "2026-11-10T08:00:00.000Z", updatedAt: "2026-11-10T08:00:00.000Z" } as FeelSupportiveAction;
  const normalized = normalizeFeelSupportiveAction(legacy);
  assert.equal(normalized.likeCount, 0);
  assert.equal(normalized.usageCount, 0);
  assert.equal(normalized.lastUsedAt, null);
  assert.equal(normalized.lastLikedAt, null);
});

// --- resolveAutoSelectedSupportiveAction's auto-select rule (highest likeCount, ties -> latest lastLikedAt) ---

test("resolveAutoSelectedSupportiveAction returns null for an empty list, and for a list where nothing has ever been liked", () => {
  assert.equal(resolveAutoSelectedSupportiveAction([]), null);
  const neverLiked = [createFeelSupportiveAction("a1", "עצב", "הליכה", 10, "2026-11-10T08:00:00.000Z")];
  assert.equal(resolveAutoSelectedSupportiveAction(neverLiked), null);
});

test("resolveAutoSelectedSupportiveAction picks the strictly highest likeCount", () => {
  const walk = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a1", "עצב", "הליכה בחוץ", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:00.000Z");
  let music = createFeelSupportiveAction("a2", "עצב", "האזנה למוזיקה", 10, "2026-11-10T08:00:00.000Z");
  music = incrementFeelSupportiveActionLike(music, "2026-11-10T09:00:00.000Z");
  music = incrementFeelSupportiveActionLike(music, "2026-11-10T10:00:00.000Z");
  assert.equal(resolveAutoSelectedSupportiveAction([walk, music])?.id, "a2");
});

test("resolveAutoSelectedSupportiveAction breaks a likeCount tie by the LATEST lastLikedAt -- 'the last action that received a like'", () => {
  const walk = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a1", "עצב", "הליכה בחוץ", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:05.000Z");
  const music = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a2", "עצב", "האזנה למוזיקה", 10, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:01.000Z");
  // Both tied at likeCount 1, but walk's own like came LATER -- walk must win, even though music's own record was created first.
  assert.equal(resolveAutoSelectedSupportiveAction([walk, music])?.id, "a1");
});

test("resolveAutoSelectedSupportiveAction: a later like on the previously-trailing action flips the winner, even without changing likeCount", () => {
  const walk = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a1", "עצב", "הליכה בחוץ", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:00.000Z");
  const music = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a2", "עצב", "האזנה למוזיקה", 10, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:01.000Z");
  assert.equal(resolveAutoSelectedSupportiveAction([walk, music])?.id, "a2", "both at likeCount 1, but music's like is the more recent one");
});

test("resolveAutoSelectedSupportiveAction never considers a different feeling's own actions -- the caller must already have filtered via feelSupportiveActionsForFeeling", () => {
  const sadWalk = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a1", "עצב", "הליכה", 20, "2026-11-10T08:00:00.000Z"), "2026-11-10T08:00:00.000Z");
  const angryMusic = incrementFeelSupportiveActionLike(createFeelSupportiveAction("a2", "כעס", "מוזיקה", 10, "2026-11-10T08:00:00.000Z"), "2026-11-10T09:00:00.000Z");
  assert.equal(resolveAutoSelectedSupportiveAction(feelSupportiveActionsForFeeling([sadWalk, angryMusic], "עצב"))?.id, "a1");
});
