import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/greatPathFeelingAndBodyLanguageScreen.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: source-
 * text regression guard for live/GreatPathFeelingAndBodyLanguageScreen.tsx
 * -- the "מעולה 😊" feeling + body-language picker shared between ARC
 * Focus and (Stage 6) ARC Behaviour.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/GreatPathFeelingAndBodyLanguageScreen.tsx");
const route = readSource("app/great-path-choice.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered and forwards origin/arcFocusPracticeId/taskId straight through", () => {
  assert.ok(layout.includes('name="great-path-choice"'));
  assert.ok(route.includes("GreatPathFeelingAndBodyLanguageScreen"));
  assert.ok(route.includes("origin={origin}") && route.includes("arcFocusPracticeId={arcFocusPracticeId}") && route.includes("taskId={taskId}"));
});

test("step 1 renders the SUPPORTIVE_FEELINGS chip row plus a custom-text fallback, with its own small local feeling state -- never instantiating a full Need ARC session just for this one step", () => {
  assert.ok(screen.includes("SUPPORTIVE_FEELINGS.map("));
  assert.ok(!screen.includes("createActNowSession("));
  assert.ok(screen.includes("useState<string | null>(null)"), "selectedFeeling must be its own small local state, not a session field");
});

test("step 2 reuses ActNowBodyLanguagePicker directly with the FULL unfiltered catalog (no contraction state to exclude against on this path)", () => {
  assert.ok(screen.includes("<ActNowBodyLanguagePicker eligibleOptions={ACT_NOW_BODY_LANGUAGE_OPTIONS}"));
});

test("toggleBodyLanguage replicates the same mixed-arousal-framing-clears-the-other-framing rule arc/actNowFlow.ts's own toggleBodyLanguageOption implements", () => {
  const fnIndex = screen.indexOf("function toggleBodyLanguage(");
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes('arousalVariant === "calming"'));
  assert.ok(fnBody.includes("survivors"));
});

test("confirm() for origin 'arc_focus' saves a context via createSupportiveExperienceContextFromGreatPathChoice tagged {kind: \"arc_focus\", practiceId, taskId}, then routes through handleArcFocusCheckInChoice -- never straight into the exercise with no context saved", () => {
  const fnIndex = screen.indexOf("async function confirm()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes('kind: "arc_focus", practiceId: arcFocusPracticeId!'));
  assert.ok(fnBody.includes("createSupportiveExperienceContextFromGreatPathChoice(origin_"));
  assert.ok(fnBody.includes("await saveSupportiveExperienceContext("));
  assert.ok(fnBody.includes("await handleArcFocusCheckInChoice({ arcFocusPracticeId: arcFocusPracticeId!, returnToTaskId })"));
});

test("confirm() for origin 'arc_behaviour' tags the context {kind: \"arc_behaviour\", taskId} and routes into the now-built ARC Behaviour exercise, never a back-navigation stub", () => {
  const fnIndex = screen.indexOf("async function confirm()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes('kind: "arc_behaviour", taskId: taskId!'));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId! } })'));
  assert.ok(!fnBody.includes("TODO(Stage 6)"));
});
