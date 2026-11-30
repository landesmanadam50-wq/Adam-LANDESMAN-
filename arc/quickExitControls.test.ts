import test from "node:test";
import assert from "node:assert/strict";

import {
  advance,
  bailToComplete,
  confirmActionReadinessCheck,
  endSessionWithReason,
  isRegulationAheadOfStep,
  jumpToRegulationForTimeConstraint,
  markStepSkippedNotNeeded,
  recordSelfReportedImprovementRating,
} from "./newArcLiveSteps.ts";
import { createNewArcLiveSessionState } from "./newArcLiveTypes.ts";
import type { NewArcLiveSessionState } from "./newArcLiveTypes.ts";

/**
 * arc/quickExitControls.test.ts
 *
 * ARC Emotion / ARC Motivation Phase 2.5 task ("גמישות בזמן התרגול"):
 * regression tests for the 5 new pure functions requirements 2-4
 * introduce (isRegulationAheadOfStep, jumpToRegulationForTimeConstraint,
 * endSessionWithReason, recordSelfReportedImprovementRating,
 * markStepSkippedNotNeeded), plus advance()'s own new
 * visitedSteps/skippedStepsNotNeeded bookkeeping. See
 * arc/actionReadinessCheck.test.ts for requirement 1's own coverage
 * (the retired time/depth mechanism).
 */

const NOW = "2026-01-05T12:00:00.000Z";

function fresh(mode: NewArcLiveSessionState["arcInvocationMode"] = "plannedFull"): NewArcLiveSessionState {
  return createNewArcLiveSessionState("t1", "לכתוב דוח", "לפתוח את המחשב", NOW, mode);
}

// --- isRegulationAheadOfStep ---

test("isRegulationAheadOfStep is true for an ordinary pre-regulation step, for every mode that actually has a regulation step (spontaneous/plannedFull/shortened)", () => {
  for (const mode of ["spontaneous", "plannedFull", "shortened"] as const) {
    const state = { ...fresh(mode), currentStep: "natural_breathing" as const };
    assert.equal(isRegulationAheadOfStep(state), true, `expected true for mode ${mode}`);
  }
});

test("isRegulationAheadOfStep is false once the session is already ON regulation, or past it (encoding)", () => {
  assert.equal(isRegulationAheadOfStep({ ...fresh(), currentStep: "regulation" }), false);
  assert.equal(isRegulationAheadOfStep({ ...fresh(), currentStep: "encoding" }), false);
  assert.equal(isRegulationAheadOfStep({ ...fresh(), currentStep: "complete" }), false);
});

test("isRegulationAheadOfStep is false for every plannedMini step -- NEW_ARC_MINI_STEP_ORDER has no 'regulation' step at all", () => {
  const state = { ...fresh("plannedMini"), currentStep: "mini_presence" as const };
  assert.equal(isRegulationAheadOfStep(state), false);
});

// --- jumpToRegulationForTimeConstraint ---

test("jumpToRegulationForTimeConstraint lands on 'regulation' with subIndex 0, and records it in visitedSteps", () => {
  const state = { ...fresh("spontaneous"), currentStep: "natural_breathing" as const };
  const jumped = jumpToRegulationForTimeConstraint(state, "2026-01-05T13:00:00.000Z");
  assert.equal(jumped.currentStep, "regulation");
  assert.equal(jumped.subIndex, 0);
  assert.equal(jumped.currentStepEnteredAt, "2026-01-05T13:00:00.000Z");
  assert.ok(jumped.visitedSteps.includes("regulation"));
});

