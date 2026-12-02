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

test("the existing free-text body-scan note stays completely unchanged alongside the new button", () => {
  const body = renderBranchBody();
  assert.ok(body.includes("value={bodyScanNoteDraft}"));
  assert.ok(body.includes("onChangeText={setBodyScanNoteDraft}"));
});

/**
 * ARCHI -- Extend Save-For-Later Beyond Linked Situations task,
 * requirement 2: the save-for-later button is rendered unconditionally
 * -- it never depended on (and, since the Unified ARC Simplification's
 * removal of ARC Behaviour, there is no longer any) linked-situation guard.
 */
test("the save-for-later button is rendered unconditionally in the render branch", () => {
  const body = renderBranchBody();
  assert.ok(body.includes("onSaveCaseForLaterPractice"), "expected an always-available save-for-later call site");
});

test("the save-for-later handler goes through the ArcTrigger/ArcSavedExercise/ArcSavedBodyOption chain only -- never a fabricated ArcGymSituation/manifestId/behaviorId", () => {
  const source = readSource("live/DailyVisualizationScreen.tsx");
  assert.ok(source.includes("createArcSavedExercise("));
  assert.ok(source.includes("promoteArcSavedExerciseToBodyOption("));
  assert.ok(source.includes("createArcTrigger("));
  assert.ok(source.includes("addBodyOptionToTrigger("));
  assert.ok(source.includes("upsertArcSavedExerciseEntry("));
  assert.ok(source.includes("upsertArcSavedBodyOptionEntry("));
  assert.ok(source.includes("upsertArcTriggerEntry("));
  const handlerIndex = source.indexOf("async function onSaveCaseForLaterPractice");
  assert.ok(handlerIndex !== -1);
  const handlerBody = source.slice(handlerIndex, handlerIndex + 1200);
  assert.ok(!handlerBody.includes("manifestId"));
  assert.ok(!handlerBody.includes("behaviorId"));
  assert.ok(!/createArcGymSituation|generateArcGymSituationId/.test(handlerBody));
});

test("the save-for-later snapshot is genuinely empty -- no field is fabricated from the body-scan note", () => {
  const source = readSource("live/DailyVisualizationScreen.tsx");
  const constIndex = source.indexOf("const EMPTY_BODY_PROTOCOL_SNAPSHOT");
  assert.ok(constIndex !== -1);
  const constBody = source.slice(constIndex, constIndex + 500);
  assert.match(constBody, /bodyScanContractionRegions:\s*\[\]/);
  assert.match(constBody, /openingBodyScanRegions:\s*\[\]/);
  assert.match(constBody, /supportiveBodyArea:\s*null/);
  assert.match(constBody, /supportiveSensation:\s*null/);
  assert.match(constBody, /positiveMovement:\s*null/);
  assert.match(constBody, /selectedSupportiveFeeling:\s*null/);
});

test("the free-text body-scan note (when present) is carried into the trigger's own description field -- never forced into a body/sensation field it might mischaracterize", () => {
  const source = readSource("live/DailyVisualizationScreen.tsx");
  const handlerIndex = source.indexOf("async function onSaveCaseForLaterPractice");
  assert.ok(handlerIndex !== -1);
  const handlerBody = source.slice(handlerIndex, handlerIndex + 1200);
  assert.ok(handlerBody.includes("updateArcTrigger(trigger, { description: bodyScanNoteDraft }"));
});
