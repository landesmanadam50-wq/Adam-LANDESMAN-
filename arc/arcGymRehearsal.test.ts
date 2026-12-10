import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countArcGymRehearsalsByCategory,
  createArcGymRehearsalLogEntry,
  normalizeArcGymRehearsalLogEntry,
  sortArcGymRehearsalLogByRecency,
  type ArcGymRehearsalLogEntry,
} from "./arcGymRehearsal.ts";

test("createArcGymRehearsalLogEntry stamps the category and occurredAt, with a unique id", () => {
  const entry = createArcGymRehearsalLogEntry("emotional_state", "2026-01-05T09:00:00.000Z");
  assert.equal(entry.category, "emotional_state");
  assert.equal(entry.occurredAt, "2026-01-05T09:00:00.000Z");
  assert.ok(entry.id.startsWith("arc-gym-rehearsal-"));
  const other = createArcGymRehearsalLogEntry("emotional_state", "2026-01-05T09:00:00.000Z");
  assert.notEqual(entry.id, other.id);
});

test("normalizeArcGymRehearsalLogEntry backfills a missing occurredAt without throwing", () => {
  const raw = { id: "x", category: "urge" } as unknown as ArcGymRehearsalLogEntry;
  const normalized = normalizeArcGymRehearsalLogEntry(raw);
  assert.equal(normalized.occurredAt, new Date(0).toISOString());
  const intact = normalizeArcGymRehearsalLogEntry(createArcGymRehearsalLogEntry("ability", "2026-01-05T09:00:00.000Z"));
  assert.equal(intact.occurredAt, "2026-01-05T09:00:00.000Z");
});

test("countArcGymRehearsalsByCategory counts only matching entries", () => {
  const entries = [
    createArcGymRehearsalLogEntry("emotional_state", "2026-01-01T00:00:00.000Z"),
    createArcGymRehearsalLogEntry("urge", "2026-01-02T00:00:00.000Z"),
    createArcGymRehearsalLogEntry("emotional_state", "2026-01-03T00:00:00.000Z"),
  ];
  assert.equal(countArcGymRehearsalsByCategory(entries, "emotional_state"), 2);
  assert.equal(countArcGymRehearsalsByCategory(entries, "urge"), 1);
  assert.equal(countArcGymRehearsalsByCategory(entries, "behavior"), 0);
});

test("sortArcGymRehearsalLogByRecency orders most-recent first, without mutating the input", () => {
  const entries = [
    createArcGymRehearsalLogEntry("emotional_state", "2026-01-01T00:00:00.000Z"),
    createArcGymRehearsalLogEntry("urge", "2026-01-03T00:00:00.000Z"),
    createArcGymRehearsalLogEntry("ability", "2026-01-02T00:00:00.000Z"),
  ];
  const sorted = sortArcGymRehearsalLogByRecency(entries);
  assert.deepEqual(sorted.map((entry) => entry.category), ["urge", "ability", "emotional_state"]);
  assert.equal(entries[0].category, "emotional_state", "the input array itself must never be mutated");
});
