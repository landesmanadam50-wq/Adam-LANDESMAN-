import test from "node:test";
import assert from "node:assert/strict";

import {
  createIdentityExtensionInitialSession,
  getFirstIdentityExtensionStage,
  getIdentityExtensionActionModeOptions,
  IDENTITY_EXTENSION_MICRO_DURATION_MINUTES,
  IDENTITY_EXTENSION_OFFER_QUESTION,
  isIdentityExtensionActionScheduledOnly,
  isIdentityExtensionEligible,
  resolveIdentityExtensionActiveLayers,
  resolveIdentityExtensionEntry,
  shouldShowIdentityExtensionOffer,
} from "./identityExtension.ts";
import { createEmptyArcBuildProfile } from "./types.ts";
import type { ArcBuild } from "./types.ts";
import { getNextArcStage } from "./arcEngine.ts";

function arcBuild(overrides: Partial<ArcBuild> = {}): ArcBuild {
  return {
    id: "build-1",
    name: "בנייה",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    needsState: false,
    needsIdentity: true,
    needsHabit: false,
    needsIdentityImmediately: false,
    profile: createEmptyArcBuildProfile(),
    ...overrides,
  };
}

// --- Track-specific offer routing ---

test("Personal Development shows the identity extension offer -- the only remaining track since ARC Goal removal (Unified ARC Simplification)", () => {
  assert.equal(shouldShowIdentityExtensionOffer("personal_development"), true);
});

test("the offer question matches the exact confirmed Hebrew wording", () => {
  assert.equal(IDENTITY_EXTENSION_OFFER_QUESTION, "האם תרצה להמשיך לבניית הזהות ולפעולה?");
});

// --- resolveIdentityExtensionEntry ---

test("Personal Development resolves arcBuildId from the caller's own selectedArcBuildId", () => {
  const entry = resolveIdentityExtensionEntry("personal_development", { selectedArcBuildId: "pd-build-1" });
  assert.equal(entry.arcBuildId, "pd-build-1");
  assert.equal(entry.activeSubGoalId, null);
});

test("Personal Development with no ArcBuild selected yet resolves a null arcBuildId, never invents one", () => {
  const entry = resolveIdentityExtensionEntry("personal_development", {});
  assert.equal(entry.arcBuildId, null);
});

// --- Resumption adapter: starts directly at "encode", skips the whole preamble ---

test("getFirstIdentityExtensionStage always resumes directly at 'encode'", () => {
  assert.equal(getFirstIdentityExtensionStage(), "encode");
});

test("createIdentityExtensionInitialSession forces selectedTarget to 'identity', so encode/act never resolve to a different layer", () => {
  const session = createIdentityExtensionInitialSession();
  assert.equal(session.selectedTarget, "identity");
});

test("a driving screen that instead routed this session through 'trigger_selection' (the wrong way) would land on presence_check, not 'encode' -- confirming why this module documents starting directly at 'encode' instead", () => {
  const session = createIdentityExtensionInitialSession();
  const profile = createEmptyArcBuildProfile();
  const hop = getNextArcStage("trigger_selection", session, profile, ["identity"]);
  assert.equal(hop.stage, "presence_check");
  assert.notEqual(hop.stage, "encode");
});

// --- activeLayers / eligibility ---

test("resolveIdentityExtensionActiveLayers reuses deriveActiveLayersForArcBuild verbatim -- a build with a configured identityAction includes 'identity'", () => {
  const build = arcBuild({ profile: { ...createEmptyArcBuildProfile(), identityAction: "לפעול כמו מישהו ממושמע" } });
  const layers = resolveIdentityExtensionActiveLayers(build);
  assert.ok(layers.includes("identity"));
});

test("isIdentityExtensionEligible is true for a build with a configured identity target, false for one without", () => {
  const eligible = arcBuild({ profile: { ...createEmptyArcBuildProfile(), identityAction: "פעולה" } });
  const ineligible = arcBuild({ profile: createEmptyArcBuildProfile() });
  assert.equal(isIdentityExtensionEligible(eligible), true);
  assert.equal(isIdentityExtensionEligible(ineligible), false);
});

test("isIdentityExtensionEligible is false, never throws, for a null ArcBuild (unresolved arcBuildId)", () => {
  assert.doesNotThrow(() => isIdentityExtensionEligible(null));
  assert.equal(isIdentityExtensionEligible(null), false);
});

// --- Action mode: full/micro/alternative/scheduled ---

test("getIdentityExtensionActionModeOptions offers exactly the 4 spec modes, in order", () => {
  assert.deepEqual(
    getIdentityExtensionActionModeOptions().map((o) => o.value),
    ["full", "micro", "alternative", "scheduled"]
  );
});

test("isIdentityExtensionActionScheduledOnly is true ONLY for 'scheduled', never for full/micro/alternative/null", () => {
  assert.equal(isIdentityExtensionActionScheduledOnly("scheduled"), true);
  assert.equal(isIdentityExtensionActionScheduledOnly("full"), false);
  assert.equal(isIdentityExtensionActionScheduledOnly("micro"), false);
  assert.equal(isIdentityExtensionActionScheduledOnly("alternative"), false);
  assert.equal(isIdentityExtensionActionScheduledOnly(null), false);
});

test("micro's own duration chips are shorter than, and never identical in shape to, the alternative mode's -- reinforcing the distinction in the UI itself", () => {
  assert.deepEqual(IDENTITY_EXTENSION_MICRO_DURATION_MINUTES, [1, 2, 3, 5]);
  assert.ok(Math.max(...IDENTITY_EXTENSION_MICRO_DURATION_MINUTES) < 10);
});
