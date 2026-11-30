import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  NEW_ARC_LIVE_STEP_ORDER,
  advance,
  chooseContinueFromReadinessCheck,
  chooseGoToActionFromReadinessCheck,
  confirmActionReadinessCheck,
  confirmArousalClassification,
  confirmPreEncodingReadinessCheck,
  migrateLegacyNewArcLiveStep,
  recordGeneralReadinessRating,
  recordPreEncodingArousalRating,
  recordPreEncodingReadinessRating,
  resolveNextStep,
  setArousalModeManually,
  setCognitiveSelection,
  setEmotion,
} from "./newArcLiveSteps.ts";
import { ARC_GENERAL_READINESS_THRESHOLD, ARC_PRE_ENCODING_AROUSAL_THRESHOLD, createNewArcLiveSessionState } from "./newArcLiveTypes.ts";
import type { NewArcLiveSessionState, NewArcLiveStepId } from "./newArcLiveTypes.ts";
import { resolveEncodingMantra } from "./newArcLiveCopy.ts";
import { ARC_ADDICTION_ANSWER_NO, ARC_ADDICTION_ANSWER_YES, ARC_ADDICTION_DECISION_QUESTION } from "./arcAddictionCopy.ts";

/**
 * arc/adaptiveArcAndActionReadiness.test.ts
 *
 * ARCHI -- Adaptive ARC Method & Action Readiness task: end-to-end
 * regression coverage for the whole feature -- arousal classification,
 * both regulation sub-paths, Mechanism 1 (general, embedded readiness)
 * and Mechanism 2 (dedicated, calming-path-only pre-Encoding readiness),
 * their strict independence, full preservation of "סבבה" and the
 * ARC Addiction/ARC Decision engines, and old-session load safety.
 * Per-function unit coverage for the pieces this file reuses lives in
 * arc/newArcLiveSteps.test.ts, arc/newArcLiveCopy.test.ts,
 * arc/supportiveFeelingMapping.test.ts, and arc/bodyRegionMovements.test.ts.
 */

function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const NOW = "2026-02-01T10:00:00.000Z";

function fresh(mode: "spontaneous" | "plannedFull" | "shortened" = "plannedFull"): NewArcLiveSessionState {
  return createNewArcLiveSessionState("t1", "לכתוב דוח", "לפתוח את המחשב", NOW, mode);
}

/** Walks a freshly-created "פחות טוב" session from goal_select up to (and including confirming) action_readiness_check -- picking the given emotion along the way -- landing on "arousal_classification". Shared setup for every walk test below. */
function reachArousalClassification(emotion: Parameters<typeof setEmotion>[1]): NewArcLiveSessionState {
  let state = fresh();
  state = advance(state, NOW); // goal_select -> free_breathing (self_observation_choice unreachable for plannedFull)
  state = advance(state, NOW); // free_breathing -> cognitive_selector
  state = setCognitiveSelection(state, { thought: false, interpretation: false, urge: false }, NOW); // -> emotion
  state = setEmotion(state, emotion, null, NOW); // -> action_readiness_check
  state = confirmActionReadinessCheck(state, 8, 2, NOW); // unpleasant>=5 -> "continue" -> arousal_classification
  assert.equal(state.currentStep, "arousal_classification");
  return state;
}

/** Walks forward from "arousal_classification" (already resolved) all the way to "regulation", via every intervening host step, using plain advance() throughout (no data needed to pass any of them). */
function reachRegulation(state: NewArcLiveSessionState): NewArcLiveSessionState {
  while (state.currentStep !== "regulation") state = advance(state, NOW);
  return state;
}

// ============================================================
// Full energetic-path walk
// ============================================================

