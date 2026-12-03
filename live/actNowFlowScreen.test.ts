import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/actNowFlowScreen.test.ts
 *
 * ARCHI -- Unified ARC Simplification, Stage 3: source-text regression
 * guard for live/ActNowFlowScreen.tsx, live/components/ActNowBodyLanguagePicker.tsx,
 * the /act-now route, and its registration -- all depend on expo-router/
 * React Native, so they aren't executed directly with `node --test`
 * (same convention as every other screen test in this codebase). The
 * pure engine itself (arc/actNowFlow.ts, arc/actNowCopy.ts,
 * arc/supportiveFeelingCatalog.ts, arc/actNowSmallActionTimer.ts,
 * arc/actNowSaving.ts) is fully executed elsewhere, in its own test
 * files from Stage 2.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActNowFlowScreen.tsx");
const picker = readSource("live/components/ActNowBodyLanguagePicker.tsx");
const route = readSource("app/act-now.tsx");
const layout = readSource("app/_layout.tsx");

test("the /act-now route is registered and the thin route wrapper reads an optional taskId param, defaulting to null for a standalone launch", () => {
  assert.match(layout, /<Stack\.Screen name="act-now"/);
  assert.match(route, /import ActNowFlowScreen from "\.\.\/live\/ActNowFlowScreen\.tsx";/);
  assert.ok(route.includes("useLocalSearchParams<{ taskId?: string }>()"));
  assert.ok(route.includes("<ActNowFlowScreen taskId={taskId ?? null} />"));
});

test("on mount, a task with a saved snapshot shows the confirm_resume phase ('המשך'/'ערוך'), never silently re-asking the 3-question intro from scratch", () => {
  assert.ok(screen.includes("task?.savedActNowExerciseId"));
  assert.ok(screen.includes('setPhase("confirm_resume");'));
  assert.ok(screen.includes("function resumeFromSnapshot()"));
  assert.ok(screen.includes("function editFromSnapshot()"));
  assert.ok(screen.includes('currentStep: "cut_thought"'), "'המשך' must skip straight past the 3-question intro to the first mantra step");
});

test("the 11-step flow is driven purely by session.currentStep, never a second, independently-tracked step counter", () => {
  for (const step of [
    'session.currentStep === "goal_feeling"',
    'session.currentStep === "goal_first_action"',
    'session.currentStep === "goal_desired_success"',
    'session.currentStep === "dwell_in_sensation"',
    'session.currentStep === "choose_body_language"',
  ]) {
    assert.ok(screen.includes(step));
  }
});

test("dwell_in_sensation renders ONLY BodyMapMagnifier (contraction marking), never simultaneously with ArcBodyMantraCircle -- same touch-surface-safety convention as the old engine's own circle/non-circle step split", () => {
  const fnIndex = screen.indexOf("function renderDwellInSensation()");
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("<BodyMapMagnifier"));
  assert.ok(!fnBody.includes("<ArcBodyMantraCircle"));
  assert.ok(fnBody.includes("toggleContractionRegion"));
});

test("the 6 circle/mantra steps reuse ArcBodyMantraCircle's EXISTING stage ids unchanged -- never a new stage added to that shared component", () => {
  for (const stageMapping of [
    'cut_thought: { stage: "center_attention"',
    'widen_field: { stage: "visual_field"',
    'sound_awareness: { stage: "sound_awareness"',
    'acceptance: { stage: "acceptance_part_two"',
    'regulation: { stage: "regulation"',
  ]) {
    assert.ok(screen.includes(stageMapping));
  }
  assert.ok(screen.includes('stage="encoding"'));
});

test("the mantra shown inside the circle is the trainee's own resolved supportive-feeling mantra, consistent across every mantra step (Stage 3's own documented simplification) -- the step's own distinct framing renders separately, as belowCircleLines", () => {
  assert.ok(screen.includes("mantra={session!.resolvedFeelingMantra}"));
  assert.ok(screen.includes("belowCircleLines={copy.instruction ? [copy.instruction] : []}"));
});

test("regulation passes an EMPTY contractionRegions array -- red must be fully gone, not merely faded, once Regulation begins", () => {
  const mappingIndex = screen.indexOf("const stageMap:");
  const mappingBody = screen.slice(mappingIndex, mappingIndex + 600);
  assert.ok(mappingBody.includes('regulation: { stage: "regulation", contraction: false }'));
  assert.ok(screen.includes("contractionRegions={mapping.contraction ? session!.contractionRegions : []}"));
});

test("encoding is a two-sub-phase local flow (spreading -> imagery -> finish), never a 12th ActNowStepId -- the spreading mantra and the imagery mantra are each resolved from the existing pure catalog/flow functions, never hand-written here", () => {
  const fnIndex = screen.indexOf('if (session!.currentStep === "encoding") {');
  const fnBody = screen.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes('encodingPhase === "spreading" ? resolveEncodingSpreadMantra(feelingLabel) : resolveEncodingImageryMantra(session!.firstActionText, session!.desiredSuccessText)'));
  assert.ok(fnBody.includes('setEncodingPhase("imagery")'));
  assert.ok(fnBody.includes("finishFlowAndStartTimer()"));
});

