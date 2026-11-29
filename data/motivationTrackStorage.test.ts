/**
 * data/motivationTrackStorage.ts depends on the native AsyncStorage
 * module, so (like data/arcAddictionStorage.test.ts) it is verified by
 * source text.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(fileURLToPath(new URL("./motivationTrackStorage.ts", import.meta.url)), "utf8");
const mainStorage = readFileSync(fileURLToPath(new URL("./storage.ts", import.meta.url)), "utf8");

test("versioned archi.* key, isolated from data/storage.ts", () => {
  assert.match(source, /"archi\.motivationTracks\.v1"/);
  assert.ok(!mainStorage.includes("motivationTrack"), "ARC Motivation tracks must not add keys to data/storage.ts");
});

test("every load normalizes and never throws on bad JSON", () => {
  assert.match(source, /JSON\.parse\(raw\)/);
  assert.match(source, /catch \(error\)/);
  assert.match(source, /normalizeMotivationTrack/);
});

test("upsert/delete go through the pure list helpers, not ad-hoc array edits", () => {
  assert.match(source, /upsertMotivationTrackInList\(tracks, track\)/);
  assert.match(source, /deleteMotivationTrackFromList\(tracks, id\)/);
});

test("loadMotivationTracksForTask filters by linkedTaskIds membership", () => {
  assert.match(source, /track\.linkedTaskIds\.includes\(taskId\)/);
});