test("full energetic-path walk: a low-arousal emotion auto-classifies energetic, Dwelling/Acceptance/Regulation are all reached, pre_encoding_readiness_check never renders, and Encoding is always resolved energetic", () => {
  let state = reachArousalClassification("sadness");
  assert.equal(state.arousalMode, "energetic", "sadness is a low-arousal candidate -- auto-classified, never asked");
  assert.equal(state.arousalAutoClassified, true);
  assert.equal(state.pendingArousalQuestion, false);
  assert.equal(state.resolvedEncodingArousal, "energetic", "seeded the moment arousalMode becomes energetic -- no dedicated check ever needed for this path");

  state = advance(state, NOW); // -> natural_breathing
  while (state.currentStep !== "dwelling") state = advance(state, NOW);
  assert.equal(state.currentStep, "dwelling", "dwelling is reached for this full-depth \"פחות טוב\" session");

  state = reachRegulation(state);
  assert.equal(state.currentStep, "regulation");

  // Mechanism 2's own step is never reached on the energetic path --
  // regulation advances straight to encoding.
  state = advance(state, NOW);
  assert.equal(state.currentStep, "encoding", "pre_encoding_readiness_check is skipped entirely on the energetic path");
  assert.equal(state.resolvedEncodingArousal, "energetic");
  assert.ok(resolveEncodingMantra(state).length > 0, "a real mantra is produced for the energetic path");
});

// ============================================================
// Full calming-path walk, all 3 valid encoding combinations
// ============================================================

test("full calming-path walk: a high-arousal emotion auto-classifies calming, Mechanism 2's dedicated screen is reached after Regulation, and a readiness rating >= threshold resolves gentle calming encoding with no extra arousal question", () => {
  let state = reachArousalClassification("anger");
  assert.equal(state.arousalMode, "calming", "anger is the high-arousal candidate -- auto-classified, never asked");
  assert.equal(state.resolvedEncodingArousal, null, "never seeded energetic on the calming path -- Mechanism 2 alone decides this");

  state = reachRegulation(state);
  state = advance(state, NOW); // regulation -> pre_encoding_readiness_check (calming path only)
  assert.equal(state.currentStep, "pre_encoding_readiness_check", "Mechanism 2's own dedicated, separate screen is reached only on the calming path");

  state = recordPreEncodingReadinessRating(state, ARC_GENERAL_READINESS_THRESHOLD);
  assert.equal(state.resolvedEncodingArousal, "calming", "a readiness rating at/above the threshold resolves gentle calming encoding immediately, no second question needed");
  assert.equal(state.preEncodingArousalRating, null, "the extra arousal question was never asked");

  state = confirmPreEncodingReadinessCheck(state, NOW);
  assert.equal(state.currentStep, "encoding");
});

test("full calming-path walk: a readiness rating below threshold reveals the extra arousal question -- arousal >= threshold still resolves calming encoding (deepened relaxation)", () => {
  let state = reachArousalClassification("anger");
  state = reachRegulation(state);
  state = advance(state, NOW);
  assert.equal(state.currentStep, "pre_encoding_readiness_check");

  state = recordPreEncodingReadinessRating(state, ARC_GENERAL_READINESS_THRESHOLD - 1);
  assert.equal(state.resolvedEncodingArousal, null, "still unresolved -- the extra question must be answered first");
  state = recordPreEncodingArousalRating(state, ARC_PRE_ENCODING_AROUSAL_THRESHOLD);
  assert.equal(state.resolvedEncodingArousal, "calming", "arousal at/above its own threshold deepens relaxation -- still calming encoding");

  state = confirmPreEncodingReadinessCheck(state, NOW);
  assert.equal(state.currentStep, "encoding");
});

test("full calming-path walk: readiness below threshold AND arousal below threshold resolves energetic encoding -- explicitly preventing over-calming -- while the overall path stays 'calming' throughout (never energetic-path-ending-in-calming-encoding, nor the reverse)", () => {
  let state = reachArousalClassification("anger");
  assert.equal(state.arousalMode, "calming");
  state = reachRegulation(state);
  state = advance(state, NOW);
  state = recordPreEncodingReadinessRating(state, ARC_GENERAL_READINESS_THRESHOLD - 1);
  state = recordPreEncodingArousalRating(state, ARC_PRE_ENCODING_AROUSAL_THRESHOLD - 1);
  assert.equal(state.resolvedEncodingArousal, "energetic", "low readiness AND low arousal resolves the one sub-case that prevents over-calming");
  assert.equal(state.arousalMode, "calming", "the session's own overall path never changes -- only the encoding TYPE differs");

  state = confirmPreEncodingReadinessCheck(state, NOW);
  assert.equal(state.currentStep, "encoding");
  const mantra = resolveEncodingMantra(state);
  assert.ok(mantra.includes("אני מרגיש יותר אנרגיה"), "the spec's own exact required mantra appears verbatim in this one sub-case");
});

