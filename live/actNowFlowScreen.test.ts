import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { advanceActNowSession, answerCompetingUrgeCheck, createActNowSession } from "../arc/actNowFlow.ts";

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
// ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3: the
// former renderCircleStep()/renderDwellInSensation() were extracted out
// of ActNowFlowScreen.tsx into these two shared components -- tests that
// used to check their content inside `screen` now read from here.
const circleStepRenderer = readSource("live/components/ActNowCircleStepRenderer.tsx");
const dwellStepRenderer = readSource("live/components/ActNowDwellStepRenderer.tsx");

test("the /act-now route is registered and the thin route wrapper reads an optional taskId param, defaulting to null for a standalone launch", () => {
  assert.match(layout, /<Stack\.Screen name="act-now"/);
  assert.match(route, /import ActNowFlowScreen from "\.\.\/live\/ActNowFlowScreen\.tsx";/);
  // ARC Enjoy task, section 5: widened from a single-line
  // useLocalSearchParams<{...}>() match to independent substring checks
  // once enjoyActionText was added as a 4th destructured param.
  assert.ok(route.includes("taskId?: string;"));
  assert.ok(route.includes('returnTo?: "arc_focus" | "arc_behaviour";'));
  assert.ok(route.includes("arcFocusPracticeId?: string;"));
  assert.ok(route.includes("enjoyActionText?: string;"));
  assert.ok(route.includes("taskId={taskId ?? null}"));
  assert.ok(route.includes("enjoyActionText={enjoyActionText ?? null}"));
});

test("on mount, a task with a preferred saved Need-ARC exercise is FULLY pre-filled (every field, not just 3) and walks the real flow directly -- no confirm-first interstitial, no second 'edit'/'start fresh' choice screen", () => {
  assert.ok(!screen.includes("confirm_resume"), "the old confirm-first interstitial phase must be fully removed");
  assert.ok(!screen.includes("function resumeFromSnapshot()"));
  assert.ok(!screen.includes("function editFromSnapshot()"));
  assert.ok(!screen.includes("function startFreshIgnoringSnapshot()"));
  assert.ok(!screen.includes("savedSnapshot"));
  assert.ok(!screen.includes("task?.savedActNowExerciseId"));

  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  const mountEffectBody = screen.slice(mountEffectIndex, mountEffectIndex + 2600);
  assert.ok(mountEffectBody.includes("const allExercises = await loadSavedArcExercises();"));
  // Widened per a later request: both sources considered now (not just
  // need_arc), so an arc_behaviour-sourced exercise saved for this task
  // is just as reusable here as one saved from Need ARC itself.
  assert.ok(mountEffectBody.includes("const forTask = savedArcExercisesForTask(allExercises, taskId);"));
  assert.ok(!mountEffectBody.includes('savedArcExercisesForTask(allExercises, taskId).filter((exercise) => exercise.source === "need_arc")'), "the need_arc-only filter must be gone from the mount effect");
  assert.ok(mountEffectBody.includes("const preferred = resolvePreferredSavedArcExercise(forTask);"));
  assert.ok(mountEffectBody.includes("setSession(applySavedArcExerciseToSession(fresh, preferred));"));
  assert.ok(mountEffectBody.includes("setPrefillSource(preferred);"));
  assert.ok(
    mountEffectBody.includes("setPrefillIncludedSteps(resolvePrefillIncludedSteps(preferred));"),
    "an arc_behaviour-sourced winner must have its own includedSteps captured for the competing-urge gate's later use"
  );
  assert.ok(mountEffectBody.includes('setPhase("flow");'));
  // Never the legacy ActNowSnapshot lookup for this purpose.
  assert.ok(!mountEffectBody.includes("loadActNowSnapshots"));
  assert.ok(!mountEffectBody.includes("findActNowSnapshotById"));
});

test("resolvePrefillIncludedSteps treats componentStepIds === null as unrestricted even for an arc_behaviour-sourced exercise (the ARC Behaviour 'Need ARC' quick hand-off's own record), while still restricting a manually-built one (a real, even if empty, array)", () => {
  const fnIndex = screen.indexOf("function resolvePrefillIncludedSteps(");
  assert.ok(fnIndex !== -1, "the shared helper must exist");
  const fnBody = screen.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes('if (exercise.source !== "arc_behaviour" || exercise.componentStepIds === null) return null;'));
  assert.ok(fnBody.includes("return resolveArcBehaviourIncludedSteps(exercise.componentStepIds);"));
});

test("the 'Need ARC' quick hand-off from ARC Behaviour captures/updates a reusable SavedArcExercise too, not just the lightweight SupportiveExperienceContext -- same store ArcBehaviourLiveScreen's own manual builder uses, so this task's Need ARC entry can auto-offer it later", () => {
  const branchIndex = screen.indexOf('if (returnTo === "arc_behaviour" && taskId) {');
  assert.ok(branchIndex !== -1);
  const branchBody = screen.slice(branchIndex, screen.indexOf('router.replace({ pathname: "/tasks/[id]/arc-behaviour"', branchIndex));
  assert.ok(branchBody.includes("const behaviourSession = await loadArcBehaviourSession();"));
  assert.ok(branchBody.includes("if (behaviourSession && behaviourSession.taskId === taskId) {"));
  assert.ok(branchBody.includes("const allExercises = await loadSavedArcExercises();"));
  assert.ok(
    branchBody.includes('(exercise) => exercise.source === "arc_behaviour" && exercise.componentStepIds === null'),
    "must find/reuse the ONE existing hand-off record for this task, never accumulate a near-duplicate on every reuse"
  );
  assert.ok(branchBody.includes('createSavedArcExerciseFromSession(completed, existingHandoffExercise?.id ?? generateSavedArcExerciseId(), "arc_behaviour", nowIso, {'));
  assert.ok(branchBody.includes("triggerText: behaviourSession.triggerText,"));
  assert.ok(branchBody.includes("reactionText: behaviourSession.reactionText,"));
  assert.ok(branchBody.includes("componentStepIds: null,"), "must be null -- this ran the full, unrestricted sequence, not a manually-built subset");
  assert.ok(branchBody.includes("usageCount: existingHandoffExercise.usageCount + 1"));
  assert.ok(branchBody.includes("await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, finalExercise));"));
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
  assert.ok(dwellStepRenderer.includes("<BodyMapMagnifier"));
  assert.ok(!dwellStepRenderer.includes("<ArcBodyMantraCircle"));
  assert.ok(dwellStepRenderer.includes("onToggle={onToggleContractionRegion}"));
  assert.ok(
    screen.includes("onToggleContractionRegion={(region, side) => updateSession((current) => toggleContractionRegion(current, region, side))}"),
    "the screen must wire the extracted dwell renderer's toggle callback to the real toggleContractionRegion function"
  );
});

