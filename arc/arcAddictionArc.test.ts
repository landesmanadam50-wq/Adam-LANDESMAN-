import test from "node:test";
import assert from "node:assert/strict";
import { createAddictionProfile } from "./arcAddiction.ts";
import { createAddictionArcState, setArcRating } from "./arcAddictionArc.ts";

const NOW = "2026-11-27T10:00:00.000Z";
const profile = createAddictionProfile("p1", { name: "חיטוט באוזניים", urgeSensation: "עקצוץ", urgeBodyAreas: [{ region: "ears", side: null }] }, NOW);

/**
 * Part E: trimmed to match arc/arcAddictionArc.ts's own trim --
 * AddictionArcState is now just the handful of rating/reaction fields
 * arc/arcAddictionFlow.ts's recordArcRound actually reads, synthesized
 * directly by live/ArcAddictionSessionScreen.tsx (never populated
 * step by step by a runner component anymore, since the real exercise
 * now runs entirely on the shared Need ARC / ARC Feel engine via the
 * app/arc-addiction/urge-capability.tsx/urge-acceptance.tsx hand-off).
 */

test("createAddictionArcState creates a fresh state for the given kind/startedAt, every rating null and reactions empty, regardless of the profile passed in", () => {
  const efficacy = createAddictionArcState("efficacy", profile, NOW);
  assert.equal(efficacy.kind, "efficacy");
  assert.equal(efficacy.startedAt, NOW);
  assert.equal(efficacy.efficacyRating, null);
  assert.equal(efficacy.acceptanceBefore, null);
  assert.equal(efficacy.acceptanceAfter, null);
  assert.deepEqual(efficacy.reactions, []);

  const acceptance = createAddictionArcState("acceptance", profile, NOW);
  assert.equal(acceptance.kind, "acceptance");
});

test("ratings outside 0..10 are rejected; null clears", () => {
  const s = createAddictionArcState("efficacy", profile, NOW);
  assert.equal(setArcRating(s, "efficacyRating", 10).efficacyRating, 10);
  assert.equal(setArcRating(s, "efficacyRating", 0).efficacyRating, 0);
  assert.equal(setArcRating(s, "efficacyRating", 11).efficacyRating, null);
  assert.equal(setArcRating(s, "efficacyRating", -1).efficacyRating, null);
  assert.equal(setArcRating(setArcRating(s, "efficacyRating", 5), "efficacyRating", null).efficacyRating, null);
});

test("setArcRating never mutates its own field union beyond efficacyRating/acceptanceBefore/acceptanceAfter, each independently settable", () => {
  let s = createAddictionArcState("acceptance", profile, NOW);
  s = setArcRating(s, "acceptanceBefore", 2);
  s = setArcRating(s, "acceptanceAfter", 7);
  assert.equal(s.acceptanceBefore, 2);
  assert.equal(s.acceptanceAfter, 7);
  assert.equal(s.efficacyRating, null, "setting one rating field must never touch another");
});