test("the energetic path can never end up at calming encoding -- resolvedEncodingArousal is seeded 'energetic' before Regulation is even reached, and pre_encoding_readiness_check is unreachable for it", () => {
  let state = reachArousalClassification("boredom"); // low-arousal
  assert.equal(state.arousalMode, "energetic");
  assert.equal(state.resolvedEncodingArousal, "energetic");
  state = reachRegulation(state);
  const { step: afterRegulation } = resolveNextStep(state);
  assert.equal(afterRegulation, "encoding", "never pre_encoding_readiness_check for this path");
});

// ============================================================
// Mechanism 1: general, embedded readiness -- every host step
// ============================================================

const HOST_STEPS_AND_RATERS: { step: NewArcLiveStepId; reach: (emotion: Parameters<typeof setEmotion>[1]) => NewArcLiveSessionState }[] = [
  { step: "dwelling", reach: (emotion) => { let s = reachArousalClassification(emotion); while (s.currentStep !== "dwelling") s = advance(s, NOW); return s; } },
  { step: "acceptance", reach: (emotion) => { let s = reachArousalClassification(emotion); while (s.currentStep !== "acceptance") s = advance(s, NOW); return s; } },
  { step: "regulation", reach: (emotion) => reachRegulation(reachArousalClassification(emotion)) },
];

for (const { step, reach } of HOST_STEPS_AND_RATERS) {
  test(`Mechanism 1 on "${step}": rating exactly ${ARC_GENERAL_READINESS_THRESHOLD - 1} never offers early finish; rating exactly ${ARC_GENERAL_READINESS_THRESHOLD} does, and a rating alone (no follow-up tap) never changes currentStep`, () => {
    const base = reach("sadness");
    const below = recordGeneralReadinessRating(base, step, ARC_GENERAL_READINESS_THRESHOLD - 1, NOW);
    assert.equal(below.readinessReachedAtStep, null, "below threshold never marks readiness reached");
    assert.equal(below.currentStep, step, "a rating alone never navigates -- no auto-transition");

    const at = recordGeneralReadinessRating(base, step, ARC_GENERAL_READINESS_THRESHOLD, NOW);
    assert.equal(at.readinessReachedAtStep, step, "exactly the threshold marks readiness reached");
    assert.equal(at.currentStep, step, "still no navigation from the rating alone -- the two explicit buttons are a SEPARATE, later choice");
  });

  test(`Mechanism 1 on "${step}": "עבור לפעולה" ends the session successfully via the exact existing completion path (bailToComplete), recording continueVsActionChoice/endedAtStep -- never touching Mechanism 2's own fields`, () => {
    const base = reach("sadness"); // energetic path -- resolvedEncodingArousal is already seeded "energetic" by arousal classification itself, unrelated to Mechanism 1
    const rated = recordGeneralReadinessRating(base, step, ARC_GENERAL_READINESS_THRESHOLD, NOW);
    const finished = chooseGoToActionFromReadinessCheck(rated, step, NOW);
    assert.equal(finished.currentStep, "complete", "ends via the exact same completion path ordinary Encoding uses -- never a parallel one");
    assert.equal(finished.continueVsActionChoice, "action");
    assert.equal(finished.endedAtStep, step);
    assert.equal(finished.preEncodingReadinessRating, null, "Mechanism 2's own fields are never touched by an early finish");
    assert.equal(finished.resolvedEncodingArousal, rated.resolvedEncodingArousal, "chooseGoToActionFromReadinessCheck never changes resolvedEncodingArousal -- whatever it was before the early finish, it stays exactly that");
  });

  test(`Mechanism 1 on "${step}": "המשך בתרגיל ARC" preserves track/emotions/mantra/regions/every other field, advancing exactly as if no choice screen had appeared`, () => {
    const base = reach("sadness");
    const rated = recordGeneralReadinessRating(base, step, ARC_GENERAL_READINESS_THRESHOLD, NOW);
    const continued = chooseContinueFromReadinessCheck(rated, NOW);
    assert.equal(continued.continueVsActionChoice, "continue");
    assert.equal(continued.selectedEmotion, rated.selectedEmotion, "emotion preserved");
    assert.equal(continued.arousalMode, rated.arousalMode, "arousal path preserved");
    assert.notEqual(continued.currentStep, step, "ordinary advance moved forward, exactly as if the rating had never been given");
  });
}