test("the 6 circle/mantra steps reuse ArcBodyMantraCircle's EXISTING stage ids unchanged -- never a new stage added to that shared component", () => {
  for (const stageMapping of [
    'cut_thought: { stage: "center_attention"',
    'widen_field: { stage: "visual_field"',
    'sound_awareness: { stage: "sound_awareness"',
    'acceptance: { stage: "acceptance_part_two"',
    'regulation: { stage: "regulation"',
  ]) {
    assert.ok(circleStepRenderer.includes(stageMapping));
  }
  assert.ok(circleStepRenderer.includes('stage="encoding"'));
  assert.ok(screen.includes('stage="encoding"'), "the ARC Manifest pages block also reuses the encoding stage verbatim");
});

test("the mantra shown inside the circle is the trainee's own resolved supportive-feeling mantra, consistent across every mantra step (Stage 3's own documented simplification) -- the step's own distinct framing renders separately, as belowCircleLines", () => {
  assert.ok(circleStepRenderer.includes("mantra={session.resolvedFeelingMantra}"));
  assert.ok(circleStepRenderer.includes("belowCircleLines={copy.instruction ? [copy.instruction] : []}"));
});

test("regulation passes an EMPTY contractionRegions array -- red must be fully gone, not merely faded, once Regulation begins", () => {
  const mappingIndex = circleStepRenderer.indexOf("const stageMap:");
  assert.ok(mappingIndex !== -1);
  const mappingBody = circleStepRenderer.slice(mappingIndex, mappingIndex + 600);
  assert.ok(mappingBody.includes('regulation: { stage: "regulation", contraction: false }'));
  assert.ok(circleStepRenderer.includes("contractionRegions={mapping.contraction ? session.contractionRegions : []}"));
});

test("encoding is a two-sub-phase local flow (spreading -> imagery -> finish), never a 12th ActNowStepId -- the spreading mantra and the imagery mantra are each resolved from the existing pure catalog/flow functions, never hand-written here", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "encoding") {');
  assert.ok(fnIndex !== -1);
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes('encodingPhase === "spreading" ? resolveEncodingSpreadMantra(feelingLabel) : resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText)'));
  assert.ok(fnBody.includes("onAdvance={onEncodingAdvance}"), "the encoding stage's own advance must be handled by the parent screen (which owns the timeout ref + finishFlowAndStartTimer), never duplicated here");

  const handlerIndex = screen.indexOf("function handleEncodingAdvance()");
  assert.ok(handlerIndex !== -1, "the parent screen must own the 2-phase advance handler, since it needs its own encodingTimeoutRef + finishFlowAndStartTimer");
  const handlerBody = screen.slice(handlerIndex, handlerIndex + 400);
  assert.ok(handlerBody.includes('setEncodingPhase("imagery")'));
  assert.ok(handlerBody.includes("finishFlowAndStartTimer()"));
});

test("widen_field/sound_awareness render a purely decorative, screen-level arrows layer (pointerEvents none) -- never a new prop added to the shared ArcBodyMantraCircle component", () => {
  assert.ok(circleStepRenderer.includes('const showArrows = session.currentStep === "widen_field" || session.currentStep === "sound_awareness";'));
  const arrowsBlockIndex = circleStepRenderer.indexOf("styles.arrowsLayer");
  assert.ok(arrowsBlockIndex !== -1);
  const nearby = circleStepRenderer.slice(circleStepRenderer.lastIndexOf("{showArrows &&", arrowsBlockIndex), arrowsBlockIndex + 50);
  assert.ok(nearby.includes('pointerEvents="none"'));
});