test("jumpToRegulationForTimeConstraint preserves arousal-based routing, pre-selected body sensations/supportive regions, and every other already-resolved field completely untouched", () => {
  const state: NewArcLiveSessionState = {
    ...fresh("spontaneous"),
    currentStep: "natural_breathing",
    arousalMode: "calming",
    arousalAutoClassified: true,
    resolvedEncodingArousal: "calming",
    bodyScanContractionRegions: [{ region: "scanChest", side: "left" }],
    openingBodyScanRegions: [{ region: "scanChest", side: "left", role: "opening" }],
    customSupportiveFeelingText: "רוגע",
  };
  const jumped = jumpToRegulationForTimeConstraint(state, NOW);
  assert.equal(jumped.arousalMode, "calming");
  assert.equal(jumped.arousalAutoClassified, true);
  assert.equal(jumped.resolvedEncodingArousal, "calming");
  assert.deepEqual(jumped.bodyScanContractionRegions, [{ region: "scanChest", side: "left" }]);
  assert.deepEqual(jumped.openingBodyScanRegions, [{ region: "scanChest", side: "left", role: "opening" }]);
  assert.equal(jumped.customSupportiveFeelingText, "רוגע");
});

test("jumpToRegulationForTimeConstraint records exactly the steps that were still reachable between the jump-from step and regulation into skippedStepsForTimeConstraint, for a shortened session jumping from natural_breathing", () => {
  const state = { ...fresh("shortened"), currentStep: "natural_breathing" as const };
  const jumped = jumpToRegulationForTimeConstraint(state, NOW);
  assert.deepEqual(jumped.skippedStepsForTimeConstraint, ["body_scan", "supportive_area_select"]);
});

test("jumpToRegulationForTimeConstraint is a no-op for plannedMini -- there is no 'regulation' step to jump to", () => {
  const state = { ...fresh("plannedMini"), currentStep: "mini_presence" as const };
  const jumped = jumpToRegulationForTimeConstraint(state, NOW);
  assert.equal(jumped, state, "must return the exact same object, never a mutated copy");
});

test("jumpToRegulationForTimeConstraint never re-adds an already-recorded skipped step", () => {
  const state = { ...fresh("shortened"), currentStep: "natural_breathing" as const, skippedStepsForTimeConstraint: ["body_scan" as const] };
  const jumped = jumpToRegulationForTimeConstraint(state, NOW);
  assert.deepEqual(jumped.skippedStepsForTimeConstraint, ["body_scan", "supportive_area_select"]);
});

// --- endSessionWithReason ---

test("endSessionWithReason lands on 'complete' (reusing bailToComplete unchanged), sets endReason and endedAtStep, and never touches continueVsActionChoice", () => {
  const state = { ...fresh("spontaneous"), currentStep: "dwelling" as const };
  const ended = endSessionWithReason(state, "out_of_time", NOW);
  assert.equal(ended.currentStep, "complete");
  assert.equal(ended.endReason, "out_of_time");
  assert.equal(ended.endedAtStep, "dwelling");
  assert.equal(ended.continueVsActionChoice, null, "an additive, independent mechanism -- never merged with Mechanism 1's own field");
});

test("endSessionWithReason never overwrites an already-set endedAtStep (e.g. an earlier Mechanism-1 early finish re-entered somehow)", () => {
  const state = { ...fresh("spontaneous"), currentStep: "regulation" as const, endedAtStep: "body_scan" as const };
  const ended = endSessionWithReason(state, "helped_enough", NOW);
  assert.equal(ended.endedAtStep, "body_scan");
});

test("endSessionWithReason supports all 3 distinct reasons, each recorded verbatim", () => {
  for (const reason of ["helped_enough", "ready_to_act", "out_of_time"] as const) {
    const ended = endSessionWithReason({ ...fresh(), currentStep: "acceptance" }, reason, NOW);
    assert.equal(ended.endReason, reason);
  }
});

// --- recordSelfReportedImprovementRating ---

test("recordSelfReportedImprovementRating clamps to 0-10 and rounds, and never navigates (currentStep untouched)", () => {
  const state = { ...fresh(), currentStep: "regulation" as const };
  assert.equal(recordSelfReportedImprovementRating(state, 15).selfReportedImprovementRating, 10);
  assert.equal(recordSelfReportedImprovementRating(state, -3).selfReportedImprovementRating, 0);
  assert.equal(recordSelfReportedImprovementRating(state, 6.6).selfReportedImprovementRating, 7);
  assert.equal(recordSelfReportedImprovementRating(state, 6.6).currentStep, "regulation");
});

// --- markStepSkippedNotNeeded ---