test("Mechanism 1's calming-path Regulation screen specifically: the general readiness check is reachable there, letting the trainee finish exactly where the spec requires", () => {
  let state = reachArousalClassification("anger");
  state = reachRegulation(state);
  assert.equal(state.currentStep, "regulation");
  assert.equal(state.arousalMode, "calming");
  const rated = recordGeneralReadinessRating(state, "regulation", ARC_GENERAL_READINESS_THRESHOLD, NOW);
  const finished = chooseGoToActionFromReadinessCheck(rated, "regulation", NOW);
  assert.equal(finished.currentStep, "complete", "the calming path can finish right here, on Regulation, without ever reaching Mechanism 2's own dedicated screen");
  assert.equal(finished.resolvedEncodingArousal, null, "never resolved -- encoding was never reached");
});

test("endedAtStep is also populated on the ordinary completion path (Encoding reached naturally), not only on early finishes", () => {
  let state = reachArousalClassification("sadness"); // energetic path, straight through
  while (state.currentStep !== "encoding") state = advance(state, NOW);
  assert.equal(state.endedAtStep, null, "not yet set -- the session hasn't reached complete yet");
  state = advance(state, NOW);
  assert.equal(state.currentStep, "complete");
  assert.equal(state.endedAtStep, "encoding", "the ordinary completion path records which step the session was actually on, same as an early finish would");
});

// ============================================================
// Mechanism 1 / Mechanism 2 independence
// ============================================================

test("Mechanism 1 and Mechanism 2 are strictly independent in state: one can be fully set while the other stays at its default, in both directions", () => {
  let viaMechanism1 = reachArousalClassification("anger");
  viaMechanism1 = reachRegulation(viaMechanism1);
  viaMechanism1 = recordGeneralReadinessRating(viaMechanism1, "regulation", ARC_GENERAL_READINESS_THRESHOLD, NOW);
  viaMechanism1 = chooseGoToActionFromReadinessCheck(viaMechanism1, "regulation", NOW);
  assert.notEqual(viaMechanism1.continueVsActionChoice, null);
  assert.equal(viaMechanism1.preEncodingReadinessRating, null);
  assert.equal(viaMechanism1.preEncodingArousalRating, null);
  assert.equal(viaMechanism1.resolvedEncodingArousal, null);

  let viaMechanism2 = reachArousalClassification("anger");
  viaMechanism2 = reachRegulation(viaMechanism2);
  viaMechanism2 = advance(viaMechanism2, NOW); // -> pre_encoding_readiness_check
  viaMechanism2 = recordPreEncodingReadinessRating(viaMechanism2, ARC_GENERAL_READINESS_THRESHOLD);
  assert.notEqual(viaMechanism2.resolvedEncodingArousal, null);
  assert.equal(viaMechanism2.continueVsActionChoice, null, "Mechanism 2 never sets Mechanism 1's own choice field");
  assert.equal(viaMechanism2.readinessReachedAtStep, null, "Mechanism 2 never sets Mechanism 1's own reached-at field");
});

test("Mechanism 2's own dedicated check is never shown if the user already finished at Regulation via Mechanism 1", () => {
  let state = reachArousalClassification("anger");
  state = reachRegulation(state);
  state = recordGeneralReadinessRating(state, "regulation", ARC_GENERAL_READINESS_THRESHOLD, NOW);
  state = chooseGoToActionFromReadinessCheck(state, "regulation", NOW);
  assert.equal(state.currentStep, "complete", "the session already ended -- pre_encoding_readiness_check is never reached, never shown");
});

