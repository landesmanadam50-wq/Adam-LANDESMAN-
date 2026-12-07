import test from "node:test";
import assert from "node:assert/strict";

import { createArcMantra, generateArcMantraId, normalizeArcMantra, resolveOrCreateArcMantra, upsertArcMantraInList, type ArcMantra } from "./arcMantra.ts";

const NOW = "2026-01-05T12:00:00.000Z";
const LATER = "2026-01-06T09:00:00.000Z";

test("createArcMantra trims the trainee's own words and stamps createdAt/updatedAt", () => {
  const mantra = createArcMantra("m1", "  אני מסוגל  ", NOW);
  assert.equal(mantra.id, "m1");
  assert.equal(mantra.text, "אני מסוגל");
  assert.equal(mantra.createdAt, NOW);
  assert.equal(mantra.updatedAt, NOW);
});

test("generateArcMantraId produces a stable-shaped, prefixed id", () => {
  const id = generateArcMantraId();
  assert.ok(id.startsWith("arc-mantra-"));
});

test("normalizeArcMantra is a pass-through (no legacy fields to backfill yet)", () => {
  const mantra = createArcMantra("m1", "אני בוחר להתמיד", NOW);
  assert.deepEqual(normalizeArcMantra(mantra), mantra);
});

test("upsertArcMantraInList appends a new id", () => {
  const list = upsertArcMantraInList([], createArcMantra("m1", "טקסט", NOW));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "m1");
});

test("upsertArcMantraInList replaces an existing id in place, never appending a second row", () => {
  const original = createArcMantra("m1", "טקסט ישן", NOW);
  const updated: ArcMantra = { ...original, text: "טקסט מעודכן", updatedAt: LATER };
  const list = upsertArcMantraInList([original], updated);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, "טקסט מעודכן");
});

test("resolveOrCreateArcMantra creates a brand-new mantra when no existing one matches, and appends it to the list", () => {
  const { mantras, mantra } = resolveOrCreateArcMantra([], "אני שלם עם עצמי", NOW);
  assert.equal(mantras.length, 1);
  assert.equal(mantra.text, "אני שלם עם עצמי");
  assert.equal(mantras[0].id, mantra.id);
});

test("resolveOrCreateArcMantra never creates a true duplicate -- confirming the same wording twice resolves to the SAME existing id, list unchanged", () => {
  const first = resolveOrCreateArcMantra([], "אני בוחר להתמיד", NOW);
  const second = resolveOrCreateArcMantra(first.mantras, "אני בוחר להתמיד", LATER);
  assert.equal(second.mantras.length, 1, "no second row was appended");
  assert.equal(second.mantra.id, first.mantra.id, "the exact same mantra record was resolved, not a new one");
  assert.equal(second.mantra.updatedAt, NOW, "the existing record is returned completely unchanged, never re-stamped");
});

test("resolveOrCreateArcMantra matches by TRIMMED text -- leading/trailing whitespace alone never creates a duplicate", () => {
  const first = resolveOrCreateArcMantra([], "אני חזק", NOW);
  const second = resolveOrCreateArcMantra(first.mantras, "   אני חזק   ", LATER);
  assert.equal(second.mantras.length, 1);
  assert.equal(second.mantra.id, first.mantra.id);
});

test("resolveOrCreateArcMantra treats two genuinely different texts as two distinct mantras -- never silently merges them", () => {
  const first = resolveOrCreateArcMantra([], "אני חזק", NOW);
  const second = resolveOrCreateArcMantra(first.mantras, "אני רגוע", LATER);
  assert.equal(second.mantras.length, 2);
  assert.notEqual(second.mantra.id, first.mantra.id);
});