test("finishFlowAndStartTimer completes the session and, once neither ARC Focus/Behaviour hand-off nor ARC Manifest applies, proceeds to the duration stepper -- the actual snapshot-capture/small-action-timer-creation tail lives in the separate startSmallActionTimer function, parameterized by the trainee's own chosen duration, never a hardcoded constant", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n\n  /**\n   * ARC Enjoy task, section 5", fnIndex));
  assert.ok(fnBody.includes("completeActNowSession(session, nowIso)"));
  // ARC Enjoy task, section 5: the no-eligible-manifest fallthrough now
  // calls the ONE shared proceedPastArcManifest() (which itself lands
  // on "short_action_duration" for every task with no active enjoy
  // stage) rather than inlining setPhase("short_action_duration")
  // directly -- see the dedicated proceedPastArcManifest test below.
  assert.ok(fnBody.includes("await proceedPastArcManifest();"));
  assert.ok(!fnBody.includes("SMALL_ACTION_DURATION_MINUTES"), "the old hardcoded duration constant must be gone");

  const tailIndex = screen.indexOf("async function startSmallActionTimer(durationMinutes: number)");
  const tailBody = screen.slice(tailIndex, tailIndex + 3600);
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
  // the legacy ActNowSnapshot/Task.savedActNowExerciseId read-write is
  // gone, replaced by the shared, multi-entry SavedArcExercise store.
  assert.ok(!tailBody.includes("captureActNowSnapshot("));
  assert.ok(!tailBody.includes("upsertActNowSnapshotEntry("));
  assert.ok(!tailBody.includes("savedActNowExerciseId"));
  assert.ok(tailBody.includes("await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updated));"));
  assert.ok(tailBody.includes("incrementSavedArcExerciseUsage(prefillSource, nowIso)"));
  assert.ok(tailBody.includes('createSavedArcExerciseFromSession(session,'));
  assert.ok(tailBody.includes("createActNowSmallActionTimerRun(taskId, durationMinutes, nowIso, session.firstActionText)"));
  assert.ok(tailBody.includes("saveActNowSmallActionTimerRun(run)"));
  assert.ok(!tailBody.includes("TaskTimerRun"), "must never touch the main task timer");
});

test("bug fix: editing an exercise mid-session preserves its ORIGINAL source/triggerText/reactionText/componentStepIds when refreshing it -- now that prefillSource can be arc_behaviour-sourced too (not just need_arc), hardcoding \"need_arc\" here would have silently reclassified an edited ARC-Behaviour-saved exercise and wiped its trigger/reaction/step-subset, breaking ARC Behaviour's own later re-practice of that same record", () => {
  const tailIndex = screen.indexOf("async function startSmallActionTimer(durationMinutes: number)");
  const tailBody = screen.slice(tailIndex, tailIndex + 3600);
  assert.ok(
    tailBody.includes("createSavedArcExerciseFromSession(session, prefillSource.id, prefillSource.source, nowIso, {"),
    "must reuse prefillSource's own source, never hardcode \"need_arc\""
  );
  assert.ok(tailBody.includes("triggerText: prefillSource.triggerText,"));
  assert.ok(tailBody.includes("reactionText: prefillSource.reactionText,"));
  assert.ok(tailBody.includes("componentStepIds: prefillSource.componentStepIds,"));
  // The genuinely-fresh-session branch (no prefillSource at all) is
  // unaffected -- a brand-new exercise built from Need ARC's own flow
  // directly is still "need_arc"-sourced.
  assert.ok(tailBody.includes('createSavedArcExerciseFromSession(session, generateSavedArcExerciseId(), "need_arc", nowIso, { taskId });'));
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

test("every ArcBodyMantraCircle call (the circle-driven steps, encoding, and the ARC Manifest pages) passes arousalMode, resolved from the session's own selected body-language options -- never hardcoded/omitted", () => {
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3:
  // the circle-step/encoding calls now live in the extracted
  // circleStepRenderer (session is a non-null prop there, so no `!`
  // needed); only the ARC Manifest pages' own call remains in `screen`
  // (also non-bang, since it sits past `if (!session) return null;`).
  // Both sources' own occurrences count toward "every call passes
  // arousalMode."
  const sources = [screen, circleStepRenderer];
  let occurrences = 0;
  let arousalModeOccurrences = 0;
  for (const source of sources) {
    occurrences += source.split("<ArcBodyMantraCircle").length - 1;
    // Need ARC Competing-Urge Opening Sequence task: renderCompetingUrgeStep is a nested function closure (like renderGoalFeeling/renderChooseBodyLanguage before it), so it reads the outer `session` with the same "!" convention those already use, not the bang-less form the top-level arc_manifest_pages block uses.
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}").length - 1;
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}").length - 1;
  }
  assert.ok(occurrences >= 3, "expected at least the circle-step, encoding, and ARC Manifest pages' ArcBodyMantraCircle calls");
  assert.equal(arousalModeOccurrences, occurrences, "every ArcBodyMantraCircle call must pass arousalMode");
});

test("finishing the flow also captures and saves the one shared SupportiveExperienceContext (section 8's own 'one shared mechanism'), tagged with origin kind 'need_arc'", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1800);
  assert.ok(fnBody.includes("captureSupportiveExperienceContextFromActNowSession(completed, { kind: \"need_arc\", taskId }"));
  assert.ok(fnBody.includes("saveSupportiveExperienceContext("));
});

// --- Need ARC / ARC Focus / ARC Behaviour Expansion task, section 2: dwelling-stage timer + short-action task-linking ---

test("the small-action timer run is created with the session's own firstActionText, carried on the run itself (never only in React state, so it survives a cold resume)", () => {
  const fnIndex = screen.indexOf("async function startSmallActionTimer(durationMinutes: number)");
  // Window widened (1200 -> 3300 -> 3500): ARC Behaviour / Need ARC
  // Shared Exercise Templates task, Stage 6's own comparableFields/
  // unedited/SavedArcExercise upsert logic, inserted before this call,
  // pushed the anchor further from fnIndex -- widened again after a
  // later request's own source-preserving refresh fix added more text
  // before it.
  const fnBody = screen.slice(fnIndex, fnIndex + 3500);
  assert.ok(fnBody.includes("createActNowSmallActionTimerRun(taskId, durationMinutes, nowIso, session.firstActionText)"));
});

test("the small-action-timer phase renders the chosen action's own text (from the run itself) UNCONDITIONALLY on finished state, so it's visible both while running and after it finishes", () => {
  const phaseIndex = screen.indexOf('if (phase === "small_action_timer" && timerRun)');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 1200);
  assert.ok(phaseBody.includes('{!!timerRun.firstActionText && <Text style={styles.prompt}>{timerRun.firstActionText}</Text>}'), "must read the chosen action text off the run itself, outside any !finished/finished gate");
});

test("the dwelling step offers the shared adjustable TimerDurationStepper (1-minute default, free increment/decrement -- never the old fixed [2,5,10]-minute preset chips), start/pause/resume controls, and a skip-ahead -- but the ordinary advance button is NEVER gated on the timer's state", () => {
  assert.ok(dwellStepRenderer.includes("<TimerDurationStepper"));
  assert.ok(dwellStepRenderer.includes("minutes={dwellDurationMinutes}"));
  assert.ok(dwellStepRenderer.includes("onStart={onStartDwellTimer}"));
  assert.ok(!dwellStepRenderer.includes("DWELL_TIMER_DURATION_OPTIONS_MINUTES"), "the old fixed preset-chip menu must be gone");
  assert.ok(dwellStepRenderer.includes("onPress={onPauseDwellTimer}"));
  assert.ok(dwellStepRenderer.includes("onPress={onResumeDwellTimer}"));
  assert.ok(dwellStepRenderer.includes("דלג לשלב הבא"));
  assert.ok(dwellStepRenderer.includes("onPress={onAdvance}"));
  assert.ok(!dwellStepRenderer.includes("disabled={!dwellTimerRun"), "the ordinary advance control must never be disabled based on the dwell timer's state");

  // The real duration-stepper/start/pause/resume/advance functions are wired at the screen's own call site.
  assert.ok(screen.includes("onStartDwellTimer={() => startDwellTimer(dwellDurationMinutes)}"));
  assert.ok(screen.includes("onPauseDwellTimer={pauseDwellTimer}"));
  assert.ok(screen.includes("onResumeDwellTimer={resumeDwellTimer}"));
  assert.ok(screen.includes("onAdvance={() => void advanceFromDwellInSensation()}"));
});

test("the short-action timer is preceded by a universal duration stepper (the 'short_action_duration' phase) -- shown Manifest-or-no-Manifest, always resetting fresh to the 1-minute default, never carrying over a prior practice's chosen duration", () => {
  assert.ok(!screen.includes("const SMALL_ACTION_DURATION_MINUTES"), "the old hardcoded 5-minute constant must be deleted");
  const phaseIndex = screen.indexOf('if (phase === "short_action_duration")');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 800);
  assert.ok(phaseBody.includes("<TimerDurationStepper"));
  assert.ok(phaseBody.includes("minutes={shortActionMinutes}"));
  assert.ok(phaseBody.includes("onStart={() => void startSmallActionTimer(shortActionMinutes)}"));
  // every path that can reach this phase resets shortActionMinutes to the default first
  assert.ok(screen.includes('setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);\n    setPhase("short_action_duration");'));
  assert.ok(screen.includes("function resetPerPracticeState()"));
});

test("ARC Manifest is an optional step inserted strictly between encoding and the short-action duration stepper -- never shown for the ARC Focus/ARC Behaviour hand-off paths (returnTo), since those never reach a short action at all; skipped entirely when the trainee has zero eligible PurposeManifest", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  // Window widened (3300 -> 5400): the "Need ARC" quick hand-off's own
  // SavedArcExercise capture, added to the arc_behaviour branch, pushed
  // the anchor further from fnIndex.
  const fnBody = screen.slice(fnIndex, fnIndex + 5400);
  const returnToFocusIndex = fnBody.indexOf('returnTo === "arc_focus"');
  const returnToBehaviourIndex = fnBody.indexOf('returnTo === "arc_behaviour"');
  const manifestCheckIndex = fnBody.indexOf("resolveEligiblePurposeManifests(manifests)");
  assert.ok(returnToFocusIndex !== -1 && returnToBehaviourIndex !== -1 && manifestCheckIndex !== -1);
  assert.ok(returnToFocusIndex < manifestCheckIndex && returnToBehaviourIndex < manifestCheckIndex, "both returnTo branches (and their own early returns) must be checked, and have already returned, BEFORE ARC Manifest eligibility is ever checked");
  assert.ok(fnBody.includes('setPhase("arc_manifest_choice");'));
});

test("the ARC Manifest choice screen skips the picker when exactly one manifest is eligible, and shows it when more than one is", () => {
  assert.ok(screen.includes("function chooseArcManifest()"));
  const fnIndex = screen.indexOf("function chooseArcManifest()");
  const fnBody = screen.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes("eligibleManifests.length === 1"));
  assert.ok(fnBody.includes("selectManifestForArcManifest(eligibleManifests[0])"));
  assert.ok(fnBody.includes('setPhase("arc_manifest_picker")'));
});

test("the ARC Manifest pages reuse ArcBodyMantraCircle's existing 'encoding' stage verbatim (never a new stage), with body-language instruction lines as belowCircleLines and the page's own resolved mantra, advancing linearly via resolveNextManifestPage until it lands on the short-action duration stepper", () => {
  const phaseIndex = screen.indexOf('if (phase === "arc_manifest_pages" && manifestStepState)');
  // Window widened (1100 -> 2400): ARC Enjoy task, section 5/6's own
  // "חזור למשימה" + per-behavior like buttons, inserted right after
  // the ArcBodyMantraCircle call, pushed the phase's own closing tags
  // further from the anchor.
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 2400);
  assert.ok(phaseBody.includes('stage="encoding"'));
  assert.ok(phaseBody.includes("mantra={manifestMantra}"));
  assert.ok(phaseBody.includes("belowCircleLines={manifestBelowLines}"));
  assert.ok(phaseBody.includes("openingRegions={session.openingRegions}"));
  assert.ok(phaseBody.includes("onAdvance={advanceArcManifestPage}"));

  const advanceIndex = screen.indexOf("function advanceArcManifestPage()");
  const advanceBody = screen.slice(advanceIndex, advanceIndex + 400);
  assert.ok(advanceBody.includes("resolveNextManifestPage(manifestStepState.currentPage)"));
  // ARC Enjoy task, section 5: the terminal branch now calls the ONE
  // shared proceedPastArcManifest() (which itself lands on
  // "short_action_duration" for every task with no active enjoy
  // stage) rather than inlining setPhase("short_action_duration")
  // directly -- see the dedicated proceedPastArcManifest test below.
  assert.ok(advanceBody.includes("await proceedPastArcManifest();"));
});

// --- ARC Enjoy task, section 5/6: "חזור למשימה" + per-behavior like + weighted draw ---

test("the ARC Manifest pages render a taskId-guarded 'חזור למשימה' button calling returnToTaskOrBack() UNMODIFIED, and a per-behavior like button -- both sibling to, never inside/replacing, the existing ArcBodyMantraCircle call", () => {
  const phaseIndex = screen.indexOf('if (phase === "arc_manifest_pages" && manifestStepState)');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 2400);
  const circleIndex = phaseBody.indexOf("<ArcBodyMantraCircle");
  const circleCloseIndex = phaseBody.indexOf("/>", circleIndex);
  const afterCircle = phaseBody.slice(circleCloseIndex);
  assert.ok(afterCircle.includes("{taskId && ("), "the return-to-task button must be guarded by taskId");
  assert.ok(afterCircle.includes("onPress={returnToTaskOrBack}"));
  assert.ok(afterCircle.includes("חזור למשימה"));
  assert.ok(afterCircle.includes("onPress={() => void toggleManifestBehaviorLike()}"));
  assert.ok(afterCircle.includes("אהבתי את ההתנהגות הזאת"));
});

test("returnToTaskOrBack() is pure navigation only -- it never calls saveTaskTimerRun/saveTaskStageProgress/clearTaskTimerRun, so the new 'חזור למשימה' button can never mutate timer/stage state", () => {
  const fnIndex = screen.indexOf("function returnToTaskOrBack()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(!/saveTaskTimerRun|saveTaskStageProgress|clearTaskTimerRun/.test(fnBody));
  assert.ok(fnBody.includes("syncFloatingTertiaryTimer(null)"));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: taskId } })'));
});

test("selectManifestForArcManifest draws the behavior via the weighted pickWeightedBehavior (never the old uniform pickRandomBehavior), parameterized by the loaded manifestBehaviorPrefs", () => {
  const fnIndex = screen.indexOf("function selectManifestForArcManifest(manifest: PurposeManifest)");
  // Window widened (400 -> 700): ARC Enjoy task, section 5's own
  // explanatory comment, inserted right before the pickWeightedBehavior
  // call, pushed it further from fnIndex.
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("pickWeightedBehavior(resolveEligibleBehaviors(manifest), manifestBehaviorPrefs)"));
  // A mention inside an explanatory comment is fine -- what matters is
  // that it's never actually CALLED (invoked with parens) anywhere.
  assert.ok(!screen.includes("pickRandomBehavior("), "pickRandomBehavior must no longer be called from this screen");
});

test("manifestBehaviorPrefs is loaded once, right alongside eligibleManifests, via loadArcEnjoyPreferences()", () => {
  const eligibleSetIndex = screen.indexOf("setEligibleManifests(eligible);");
  const before = screen.slice(Math.max(0, eligibleSetIndex - 400), eligibleSetIndex);
  assert.ok(before.includes("setManifestBehaviorPrefs(await loadArcEnjoyPreferences());"));
});

test("toggleManifestBehaviorLike uses the ACCUMULATING-WEIGHT incrementPreference, never the simple toggleLike 0/1 pattern -- so a 2nd tap on an already-liked behavior keeps growing its pickWeightedBehavior draw weight rather than un-liking it, while isLiked's own likeCount > 0 definition keeps the ♡/♥ icon state correct", () => {
  const fnIndex = screen.indexOf("async function toggleManifestBehaviorLike()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('incrementPreference(manifestBehaviorPrefs, "manifest_behavior", manifestStepState.behaviorId, new Date().toISOString())'));
  assert.ok(!fnBody.includes("toggleLike("), "manifest-behavior likes must never use the simple toggleLike 0/1 pattern");
  assert.ok(screen.includes('isLiked(manifestBehaviorPrefs, "manifest_behavior", manifestStepState.behaviorId)'));
});

test("advancing past the dwelling step (ordinary or skip) always clears any in-flight dwell timer run first", () => {
  const fnIndex = screen.indexOf("async function advanceFromDwellInSensation()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("clearActNowDwellTimerRun()"));
  assert.ok(fnBody.includes("setDwellTimerRun(null)"));
  assert.ok(fnBody.includes("advanceActNowSession(current)"));
});

test("the goal-first-action step offers the current task, other non-overdue tasks, and free text -- all three ways of choosing the first action", () => {
  const fnIndex = screen.indexOf("function renderGoalFirstAction()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderGoalDesiredSuccess()"));
  assert.ok(fnBody.includes("currentTaskOption"));
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
  // both task-pick chips now route through the one shared
  // handlePickTask (which itself calls setFirstActionFromLinkedTask,
  // then re-applies a preferred saved exercise for the newly-picked
  // task if one exists) rather than calling setFirstActionFromLinkedTask
  // directly inline.
  assert.ok(fnBody.includes("void handlePickTask(currentTaskOption.id, currentTaskOption.title)"));
  assert.ok(fnBody.includes("otherTaskOptions.map"));
  assert.ok(fnBody.includes("משימה אחרת"));
  assert.ok(fnBody.includes("void handlePickTask(option.id, option.title)"));
  assert.ok(fnBody.includes("setFirstActionText(current, text)"), "the free-text path must still exist unchanged");
});

test("handlePickTask is the ONE shared handler for both task-pick chips -- sets the linked-task fields via the existing setFirstActionFromLinkedTask, then re-applies a preferred SAVED exercise for the newly-picked task to ONLY the step-3-through-11 fields, never the feeling already chosen at goal_feeling nor the just-set first-action/task-linking fields", () => {
  const fnIndex = screen.indexOf("async function handlePickTask(");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("async function finishFlowAndStartTimer()"));
  assert.ok(fnBody.includes("setFirstActionFromLinkedTask(current, pickedTaskId, pickedTaskTitle)"));
  // Widened per a later request: both sources considered now (not just
  // need_arc) -- safe here because firstActionText is explicitly
  // preserved (never overwritten) just below, so an arc_behaviour-
  // sourced winner's own firstActionText (the trigger/reaction text,
  // irrelevant to a freshly-picked task's own name) is never applied.
  assert.ok(fnBody.includes("const forTask = savedArcExercisesForTask(allExercises, pickedTaskId);"));
  assert.ok(!fnBody.includes("savedArcExercisesForTask(allExercises, pickedTaskId).filter((exercise) => exercise.source === \"need_arc\")"), "the need_arc-only filter must be gone from handlePickTask too");
  assert.ok(fnBody.includes("resolvePreferredSavedArcExercise(forTask)"));
  assert.ok(fnBody.includes("setPrefillSource(preferred)"));
  assert.ok(fnBody.includes("setPrefillIncludedSteps(resolvePrefillIncludedSteps(preferred));"));
  assert.ok(fnBody.includes("selectedFeeling: current.selectedFeeling"), "the feeling already chosen at goal_feeling must survive a later task switch");
  assert.ok(fnBody.includes("customFeelingText: current.customFeelingText"));
  assert.ok(fnBody.includes("resolvedFeelingMantra: current.resolvedFeelingMantra"));
  assert.ok(fnBody.includes("firstActionText: current.firstActionText"), "the exercise's own firstActionText (from whichever task it was captured for) must never overwrite the just-picked task's own name");
  assert.ok(fnBody.includes("setPrefillSource(null)"), "when no preferred exercise exists for the newly-picked task, prefillSource must be cleared, not left stale from a previous task");
  assert.ok(fnBody.includes("setPrefillIncludedSteps(null)"), "must also clear prefillIncludedSteps when no preferred exercise exists");
});

test("resolveOtherNonOverdueTaskOptions reuses the exact same daily-plan resolution as resolveAndOpenNextTask -- never a second, parallel 'what's scheduled today' engine", () => {
  const fnIndex = screen.indexOf("async function resolveOtherNonOverdueTaskOptions(");
  const fnBody = screen.slice(fnIndex, fnIndex + 1600);
  assert.ok(fnBody.includes("resolveDailyPlan("));
  assert.ok(fnBody.includes("applyScheduleMode("));
  assert.ok(fnBody.includes("resolveCurrentTaskState("));
});

test("app/act-now.tsx threads returnTo/arcFocusPracticeId straight through to ActNowFlowScreen, defaulting both to null when absent", () => {
  assert.ok(route.includes("returnTo, arcFocusPracticeId"));
  assert.ok(route.includes("returnTo={returnTo ?? null}"));
  assert.ok(route.includes("arcFocusPracticeId={arcFocusPracticeId ?? null}"));
});

test("ActNowFlowScreen accepts returnTo/arcFocusPracticeId props, both optional and null by default -- absent from every pre-existing entry point, so their behavior is completely unchanged", () => {
  const sigIndex = screen.indexOf("export default function ActNowFlowScreen({");
  const sigBody = screen.slice(sigIndex, screen.indexOf("}) {", sigIndex));
  assert.ok(sigBody.includes("returnTo = null"));
  assert.ok(sigBody.includes("arcFocusPracticeId = null"));
});

test("finishFlowAndStartTimer's returnTo === 'arc_focus' branch re-tags the just-captured context to {kind: \"arc_focus\", practiceId, taskId} BEFORE navigating, then replaces straight into /tasks/[id]/arc-focus -- skipping the ordinary small-action-timer phase entirely", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("async function finishSmallActionTimerEarly()"));
  const branchIndex = fnBody.indexOf('returnTo === "arc_focus" && arcFocusPracticeId');
  assert.ok(branchIndex !== -1);
  const branchBody = fnBody.slice(branchIndex, branchIndex + 900); // wide enough for the explanatory comment block before the real statements
  assert.ok(branchBody.includes("retagSupportiveExperienceContextOrigin(capturedContext"));
  assert.ok(branchBody.includes('kind: "arc_focus", practiceId: arcFocusPracticeId, taskId'));
  assert.ok(branchBody.includes("await saveSupportiveExperienceContext("));
  assert.ok(branchBody.includes('pathname: "/tasks/[id]/arc-focus"'));
  assert.ok(branchBody.includes("return;"), "must return before reaching the ordinary snapshot/small-action-timer logic below");
});

test("finishFlowAndStartTimer's returnTo === 'arc_behaviour' branch (Stage 6) re-tags the just-captured context to {kind: \"arc_behaviour\", taskId} BEFORE navigating, then replaces straight into /tasks/[id]/arc-behaviour -- skipping the ordinary small-action-timer phase, ARC Behaviour is always task-scoped so no standalone-sentinel fallback is needed", () => {
  const fnIndex = screen.indexOf("async function finishFlowAndStartTimer()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("async function finishSmallActionTimerEarly()"));
  const branchIndex = fnBody.indexOf('returnTo === "arc_behaviour" && taskId');
  assert.ok(branchIndex !== -1);
  // Window widened (700 -> 2900): the "Need ARC" quick hand-off's own
  // SavedArcExercise capture, added right after the re-tag, pushed the
  // pathname/return anchors further from branchIndex.
  const branchBody = fnBody.slice(branchIndex, branchIndex + 2900);
  assert.ok(branchBody.includes("retagSupportiveExperienceContextOrigin(capturedContext"));
  assert.ok(branchBody.includes('kind: "arc_behaviour", taskId'));
  assert.ok(branchBody.includes("await saveSupportiveExperienceContext("));
  assert.ok(branchBody.includes('pathname: "/tasks/[id]/arc-behaviour"'));
  assert.ok(branchBody.includes("return;"), "must return before reaching the ordinary snapshot/small-action-timer logic below");
});

// --- ARC Enjoy task, section 5: enjoyActionText encoding seed + the shared proceedPastArcManifest() hand-off ---

test("the /act-now route also reads an optional enjoyActionText param, passed straight through to ActNowFlowScreen (never renamed/transformed)", () => {
  assert.ok(route.includes("enjoyActionText?: string;"));
  assert.ok(route.includes("enjoyActionText={enjoyActionText ?? null}"));
});

test("ActNowFlowScreen accepts enjoyActionText, defaulting to null, and seeds ONLY a genuinely fresh session's firstActionText from it via the existing setFirstActionText -- never the resumed-snapshot or already-running-small-action-timer branches above it in the same mount effect", () => {
  const sigIndex = screen.indexOf("export default function ActNowFlowScreen({");
  const sigBody = screen.slice(sigIndex, sigIndex + 700);
  assert.ok(sigBody.includes("enjoyActionText = null,"));
  assert.ok(sigBody.includes("enjoyActionText?: string | null;"));

  const freshBranchIndex = screen.indexOf("setSession(\n          enjoyActionText");
  assert.ok(freshBranchIndex !== -1, "the genuinely-fresh-session mount-effect branch must still exist in its own known shape");
  const freshBranchBody = screen.slice(freshBranchIndex, freshBranchIndex + 300);
  assert.ok(freshBranchBody.includes("? setFirstActionText(createActNowSession(taskId, new Date().toISOString()), enjoyActionText)"));
  assert.ok(freshBranchBody.includes(": createActNowSession(taskId, new Date().toISOString())"));
  // The anchor sits directly after the existing clearSupportiveExperienceContext() call, inside the SAME "genuinely fresh" mount-effect branch.
  assert.ok(screen.slice(freshBranchIndex - 600, freshBranchIndex).includes("void clearSupportiveExperienceContext();"));

  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
  // the saved-exercise pre-fill branches (the mount effect's own
  // SavedArcExercise lookup, and handlePickTask's re-apply on a
  // mid-flow task switch) and restartFlow must never read
  // enjoyActionText at all -- confirms this prop is consumed exactly
  // once, at the initial mount effect's own final fallback branch.
  const pickTaskIndex = screen.indexOf("async function handlePickTask(");
  const pickTaskBody = screen.slice(pickTaskIndex, screen.indexOf("async function finishFlowAndStartTimer()"));
  assert.ok(!pickTaskBody.includes("enjoyActionText"));
});

test("proceedPastArcManifest() is the ONE shared tail for all 3 'ARC Manifest is done/skipped' call sites (finishFlowAndStartTimer's own no-eligible-manifest fallthrough, skipArcManifest, advanceArcManifestPage's terminal branch) -- no duplicated inline setShortActionMinutes/setPhase(\"short_action_duration\") two-liner remains anywhere else in the file", () => {
  const fnIndex = screen.indexOf("async function proceedPastArcManifest()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("async function startSmallActionTimer"));
  assert.ok(fnBody.includes("loadTaskStageProgress(), loadTaskTimerRun()"));
  assert.ok(fnBody.includes('activeStage?.kind === "small"'));
  assert.ok(fnBody.includes('resumeEnjoyStage: "1"'));
  assert.ok(fnBody.includes('setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);\n    setPhase("short_action_duration");'));

  // Every ORIGINAL call site now routes through this one function --
  // the literal two-liner must appear EXACTLY once in the whole file
  // (inside proceedPastArcManifest itself), never duplicated inline at
  // finishFlowAndStartTimer/skipArcManifest/advanceArcManifestPage.
  const occurrences = screen.split('setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);\n    setPhase("short_action_duration");').length - 1;
  assert.equal(occurrences, 1, "the inline two-liner must exist in exactly one place -- inside the shared proceedPastArcManifest()");

  assert.ok(screen.includes("async function skipArcManifest() {\n    await proceedPastArcManifest();\n  }"));
});

test("proceedPastArcManifest() only ever routes to the resumeEnjoyStage deep link when taskId is present AND the active stage is an ARC-Enjoy overrideStages 'small' stage AND its TaskTimerRun is still genuinely in flight -- every other case (no taskId, no override, an ordinary editor-configured 'small' stage, or an already-ended run) falls through to the ordinary short_action_duration stepper exactly as before this feature existed", () => {
  const fnIndex = screen.indexOf("async function proceedPastArcManifest()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("async function startSmallActionTimer"));
  assert.ok(fnBody.includes("if (taskId) {"));
  assert.ok(fnBody.includes("currentProgress?.taskId === taskId"));
  assert.ok(fnBody.includes("currentRun?.taskId === taskId && currentRun.completedAt === null"));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: taskId, resumeEnjoyStage: "1" } });'));
});

test("the title/restart-button strings are fully renamed to 'Need ARC' -- no leftover 'קשה לפעול' anywhere in this screen", () => {
  assert.ok(!screen.includes("קשה לפעול"));
  assert.ok(screen.includes(">Need ARC<"));
});

// --- ARC Enjoy task, section 1/6: body-language preference priority ---

test("renderChooseBodyLanguage wraps the already-eligible options with sortByPreferenceBoost -- a STABLE boost applied strictly AFTER resolveEligibleBodyLanguageOptions' own eligibility filtering, never changing which options are eligible, only their order", () => {
  const fnIndex = screen.indexOf("function renderChooseBodyLanguage() {");
  const fnBody = screen.slice(fnIndex, fnIndex + 650);
  assert.ok(
    fnBody.includes(
      'const eligible = sortByPreferenceBoost(resolveEligibleBodyLanguageOptions(session!.contractionRegions), bodyLanguagePrefs, "body_language");'
    ),
    "sortByPreferenceBoost must wrap resolveEligibleBodyLanguageOptions' own result, never replace or precede its own eligibility filtering"
  );
});

test("bodyLanguagePrefs is loaded only once the trainee actually reaches choose_body_language -- never speculatively on mount, same convention as goal_first_action's own effect", () => {
  const effectIndex = screen.indexOf('session.currentStep !== "choose_body_language"');
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(Math.max(0, effectIndex - 50), effectIndex + 300);
  assert.ok(effectBody.includes("loadArcEnjoyPreferences()"));
  assert.ok(effectBody.includes("setBodyLanguagePrefs("));
});

test("ActNowBodyLanguagePicker.tsx owns its own per-chip like toggle -- loads/saves its own slice of the one shared arc/arcEnjoyPreferences.ts list, via the accumulating-weight incrementPreference, a tap target distinct from the select/deselect chip above it", () => {
  assert.ok(picker.includes('import { incrementPreference, isLiked } from "../../arc/arcEnjoyPreferences.ts";'));
  assert.ok(picker.includes('import { loadArcEnjoyPreferences, saveArcEnjoyPreferences } from "../../data/storage.ts";'));
  const fnIndex = picker.indexOf("async function handleLike(optionId: BodyLanguageOptionId) {");
  const fnBody = picker.slice(fnIndex, fnIndex + 250);
  assert.ok(fnBody.includes('incrementPreference(prefs, "body_language", optionId, new Date().toISOString())'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated)"));
  // The select area and the like area are two SEPARATE Pressables, so liking never also (de)selects and selecting never affects the like.
  const renderIndex = picker.indexOf("{eligibleOptions.map((option) => {");
  const renderBody = picker.slice(renderIndex, renderIndex + 1000);
  assert.ok(renderBody.includes("onPress={() => onToggle(option.id)}"));
  assert.ok(renderBody.includes("onPress={() => void handleLike(option.id)}"));
});

test("the picker's own like state never affects onToggle's selection callback, nor vice versa -- liked is read independently via isLiked, selected independently via selectedOptionIds.includes", () => {
  const renderIndex = picker.indexOf("{eligibleOptions.map((option) => {");
  const renderBody = picker.slice(renderIndex, renderIndex + 1000);
  assert.ok(renderBody.includes("const selected = selectedOptionIds.includes(option.id);"));
  assert.ok(renderBody.includes('const liked = isLiked(prefs, "body_language", option.id);'));
});

// --- ARC Enjoy task, section 1/7: the generic "I liked this exercise" toggle ---

test("Need ARC's small_action_timer finished block has a session-level like toggle (category exercise_session, fixed id need_arc), never gating/altering the existing 'המשך למשימה'/'Need ARC' buttons", () => {
  assert.ok(screen.includes('import { incrementPreference, isLiked, pickWeightedBehavior, sortByPreferenceBoost, toggleLike } from "../arc/arcEnjoyPreferences.ts";'));
  const phaseIndex = screen.indexOf('if (phase === "small_action_timer" && timerRun) {');
  const phaseBody = screen.slice(phaseIndex, screen.indexOf('if (!session) return null;', phaseIndex));
  assert.ok(phaseBody.includes('toggleExerciseSessionLike("need_arc")'));
  assert.ok(phaseBody.includes('isLiked(exerciseLikePrefs, "exercise_session", "need_arc")'));
  assert.ok(phaseBody.includes("onPress={returnToTaskOrBack}"), "the existing 'המשך למשימה' button must be unchanged");
  assert.ok(phaseBody.includes("onPress={restartFlow}"), "the existing 'Need ARC' restart button must be unchanged");
});

test("ARC Manifest's pages render THREE distinguishable buttons -- return-to-task (Stage 5), per-behavior like (Stage 5, category manifest_behavior), and this stage's own exercise-level like (category exercise_session, fixed id arc_manifest) -- each a separate, independent signal", () => {
  const phaseIndex = screen.indexOf('if (phase === "arc_manifest_pages" && manifestStepState) {');
  const phaseBody = screen.slice(phaseIndex, screen.indexOf("if (phase === \"short_action_duration\")", phaseIndex));
  assert.ok(phaseBody.includes("onPress={returnToTaskOrBack}"));
  assert.ok(phaseBody.includes('isLiked(manifestBehaviorPrefs, "manifest_behavior", manifestStepState.behaviorId)'));
  assert.ok(phaseBody.includes('toggleExerciseSessionLike("arc_manifest")'));
  assert.ok(phaseBody.includes('isLiked(exerciseLikePrefs, "exercise_session", "arc_manifest")'));
  assert.ok(phaseBody.includes("אהבתי את ARC Manifest"));
  assert.ok(phaseBody.includes("אהבתי את ההתנהגות הזאת"));
  assert.notEqual(phaseBody.indexOf("אהבתי את ARC Manifest"), phaseBody.indexOf("אהבתי את ההתנהגות הזאת"), "the two like labels must be genuinely distinct strings");
});

test("toggleExerciseSessionLike only ever calls toggleLike/saveArcEnjoyPreferences, parameterized by the fixed id passed in -- one shared handler for both Need ARC and ARC Manifest's own session-level likes", () => {
  const fnIndex = screen.indexOf("async function toggleExerciseSessionLike(id: string)");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('toggleLike(exerciseLikePrefs, "exercise_session", id, nextLiked, new Date().toISOString())'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated)"));
});

// --- Need ARC Competing-Urge Opening Sequence task ---

test("renderCompetingUrgeCheck exists, is wired to session.currentStep === \"competing_urge_check\" in the main render chain, and its two buttons call answerCompetingUrgeCheck with true/false", () => {
  assert.ok(screen.includes("function renderCompetingUrgeCheck()"));
  assert.ok(screen.includes('{session.currentStep === "competing_urge_check" && renderCompetingUrgeCheck()}'));
  const fnIndex = screen.indexOf("function renderCompetingUrgeCheck()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderCompetingUrgeStep()", fnIndex));
  assert.ok(fnBody.includes("answerCompetingUrgeCheck(current, true)"));
  // "לא" threads prefillIncludedSteps through (a later request: an
  // arc_behaviour-sourced prefill's own first real step, not a
  // hardcoded "goal_feeling", when the gate is skipped).
  assert.ok(fnBody.includes("answerCompetingUrgeCheck(current, false, prefillIncludedSteps ?? undefined)"));
});

test("renderCompetingUrgeStep exists, is wired to all 3 new steps in the main render chain, renders ArcBodyMantraCircle with the step's own instruction text (never session.resolvedFeelingMantra), and never touches ActNowCircleStepRenderer", () => {
  assert.ok(screen.includes("function renderCompetingUrgeStep()"));
  assert.ok(
    screen.includes(
      '{["competing_urge_stop", "competing_urge_awareness", "competing_urge_outside_view"].includes(session.currentStep) && renderCompetingUrgeStep()}'
    )
  );
  const fnIndex = screen.indexOf("function renderCompetingUrgeStep()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function handleEncodingAdvance()", fnIndex));
  assert.ok(fnBody.includes("<ArcBodyMantraCircle"));
  assert.ok(fnBody.includes("mantra={copy.instruction}"));
  assert.ok(!fnBody.includes("session.resolvedFeelingMantra"), "the 3 new steps render before goal_feeling resolves a feeling mantra, so they must never read it");
  assert.ok(!circleStepRenderer.includes("competing_urge"), "the shared ActNowCircleStepRenderer must stay fully untouched by this task");
  assert.ok(!dwellStepRenderer.includes("competing_urge"));
});

test("the opening gate's 'yes' path walks all 3 new steps in order before reaching goal_feeling; the 'no' path reaches goal_feeling in one transition", () => {
  const fresh = createActNowSession("task-1", "2026-12-05T08:00:00.000Z");
  assert.equal(fresh.currentStep, "competing_urge_check");

  let yesPath = answerCompetingUrgeCheck(fresh, true);
  assert.equal(yesPath.currentStep, "competing_urge_stop");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "competing_urge_awareness");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "competing_urge_outside_view");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "goal_feeling");

  const noPath = answerCompetingUrgeCheck(fresh, false);
  assert.equal(noPath.currentStep, "goal_feeling");
});

test("the gate is reached from a genuinely fresh session (createActNowSession's own generic ACT_NOW_STEP_ORDER[0] read) with zero changes needed to the mount effect's 3 existing branches, and taskId threads through unchanged", () => {
  const session = createActNowSession("task-1", "2026-12-05T08:00:00.000Z");
  assert.equal(session.taskId, "task-1");
  const answered = answerCompetingUrgeCheck(session, true);
  assert.equal(answered.taskId, "task-1", "the task link must survive the opening gate untouched");
});