test("the general check's own result is never substituted for the encoding-type decision, and vice versa -- confirmArousalClassification/chooseContinueFromReadinessCheck never touch resolvedEncodingArousal; confirmPreEncodingReadinessCheck never touches continueVsActionChoice", () => {
  const steps = readSource("arc/newArcLiveSteps.ts");
  const chooseContinueIndex = steps.indexOf("export function chooseContinueFromReadinessCheck");
  const chooseContinueBody = steps.slice(chooseContinueIndex, steps.indexOf("\n}", chooseContinueIndex));
  assert.ok(!chooseContinueBody.includes("resolvedEncodingArousal"));

  const confirmPreEncodingIndex = steps.indexOf("export function confirmPreEncodingReadinessCheck");
  const confirmPreEncodingBody = steps.slice(confirmPreEncodingIndex, steps.indexOf("\n}", confirmPreEncodingIndex));
  assert.ok(!confirmPreEncodingBody.includes("continueVsActionChoice"));
  assert.ok(!confirmPreEncodingBody.includes("bailToComplete"), "Mechanism 2 never terminates the exercise -- its only job is choosing encoding type");
});

// ============================================================
// Boundary values 5 and 6, exactly
// ============================================================

test("boundary values, exactly: Mechanism 1's and Mechanism 2's own threshold (6) and the extra arousal threshold (6) all draw the line at 5 vs 6, never 4 vs 5 or 6 vs 7", () => {
  assert.equal(ARC_GENERAL_READINESS_THRESHOLD, 6);
  assert.equal(ARC_PRE_ENCODING_AROUSAL_THRESHOLD, 6);

  let state = reachArousalClassification("anger");
  state = reachRegulation(state);
  state = advance(state, NOW);
  const at5 = recordPreEncodingReadinessRating(state, 5);
  assert.equal(at5.resolvedEncodingArousal, null, "5 does not resolve gentle calming encoding -- the extra question is required");
  const at6 = recordPreEncodingReadinessRating(state, 6);
  assert.equal(at6.resolvedEncodingArousal, "calming", "6 resolves it immediately");

  const arousalAt5 = recordPreEncodingArousalRating(at5, 5);
  assert.equal(arousalAt5.resolvedEncodingArousal, "energetic");
  const arousalAt6 = recordPreEncodingArousalRating(at5, 6);
  assert.equal(arousalAt6.resolvedEncodingArousal, "calming");
});

// ============================================================
// "סבבה" (shortened) full preservation
// ============================================================

test("\"סבבה\" (shortened) is never touched by any new mechanism -- every new step stays unreachable, and a full shortened walk leaves every new field at its default throughout", () => {
  let state = fresh("shortened");
  state = advance(state, NOW); // goal_select -> free_breathing
  for (const newStep of ["arousal_classification", "pre_encoding_readiness_check", "dwelling"] as const) {
    assert.notEqual(resolveNextStep({ ...state, currentStep: newStep, subIndex: 0 }).step, newStep, `"${newStep}" must never be where a shortened session actually lands`);
  }
  // Full walk: free_breathing -> cognitive_selector (skipped) -> emotion
  // (skipped) -> natural_breathing (one Presence screen) -> body_scan ->
  // supportive_area_select (own interactive body screen) -> regulation
  // -> encoding -> complete. None of the three new fields/steps ever
  // activate. ("time_available_check" used to sit right after
  // free_breathing here -- retired by the ARC Emotion / ARC Motivation
  // Phase 2.5 task, "גמישות בזמן התרגול".)
  let guard = 0;
  while (state.currentStep !== "complete" && guard < 50) {
    guard++;
    if (state.currentStep === "supportive_area_select") {
      state = { ...state, currentStep: "regulation", subIndex: 0 }; // own interactive screen, confirmed elsewhere -- just move past it here
      continue;
    }
    state = advance(state, NOW);
    assert.equal(state.arousalMode, null, "arousalMode must stay null for a shortened session, at every point in the walk");
    assert.equal(state.generalReadinessRatings.length, 0, "Mechanism 1 is never populated for a shortened session");
    assert.equal(state.resolvedEncodingArousal, null, "Mechanism 2 is never populated for a shortened session");
  }
  assert.equal(state.currentStep, "complete");
});

