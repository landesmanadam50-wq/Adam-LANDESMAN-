import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/dailyVisualizationArcBehaviourButton.test.ts
 *
 * ARCHI -- Body-Sensation Discovery & Four-Component Learning task,
 * section 10: source-text regression guard for the one new button on
 * Daily Visualization's existing task_body_scan step (depends on
 * expo-router/React Native, so it isn't executed directly with
 * `node --test` -- same convention as every other live/*.test.ts file
 * in this app for a screen that can't be rendered in this environment).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("live/DailyVisualizationScreen.tsx");

// The render branch is the SECOND occurrence of this check -- the first
// is handleContinue's own "save the note on leaving this step" branch.
function renderBranchBody(): string {
  const firstOccurrence = module_.indexOf('if (step.kind === "task_body_scan") {');
  assert.ok(firstOccurrence !== -1);
  const start = module_.indexOf('if (step.kind === "task_body_scan") {', firstOccurrence + 1);
  assert.ok(start !== -1, "expected a second, render-side occurrence of the task_body_scan check");
  return module_.slice(start, start + 2900);
}

test("Unified ARC Simplification: the removed ARC Behaviour button (linkedArcGymSituationId, /arc-gym/train/[id]) is gone from the render branch", () => {
  const body = renderBranchBody();
  assert.ok(!body.includes("linkedArcGymSituationId"));
  assert.ok(!body.includes('pathname: "/arc-gym/train/[id]"'));
});

test("the existing free-text body-scan note stays completely unchanged -- Unified ARC Simplification removed the save-for-later button, never this note", () => {
  const body = renderBranchBody();
  assert.ok(body.includes("value={bodyScanNoteDraft}"));
  assert.ok(body.includes("onChangeText={setBodyScanNoteDraft}"));
});

test("Unified ARC Simplification: the old trigger-centric save-for-later affordance (onSaveCaseForLaterPractice, the ArcTrigger/ArcSavedExercise/ArcSavedBodyOption chain) is fully removed from this screen", () => {
  const source = readSource("live/DailyVisualizationScreen.tsx");
  assert.ok(!source.includes("onSaveCaseForLaterPractice"));
  assert.ok(!source.includes("arcSaving"));
  assert.ok(!source.includes("ArcSaving"));
});
