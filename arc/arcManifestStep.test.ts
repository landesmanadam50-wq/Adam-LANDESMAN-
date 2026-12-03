import test from "node:test";
import assert from "node:assert/strict";

import {
  ARC_MANIFEST_PAGE_ORDER,
  createArcManifestStepState,
  pickRandomBehavior,
  resolveEligibleBehaviors,
  resolveEligiblePurposeManifests,
  resolveManifestPageMantra,
  resolveNextManifestPage,
  resolvePersistenceMantra,
} from "./arcManifestStep.ts";
import { createEmptyFutureBehavior, createEmptyPurposeManifest } from "./purposeManifest.ts";
import type { FutureBehavior, PurposeManifest } from "./purposeManifest.ts";

const NOW = "2026-11-10T12:00:00.000Z";

function behavior(id: string, description: string): FutureBehavior {
  return { ...createEmptyFutureBehavior(id), description, reason: "" };
}

function manifest(id: string, personalIdentity: string, behaviors: [FutureBehavior, FutureBehavior, FutureBehavior]): PurposeManifest {
  return { ...createEmptyPurposeManifest(id, NOW), personalIdentity, behaviors };
}

test("resolveEligibleBehaviors keeps only behaviors with a non-blank description", () => {
  const m = manifest("m1", "אני אדם רגוע", [
    behavior("b1", "קם מוקדם בבוקר"),
    behavior("b2", "   "),
    behavior("b3", ""),
  ]);
  const eligible = resolveEligibleBehaviors(m);
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].id, "b1");
});

test("resolveEligiblePurposeManifests excludes a manifest with a blank personalIdentity even when it has valid behaviors", () => {
  const m = manifest("m1", "", [behavior("b1", "קם מוקדם"), behavior("b2", ""), behavior("b3", "")]);
  assert.deepEqual(resolveEligiblePurposeManifests([m]), []);
});

test("resolveEligiblePurposeManifests excludes a manifest with a valid identity but all-blank behavior descriptions", () => {
  const m = manifest("m1", "אני אדם רגוע", [behavior("b1", ""), behavior("b2", "   "), behavior("b3", "")]);
  assert.deepEqual(resolveEligiblePurposeManifests([m]), []);
});

test("resolveEligiblePurposeManifests includes a manifest with a valid identity and at least one non-blank behavior among mixed blank/non-blank ones", () => {
  const m = manifest("m1", "אני אדם רגוע", [behavior("b1", ""), behavior("b2", "קם מוקדם"), behavior("b3", "")]);
  const result = resolveEligiblePurposeManifests([m]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "m1");
});

test("pickRandomBehavior with an injected deterministic pickIndex returns the exact expected element", () => {
  const behaviors = [behavior("b1", "א"), behavior("b2", "ב"), behavior("b3", "ג")];
  assert.equal(pickRandomBehavior(behaviors, () => 0)?.id, "b1");
  assert.equal(pickRandomBehavior(behaviors, () => 2)?.id, "b3");
});

test("pickRandomBehavior returns null for an empty array", () => {
  assert.equal(pickRandomBehavior([]), null);
});

test("resolveNextManifestPage walks the full page order and returns null past the last page", () => {
  assert.equal(resolveNextManifestPage("random_behavior"), "identity");
  assert.equal(resolveNextManifestPage("identity"), "future_action");
  assert.equal(resolveNextManifestPage("future_action"), "persistence");
  assert.equal(resolveNextManifestPage("persistence"), null);
  assert.deepEqual(ARC_MANIFEST_PAGE_ORDER, ["random_behavior", "identity", "future_action", "persistence"]);
});

test("createArcManifestStepState starts at the first page and carries the chosen manifest/behavior's real data", () => {
  const b = behavior("b1", "קם מוקדם בבוקר");
  const m = manifest("m1", "אני אדם רגוע", [b, behavior("b2", ""), behavior("b3", "")]);
  const state = createArcManifestStepState(m, b);
  assert.equal(state.currentPage, "random_behavior");
  assert.equal(state.manifestId, "m1");
  assert.equal(state.behaviorId, "b1");
  assert.equal(state.behaviorDescription, "קם מוקדם בבוקר");
  assert.equal(state.personalIdentity, "אני אדם רגוע");
});

test("resolveManifestPageMantra's 'random_behavior' page threads the real behavior description through, with an outside-observer framing", () => {
  const b = behavior("b1", "קם מוקדם בבוקר");
  const m = manifest("m1", "אני אדם רגוע", [b, behavior("b2", ""), behavior("b3", "")]);
  const state = createArcManifestStepState(m, b);
  const mantra = resolveManifestPageMantra(state, "לפתוח את הספר");
  assert.ok(mantra.includes("קם מוקדם בבוקר"));
  assert.ok(mantra.includes("מהצד"), "must read as an outside-observer framing, distinct from resolveEncodingImageryMantra's direct framing");
});

test("resolveManifestPageMantra's 'identity' page returns personalIdentity verbatim, unaltered", () => {
  const b = behavior("b1", "קם מוקדם בבוקר");
  const m = manifest("m1", "אני אדם רגוע ובטוח בעצמי", [b, behavior("b2", ""), behavior("b3", "")]);
  const state = { ...createArcManifestStepState(m, b), currentPage: "identity" as const };
  assert.equal(resolveManifestPageMantra(state, "לפתוח את הספר"), "אני אדם רגוע ובטוח בעצמי");
});

test("resolveManifestPageMantra's 'future_action' page threads the real firstActionText through, with a sustained outside-observer framing", () => {
  const b = behavior("b1", "קם מוקדם בבוקר");
  const m = manifest("m1", "אני אדם רגוע", [b, behavior("b2", ""), behavior("b3", "")]);
  const state = { ...createArcManifestStepState(m, b), currentPage: "future_action" as const };
  const mantra = resolveManifestPageMantra(state, "לפתוח את הספר");
  assert.ok(mantra.includes("לפתוח את הספר"));
  assert.ok(mantra.includes("מהצד"));
  assert.ok(mantra.includes("לאורך זמן"), "must read as sustained over time, distinct from resolveEncodingImageryMantra's single-moment framing");
});

test("resolveManifestPageMantra's 'persistence' page matches resolvePersistenceMantra exactly", () => {
  const b = behavior("b1", "קם מוקדם בבוקר");
  const m = manifest("m1", "אני אדם רגוע", [b, behavior("b2", ""), behavior("b3", "")]);
  const state = { ...createArcManifestStepState(m, b), currentPage: "persistence" as const };
  assert.equal(resolveManifestPageMantra(state, "לפתוח את הספר"), resolvePersistenceMantra("לפתוח את הספר"));
});

test("resolvePersistenceMantra matches the user's own exact given wording, verbatim", () => {
  assert.equal(resolvePersistenceMantra("לפתוח את הספר"), "אני מדמיין את עצמי מבצע את לפתוח את הספר ומתמיד בה לאורך זמן.");
});