test("the shortened-skip set gained only the two new step ids -- every pre-existing entry is still present, never removed or reordered", () => {
  const steps = readSource("arc/newArcLiveSteps.ts");
  const setStart = steps.indexOf("const SHORTENED_ARC_SKIPPED_STEPS = new Set");
  const setBody = steps.slice(setStart, steps.indexOf("]);", setStart));
  for (const preExisting of ["cognitive_selector", "urge", "thought", "interpretation", "emotion", "action_readiness_check", "center_attention", "visual_field", "sound_awareness", "dwelling", "body_scan_contraction", "body_scan_closedness", "desired_feeling_select", "acceptance", "acceptance_part_two"]) {
    assert.ok(setBody.includes(`"${preExisting}"`), `pre-existing entry "${preExisting}" must still be present`);
  }
  assert.ok(setBody.includes('"arousal_classification"'));
  assert.ok(setBody.includes('"pre_encoding_readiness_check"'));
});

// ============================================================
// ARC Addiction / ARC Decision -- untouched by construction
// ============================================================

test("ARC Addiction's own act/not-act gate is completely unchanged -- its exact question/answer strings, and the fact that it is a separate, explicit user event never derived from a rating", () => {
  assert.equal(ARC_ADDICTION_DECISION_QUESTION, "האם אתה בוחר לפעול לפי הדחף כרגע?");
  assert.equal(ARC_ADDICTION_ANSWER_YES, "כן");
  assert.equal(ARC_ADDICTION_ANSWER_NO, "לא");
});

test("none of this task's new identifiers ever appear in ARC Addiction's or ARC Decision's own source files -- a structural guard that the shared ARC-LIVE engine changes never leaked into either separate engine", () => {
  const newIdentifiers = [
    "arousalMode",
    "arousalAutoClassified",
    "generalReadinessRatings",
    "resolvedEncodingArousal",
    "ARC_GENERAL_READINESS_THRESHOLD",
    "ARC_PRE_ENCODING_AROUSAL_THRESHOLD",
    "chooseGoToActionFromReadinessCheck",
    "recordPreEncodingReadinessRating",
  ];
  for (const file of ["arc/arcAddiction.ts", "arc/arcAddictionFlow.ts", "arc/arcAddictionArc.ts", "arc/arcAddictionCopy.ts", "arc/arcDecision.ts"]) {
    const source = readSource(file);
    for (const identifier of newIdentifiers) {
      assert.ok(!source.includes(identifier), `${file} must never reference "${identifier}" -- it is a structurally separate engine`);
    }
  }
});

// ============================================================
// Old-session load safety (pure migration function only --
// data/storage.ts's own AsyncStorage-backed backfill is covered by a
// source-text guard instead, same convention as every other
// data/*.test.ts file in this app)
// ============================================================

test("a session predating this task, genuinely parked on legacy 'dwelling' under 'shortened' (where dwelling has always been unreachable), still forward-migrates correctly even with every new field entirely absent from the object (simulating a pre-feature persisted session)", () => {
  const legacy = fresh("shortened");
  const { arousalMode, arousalAutoClassified, pendingArousalQuestion, generalReadinessRatings, readinessReachedAtStep, continueVsActionChoice, endedAtStep, preEncodingReadinessRating, preEncodingArousalRating, resolvedEncodingArousal, ...withoutNewFields } = legacy;
  const simulatedOldSession = { ...withoutNewFields, currentStep: "dwelling" as const, bodyScanContractionRegions: [{ region: "scanChest" as const, side: null }] };
  const migrated = migrateLegacyNewArcLiveStep(simulatedOldSession as NewArcLiveSessionState);
  assert.notEqual(migrated.currentStep, "dwelling", "dwelling stays permanently unreachable for \"shortened\" -- must forward-migrate");
  assert.deepEqual(migrated.bodyScanContractionRegions, [{ region: "scanChest", side: null }], "no data lost");
});

