/**
 * data/emotionTrackStorage.ts depends on the native AsyncStorage module,
 * so (like the rest of data/'s storage code -- see
 * data/arcAddictionStorage.test.ts) it is verified by source text: the
 * versioned key, isolation from data/storage.ts, and that every load
 * normalizes and never throws on bad JSON.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(fileURLToPath(new URL("./emotionTrackStorage.ts", import.meta.url)), "utf8");
const mainStorage = readFileSync(fileURLToPath(new URL("./storage.ts", import.meta.url)), "utf8");

test("versioned archi.* key, isolated from data/storage.ts", () => {
  assert.match(source, /"archi\.emotionTracks\.v1"/);
  assert.ok(!mainStorage.includes("emotionTrack"), "ARC Emotion tracks must not add keys to data/storage.ts");
});

test("every load normalizes and never throws on bad JSON", () => {
  assert.match(source, /JSON\.parse\(raw\)/);
  assert.match(source, /catch \(error\)/);
  assert.match(source, /normalizeEmotionTrack/);
});

test("upsert/delete go through the pure list helpers, not ad-hoc array edits", () => {
  assert.match(source, /upsertEmotionTrackInList\(tracks, track\)/);
  assert.match(source, /deleteEmotionTrackFromList\(tracks, id\)/);
});