test("widen_field/sound_awareness render a purely decorative, screen-level arrows layer (pointerEvents none) -- never a new prop added to the shared ArcBodyMantraCircle component", () => {
  assert.ok(screen.includes('const showArrows = session!.currentStep === "widen_field" || session!.currentStep === "sound_awareness";'));
  const arrowsBlockIndex = screen.indexOf("styles.arrowsLayer");
  assert.ok(arrowsBlockIndex !== -1);
  const nearby = screen.slice(screen.lastIndexOf("{showArrows &&", arrowsBlockIndex), arrowsBlockIndex + 50);
  assert.ok(nearby.includes('pointerEvents="none"'));
});

test("finishing the flow captures/persists the snapshot (reusing an existing one for the same task when present, rather than duplicating it), stamps Task.savedActNowExerciseId, and starts the independent small-action timer -- never touching the main TaskTimerRun", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1800); // widened (1400 -> 1800) for the new supportive-context capture/save block
  assert.ok(fnBody.includes("completeActNowSession(session, nowIso)"));
  assert.ok(fnBody.includes("captureActNowSnapshot(completed,"));
  assert.ok(fnBody.includes("upsertActNowSnapshotEntry(snapshot)"));
  assert.ok(fnBody.includes("savedActNowExerciseId: snapshot.id"));
  assert.ok(fnBody.includes("createActNowSmallActionTimerRun(taskId, SMALL_ACTION_DURATION_MINUTES, nowIso)"));
  assert.ok(fnBody.includes("saveActNowSmallActionTimerRun(run)"));
  assert.ok(!fnBody.includes("TaskTimerRun"), "must never touch the main task timer");
});

test("once the small-action timer finishes, the trainee can return to the task (or back, if standalone) or relaunch the flow -- never a dead end", () => {
  assert.ok(screen.includes("function returnToTaskOrBack()"));
  assert.ok(screen.includes('router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });'));
  assert.ok(screen.includes("else router.back();"));
  assert.ok(screen.includes("function restartFlow()"));
});

test("ActNowBodyLanguagePicker renders only the eligible options it's given (never re-deriving eligibility itself), and previews the UNION of every selected option's own regions via the existing BodyMapMagnifier -- never a second, independently-drawn body map", () => {
  assert.ok(picker.includes("eligibleOptions.map((option)"));
  assert.ok(!picker.includes("resolveEligibleBodyLanguageOptions("), "the picker must only render what it's given, never re-derive eligibility (its own doc comment legitimately NAMES that function once, explaining the caller's job)");
  assert.ok(picker.includes("<BodyMapMagnifier"));
  assert.ok(picker.includes("resolveOpeningRegionsForBodyLanguageOptions(selectedOptionIds)"));
});

test("ActNowBodyLanguagePicker is multi-select: selectedOptionIds is a list, each chip toggles via onToggle (never a single-select selectedOptionId/onSelect)", () => {
  assert.ok(picker.includes("selectedOptionIds: readonly BodyLanguageOptionId[]"));
  assert.ok(picker.includes("onToggle: (optionId: BodyLanguageOptionId) => void"));
  assert.ok(!picker.includes("onSelect:"), "must not keep the old single-select onSelect callback name");
  assert.ok(picker.includes("selectedOptionIds.includes(option.id)"));
  assert.ok(picker.includes("onPress={() => onToggle(option.id)}"));
});

test("the screen imports the multi-select toggleBodyLanguageOption (never the deleted single-select selectBodyLanguageOption), and wires selectedOptionIds/onToggle into the picker", () => {
  assert.ok(screen.includes("toggleBodyLanguageOption"));
  assert.ok(!screen.includes("selectBodyLanguageOption("), "the old single-select function must be fully removed, not just unused");
  assert.ok(screen.includes("selectedOptionIds={session!.selectedBodyLanguageOptionIds}"));
  assert.ok(screen.includes("onToggle={handleToggle}"));
});

test("every ArcBodyMantraCircle call (the circle-driven steps and encoding) passes arousalMode, resolved from the session's own selected body-language options -- never hardcoded/omitted", () => {
  const occurrences = screen.split("<ArcBodyMantraCircle").length - 1;
  const arousalModeOccurrences = screen.split("arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}").length - 1;
  assert.ok(occurrences >= 2, "expected at least the circle-step and encoding ArcBodyMantraCircle calls");
  assert.equal(arousalModeOccurrences, occurrences, "every ArcBodyMantraCircle call must pass arousalMode");
});

test("finishing the flow also captures and saves the one shared SupportiveExperienceContext (section 8's own 'one shared mechanism'), tagged with origin kind 'need_arc'", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1800);
  assert.ok(fnBody.includes("captureSupportiveExperienceContextFromActNowSession(completed, { kind: \"need_arc\", taskId }"));
  assert.ok(fnBody.includes("saveSupportiveExperienceContext("));
});