test("markStepSkippedNotNeeded appends the step once, and is idempotent for an already-marked one", () => {
  const state = fresh();
  const marked = markStepSkippedNotNeeded(state, "dwelling");
  assert.deepEqual(marked.skippedStepsNotNeeded, ["dwelling"]);
  const markedAgain = markStepSkippedNotNeeded(marked, "dwelling");
  assert.equal(markedAgain, marked, "a no-op re-mark must return the exact same object");
});

test("markStepSkippedNotNeeded never advances/navigates -- currentStep stays exactly as given", () => {
  const state = { ...fresh(), currentStep: "cognitive_selector" as const };
  const marked = markStepSkippedNotNeeded(state, "urge");
  assert.equal(marked.currentStep, "cognitive_selector");
});

// --- advance()'s new visitedSteps/skippedStepsNotNeeded bookkeeping ---

test("advance() records the newly-reached step into visitedSteps, and every step it jumped over (because it was simply unreachable) into skippedStepsNotNeeded", () => {
  // direct_action skips straight from action_readiness_check to "complete" --
  // every step strictly between them in the active order is "not needed."
  const state = { ...fresh(), currentStep: "action_readiness_check" as const };
  const next = confirmActionReadinessCheck(state, 0, 10, NOW); // direct_action
  assert.equal(next.currentStep, "complete");
  assert.ok(next.visitedSteps.includes("complete"));
  assert.ok(next.skippedStepsNotNeeded.length > 0, "the many steps between action_readiness_check and complete must be recorded as not-needed");
  assert.ok(!next.skippedStepsNotNeeded.includes("action_readiness_check"), "the step actually visited is never also recorded as skipped");
});

test("advance()'s skipped-steps bookkeeping is additive across multiple transitions, never duplicating an already-recorded step", () => {
  let state: NewArcLiveSessionState = { ...fresh(), currentStep: "cognitive_selector" };
  state = advance(state, NOW); // no selection made -> urge/thought/interpretation all unreachable -> lands on emotion
  assert.equal(state.currentStep, "emotion");
  const firstGapLength = state.skippedStepsNotNeeded.length;
  assert.ok(firstGapLength > 0);
  const before = [...state.skippedStepsNotNeeded];
  state = advance(state, NOW); // emotion unanswered -> advances again, no NEW gap re-added for the same ids
  for (const id of before) assert.ok(state.skippedStepsNotNeeded.includes(id), `${id} must still be recorded`);
  assert.equal(new Set(state.skippedStepsNotNeeded).size, state.skippedStepsNotNeeded.length, "never duplicated");
});

test("advance() never touches visitedSteps/skippedStepsNotNeeded when it only advances the sub-index within the SAME top-level step", () => {
  // self_observation_exercise (reached via self_observation_choice) has
  // multiple sub-indices for "spontaneous" -- advancing within it must
  // never record a false "skip."
  let state: NewArcLiveSessionState = { ...fresh("spontaneous"), currentStep: "self_observation_choice" };
  // pick the exercise path if available, else this test is a no-op guard.
  state = advance(state, NOW);
  const before = state.skippedStepsNotNeeded.length;
  if (state.currentStep === "self_observation_exercise") {
    const again = advance(state, NOW);
    if (again.currentStep === state.currentStep) {
      assert.equal(again.skippedStepsNotNeeded.length, before, "a pure sub-index advance must never add a skip entry");
    }
  }
});

// --- bailToComplete's own visitedSteps bookkeeping ---

test("bailToComplete records 'complete' into visitedSteps too, same as advance()'s own generic transition", () => {
  const state = { ...fresh(), currentStep: "dwelling" as const };
  const bailed = bailToComplete(state, NOW);
  assert.ok(bailed.visitedSteps.includes("complete"));
});

test("bailToComplete never duplicates 'complete' in visitedSteps if it's somehow already there", () => {
  const state = { ...fresh(), currentStep: "dwelling" as const, visitedSteps: ["dwelling" as const, "complete" as const] };
  const bailed = bailToComplete(state, NOW);
  assert.deepEqual(bailed.visitedSteps, ["dwelling", "complete"]);
});