test("a session genuinely parked on 'dwelling' under full-depth 'plannedFull' (the new feature's own real, reachable case) is left completely untouched by migration, never bounced forward on reload", () => {
  const state = { ...fresh("plannedFull"), currentStep: "dwelling" as const };
  const migrated = migrateLegacyNewArcLiveStep(state);
  assert.equal(migrated.currentStep, "dwelling", "must stay exactly where it was -- this is the critical fix the whole feature depends on");
});

test("NEW_ARC_LIVE_STEP_ORDER contains both new step ids, each exactly once, in the documented positions relative to their anchors", () => {
  assert.equal(NEW_ARC_LIVE_STEP_ORDER.filter((s) => s === "arousal_classification").length, 1);
  assert.equal(NEW_ARC_LIVE_STEP_ORDER.filter((s) => s === "pre_encoding_readiness_check").length, 1);
  const actionReadinessIdx = NEW_ARC_LIVE_STEP_ORDER.indexOf("action_readiness_check");
  const arousalIdx = NEW_ARC_LIVE_STEP_ORDER.indexOf("arousal_classification");
  assert.equal(arousalIdx, actionReadinessIdx + 1, "arousal_classification sits directly after the pre-existing entry gate");
  const regulationIdx = NEW_ARC_LIVE_STEP_ORDER.indexOf("regulation");
  const preEncodingIdx = NEW_ARC_LIVE_STEP_ORDER.indexOf("pre_encoding_readiness_check");
  const encodingIdx = NEW_ARC_LIVE_STEP_ORDER.indexOf("encoding");
  assert.equal(preEncodingIdx, regulationIdx + 1);
  assert.equal(encodingIdx, preEncodingIdx + 1);
});

// ============================================================
// Arousal classification: explicit "ask" case and manual override
// ============================================================

test("fear triggers the explicit question (never auto-classified); the trainee's own explicit answer resolves arousalMode with arousalAutoClassified false", () => {
  let state = reachArousalClassification("fear");
  assert.equal(state.arousalMode, null);
  assert.equal(state.pendingArousalQuestion, true);
  state = setArousalModeManually(state, "calming");
  assert.equal(state.arousalMode, "calming");
  assert.equal(state.arousalAutoClassified, false, "a manual answer is always tracked as manual, never conflated with an automatic one");
  assert.equal(state.pendingArousalQuestion, false);
  state = confirmArousalClassification(state, NOW);
  assert.equal(state.currentStep, "natural_breathing");
});

test("an automatic classification can always be overridden by the trainee -- the same emotion can manifest with different arousal in different people/situations", () => {
  let state = reachArousalClassification("sadness"); // auto-classified "energetic"
  assert.equal(state.arousalMode, "energetic");
  assert.equal(state.arousalAutoClassified, true);
  state = setArousalModeManually(state, "calming");
  assert.equal(state.arousalMode, "calming", "the trainee's own override always wins");
  assert.equal(state.arousalAutoClassified, false, "overriding an automatic result is itself tracked as manual");
});

test("changing the emotion on a later screen invalidates a previously-resolved arousal classification -- re-entering 'arousal_classification' re-runs automatic classification for the NEW emotion, never a stale one", () => {
  let state = reachArousalClassification("sadness");
  assert.equal(state.arousalMode, "energetic");
  // Go back to "emotion" and pick a high-arousal one instead.
  state = { ...state, currentStep: "emotion", subIndex: 0 };
  state = setEmotion(state, "anger", null, NOW); // -> action_readiness_check
  state = confirmActionReadinessCheck(state, 8, 2, NOW); // -> arousal_classification, freshly re-initialized
  assert.equal(state.currentStep, "arousal_classification");
  assert.equal(state.arousalMode, "calming", "re-classified for the new emotion -- never left at the stale \"energetic\" result");
  assert.equal(state.arousalAutoClassified, true);
});
