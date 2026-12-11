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

test("on mount, a task with a preferred saved exercise (either source) is pre-filled directly onto a fresh, action-auto-derived session via applySavedArcExerciseToSession, and walks the real flow directly -- no confirm-first interstitial, no second 'edit'/'start fresh' choice screen. Need ARC: Adaptive Habit Preparation & Task Support task: the manual builder's own 'pre-choose which optional steps' concept (resolvePrefillIncludedSteps/prefillIncludedSteps/ARC_BEHAVIOUR_MANDATORY_STEPS/ARC_BEHAVIOUR_OPTIONAL_STEPS/resolveArcBehaviourIncludedSteps) is fully retired -- every session now decides its own steps in real time", () => {
  assert.ok(!screen.includes("confirm_resume"), "the old confirm-first interstitial phase must be fully removed");
  assert.ok(!screen.includes("function resumeFromSnapshot()"));
  assert.ok(!screen.includes("function editFromSnapshot()"));
  assert.ok(!screen.includes("function startFreshIgnoringSnapshot()"));
  assert.ok(!screen.includes("savedSnapshot"));
  assert.ok(!screen.includes("task?.savedActNowExerciseId"));
  for (const removed of ["resolvePrefillIncludedSteps", "prefillIncludedSteps", "ARC_BEHAVIOUR_MANDATORY_STEPS", "ARC_BEHAVIOUR_OPTIONAL_STEPS", "resolveArcBehaviourIncludedSteps"]) {
    assert.ok(!screen.includes(removed), `${removed} must be fully removed -- the manual step-subset concept no longer exists`);
  }

  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  // ARC Feel task: widened (3200 -> 3800 -> 4100). Automatic Preference
  // Learning task: widened again (4100 -> 5500) for the new
  // supportive-action-timer resume branch inserted inside the same
  // mode === "feel" early-return, before the task-mode logic this test
  // checks, pushing every later line further from the anchor.
  // Contextual Learning + ARC Urge task, Part C: widened again
  // (5500 -> 6400) for the new mode === "arc_urge_capability" early-
  // return branch inserted BEFORE the mode === "feel" branch, pushing
  // every later line further still. Widened once more (6400 -> 7600)
  // for that same branch's own task/enjoyActionText-derived
  // firstActionText lookup (Part C step 20's own end-to-end fix).
  // MethodUnify Stage 6: widened once more (7600 -> 8200) for the new
  // ability-profile lookup inserted right after setFirstActionText,
  // before the saved-exercise lookup this test's own later assertions
  // check. EntryUpgrade task: widened again (8200 -> 8900) for the new
  // resumePausedSession short-circuit branch inserted earlier in this
  // same effect, before the existingRun/fresh-session logic.
  const mountEffectBody = screen.slice(mountEffectIndex, mountEffectIndex + 8900);
  assert.ok(mountEffectBody.includes("const task = taskId ? await getTask(taskId) : null;"));
  assert.ok(mountEffectBody.includes('const actionText = enjoyActionText ?? task?.title ?? "";'));
  assert.ok(mountEffectBody.includes('let fresh = createActNowSession(taskId, new Date().toISOString(), "task", skipCompetingUrgeGate ?? false);'));
  assert.ok(mountEffectBody.includes("if (actionText) fresh = setFirstActionText(fresh, actionText);"));
  assert.ok(mountEffectBody.includes("const allExercises = await loadSavedArcExercises();"));
  // Both sources considered (not just need_arc) -- an arc_behaviour-
  // sourced exercise saved for this task is just as reusable here as
  // one saved from Need ARC itself.
  // Persistent Task Identity task: the lookup is keyed by the task's own
  // resolved taskIdentityId, never the raw taskId prop directly, so it's
  // shared across every occurrence of the same real-world task.
  assert.ok(mountEffectBody.includes("const forTask = savedArcExercisesForTask(allExercises, resolvedTaskIdentityId);"));
  assert.ok(!mountEffectBody.includes('savedArcExercisesForTask(allExercises, taskId).filter((exercise) => exercise.source === "need_arc")'), "the need_arc-only filter must be gone from the mount effect");
  assert.ok(mountEffectBody.includes("const preferred = resolvePreferredSavedArcExercise(forTask);"));
  assert.ok(mountEffectBody.includes("setSession(applySavedArcExerciseToSession(fresh, preferred));"));
  assert.ok(mountEffectBody.includes("setPrefillSource(preferred);"));
  assert.ok(mountEffectBody.includes('setPhase("flow");'));
  // Never the legacy ActNowSnapshot lookup for this purpose.
  assert.ok(!mountEffectBody.includes("loadActNowSnapshots"));
  assert.ok(!mountEffectBody.includes("findActNowSnapshotById"));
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

test("the flow is driven purely by session.currentStep, never a second, independently-tracked step counter -- including the 4 new adaptive steps", () => {
  for (const step of [
    'session.currentStep === "presence_rating"',
    'session.currentStep === "unpleasant_feeling_check"',
    'session.currentStep === "unpleasant_feeling_name"',
    'session.currentStep === "acceptance_choice"',
    'session.currentStep === "goal_feeling"',
    'session.currentStep === "dwell_in_sensation"',
    'session.currentStep === "choose_body_language"',
  ]) {
    assert.ok(screen.includes(step));
  }
  assert.ok(!screen.includes('session.currentStep === "goal_first_action"'), "goal_first_action is fully retired");
  assert.ok(!screen.includes('session.currentStep === "goal_desired_success"'), "goal_desired_success is fully retired");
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

test("the circle/mantra steps reuse ArcBodyMantraCircle's EXISTING stage ids unchanged -- never a new stage added to that shared component", () => {
  for (const stageMapping of [
    'widen_field: { stage: "visual_field"',
    'sound_awareness: { stage: "sound_awareness"',
    'acceptance: { stage: "acceptance_part_two"',
    'regulation: { stage: "regulation"',
    'presence_dual_attention: { stage: "center_attention"',
    'presence_attention_transfer: { stage: "center_attention"',
  ]) {
    assert.ok(circleStepRenderer.includes(stageMapping));
  }
  assert.ok(circleStepRenderer.includes('stage="encoding"'));
  assert.ok(screen.includes('stage="encoding"'), "the ARC Manifest pages block also reuses the encoding stage verbatim");
});

test("Presence/Encoding Upgrade task, Part A: cut_thought is now its own parent-owned multi-phase branch (same shape as encoding), reusing the \"center_attention\" stage directly -- never a plain stageMap entry", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  assert.ok(fnIndex !== -1);
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 1500);
  assert.ok(fnBody.includes('stage="center_attention"'));
  assert.ok(!circleStepRenderer.includes('cut_thought: { stage: "center_attention"'), "cut_thought must no longer be a plain stageMap entry, now that it's a dedicated branch");
});

test("cut_thought's own circle onAdvance is neutered (a no-op) during the 'question' phase specifically -- a stray tap must never silently skip the yes/no question, same hazard ArcBodyMantraCircle's own single-Pressable touch surface creates for the new encoding mantra-selection phase too", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  const fnBody = circleStepRenderer.slice(fnIndex, circleStepRenderer.indexOf("const stageMap:", fnIndex));
  assert.ok(fnBody.includes('onAdvance={cutThoughtPhase === "question" ? noop : onCutThoughtAdvance}'));
});

test("cut_thought's Yes/No buttons call onAnswerThoughtPresent, and the 'write_thought' phase renders a TextInput beside the still-visible circle plus an explicit 'עבור' skip button -- never hiding the circle, same convention as sound_awareness's own TextInput sibling", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  const fnBody = circleStepRenderer.slice(fnIndex, circleStepRenderer.indexOf("const stageMap:", fnIndex));
  assert.ok(fnBody.includes("onPress={() => onAnswerThoughtPresent(false)}"));
  assert.ok(fnBody.includes("onPress={() => onAnswerThoughtPresent(true)}"));
  assert.ok(fnBody.includes("value={session.presenceThoughtText ?? \"\"}"));
  assert.ok(fnBody.includes("onChangeText={onThoughtTextChange}"));
  assert.ok(fnBody.includes("onPress={onSkipThoughtWrite}"));
});

test("the 'no' sub-phase shows CUT_THOUGHT_NO_THOUGHT_MESSAGE as a belowCircleLines entry, never inside the circle's own mantra slot -- which (bug fix) is now always blank at cut_thought, since the trainee hasn't chosen/reused a positive feeling yet this run, even when session.resolvedFeelingMantra is already pre-filled in the background from a preferred saved exercise", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  const fnBody = circleStepRenderer.slice(fnIndex, circleStepRenderer.indexOf("const stageMap:", fnIndex));
  assert.ok(fnBody.includes('mantra=""'));
  assert.ok(!fnBody.includes("mantra={session.resolvedFeelingMantra}"), "cut_thought must never leak the pre-filled resolvedFeelingMantra before the trainee has made this run's own feeling choice");
  assert.ok(fnBody.includes("CUT_THOUGHT_NO_THOUGHT_MESSAGE"));
});

test("Need ARC Choice Algorithm/Presence task, Part C: the 'question' sub-phase shows the free-breathing instruction (copy.instruction) as a belowCircleLines entry SIMULTANEOUSLY with the thought-present question -- 'no_message'/'write_thought' keep their own distinct text unaffected", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  const fnBody = circleStepRenderer.slice(fnIndex, circleStepRenderer.indexOf("const stageMap:", fnIndex));
  assert.ok(
    fnBody.includes(
      'belowCircleLines={cutThoughtPhase === "question" ? (copy.instruction ? [copy.instruction] : []) : cutThoughtPhase === "no_message" ? [CUT_THOUGHT_NO_THOUGHT_MESSAGE] : []}'
    )
  );
  assert.ok(fnBody.includes('<Text style={styles.cutThoughtQuestionText}>{copy.question}</Text>'), "the question itself stays on screen at the same time as the instruction above");
});

test("the screen passes presence_dual_attention/presence_attention_transfer through the SAME shared ActNowCircleStepRenderer as every other circle step -- no separate rendering path, no separate screen", () => {
  const includesIndex = screen.indexOf('"cut_thought",');
  assert.ok(includesIndex !== -1);
  const includesBody = screen.slice(includesIndex, includesIndex + 300);
  assert.ok(includesBody.includes('"presence_dual_attention",'));
  assert.ok(includesBody.includes('"presence_attention_transfer",'));
});

test("Part E: the dot and circle stay continuously mounted across the ENTIRE presence sequence -- exactly ONE <ActNowCircleStepRenderer> element in the whole file (never a per-step duplicate), gated by a single array-membership check covering cut_thought/presence_dual_attention/presence_attention_transfer/widen_field together with sound_awareness/acceptance/regulation/encoding, with no `key` prop that could force a remount on step change", () => {
  const matches = screen.match(/<ActNowCircleStepRenderer/g) ?? [];
  assert.equal(matches.length, 1, "there must be exactly one call site rendering this component -- never a second, step-specific instance");
  const callIndex = screen.indexOf("<ActNowCircleStepRenderer");
  const callBody = screen.slice(callIndex, screen.indexOf("/>", callIndex));
  assert.ok(!callBody.includes("key="), "no key prop -- changing currentStep must never force React to remount this component");
  const guardIndex = screen.lastIndexOf('"cut_thought",', callIndex);
  const guardBody = screen.slice(guardIndex, callIndex);
  for (const step of ["presence_dual_attention", "presence_attention_transfer", "widen_field"]) {
    assert.ok(guardBody.includes(`"${step}",`), `${step} must be included in the SAME array-membership guard as cut_thought, not a separate conditional`);
  }
});

test("Part E: the shared presence sequence (cut_thought's own branch + the generic stageMap entries for presence_dual_attention/presence_attention_transfer/widen_field) has ZERO `mode` branching inside ActNowCircleStepRenderer -- so Part C's free-breathing change, already proven for mode-agnostic copy, automatically applies identically to all 4 tracks (task/feel/arc_urge_capability/arc_urge_acceptance) with no further per-mode wiring needed", () => {
  const cutThoughtIndex = circleStepRenderer.indexOf('if (session.currentStep === "cut_thought") {');
  const stageMapIndex = circleStepRenderer.indexOf("const stageMap:");
  const presenceSequenceBody = circleStepRenderer.slice(cutThoughtIndex, circleStepRenderer.indexOf("\n  }", stageMapIndex));
  assert.ok(!presenceSequenceBody.includes('mode === "'), "the presence sequence's own rendering must never branch on mode -- only the encoding step (outside this range) does");
});

test("handleAnswerThoughtPresent only ever sets the session field and the local phase -- it never itself advances the session (both answers still have their own sub-phase UI to show first)", () => {
  const fnIndex = screen.indexOf("function handleAnswerThoughtPresent(thoughtPresent: boolean) {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("answerPresenceThoughtCheck(current, thoughtPresent)"));
  assert.ok(fnBody.includes('setCutThoughtPhase(thoughtPresent ? "write_thought" : "no_message")'));
  assert.ok(!fnBody.includes("advanceActNowSession"), "answering must never itself advance the session");
});

test("handleSkipThoughtWrite clears presenceThoughtText to null AND advances in one action, reusing handleCutThoughtAdvance rather than duplicating its reset-phase-then-advance logic", () => {
  const fnIndex = screen.indexOf("function handleSkipThoughtWrite() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("setPresenceThoughtText(current, null)"));
  assert.ok(fnBody.includes("handleCutThoughtAdvance();"));
});

test("restartFlow resets cutThoughtPhase back to \"question\", alongside the existing encodingPhase reset -- a fresh session must never open mid-phase on a stale sub-UI", () => {
  const fnIndex = screen.indexOf("async function restartFlow() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('setEncodingPhase("mantra_selection");'), "a restart must re-open encoding's own NEW first phase, not skip straight to spreading");
  assert.ok(fnBody.includes('setCutThoughtPhase("question");'));
});

test("Presence/Encoding Upgrade task, Part B: encodingPhase's own initial useState default is \"mantra_selection\", not \"spreading\" -- the FIRST encoding entry of a session must also show the mantra question, not just restarts", () => {
  assert.ok(screen.includes('const [encodingPhase, setEncodingPhase] = useState<EncodingPhase>("mantra_selection");'));
});

test("the mantra history + preference list are loaded fresh every time 'encoding' is (re-)entered, same per-step-load convention as bodyLanguagePrefs/feelSupportiveActions elsewhere in this screen", () => {
  const fnIndex = screen.indexOf('if (!session || session.currentStep !== "encoding") return;');
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("Promise.all([loadArcMantras(), loadArcEnjoyPreferences()])"));
  assert.ok(fnBody.includes("setArcMantras(mantras);"));
  assert.ok(fnBody.includes("setMantraPrefs(prefs);"));
});

test("selectExistingMantra/updateMantraDraftText are mutually exclusive -- picking a chip clears the draft, typing a new one clears the selection, same convention as selectExistingSupportiveAction/updateSupportiveActionDraftText", () => {
  const selectFnIndex = screen.indexOf("function selectExistingMantra(mantra: ArcMantra) {");
  const selectFnBody = screen.slice(selectFnIndex, screen.indexOf("\n  }\n", selectFnIndex));
  assert.ok(selectFnBody.includes("setSelectedMantraId(mantra.id);"));
  assert.ok(selectFnBody.includes('setMantraDraftText("");'));

  const draftFnIndex = screen.indexOf("function updateMantraDraftText(text: string) {");
  const draftFnBody = screen.slice(draftFnIndex, screen.indexOf("\n  }\n", draftFnIndex));
  assert.ok(draftFnBody.includes("setMantraDraftText(text);"));
  assert.ok(draftFnBody.includes("setSelectedMantraId(null);"));
});

test("handleConfirmMantra resolves-or-creates the mantra (never a true duplicate), persists it via upsertArcMantra, stores BOTH personalMantraId/personalMantraText onto the session via setPersonalMantra, then transitions to \"spreading\" -- resuming the EXISTING, untouched auto-advance timer", () => {
  const fnIndex = screen.indexOf("async function handleConfirmMantra() {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!existing && !trimmedDraft) return;"), "confirming with neither a selection nor typed text must be a no-op");
  assert.ok(fnBody.includes("resolveOrCreateArcMantra(arcMantras, trimmedDraft, new Date().toISOString())"));
  assert.ok(fnBody.includes("await upsertArcMantra(mantra);"));
  assert.ok(fnBody.includes("setPersonalMantra(current, mantra.id, mantra.text)"));
  assert.ok(fnBody.includes('setEncodingPhase("spreading");'));
});

test("the mantraOptions passed to ActNowCircleStepRenderer are ranked via the EXISTING generic sortByPreferenceBoost, under the plain \"mantra\" category when no positive feeling is known this session, else the new positive-feeling-scoped posfeel_mantra boost -- never a bespoke ranking function", () => {
  const fnIndex = screen.indexOf("mantraOptions={");
  const fnBody = screen.slice(fnIndex, screen.indexOf("mantraDraftText={", fnIndex));
  assert.ok(fnBody.includes('session.selectedFeeling || session.customFeelingText?.trim()'));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(\n                    arcMantras,\n                    mantraPrefs,\n                    "posfeel_mantra", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText) },'));
  assert.ok(fnBody.includes('sortByPreferenceBoost(arcMantras, mantraPrefs, "mantra")'));
});

test("ActNowCircleStepRenderer's own 'mantra_selection' branch neuters the circle's onAdvance (a stray tap must never skip a not-yet-made mantra choice), renders the chip row + draft TextInput + confirm button, and gates the confirm button on canConfirmMantra", () => {
  const fnIndex = circleStepRenderer.indexOf('if (encodingPhase === "mantra_selection") {');
  assert.ok(fnIndex !== -1);
  // ARC Method Upgrade task, Part A: widened (1800 -> 2000) -- the
  // openingRegions/arousalMode lines right above gained a doc comment
  // explaining the positiveOpeningRegions/selectedPositiveBodyLanguageOptionIds swap.
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 2600);
  assert.ok(fnBody.includes("const canConfirmMantra = !!selectedMantraId || mantraDraftText.trim().length > 0;"));
  assert.ok(fnBody.includes('onAdvance={noop}'));
  assert.ok(fnBody.includes("איזו מנטרה אתה רוצה לחזק?"));
  assert.ok(fnBody.includes("mantraOptions.map((option) => {"));
  assert.ok(fnBody.includes("onPress={() => onSelectExistingMantra(option)}"));
  assert.ok(fnBody.includes("onChangeText={onMantraDraftTextChange}"));
  assert.ok(fnBody.includes("disabled={!canConfirmMantra}"));
  assert.ok(fnBody.includes("onPress={onConfirmMantra}"));
});

test("the mantra shown inside the circle is the trainee's own resolved supportive-feeling mantra, but (bug fix) only once it's actually been chosen or reused this run (widen_field/sound_awareness/presence_dual_attention/presence_attention_transfer come BEFORE that point and stay blank, even when resolvedFeelingMantra is already pre-filled in the background) -- the step's own distinct framing renders separately, as belowCircleLines", () => {
  assert.ok(circleStepRenderer.includes('mantra={mapping.showMantra ? session.resolvedFeelingMantra : ""}'));
  assert.ok(circleStepRenderer.includes("belowCircleLines={copy.instruction ? [copy.instruction] : []}"));
});

test("ARC Method Upgrade task, Part A: regulation's own independent body-language like row is shown only when selectedBodyLanguageOptionIds is non-empty, renders one Pressable per selected option via isRegulationBodyLanguageLiked/onLikeRegulationBodyLanguage props the parent owns, and is wired at the screen's single ActNowCircleStepRenderer call site", () => {
  const stageMapIndex = circleStepRenderer.indexOf("const stageMap:");
  const likeRowIndex = circleStepRenderer.indexOf('session.currentStep === "regulation" && session.selectedBodyLanguageOptionIds.length > 0', stageMapIndex);
  assert.ok(likeRowIndex !== -1);
  const likeRowBody = circleStepRenderer.slice(likeRowIndex, likeRowIndex + 700);
  assert.ok(likeRowBody.includes("session.selectedBodyLanguageOptionIds.map((optionId) => {"));
  assert.ok(likeRowBody.includes("ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId)"));
  assert.ok(likeRowBody.includes("onPress={() => onLikeRegulationBodyLanguage(optionId)}"));
  assert.ok(likeRowBody.includes("isRegulationBodyLanguageLiked(optionId) ? \"♥ \" : \"♡ \""));
  assert.ok(circleStepRenderer.includes("isRegulationBodyLanguageLiked: (optionId: BodyLanguageOptionId) => boolean;"));
  assert.ok(circleStepRenderer.includes("onLikeRegulationBodyLanguage: (optionId: BodyLanguageOptionId) => void;"));
  assert.ok(screen.includes("isRegulationBodyLanguageLiked={isRegulationBodyLanguageLiked}"));
  assert.ok(screen.includes("onLikeRegulationBodyLanguage={(optionId) => void handleLikeRegulationBodyLanguage(optionId)}"));
});

test("ARC Method Upgrade task, Part A: resolveRegulationBodyLanguageScope resolves the SAME 3-tier priority as renderChooseBodyLanguage's own sort (feeling-scoped > task-scoped > plain global), and handleLikeRegulationBodyLanguage dedupes via midExerciseLikedComponentKeys -- a SEPARATE Set from feedbackLikedComponentKeys, reset once per practice in resetPerPracticeState()", () => {
  const scopeFnIndex = screen.indexOf("function resolveRegulationBodyLanguageScope(");
  assert.ok(scopeFnIndex !== -1);
  const scopeFnBody = screen.slice(scopeFnIndex, screen.indexOf("\n  }", scopeFnIndex));
  assert.ok(scopeFnBody.includes('const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(currentSession.unpleasantFeelingName);'));
  assert.ok(scopeFnBody.includes('if (negativeFeelingKey) return { category: "feel_body_language", key: negativeFeelingKey };'));
  assert.ok(scopeFnBody.includes('if (taskIdentityId) return { category: "task_body_language", key: taskIdentityId };'));
  assert.ok(scopeFnBody.includes('return { category: "body_language" };'));

  const likeFnIndex = screen.indexOf("async function handleLikeRegulationBodyLanguage(");
  const likeFnBody = screen.slice(likeFnIndex, screen.indexOf("\n  }", likeFnIndex));
  assert.ok(likeFnBody.includes("if (midExerciseLikedComponentKeys.has(key)) return;"));
  assert.ok(likeFnBody.includes("setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(key));"));

  assert.ok(screen.includes("const [midExerciseLikedComponentKeys, setMidExerciseLikedComponentKeys] = useState<Set<string>>(new Set());"));
  const resetFnIndex = screen.indexOf("function resetPerPracticeState()");
  const resetFnBody = screen.slice(resetFnIndex, screen.indexOf("\n  }", resetFnIndex));
  assert.ok(resetFnBody.includes("setMidExerciseLikedComponentKeys(new Set());"));
});

test("regulation passes an EMPTY contractionRegions array -- red must be fully gone, not merely faded, once Regulation begins", () => {
  const mappingIndex = circleStepRenderer.indexOf("const stageMap:");
  assert.ok(mappingIndex !== -1);
  const mappingBody = circleStepRenderer.slice(mappingIndex, mappingIndex + 1200);
  assert.ok(mappingBody.includes('regulation: { stage: "regulation", contraction: false, showMantra: true }'));
  assert.ok(circleStepRenderer.includes("contractionRegions={mapping.contraction ? session.contractionRegions : []}"));
});

test("bug fix: the stageMap's own showMantra flag is true only for acceptance/regulation (reached after the trainee has chosen or reused a positive feeling this run), false for widen_field/sound_awareness/presence_dual_attention/presence_attention_transfer (all reached before that point)", () => {
  const mappingIndex = circleStepRenderer.indexOf("const stageMap:");
  assert.ok(mappingIndex !== -1);
  const mappingBody = circleStepRenderer.slice(mappingIndex, mappingIndex + 1200);
  assert.ok(mappingBody.includes('widen_field: { stage: "visual_field", contraction: false, showMantra: false }'));
  assert.ok(mappingBody.includes('sound_awareness: { stage: "sound_awareness", contraction: false, showMantra: false }'));
  assert.ok(mappingBody.includes('acceptance: { stage: "acceptance_part_two", contraction: true, showMantra: true }'));
  assert.ok(mappingBody.includes('presence_dual_attention: { stage: "center_attention", contraction: false, showMantra: false }'));
  assert.ok(mappingBody.includes('presence_attention_transfer: { stage: "center_attention", contraction: false, showMantra: false }'));
});

test("ARC Method Upgrade task, Part B: encoding is a two-sub-phase local flow (spreading -> imagery -> finish), never a 12th ActNowStepId -- hasReinforcedFeeling is the one flag both phases key off, spreading combines resolveBodyLanguageInstructionLines with resolveEncodingSpreadMantra (or empty with no reinforcement), and imagery is per-mode (task's resolveEncodingImageryMantra with the flag, feel/acceptance empty, capability's resolveEncodingCapabilityImageryMantra untouched)", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "encoding") {');
  assert.ok(fnIndex !== -1);
  // Widened repeatedly as this ternary grew across several stages --
  // see git history for the exact prior widenings. ARC Method Upgrade
  // task, Part B: widened to 6900 for the combined spreading content,
  // the per-mode imagery rewrite, and the two new in-context like rows
  // appended after the circle. ARC Acceptance Redesign task: widened
  // again (6900 -> 7200) for the isSelfAcceptance mode branch added to
  // both spreadingLines and imageryText, plus the encoding circle's
  // own mode-aware region/arousal source swap.
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 7200);
  assert.ok(fnBody.includes("const hasReinforcedFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());"));
  assert.ok(fnBody.includes('const isSelfAcceptance = mode === "arc_urge_acceptance";'));
  assert.ok(
    fnBody.includes(
      "const spreadingLines = isSelfAcceptance\n      ? [...resolveBodyLanguageInstructionLines(session.selectedBodyLanguageOptionIds), resolveEncodingSpreadMantra(\"חמלה\")]\n      : hasReinforcedFeeling\n      ? [...resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds), resolveEncodingSpreadMantra(feelingLabel)]\n      : [];"
    )
  );
  assert.ok(fnBody.includes("const imageryText = isSelfAcceptance\n      ? ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT"));
  assert.ok(fnBody.includes(': mode === "arc_urge_capability"'));
  assert.ok(fnBody.includes("? resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText)"));
  assert.ok(
    !fnBody.includes("resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText, hasReinforcedFeeling)"),
    "ARC Act Restructure task: regular encoding no longer has any imagery content of its own for mode \"task\" (or \"feel\") -- action imagery moved into the new ability-rating tail (ability_encoding's own merged \"imagery\" sub-phase, or the standalone action_imagery step), reached after encoding finishes, never here"
  );
  assert.ok(fnBody.includes('const belowCircleLines = encodingPhase === "spreading" ? spreadingLines : imageryText ? [imageryText] : [];'));
  assert.ok(fnBody.includes("const encodingOpeningRegions = isSelfAcceptance ? session.openingRegions : session.positiveOpeningRegions;"));
  assert.ok(fnBody.includes("const encodingArousalOptionIds = isSelfAcceptance ? session.selectedBodyLanguageOptionIds : session.selectedPositiveBodyLanguageOptionIds;"));
  assert.ok(
    circleStepRenderer.includes(
      'import {\n  ACT_NOW_BODY_LANGUAGE_OPTIONS,\n  resolveBodyLanguageArousalMode,\n  resolveEncodingCapabilityImageryMantra,\n  resolveEncodingImageryMantra,\n} from "../../arc/actNowFlow.ts";'
    ),
    "the dead feel/acceptance-only resolver must no longer be imported"
  );
  assert.ok(fnBody.includes("onAdvance={onEncodingAdvance}"), "the encoding stage's own advance must be handled by the parent screen (which owns the timeout ref + finishFlowAndStartTimer), never duplicated here");

  const handlerIndex = screen.indexOf("function handleEncodingAdvance()");
  assert.ok(handlerIndex !== -1, "the parent screen must own the 2-phase advance handler");
  const handlerBody = screen.slice(handlerIndex, handlerIndex + 700);
  assert.ok(handlerBody.includes('if (mode === "task") {'));
  assert.ok(
    handlerBody.includes("void advanceTaskPastEncoding();"),
    "ARC Act Restructure task: mode \"task\" has no \"imagery\" sub-phase of its own any more -- the spreading tap goes straight into the relocated ARC-Manifest/momentum-definition/ability-rating tail instead"
  );
  assert.ok(handlerBody.includes('setEncodingPhase("imagery")'), "every other mode still walks the ordinary spreading -> imagery sub-phase");
  assert.ok(handlerBody.includes("finishEncodingOrAdvanceToAbility();"));

  const helperIndex = screen.indexOf("function finishEncodingOrAdvanceToAbility()");
  assert.ok(helperIndex !== -1);
  const helperBody = screen.slice(helperIndex, helperIndex + 200);
  assert.ok(
    helperBody.includes("void finishFlow({ skipManifest: false });"),
    "ARC Act Restructure task: this helper is now trivial -- the engine itself owns the gap-routing decision at the \"ability_rating\" step's own case now, and mode \"task\" never reaches this function at all any more (kept only for feel/arc_urge_capability/arc_urge_acceptance's own unchanged ending)"
  );
  assert.ok(!helperBody.includes("setTimeout"), "no auto-close timer anywhere in this function tree any more -- fixes the \"the last screen disappears by itself\" bug");

  const abilityHandlerIndex = screen.indexOf("function handleAbilityEncodingAdvance()");
  assert.ok(abilityHandlerIndex !== -1);
  const abilityHandlerBody = screen.slice(abilityHandlerIndex, abilityHandlerIndex + 250);
  assert.ok(abilityHandlerBody.includes('setEncodingPhase("imagery")'));
  assert.ok(
    abilityHandlerBody.includes("updateSession((current) => advanceActNowSession(current));"),
    "ARC Act Restructure task: ability_encoding is no longer terminal -- its own \"imagery\" tap now advances generically into ability_rating_final, same tap-only discipline as every other mid-flow step, no auto-close timer"
  );
  assert.ok(!abilityHandlerBody.includes("finishFlow"), "must never finish directly from ability_encoding any more -- it continues on to ability_rating_final/task_completion instead");
});

test("ARC Method Upgrade task, Part B: encoding's own two in-context likes -- positive body language (one row per selectedPositiveBodyLanguageOptionIds, naturally absent when empty) and the personal mantra (always shown, guarded only on personalMantraId existing)", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "encoding") {');
  // ARC Acceptance Redesign task: widened (7600 -> 8600), same reason as the previous test's own widening.
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 8600);
  assert.ok(fnBody.includes("session.selectedPositiveBodyLanguageOptionIds.length > 0 && ("));
  assert.ok(fnBody.includes("session.selectedPositiveBodyLanguageOptionIds.map((optionId) => {"));
  assert.ok(fnBody.includes("onPress={() => onLikePositiveBodyLanguage(optionId)}"));
  assert.ok(fnBody.includes("isPositiveBodyLanguageLiked(optionId) ? \"♥ \" : \"♡ \""));
  assert.ok(fnBody.includes("!!session.personalMantraId && ("));
  assert.ok(fnBody.includes("onPress={onLikePersonalMantra}"));
  assert.ok(fnBody.includes("isPersonalMantraLiked ? \"♥ \" : \"♡ \""));
  assert.ok(circleStepRenderer.includes("isPositiveBodyLanguageLiked: (optionId: BodyLanguageOptionId) => boolean;"));
  assert.ok(circleStepRenderer.includes("onLikePositiveBodyLanguage: (optionId: BodyLanguageOptionId) => void;"));
  assert.ok(circleStepRenderer.includes("isPersonalMantraLiked: boolean;"));
  assert.ok(circleStepRenderer.includes("onLikePersonalMantra: () => void;"));
  assert.ok(screen.includes("isPositiveBodyLanguageLiked={isPositiveBodyLanguageLiked}"));
  assert.ok(screen.includes("onLikePositiveBodyLanguage={(optionId) => void handleLikePositiveBodyLanguage(optionId)}"));
  assert.ok(screen.includes("isPersonalMantraLiked={isPersonalMantraLiked()}"));
  assert.ok(screen.includes("onLikePersonalMantra={() => void handleLikePersonalMantra()}"));
});

test("Contextual Learning + ARC Urge task, Part C step 20 (end-to-end regression): the encoding stage's own feelingLabel (fed into resolveEncodingSpreadMantra/resolveEncodingFeelingImageryMantra) is mode-aware -- resolveCapabilityFeelingLabel for mode arc_urge_capability, never resolveSupportiveFeelingLabel, which would silently resolve to '' for a real CAPABILITY_FEELINGS key since it's never a SUPPORTIVE_FEELINGS member", () => {
  assert.ok(circleStepRenderer.includes('import { resolveEncodingSpreadMantra, resolveFeelingLabel } from "../../arc/feelingCatalog.ts";'));
  const feelingLabelIndex = circleStepRenderer.indexOf("const feelingCatalogKey:");
  const feelingLabelBody = circleStepRenderer.slice(feelingLabelIndex, circleStepRenderer.indexOf("if (session.currentStep", feelingLabelIndex));
  assert.ok(feelingLabelBody.includes('mode === "arc_urge_capability"'));
  assert.ok(feelingLabelBody.includes('? "capability"'));
  assert.ok(feelingLabelBody.includes("resolveFeelingLabel(feelingCatalogKey, session.selectedFeeling, session.customFeelingText)"), "every mode must resolve through the same generic resolver, keyed by catalog");
});

test("Contextual Learning + ARC Urge task, Part D step 22: the same encoding-stage feelingLabel also resolves against the selfAcceptance catalog for mode arc_urge_acceptance, independent of both the capability track's own catalog and the plain supportive one", () => {
  const feelingLabelIndex = circleStepRenderer.indexOf("const feelingCatalogKey:");
  const feelingLabelBody = circleStepRenderer.slice(feelingLabelIndex, circleStepRenderer.indexOf("if (session.currentStep", feelingLabelIndex));
  assert.ok(feelingLabelBody.includes('mode === "arc_urge_acceptance"'));
  assert.ok(feelingLabelBody.includes('? "selfAcceptance"'));
});

test("Presence/Encoding Upgrade task, Part B: on the spreading/imagery phases, the circle's own `mantra` prop is the PERSONAL mantra, and the computed belowCircleLines (ARC Method Upgrade task, Part B's own combined content) goes into that slot instead -- never touching the already-working body-language movement instructions", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "encoding") {');
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 6900);
  assert.ok(fnBody.includes("mantra={session.personalMantraText ?? \"\"}"));
  assert.ok(fnBody.includes("belowCircleLines={belowCircleLines}"));
  assert.ok(!fnBody.includes("mantra={mantra}"), "the old variable name/prop wiring must be gone, not left as dead code alongside the new one");
  assert.ok(fnBody.includes("openingRegions={session.positiveOpeningRegions}"), "ARC Method Upgrade task, Part A: encoding's own circle must read the POSITIVE body-language fields, never the regulation ones");
  assert.ok(fnBody.includes("arousalMode={resolveBodyLanguageArousalMode(session.selectedPositiveBodyLanguageOptionIds)}"));
});

test("widen_field/sound_awareness render a purely decorative, screen-level arrows layer (pointerEvents none) -- never a new prop added to the shared ArcBodyMantraCircle component", () => {
  assert.ok(circleStepRenderer.includes('const showArrows = session.currentStep === "widen_field" || session.currentStep === "sound_awareness";'));
  const arrowsBlockIndex = circleStepRenderer.indexOf("styles.arrowsLayer");
  assert.ok(arrowsBlockIndex !== -1);
  const nearby = circleStepRenderer.slice(circleStepRenderer.lastIndexOf("{showArrows &&", arrowsBlockIndex), arrowsBlockIndex + 50);
  assert.ok(nearby.includes('pointerEvents="none"'));
});

test("finishFlow completes the session and, once neither ARC Focus/Behaviour hand-off applies, proceeds to the new 'feedback' phase (Likes Stage 4) -- never a hardcoded duration constant", () => {
  // Need ARC: Adaptive Habit Preparation & Task Support task:
  // finishFlowAndStartTimer is renamed to finishFlow and now takes a
  // { skipManifest, sessionOverride? } argument -- the two "ready for
  // action" early exits (unpleasant_feeling_check/acceptance_choice)
  // call it with skipManifest: true; encoding's own natural end calls
  // it with skipManifest: false, matching this function's own former
  // unconditional behavior.
  const fnIndex = screen.indexOf("async function finishFlow(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function continuePastFeedback", fnIndex));
  assert.ok(fnBody.includes("const current = sessionOverride ?? session;"));
  assert.ok(fnBody.includes("completeActNowSession(current, nowIso)"));
  // Likes Stage 4: the no-eligible-manifest/ARC-Manifest-tail logic
  // moved out of finishFlow itself into continuePastFeedbackAsync,
  // reached only once the trainee presses "continue" on the new
  // feedback phase -- finishFlow itself now ends by setting that
  // phase, remembering skipManifest for continuePastFeedbackAsync to
  // use later.
  assert.ok(fnBody.includes("setSkipManifestAfterFeedback(skipManifest);"));
  // Automatic Preference Learning task: for mode === "feel", finishFlow
  // now goes to the new supportive_action_choice phase first, never
  // straight to "feedback" -- Need ARC's own task-mode behavior is
  // completely unchanged (still "feedback" directly). Contextual
  // Learning + ARC Urge task, Part D step 5: the acceptance track
  // shares this exact same tail.
  assert.ok(fnBody.includes('setPhase(mode === "feel" || mode === "arc_urge_acceptance" ? "supportive_action_choice" : "feedback");'));
  assert.ok(!fnBody.includes("await proceedPastArcManifest();"), "finishFlow itself must no longer call the ARC-Manifest tail directly");
  assert.ok(!fnBody.includes("SMALL_ACTION_DURATION_MINUTES"), "the old hardcoded duration constant must be gone");
});

test("continuePastFeedbackAsync (reached from the feedback phase's own 'המשך' button) carries the ARC-Manifest-eligibility check/tail finishFlow itself used to run immediately, honoring skipManifestAfterFeedback", () => {
  const fnIndex = screen.indexOf("async function continuePastFeedbackAsync()");
  const fnEnd = screen.indexOf("\n  /**\n   * ARC Enjoy task, section 5: the ONE shared", fnIndex);
  const fnBody = screen.slice(fnIndex, fnEnd);
  assert.ok(fnBody.includes("const manifests = skipManifestAfterFeedback ? [] : await loadPurposeManifests();"));
  assert.ok(fnBody.includes('setPhase("arc_manifest_choice");'));
  assert.ok(fnBody.includes("await proceedPastArcManifest();"));
});

test("the actual snapshot-capture/small-action-timer-creation tail lives in the separate startSmallActionTimer function, parameterized by the trainee's own chosen duration, never a hardcoded constant", () => {
  const tailIndex = screen.indexOf("async function startSmallActionTimer(durationMinutes: number)");
  const tailBody = screen.slice(tailIndex, tailIndex + 4300);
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
  // Likes Stage 4: the pending whole-exercise-like promotion (set on
  // the feedback phase, reaching exactly 2 likes for this task
  // identity) is consumed here, the earliest point `updated` (this
  // run's own resulting SavedArcExercise) actually exists.
  assert.ok(tailBody.includes("if (pendingWholeExerciseLikePromotion) {"));
  assert.ok(tailBody.includes("updated = setSavedArcExerciseLiked(updated, true, nowIso);"));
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
  assert.ok(tailBody.includes('createSavedArcExerciseFromSession(session, generateSavedArcExerciseId(), "need_arc", nowIso, { taskId: taskIdentityId ?? taskId });'));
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
  assert.ok(screen.includes("selectedOptionIds={selectedOptionIds}"));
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
  // ARC Method Upgrade task, Part A: encoding's own circle now reads
  // the POSITIVE body-language fields instead of the regulation ones
  // -- a third, separate arousalMode spelling to count alongside the
  // two regulation-field ones below.
  const sources = [screen, circleStepRenderer];
  let occurrences = 0;
  let arousalModeOccurrences = 0;
  for (const source of sources) {
    occurrences += source.split("<ArcBodyMantraCircle").length - 1;
    // Need ARC Competing-Urge Opening Sequence task: renderCompetingUrgeStep is a nested function closure (like renderGoalFeeling/renderChooseBodyLanguage before it), so it reads the outer `session` with the same "!" convention those already use, not the bang-less form the top-level arc_manifest_pages block uses.
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}").length - 1;
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}").length - 1;
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session.selectedPositiveBodyLanguageOptionIds)}").length - 1;
    // MethodUnify Stage 7: ability_encoding's own circle reads the
    // single-select ability body-language field, wrapped as a one-
    // element array (or empty for "custom"/null) -- a fourth, separate
    // arousalMode spelling to count alongside the three above.
    // ARC Act Restructure task: this is now a local `abilityArousalOptionIds`
    // variable (extracted alongside the Stage 5 2-phase split), never
    // the old inline multi-line expression.
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(abilityArousalOptionIds)}").length - 1;
    // ARC Acceptance Redesign task: encoding's own circle now reads
    // from a LOCAL derived variable (mode-aware -- the regulation slot
    // for arc_urge_acceptance, the positive slot for every other mode)
    // instead of a literal session field path -- a fifth, separate
    // arousalMode spelling to count alongside the four above.
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(encodingArousalOptionIds)}").length - 1;
    // ARC Act Restructure task: the new standalone action_imagery/
    // task_completion render functions (live/ActNowFlowScreen.tsx) both
    // read the positive-feeling slot too, but through the screen's own
    // "session!" (non-null-asserted) convention -- a sixth, separate
    // arousalMode spelling to count alongside the five above.
    arousalModeOccurrences += source.split("arousalMode={resolveBodyLanguageArousalMode(session!.selectedPositiveBodyLanguageOptionIds)}").length - 1;
  }
  assert.ok(occurrences >= 3, "expected at least the circle-step, encoding, and ARC Manifest pages' ArcBodyMantraCircle calls");
  assert.equal(arousalModeOccurrences, occurrences, "every ArcBodyMantraCircle call must pass arousalMode");
});

test("MethodUnify Stage 7: the ability_encoding branch reuses the EXACT SAME circle/body-scan machinery as positive-feeling encoding's own spreading phase -- same stage, same resolveBodyLanguageInstructionLines, the identity's pre-configured ability mantra (never a fresh mantra_selection phase), and a custom-text fallback for a non-catalog ability body-language choice; ARC Act Restructure task: now 2-phase, with the merged action imagery as its own second (\"imagery\") sub-phase", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "ability_encoding") {');
  assert.ok(fnIndex !== -1);
  const fnBody = circleStepRenderer.slice(fnIndex, fnIndex + 2000);
  assert.ok(
    fnBody.includes(
      'session.selectedAbilityBodyLanguageOptionId && session.selectedAbilityBodyLanguageOptionId !== "custom"\n        ? resolveBodyLanguageInstructionLines([session.selectedAbilityBodyLanguageOptionId])\n        : session.customAbilityBodyLanguageText\n        ? [session.customAbilityBodyLanguageText]\n        : [];'
    ),
    "a known catalog option resolves its own declarative line; a custom choice falls back to the raw text; neither resolves to an empty line"
  );
  assert.ok(fnBody.includes('stage="encoding"'), "must reuse the exact same visual stage as positive-feeling encoding");
  assert.ok(fnBody.includes('mantra={session.abilityMantraText ?? ""}'), "the pre-configured ability mantra, never a freshly-chosen one");
  // ARC Act Restructure task: "spreading" keeps the original content
  // (body-language lines + the fixed instruction sentence); "imagery"
  // is the merged action imagery (resolveEncodingImageryMantra,
  // hasReinforcedFeeling always true -- a configured ability mantra
  // always exists on this path), never shown a second time at regular
  // "encoding" any more.
  assert.ok(fnBody.includes("const abilityImageryText = resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText, true);"));
  assert.ok(
    fnBody.includes('const abilityBelowCircleLines = encodingPhase === "spreading" ? [...abilityBodyLanguageLines, copy.instruction] : abilityImageryText ? [abilityImageryText] : [];')
  );
  assert.ok(fnBody.includes("belowCircleLines={abilityBelowCircleLines}"));
  assert.ok(fnBody.includes("openingRegions={session.abilityOpeningRegions}"));
  assert.ok(!fnBody.includes("mantra_selection"), "there is no analogous mantra-selection sub-phase here -- the ability mantra was already chosen once in ARC Behaviour");
});

test("MethodUnify Stage 9: ability_encoding's own two in-context likes are catalog-only (never shown for a custom body-language/mantra choice, which has no catalog id to attach a like to) and task-identity-scoped", () => {
  const fnIndex = circleStepRenderer.indexOf('if (session.currentStep === "ability_encoding") {');
  const fnBody = circleStepRenderer.slice(fnIndex, circleStepRenderer.indexOf("// Presence/Encoding Upgrade task, Part A: cut_thought is now its own", fnIndex));
  assert.ok(fnBody.includes('session.selectedAbilityBodyLanguageOptionId && session.selectedAbilityBodyLanguageOptionId !== "custom" && ('));
  assert.ok(fnBody.includes("onPress={() => onLikeAbilityBodyLanguage(option.id)}"));
  assert.ok(fnBody.includes("isAbilityBodyLanguageLiked(option.id) ? \"♥ \" : \"♡ \""));
  assert.ok(fnBody.includes('!!session.abilityMantraId && session.abilityMantraId !== "custom" && ('));
  assert.ok(fnBody.includes("onPress={onLikeAbilityMantra}"));
  assert.ok(fnBody.includes('isAbilityMantraLiked ? "♥ " : "♡ "'));
  assert.ok(fnBody.includes("{session.abilityMantraText}"));

  const bodyLanguageHandlerIndex = screen.indexOf("function isAbilityBodyLanguageLiked(optionId: BodyLanguageOptionId): boolean {");
  assert.ok(bodyLanguageHandlerIndex !== -1);
  const bodyLanguageHandlerBody = screen.slice(bodyLanguageHandlerIndex, bodyLanguageHandlerIndex + 700);
  assert.ok(bodyLanguageHandlerBody.includes('isScopedPreferenceLiked(mantraPrefs, "ability_body_language", { kind: "task", id: taskIdentityId }, optionId)'));
  assert.ok(bodyLanguageHandlerBody.includes('incrementScopedPreference(mantraPrefs, "ability_body_language", { kind: "task", id: taskIdentityId }, optionId, nowIso)'));

  const mantraHandlerIndex = screen.indexOf("function isAbilityMantraLiked(): boolean {");
  assert.ok(mantraHandlerIndex !== -1);
  const mantraHandlerBody = screen.slice(mantraHandlerIndex, mantraHandlerIndex + 950);
  assert.ok(mantraHandlerBody.includes('session.abilityMantraId === "custom"'), "a custom ability mantra has no catalog id, so it is never treated as liked/likeable");
  assert.ok(mantraHandlerBody.includes('isScopedPreferenceLiked(mantraPrefs, "ability_mantra", { kind: "task", id: taskIdentityId }, session.abilityMantraId)'));
  assert.ok(mantraHandlerBody.includes('incrementScopedPreference(mantraPrefs, "ability_mantra", { kind: "task", id: taskIdentityId }, mantraId, nowIso)'));
});

test("finishing the flow also captures and saves the one shared SupportiveExperienceContext (section 8's own 'one shared mechanism'), tagged with origin kind 'need_arc'", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
  const fnBody = screen.slice(fnIndex, fnIndex + 1800);
  assert.ok(fnBody.includes("captureSupportiveExperienceContextFromActNowSession(completed, { kind: \"need_arc\", taskId }"));
  assert.ok(fnBody.includes("saveSupportiveExperienceContext("));
});

// --- Need ARC / ARC Focus / ARC Behaviour Expansion task, section 2: dwelling-stage timer + short-action task-linking ---

test("the small-action timer run is created with the session's own firstActionText, carried on the run itself (never only in React state, so it survives a cold resume)", () => {
  const fnIndex = screen.indexOf("async function startSmallActionTimer(durationMinutes: number)");
  // Window widened (1200 -> 3300 -> 3500 -> 3900): ARC Behaviour / Need
  // ARC Shared Exercise Templates task, Stage 6's own comparableFields/
  // unedited/SavedArcExercise upsert logic, inserted before this call,
  // pushed the anchor further from fnIndex -- widened again after a
  // later request's own source-preserving refresh fix added more text
  // before it, then again for Likes Stage 4's own pending-whole-
  // exercise-like-promotion block.
  const fnBody = screen.slice(fnIndex, fnIndex + 4300);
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
  const fnIndex = screen.indexOf("async function finishFlow(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  async function proceedPastArcManifest", fnIndex));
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
  // ARC Method Upgrade task, Part A: ARC Manifest reads the POSITIVE
  // body-language fields now, never the regulation ones -- same split
  // as encoding's own circle just before it.
  assert.ok(phaseBody.includes("openingRegions={session.positiveOpeningRegions}"));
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
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 2900);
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

test("Need ARC: Adaptive Habit Preparation & Task Support task: the task-picker (current task / other non-overdue tasks / free text) is fully retired -- the action is always auto-derived from the linked task's own title at mount, never re-chosen mid-flow. No renderGoalFirstAction/renderGoalDesiredSuccess/handlePickTask/resolveOtherNonOverdueTaskOptions, no currentTaskOption/otherTaskOptions/showOtherTasksPicker state", () => {
  for (const removed of [
    "function renderGoalFirstAction()",
    "function renderGoalDesiredSuccess()",
    "async function handlePickTask(",
    "async function resolveOtherNonOverdueTaskOptions(",
    "currentTaskOption",
    "otherTaskOptions",
    "showOtherTasksPicker",
    "setFirstActionFromLinkedTask",
  ]) {
    assert.ok(!screen.includes(removed), `${removed} must be fully removed -- the task is never re-picked mid-flow any more`);
  }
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

test("finishFlow's returnTo === 'arc_focus' branch re-tags the just-captured context to {kind: \"arc_focus\", practiceId, taskId} BEFORE navigating, then replaces straight into /tasks/[id]/arc-focus -- skipping the ordinary small-action-timer phase entirely", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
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

test("finishFlow's returnTo === 'arc_behaviour' branch re-tags the just-captured context to {kind: \"arc_behaviour\", taskId} BEFORE navigating, then replaces straight into /tasks/[id]/arc-behaviour -- skipping the ordinary small-action-timer phase, ARC Behaviour is always task-scoped so no standalone-sentinel fallback is needed", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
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

test("ActNowFlowScreen accepts enjoyActionText, defaulting to null, and seeds the mount effect's own auto-derived action text -- it wins over the linked task's own title when both are present (enjoyActionText ?? task?.title), applied via the existing setFirstActionText to the fresh session BEFORE the saved-exercise pre-fill lookup runs. Need ARC: Adaptive Habit Preparation & Task Support task: restartFlow never reads enjoyActionText -- a restart re-derives from the task's own title alone, same as the mount effect's own fallback when no enjoyActionText is in flight", () => {
  const sigIndex = screen.indexOf("export default function ActNowFlowScreen({");
  // ARC Feel task: widened (700 -> 1600) for the new mode prop's own
  // JSDoc comment inserted right before taskId in this signature.
  // Contextual Learning + ARC Urge task, Part C: widened again
  // (1600 -> 1900) for the widened mode-prop JSDoc + the new taskPhase
  // destructured param/JSDoc inserted after supportiveActionCommand.
  // Part E: widened again (1900 -> 2200) for the new returnTo JSDoc
  // comment. EntryUpgrade task: widened again (2200 -> 2400) for the
  // taskPhase JSDoc's own small growth.
  const sigBody = screen.slice(sigIndex, sigIndex + 2400);
  assert.ok(sigBody.includes("enjoyActionText = null,"));
  assert.ok(sigBody.includes("enjoyActionText?: string | null;"));

  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  // ARC Feel task: widened (3200 -> 3800 -> 4100). Automatic Preference
  // Learning task: widened again (4100 -> 5500), same reason as the
  // other mount-effect window above. Contextual Learning + ARC Urge
  // task, Part C: widened again (5500 -> 6400), same reason too.
  const mountEffectBody = screen.slice(mountEffectIndex, mountEffectIndex + 7600);
  assert.ok(mountEffectBody.includes('const actionText = enjoyActionText ?? task?.title ?? "";'));
  assert.ok(mountEffectBody.includes("if (actionText) fresh = setFirstActionText(fresh, actionText);"));
  // The anchor sits after the existing clearSupportiveExperienceContext() call, inside the mount effect's own fresh-start path.
  assert.ok(mountEffectBody.includes("void clearSupportiveExperienceContext();"));

  // restartFlow re-derives from the task alone -- it never reads enjoyActionText (a restart happens well after the initial route params mattered).
  // Presence/Encoding Upgrade task: widened (800 -> 900) for the new
  // mantraDraftText/selectedMantraId resets inserted earlier in this function.
  const restartIndex = screen.indexOf("async function restartFlow()");
  const restartBody = screen.slice(restartIndex, restartIndex + 900);
  assert.ok(!restartBody.includes("enjoyActionText"));
  assert.ok(restartBody.includes("if (task) fresh = setFirstActionText(fresh, task.title);"));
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

test("the title/restart-button strings are fully renamed to 'ARC Act' -- no leftover 'קשה לפעול' anywhere in this screen", () => {
  assert.ok(!screen.includes("קשה לפעול"));
  assert.ok(screen.includes(">ARC Act<"));
});

// --- ARC Enjoy task, section 1/6: body-language preference priority ---

test("renderBodyLanguagePicker wraps the already-eligible options with a preference boost -- a STABLE boost applied strictly AFTER resolveEligibleBodyLanguageOptions' own eligibility filtering, never changing which options are eligible, only their order; MethodUnify task: the regulation slot's feeling-scoped tier applies via resolveArcFeelKey for mode \"task\" too, falling back to task-scoped then the plain, global boost, while the positive slot uses its own single posfeel_body_language tier -- both in the one generic, slot-parameterized function", () => {
  const fnIndex = screen.indexOf('function renderBodyLanguagePicker(slot: "regulation" | "positive") {');
  const fnBody = screen.slice(fnIndex, fnIndex + 2200);
  assert.ok(fnBody.includes("const eligibleOptions = resolveEligibleBodyLanguageOptions(session!.contractionRegions);"));
  assert.ok(
    fnBody.includes('const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(session!.unpleasantFeelingName);'),
    "ARC Method Upgrade task, Part A: the negative-feeling tier now applies to mode \"task\" too, via resolveArcFeelKey"
  );
  assert.ok(
    fnBody.includes('sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "feel_body_language", { kind: "feeling", id: negativeFeelingKey }, (option) => option.id)'),
    "the feeling-scoped boost must wrap eligibleOptions, never replace or precede its own eligibility filtering"
  );
  assert.ok(
    fnBody.includes(
      'sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "task_body_language", { kind: "task", id: taskIdentityId }, (option) => option.id)'
    ),
    "the task-scoped boost must wrap eligibleOptions, never replace or precede its own eligibility filtering"
  );
  assert.ok(fnBody.includes('sortByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "body_language")'), "the plain, global boost must remain as the fallback for a null taskIdentityId");
  assert.ok(
    fnBody.includes('"posfeel_body_language"'),
    "the positive-feeling tier is still here too -- MethodUnify merged both slots into this one function, it did not delete either tier"
  );
});

test("bodyLanguagePrefs is loaded only once the trainee actually reaches choose_body_language -- never speculatively on mount, same convention as goal_first_action's own effect", () => {
  const effectIndex = screen.indexOf('session.currentStep !== "choose_body_language"');
  assert.ok(effectIndex !== -1);
  // ARC Method Upgrade task, Part A: widened (300 -> 450) -- the guard
  // clause now also excludes choose_positive_body_language, pushing
  // the effect's own body (loadArcEnjoyPreferences/setBodyLanguagePrefs)
  // further from this match.
  const effectBody = screen.slice(Math.max(0, effectIndex - 50), effectIndex + 450);
  assert.ok(effectBody.includes("loadArcEnjoyPreferences()"));
  assert.ok(effectBody.includes("setBodyLanguagePrefs("));
});

test("MethodUnify task: renderBodyLanguagePicker's positive slot is the independent positive sibling -- single posfeel_body_language tier only, writes selectedPositiveBodyLanguageOptionIds via the generic slot-based toggleBodyLanguageOption, and offers an explicit button to reuse the regulation body language", () => {
  const fnIndex = screen.indexOf('function renderBodyLanguagePicker(slot: "regulation" | "positive") {');
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 3400);
  assert.ok(fnBody.includes("const eligibleOptions = resolveEligibleBodyLanguageOptions(session!.contractionRegions);"));
  assert.ok(
    fnBody.includes('sortScopedByPreferenceBoost(\n            eligibleOptions,\n            bodyLanguagePrefs,\n            "posfeel_body_language", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session!.selectedFeeling, session!.customFeelingText) },')
  );
  assert.ok(fnBody.includes('updateSession((current) => toggleBodyLanguageOption(current, slot, optionId));'));
  assert.ok(fnBody.includes("selectedOptionIds={selectedOptionIds}"));
  assert.ok(fnBody.includes("updateSession((current) => reuseRegulationBodyLanguageForPositive(current))"));
  assert.ok(fnBody.includes("session!.selectedBodyLanguageOptionIds.length > 0"), "the reuse button must only show when regulation actually chose something");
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

test("Likes Stage 4: the small_action_timer finished block's OLD global, fixed-id 'need_arc' session-level like toggle is fully removed -- never gating/altering the existing 'המשך למשימה'/'Need ARC' buttons, which stay unchanged", () => {
  assert.ok(screen.includes('import { incrementPreference, isLiked, pickWeightedBehavior, resolveAutoSelectedByPreference, resolvePreference, sortByPreferenceBoost, toggleLike } from "../arc/arcEnjoyPreferences.ts";'));
  const phaseIndex = screen.indexOf('if (phase === "small_action_timer" && timerRun) {');
  const phaseBody = screen.slice(phaseIndex, screen.indexOf('if (!session) return null;', phaseIndex));
  assert.ok(!phaseBody.includes('toggleExerciseSessionLike("need_arc")'), "the old global whole-exercise like must be gone from this screen -- superseded by the feedback phase's own per-identity 'task_exercise_session' like");
  assert.ok(!phaseBody.includes('isLiked(exerciseLikePrefs, "exercise_session", "need_arc")'));
  assert.ok(phaseBody.includes("onPress={returnToTaskOrBack}"), "the existing 'המשך למשימה' button must be unchanged");
  assert.ok(phaseBody.includes("onPress={() => void restartFlow()}"), "the existing 'Need ARC' restart button must be unchanged");
});

// --- Likes Stage 4: the "feedback" phase ("מה עזר לך בתרגיל?") ---

test("the feedback phase renders only the rows for components actually used this practice -- the feeling row gated on a selected/custom feeling -- plus the whole-exercise like for every mode EXCEPT arc_urge_capability (not one of that track's own enumerated like links), and a 'המשך' button that is never gated on any like state", () => {
  const phaseIndex = screen.indexOf('if (phase === "feedback" && session) {');
  assert.ok(phaseIndex !== -1);
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 12000);
  assert.ok(phaseBody.includes("!!usedFeelingComponentId && ("));
  // ARC Method Upgrade task, Part A/B: the body-language and mantra
  // like rows (and their own now-dead locals/helpers) are fully gone
  // from this phase -- those likes are given in context, mid-exercise,
  // never re-asked here.
  assert.ok(!phaseBody.includes("usedBodyLanguageOptions"));
  assert.ok(!phaseBody.includes("bodyLanguageCategory"));
  assert.ok(!phaseBody.includes("personalMantraId"));
  assert.ok(!phaseBody.includes("personalMantraText"));
  // ARC Feel task: the category literal is now resolved into a local
  // (positiveFeelingCategory/exerciseSessionCategory), mode-aware
  // between the task-scoped and feel-scoped category pair, rather
  // than a hardcoded literal at the call site.
  assert.ok(phaseBody.includes('const positiveFeelingCategory = mode === "feel" ? "feel_positive_feeling" : "task_positive_feeling";'));
  assert.ok(phaseBody.includes('const exerciseSessionCategory = mode === "feel" ? "feel_exercise_session" : "task_exercise_session";'));
  assert.ok(
    phaseBody.includes(
      'mode === "arc_urge_capability"\n                      ? "urge_capability_positive_feeling"\n                      : mode === "arc_urge_acceptance"\n                      ? "urge_acceptance_positive_feeling"\n                      : positiveFeelingCategory,'
    )
  );
  assert.ok(phaseBody.includes('handleFeedbackLike(exerciseSessionCategory, mode === "feel" ? "arc_feel" : "need_arc")'));
  assert.ok(
    phaseBody.includes('{mode !== "arc_urge_capability" && mode !== "arc_urge_acceptance" && ('),
    "the whole-exercise like must be skipped entirely for both urge tracks -- not one of either track's own enumerated like links"
  );
  // Contextual Learning + ARC Urge task, Part C step 8: the need-
  // answering action's own like row, gated on needAnsweringActionTimerRun
  // (only ever set once the action was actually performed) -- same
  // "like granted only after performance" discipline as the supportive-
  // action row above.
  assert.ok(phaseBody.includes('(mode === "arc_urge_capability" || session?.hasCompetingUrge) && needAnsweringActionTimerRun && ('));
  assert.ok(phaseBody.includes("onPress={() => void handleNeedAnsweringActionLike()}"));
  // "continue" becomes "finish" for mode "feel"/"arc_urge_capability"/"arc_urge_acceptance" -- none of the three ever offers ARC Manifest/the short-action timer.
  assert.ok(
    phaseBody.includes(
      'mode === "feel"\n                ? () => void finishArcFeelFlow()\n                : mode === "arc_urge_capability"\n                ? finishArcUrgeCapabilityFlow\n                : mode === "arc_urge_acceptance"\n                ? finishArcUrgeAcceptanceFlow\n                : continuePastFeedback'
    )
  );
  assert.ok(!phaseBody.includes("disabled"), "the continue button and every like row must never be disabled by like state");
});

// --- ARC Method Upgrade task, Part A/B: the feedback phase's own body-language/mantra like rows are gone ---

test("ARC Method Upgrade task, Part A/B: the feedback phase no longer has a body-language or personal-mantra like row -- both likes are given in context, mid-exercise instead (regulation's own row, encoding's own positive-body-language/mantra rows)", () => {
  const phaseIndex = screen.indexOf('if (phase === "feedback" && session) {');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 12000);
  assert.ok(!phaseBody.includes("שפת גוף"));
  assert.ok(!phaseBody.includes("האם המנטרה עזרה לך?"));
  assert.ok(!phaseBody.includes('handleFeedbackLike("mantra"'));
  assert.ok(!phaseBody.includes('handleFeedbackLike(isUrgeMode ? "posfeel_body_language"'));
});

test("handleFeedbackLike's own category union is narrowed to exactly what this phase still uses (positive-feeling and whole-exercise categories) -- never the removed body-language/mantra categories -- and increments the per-identity/per-feeling preference at most once per component per practice (gated by feedbackLikedComponentKeys), setting pendingWholeExerciseLikePromotion only once the whole-exercise like reaches exactly 2 for its scope", () => {
  const fnIndex = screen.indexOf('async function handleFeedbackLike(');
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function continuePastFeedback", fnIndex));
  assert.ok(
    fnBody.includes(
      'category: "task_positive_feeling" | "task_exercise_session" | "feel_positive_feeling" | "feel_exercise_session" | "urge_capability_positive_feeling" | "urge_acceptance_positive_feeling",'
    )
  );
  assert.ok(!fnBody.includes('"task_body_language"'));
  assert.ok(!fnBody.includes('"feel_body_language"'));
  assert.ok(!fnBody.includes('"mantra"'));
  assert.ok(!fnBody.includes('"posfeel_body_language"'));
  assert.ok(!fnBody.includes('"posfeel_mantra"'));
  assert.ok(fnBody.includes("if (feedbackLikedComponentKeys.has(key)) return;"), "a repeated tap on the SAME component this practice must be a no-op -- never a double count");
  // Contextual Learning + ARC Urge task, Part A: the capability
  // track's own emotional-context like is the one remaining unscoped
  // category, using the plain incrementPreference/resolvePreference
  // directly.
  assert.ok(fnBody.includes('if (category === "urge_capability_positive_feeling") {'));
  assert.ok(fnBody.includes('updated = incrementPreference(taskComponentPrefs, category, componentId, nowIso);'));
  assert.ok(fnBody.includes('likeCount = resolvePreference(updated, category, componentId)?.likeCount ?? 0;'));
  // ARC Feel task: branches on the category's own scope before incrementing -- feel_* categories go through incrementFeelingPreference/feelingKey, task_* through the existing incrementTaskPreference/taskIdentityId, both writing into the same `updated` list either way.
  assert.ok(fnBody.includes('} else if (category === "feel_positive_feeling" || category === "feel_exercise_session" || category === "urge_acceptance_positive_feeling") {'));
  assert.ok(fnBody.includes("if (!feelingKey) return;"));
  assert.ok(fnBody.includes('updated = incrementScopedPreference(taskComponentPrefs, category, { kind: "feeling", id: feelingKey }, componentId, nowIso);'));
  assert.ok(fnBody.includes('likeCount = resolveScopedPreferenceLikeCount(updated, category, { kind: "feeling", id: feelingKey }, componentId);'));
  assert.ok(fnBody.includes("if (!taskIdentityId) return;"));
  assert.ok(fnBody.includes('updated = incrementScopedPreference(taskComponentPrefs, category, { kind: "task", id: taskIdentityId }, componentId, nowIso);'));
  assert.ok(fnBody.includes('likeCount = resolveScopedPreferenceLikeCount(updated, category, { kind: "task", id: taskIdentityId }, componentId);'));
  assert.ok(fnBody.includes('setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));'));
  assert.ok(fnBody.includes('(category === "task_exercise_session" || category === "feel_exercise_session") && likeCount === 2'));
  assert.ok(fnBody.includes("setPendingWholeExerciseLikePromotion(true);"));
});

test("finishFlow resets the feedback phase's own per-practice state fresh every time -- never carrying a stale liked-this-practice set or promotion flag from an earlier run", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function continuePastFeedback", fnIndex));
  assert.ok(fnBody.includes("setFeedbackLikedComponentKeys(new Set());"));
  assert.ok(fnBody.includes("setPendingWholeExerciseLikePromotion(false);"));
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
  // Need ARC: Adaptive Habit Preparation & Task Support task:
  // answerCompetingUrgeCheck's own includedSteps parameter is retired
  // along with the manual step-subset concept -- "לא" is now a plain
  // 2-arg call, landing on presence_rating (the flow's own real first
  // adaptive question) rather than a hardcoded "goal_feeling".
  assert.ok(fnBody.includes("answerCompetingUrgeCheck(current, false)"));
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

test("\"remove the urge-intensity question\" fix: the opening gate's 'yes' path lands directly on competing_urge_stop (no rating step) then walks the remaining 2 new steps in order before reaching presence_rating (the flow's own real first adaptive question); the 'no' path reaches presence_rating directly, in one transition", () => {
  const fresh = createActNowSession("task-1", "2026-12-05T08:00:00.000Z");
  assert.equal(fresh.currentStep, "competing_urge_check");

  let yesPath = answerCompetingUrgeCheck(fresh, true);
  assert.equal(yesPath.currentStep, "competing_urge_stop", "\"remove the urge-intensity question\" fix: 'yes' lands here directly now, no 0-10 rating step in between");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "competing_urge_awareness");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "competing_urge_outside_view");
  yesPath = advanceActNowSession(yesPath);
  assert.equal(yesPath.currentStep, "presence_rating");

  const noPath = answerCompetingUrgeCheck(fresh, false);
  assert.equal(noPath.currentStep, "presence_rating");
});

// --- ARC Urge Choice Algorithm task, Part A: screen-level wiring ---

test("the screen derives its own `mode` from session.mode once a session exists, falling back to the fixed `modeProp` prop only before one does -- every one of this file's own mode-driven render sites keeps reading the same `mode` identifier, now correctly reactive to a session-level hand-off", () => {
  assert.ok(screen.includes('mode: modeProp = "task",'), "the prop itself is renamed internally so `mode` can be a derived const instead");
  assert.ok(screen.includes("const mode = session?.mode ?? modeProp;"));
});

test("\"remove the urge-intensity question\" fix: renderCompetingUrgeIntensity/handleCompetingUrgeIntensitySubmit/competing_urge_intensity are completely gone from the screen, and the earlier mode-mutating hand-off this screen once called stays gone too", () => {
  assert.ok(!screen.includes("renderCompetingUrgeIntensity"));
  assert.ok(!screen.includes("handleCompetingUrgeIntensitySubmit"));
  assert.ok(!screen.includes("competing_urge_intensity"));
  assert.ok(!screen.includes("handoffSessionToArcUrgeCapability"), "the whole screen must no longer import or call this mode-mutating hand-off");
  assert.ok(screen.includes('import { createArcUrgeCapabilitySession } from "../arc/arcUrgeCapability.ts";'), "resolveUrgeTaskPhase was ONLY ever used by the now-deleted handler -- it must stay dropped from the import too");
});

// --- ARC Acceptance Redesign task: the self-acceptance track's own dual-attention/accepting-unpleasant pair ---

test("renderDualAttentionSensations/renderAcceptingUnpleasantSensations both exist, are wired to their own currentStep in the main render chain, and never touch ActNowCircleStepRenderer -- side_view_imagery/renderSideViewImagery are both fully gone", () => {
  assert.ok(screen.includes("function renderDualAttentionSensations()"));
  assert.ok(screen.includes("function renderAcceptingUnpleasantSensations()"));
  assert.ok(screen.includes('{session.currentStep === "dual_attention_sensations" && renderDualAttentionSensations()}'));
  assert.ok(screen.includes('{session.currentStep === "accepting_unpleasant_sensations" && renderAcceptingUnpleasantSensations()}'));
  assert.ok(!screen.includes("renderSideViewImagery"));
  assert.ok(!screen.includes("side_view_imagery"));

  const dualFnIndex = screen.indexOf("function renderDualAttentionSensations()");
  const dualFnBody = screen.slice(dualFnIndex, screen.indexOf("function renderAcceptingUnpleasantSensations()", dualFnIndex));
  assert.ok(dualFnBody.includes("<BodyMapMagnifier"));
  assert.ok(dualFnBody.includes("toggleSensationAttentionRegion"));
  assert.ok(dualFnBody.includes("resolveSelectedColorForRegion"));

  const acceptingFnIndex = screen.indexOf("function renderAcceptingUnpleasantSensations()");
  const acceptingFnBody = screen.slice(acceptingFnIndex, screen.indexOf("function renderCompetingUrgeCheck()", acceptingFnIndex));
  assert.ok(acceptingFnBody.includes("<ArcBodyMantraCircle"));
  assert.ok(acceptingFnBody.includes('stage="acceptance_part_two"'));
  assert.ok(acceptingFnBody.includes("mantra={copy.instruction}"));

  assert.ok(!circleStepRenderer.includes("dual_attention_sensations"), "the shared ActNowCircleStepRenderer must stay untouched by these two new steps themselves (it IS touched by encoding's own acceptance-mode content, tested separately)");
  assert.ok(!circleStepRenderer.includes("accepting_unpleasant_sensations"));
  assert.ok(!dwellStepRenderer.includes("dual_attention_sensations"));
});

test("the gate is reached from a genuinely fresh session (createActNowSession's own generic ACT_NOW_STEP_ORDER[0] read) with zero changes needed to the mount effect's 3 existing branches, and taskId threads through unchanged", () => {
  const session = createActNowSession("task-1", "2026-12-05T08:00:00.000Z");
  assert.equal(session.taskId, "task-1");
  const answered = answerCompetingUrgeCheck(session, true);
  assert.equal(answered.taskId, "task-1", "the task link must survive the opening gate untouched");
});

// --- Contextual Learning + ARC Urge task, Part A item 1: the negative-feeling -> positive-feeling auto-select tier now also runs for Need ARC (mode === "task"), not just ARC Feel ---

test("goal_feeling's own auto-select effect tries the feel_positive_feeling tier (keyed by the negative feeling) for BOTH modes before falling back to task_positive_feeling -- for task mode the key is derived directly from session.unpleasantFeelingName via resolveArcFeelKey, since there is no feelingKey state in that mode", () => {
  const fnIndex = screen.indexOf('if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {');
  const fnBody = screen.slice(fnIndex, screen.indexOf('if (enteringStep === "choose_body_language"', fnIndex));
  assert.ok(fnBody.includes('const negativeFeelingKey = mode === "feel" ? feelingKey : resolveArcFeelKey(session.unpleasantFeelingName);'));
  assert.ok(fnBody.includes('resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "feel_positive_feeling", { kind: "feeling", id: negativeFeelingKey }, (entry) => entry.key)'));
  assert.ok(fnBody.includes('negativeFeelingWinner ??'), "the negative-feeling tier must win outright over the task-scoped tier when it has a result, never the other way around");
  assert.ok(fnBody.includes('resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key)'), "the existing task-scoped tier must survive as the fallback, unchanged");
});

// --- Contextual Learning + ARC Urge task, Part C step 14: renderUrgeBodyMark() ---

test("renderUrgeBodyMark exists, is wired to session.currentStep === \"urge_body_mark\" in the main render chain between acceptance_choice and goal_feeling, and renders BodyMapMagnifier against session.urgeBodyMarks/toggleUrgeBodyMarkRegion rather than contractionRegions/openingRegions", () => {
  assert.ok(screen.includes("function renderUrgeBodyMark()"));
  assert.ok(screen.includes('{session.currentStep === "urge_body_mark" && renderUrgeBodyMark()}'));
  const acceptanceChoiceIndex = screen.indexOf('{session.currentStep === "acceptance_choice" && renderAcceptanceChoice()}');
  const urgeBodyMarkIndex = screen.indexOf('{session.currentStep === "urge_body_mark" && renderUrgeBodyMark()}');
  const goalFeelingIndex = screen.indexOf('{session.currentStep === "goal_feeling" && renderGoalFeeling()}');
  assert.ok(acceptanceChoiceIndex < urgeBodyMarkIndex && urgeBodyMarkIndex < goalFeelingIndex, "the mount point must sit between acceptance_choice and goal_feeling, matching the step graph's own urge_body_mark -> need_selection routing");

  const fnIndex = screen.indexOf("function renderUrgeBodyMark()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderGoalFeeling()", fnIndex));
  assert.ok(fnBody.includes("<BodyMapMagnifier"), "must reuse the shared BodyMapMagnifier, never a second body-map implementation");
  assert.ok(fnBody.includes("session!.urgeBodyMarks.some((mark) => mark.region === region && mark.side === side)"));
  assert.ok(fnBody.includes("toggleUrgeBodyMarkRegion(current, region, side)"));
  assert.ok(!fnBody.includes("contractionRegions") && !fnBody.includes("openingRegions"), "urgeBodyMarks is its own independent third body-marking array, never aliased onto the other two");
  assert.ok(fnBody.includes("advanceActNowSession(current)"), "marking is optional -- the continue button advances unconditionally, with or without any mark");
});

test("renderNeedSelection exists, is wired to session.currentStep === \"need_selection\" in the main render chain between urge_body_mark and goal_feeling, renders the NEED_CATALOG chips + persisted custom-need chips + a free-text add input that both selects and persists via addCustomNeed, and never gates its continue button", () => {
  assert.ok(screen.includes("function renderNeedSelection()"));
  assert.ok(screen.includes('{session.currentStep === "need_selection" && renderNeedSelection()}'));
  const urgeBodyMarkIndex = screen.indexOf('{session.currentStep === "urge_body_mark" && renderUrgeBodyMark()}');
  const needSelectionIndex = screen.indexOf('{session.currentStep === "need_selection" && renderNeedSelection()}');
  const goalFeelingIndex = screen.indexOf('{session.currentStep === "goal_feeling" && renderGoalFeeling()}');
  assert.ok(urgeBodyMarkIndex < needSelectionIndex && needSelectionIndex < goalFeelingIndex, "the mount point must sit between urge_body_mark and goal_feeling, matching the step graph's own need_selection routing");

  const fnIndex = screen.indexOf("function renderNeedSelection()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderNeedAnsweringActionChoice()", fnIndex));
  assert.ok(fnBody.includes("NEED_CATALOG.map((entry)"), "catalog chips come from arc/needCatalog.ts's own NEED_CATALOG, never a second need list");
  assert.ok(fnBody.includes("setIdentifiedNeed(current, entry.key, null)"), "picking a catalog chip must clear any previously-typed custom text");
  assert.ok(fnBody.includes("customNeeds.map((label)"), "the trainee's own previously-added custom need labels render as their own chip row, same convention as customUnpleasantFeelings");
  assert.ok(fnBody.includes("setIdentifiedNeed(current, null, label)"), "picking a history chip must clear any previously-chosen catalog key");
  assert.ok(fnBody.includes("addCustomNeed(label)") && fnBody.includes("setCustomNeeds(updatedList)"), "the add button must both select AND persist the new label for future sessions");
  assert.ok(!fnBody.includes("disabled={!session!") && !fnBody.includes("primaryButtonDisabled} onPress={() => updateSession((current) => advanceActNowSession"), "identification is optional (NEED_GENERAL_KEY's own fallback exists for exactly the no-selection case) -- continue is never gated, unlike goal_feeling's own mantra-gated button");
});

test("renderNeedAnsweringActionChoice exists, is wired to session.currentStep === \"need_answering_action_choice\" in the main render chain between need_selection and goal_feeling, offers history chips + a free-text draft and NO duration (ARC Urge replacement-action task: the timer is set at the end of the ARC Urge), confirms only via confirmNeedAnsweringActionChoice (never a timer/usage call), and lets the trainee skip without being forced to choose", () => {
  assert.ok(screen.includes("function renderNeedAnsweringActionChoice()"));
  assert.ok(screen.includes('{session.currentStep === "need_answering_action_choice" && renderNeedAnsweringActionChoice()}'));
  const needSelectionIndex = screen.indexOf('{session.currentStep === "need_selection" && renderNeedSelection()}');
  const needAnsweringIndex = screen.indexOf('{session.currentStep === "need_answering_action_choice" && renderNeedAnsweringActionChoice()}');
  const goalFeelingIndex = screen.indexOf('{session.currentStep === "goal_feeling" && renderGoalFeeling()}');
  assert.ok(needSelectionIndex < needAnsweringIndex && needAnsweringIndex < goalFeelingIndex, "the mount point must sit between need_selection and goal_feeling, matching the step graph's own need_answering_action_choice routing");

  const fnIndex = screen.indexOf("function renderNeedAnsweringActionChoice()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderGoalFeeling()", fnIndex));
  assert.ok(fnBody.includes("needAnsweringActions.map((action)"), "history chips come from this identified need's own saved actions, never a second list");
  assert.ok(fnBody.includes("selectExistingNeedAnsweringAction(action)"));
  assert.ok(!fnBody.includes("<TimerDurationStepper"), "TimerDurationStepper bundles its own 'התחל' (start) button -- this step is selection only, so it must never be reused here");
  assert.ok(!fnBody.includes("AdjustableTimerMinutes") && !fnBody.includes("TimerTotal"), "ARC Urge replacement-action task: no duration on this step -- it's set at the end of the ARC Urge");
  assert.ok(fnBody.includes("onPress={() => void confirmNeedAnsweringActionChoice()}"), "confirming routes through confirmNeedAnsweringActionChoice, never a direct advanceActNowSession call that would skip persistence");
  assert.ok(fnBody.includes("skipNeedAnsweringActionChoice(current)"), "the skip button must be reachable -- Part C step 4's own documented exception, never forcing a between-tasks pick");

  const confirmIndex = screen.indexOf("async function confirmNeedAnsweringActionChoice()");
  assert.ok(confirmIndex !== -1 && confirmIndex < fnIndex, "confirmNeedAnsweringActionChoice is a top-level handler, not nested inside the render function");
  // Sliced to this function's OWN closing brace (never all the way to
  // renderNeedAnsweringActionChoice() -- that wider span now also
  // contains finishFlow's own capability-track branch, a later stage,
  // which legitimately DOES call incrementNeedAnsweringActionUsage,
  // just once the action is actually performed, not at selection time).
  const confirmBody = screen.slice(confirmIndex, screen.indexOf("\n  }", confirmIndex));
  assert.ok(!confirmBody.includes("incrementNeedAnsweringActionUsage"), "selection must never bump usageCount -- that happens only once the action is actually performed, at a later stage's post-encoding tail");
  assert.ok(confirmBody.includes("upsertNeedAnsweringActionInList") && confirmBody.includes("saveNeedAnsweringActions"), "a brand-new action must still be persisted immediately, in context of the chosen need, per spec -- even though it isn't performed yet");
  assert.ok(confirmBody.includes("setNeedAnsweringActionChoice("), "confirming must only ever set the session's own selection fields, never start a timer");
});

// --- Contextual Learning + ARC Urge task, Part C: ActNowFlowScreen's own mode-prop/mount-effect scaffolding for the capability track ---

test("the mount effect's mode === \"arc_urge_capability\" branch is checked and returns BEFORE even the mode === \"feel\" branch, always a genuinely fresh, task-less session via createArcUrgeCapabilitySession(now, taskPhase ?? \"between_tasks\") -- same 'clear context, construct, set phase flow, return' discipline as the feel-mode branch, never resuming an existing short-action-timer run", () => {
  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  const capabilityBranchIndex = screen.indexOf('if (mode === "arc_urge_capability") {', mountEffectIndex);
  assert.ok(capabilityBranchIndex !== -1);
  const feelBranchIndex = screen.indexOf('if (mode === "feel") {', mountEffectIndex);
  assert.ok(capabilityBranchIndex < feelBranchIndex, "the capability-mode branch must be checked BEFORE the feel-mode branch, never after");
  const capabilityBranchBody = screen.slice(capabilityBranchIndex, feelBranchIndex);
  assert.ok(capabilityBranchBody.includes("void clearSupportiveExperienceContext();"));
  // Contextual Learning + ARC Urge task, Part C step 20 (end-to-end
  // regression fix): no longer constructs+sets the session inline --
  // firstActionText (needed for mid_task/before_task's own encoding
  // imagery) is derived the same way Need ARC's own mount effect
  // derives it, then applied via setFirstActionText before setSession.
  assert.ok(capabilityBranchBody.includes("const capabilityTask = taskId ? await getTask(taskId) : null;"));
  assert.ok(capabilityBranchBody.includes('const capabilityActionText = enjoyActionText ?? capabilityTask?.title ?? "";'));
  assert.ok(
    capabilityBranchBody.includes(
      'let capabilitySession = createArcUrgeCapabilitySession(new Date().toISOString(), taskPhase ?? "between_tasks", skipCompetingUrgeGate ?? false);'
    )
  );
  assert.ok(capabilityBranchBody.includes("if (capabilityActionText) capabilitySession = setFirstActionText(capabilitySession, capabilityActionText);"));
  assert.ok(capabilityBranchBody.includes("setSession(capabilitySession);"));
  assert.ok(capabilityBranchBody.includes('setPhase("flow");'));
  assert.ok(capabilityBranchBody.includes("return;"));
});

test("ActNowFlowScreen's own mode prop is widened to include both new ARC Urge tracks, and a new taskPhase prop (computed by the caller, never read for any other mode) threads through to createArcUrgeCapabilitySession", () => {
  const sigIndex = screen.indexOf("export default function ActNowFlowScreen({");
  const sigBody = screen.slice(sigIndex, screen.indexOf("}) {", sigIndex));
  assert.ok(sigBody.includes('mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";'));
  assert.ok(sigBody.includes("taskPhase = null,"));
  assert.ok(sigBody.includes("taskPhase?: ArcUrgeTaskPhase | null;"));
});

// --- Contextual Learning + ARC Urge task, Part C step 7: finishFlow's own capability-track post-encoding tail ---

test("ARC Urge replacement-action task: finishFlow's capability-track branch is checked AFTER the returnTo===arc_focus/arc_behaviour branches but BEFORE the task/feel tail -- in EVERY task phase, a real, non-skipped chosen action opens the end-of-ARC-Urge duration screen (need_answering_action_duration); otherwise straight to feedback", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
  const behaviourBranchIndex = screen.indexOf('if (returnTo === "arc_behaviour" && taskId) {', fnIndex);
  const capabilityBranchIndex = screen.indexOf('if (mode === "arc_urge_capability") {', fnIndex);
  assert.ok(behaviourBranchIndex !== -1 && behaviourBranchIndex < capabilityBranchIndex, "the capability branch must be checked after the existing returnTo branches, never before");
  const tailIndex = screen.indexOf('setPhase(mode === "feel" || mode === "arc_urge_acceptance" ? "supportive_action_choice" : "feedback");', fnIndex);
  assert.ok(capabilityBranchIndex < tailIndex, "the capability branch must be checked before the task/feel tail");

  const capabilityBranchBody = screen.slice(capabilityBranchIndex, screen.indexOf("// Likes Stage 4 (Persistent Task Identity task", capabilityBranchIndex));
  assert.ok(capabilityBranchBody.includes("if (await openNeedAnsweringActionDurationPhase(completed)) return;"));
  assert.ok(!capabilityBranchBody.includes("between_tasks"), "no longer limited to between_tasks -- every task phase");
  assert.ok(!capabilityBranchBody.includes("incrementNeedAnsweringActionUsage"), "usage is bumped only once the timer actually starts");
  assert.ok(capabilityBranchBody.includes('setPhase("feedback");'));
  assert.ok(!capabilityBranchBody.includes("setSkipManifestAfterFeedback"), "the capability branch must never set skipManifestAfterFeedback -- continuePastFeedback (the only reader) is never called for this mode");

  // An inline competing urge inside a Need ARC task session gets the same end-of-ARC-Urge timer before the task's own tail.
  const tailLineStart = screen.lastIndexOf("\n", tailIndex);
  const beforeTail = screen.slice(capabilityBranchIndex, tailLineStart);
  assert.ok(beforeTail.includes('if (mode === "task" && completed.hasCompetingUrge && (await openNeedAnsweringActionDurationPhase(completed))) return;'));

  const openIndex = screen.indexOf("async function openNeedAnsweringActionDurationPhase(");
  const openBody = screen.slice(openIndex, screen.indexOf("\n  }", openIndex));
  assert.ok(openBody.includes("if (!completed.needAnsweringActionId || completed.needAnsweringActionSkipped) return false;"));
  assert.ok(openBody.includes("setNeedAnsweringActionDurationSeconds(target?.durationSeconds ?? NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS);"), "pre-filled with the action's own last-used duration");
  assert.ok(openBody.includes('setPhase("need_answering_action_duration");'));
});

test("ARC Urge replacement-action task: the need_answering_action_duration screen sets minutes AND seconds, and only its 'התחל' starts the timer -- bumping usage, remembering the duration on the action, persisting the run, syncing the floating overlay", () => {
  const phaseIndex = screen.indexOf('if (phase === "need_answering_action_duration") {');
  assert.ok(phaseIndex !== -1);
  const phaseBody = screen.slice(phaseIndex, screen.indexOf('if (phase === "need_answering_action_timer"', phaseIndex));
  for (const fn of ["decrementTimerTotalMinutes", "incrementTimerTotalMinutes", "decrementTimerTotalSeconds", "incrementTimerTotalSeconds"]) {
    assert.ok(phaseBody.includes(fn), fn);
  }
  assert.ok(phaseBody.includes("דקות") && phaseBody.includes("שניות"));
  assert.ok(phaseBody.includes("onPress={() => void startNeedAnsweringActionTimer()}"));

  const startIndex = screen.indexOf("async function startNeedAnsweringActionTimer()");
  const startBody = screen.slice(startIndex, screen.indexOf("\n  }\n", startIndex));
  assert.ok(startBody.includes("{ ...incrementNeedAnsweringActionUsage(target, nowIso), durationSeconds }"));
  assert.ok(startBody.includes("await saveNeedAnsweringActions(upsertNeedAnsweringActionInList(allActions, used));"));
  assert.ok(startBody.includes("createNeedAnsweringActionTimerRun(session.needAnsweringActionId, durationSeconds, nowIso"));
  assert.ok(startBody.includes("await saveNeedAnsweringActionTimerRun(run);"));
  assert.ok(startBody.includes('setPhase("need_answering_action_timer");'));
  assert.ok(startBody.includes("void syncFloatingTertiaryTimer({"));
});

test("ARC Urge replacement-action task: the need-answering timer screen shows M:SS and ticks live while running", () => {
  assert.ok(screen.includes("{`נותרו ${formatNeedAnsweringActionRemaining(status.remainingSeconds)}`}"));
  assert.ok(screen.includes('if (phase !== "need_answering_action_timer" || !needAnsweringActionTimerRun || needAnsweringActionTimerRun.completedAt !== null) return;'));
});

test("finishArcUrgeCapabilityFlow (the feedback screen's own continue handler for mode arc_urge_capability) clears the floating timer, resets per-practice state, and navigates back -- no ARC Manifest, no SavedArcExercise, mirroring finishArcFeelFlow's own exit shape but without that function's own exercise-saving logic; for returnTo === arc_addiction it exits via exitToArcAddiction instead of a plain router.back()", () => {
  const fnIndex = screen.indexOf("function finishArcUrgeCapabilityFlow()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('if (returnTo === "arc_addiction") {\n      void exitToArcAddiction(false);\n      return;\n    }'));
  assert.ok(fnBody.includes("void syncFloatingTertiaryTimer(null);"));
  assert.ok(fnBody.includes("resetPerPracticeState();"));
  assert.ok(fnBody.includes("router.back();"));
  assert.ok(!fnBody.includes("SavedArcExercise"), "this track's own reusable-template mechanism is ARC Addiction's existing episode log, never this screen's own SavedArcExercise store");
});

// --- Part E: the ARC Addiction hand-off exit ---

test("exitToArcAddiction writes the single-slot AddictionUrgeHandoff (kind derived from mode, skipped as passed in, reaction only for arc_urge_acceptance), then clears the tertiary timer, resets per-practice state, and REPLACES (never pushes back onto) the route with /arc-addiction/session", () => {
  const fnIndex = screen.indexOf("async function exitToArcAddiction(skipped: boolean)");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('kind: mode === "arc_urge_capability" ? "capability" : "acceptance",'));
  assert.ok(fnBody.includes("skipped,"));
  assert.ok(fnBody.includes('reaction: mode === "arc_urge_acceptance" ? session?.unpleasantFeelingName ?? null : null,'));
  assert.ok(fnBody.includes("await saveArcAddictionUrgeHandoff({"));
  assert.ok(fnBody.includes("void syncFloatingTertiaryTimer(null);"));
  assert.ok(fnBody.includes("resetPerPracticeState();"));
  assert.ok(fnBody.includes('router.replace("/arc-addiction/session");'));
});

test("finishArcUrgeAcceptanceFlow likewise exits via exitToArcAddiction for returnTo === arc_addiction, same shape as finishArcUrgeCapabilityFlow's own branch", () => {
  const fnIndex = screen.indexOf("function finishArcUrgeAcceptanceFlow()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('if (returnTo === "arc_addiction") {\n      void exitToArcAddiction(false);\n      return;\n    }'));
  assert.ok(fnBody.includes("resetPerPracticeState();"));
  assert.ok(fnBody.includes("router.back();"));
});

test("the 'exit anytime' link is rendered for both urge tracks whenever returnTo === arc_addiction (never for any other mode/returnTo combination), dispatching exitToArcAddiction(true) -- a skipped exit, distinct from the normal exitToArcAddiction(false) completion path", () => {
  assert.ok(
    screen.includes(
      '{(mode === "arc_urge_capability" || mode === "arc_urge_acceptance") && returnTo === "arc_addiction" && (\n          <Pressable style={styles.linkButton} onPress={() => void exitToArcAddiction(true)}>'
    )
  );
});

test("the need_answering_action_timer phase is pause-free (mirrors small_action_timer's own layout, never supportive_action_timer's pause/resume one), and is reached only with a non-null needAnsweringActionTimerRun", () => {
  assert.ok(screen.includes('if (phase === "need_answering_action_timer" && needAnsweringActionTimerRun) {'));
  const phaseIndex = screen.indexOf('if (phase === "need_answering_action_timer" && needAnsweringActionTimerRun) {');
  const phaseBody = screen.slice(phaseIndex, screen.indexOf("// Likes Stage 4: the short", phaseIndex));
  assert.ok(phaseBody.includes("getNeedAnsweringActionTimerStatus(needAnsweringActionTimerRun, now)"));
  assert.ok(!phaseBody.includes("פעולה תומכת"), "must render this track's own title, never ARC Feel's supportive-action one");
  assert.ok(phaseBody.includes("onPress={() => void finishNeedAnsweringActionTimerEarly()}"));
  assert.ok(!phaseBody.includes("השהה"), "pause-free, unlike supportive_action_timer -- no pause/resume button at all");
  assert.ok(phaseBody.includes("onPress={() => void continueFromNeedAnsweringActionTimerToFeedback()}"));
});

test("finishNeedAnsweringActionTimerEarly/continueFromNeedAnsweringActionTimerToFeedback mirror finishSmallActionTimerEarly/continueFromSupportiveActionTimerToFeedback's own exact shape -- idempotent-safe early finish, then reload prefs + reset feedback-dedup state before reaching the feedback phase", () => {
  const earlyFnIndex = screen.indexOf("async function finishNeedAnsweringActionTimerEarly()");
  const earlyFnBody = screen.slice(earlyFnIndex, screen.indexOf("\n  }", earlyFnIndex));
  assert.ok(earlyFnBody.includes("if (!needAnsweringActionTimerRun) return;"));
  assert.ok(earlyFnBody.includes("finishNeedAnsweringActionTimerRunEarly(needAnsweringActionTimerRun, new Date().toISOString())"));
  assert.ok(earlyFnBody.includes("await clearNeedAnsweringActionTimerRun();"));
  assert.ok(earlyFnBody.includes("void syncFloatingTertiaryTimer(null);"));

  const continueFnIndex = screen.indexOf("async function continueFromNeedAnsweringActionTimerToFeedback()");
  const continueFnBody = screen.slice(continueFnIndex, screen.indexOf("\n  }", continueFnIndex));
  assert.ok(continueFnBody.includes("void syncFloatingTertiaryTimer(null);"));
  assert.ok(continueFnBody.includes("setFeedbackLikedComponentKeys(new Set());"));
  assert.ok(continueFnBody.includes("setPendingWholeExerciseLikePromotion(false);"));
  assert.ok(continueFnBody.includes("setTaskComponentPrefs(await loadArcEnjoyPreferences());"));
  assert.ok(continueFnBody.includes('setPhase("feedback");'));
});

test("handleNeedAnsweringActionLike increments arc/needAnsweringAction.ts's own likeCount directly (never the generic ArcEnjoyPreference system), gated by the same feedbackLikedComponentKeys dedup guard every other like row uses, mirroring handleSupportiveActionLike's own exact shape", () => {
  const fnIndex = screen.indexOf("async function handleNeedAnsweringActionLike()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!needAnsweringActionTimerRun || !needAnsweringActionTimerRun.needAnsweringActionId) return;"));
  assert.ok(fnBody.includes("const key = `need_answering_action:${needAnsweringActionTimerRun.needAnsweringActionId}`;"));
  assert.ok(fnBody.includes("if (feedbackLikedComponentKeys.has(key)) return;"));
  assert.ok(fnBody.includes("const liked = incrementNeedAnsweringActionLike(target, new Date().toISOString());"));
  assert.ok(fnBody.includes("await saveNeedAnsweringActions(upsertNeedAnsweringActionInList(allActions, liked));"));
  assert.ok(fnBody.includes("setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));"));
  assert.ok(!fnBody.includes("incrementPreference("), "must never route through the generic unscoped preference system either");
});

// --- Stuck-flow fix + "ready for action" skip-feeling-encoding fix ---

test("every encoding sub-screen passes its own stepId to ArcBodyMantraCircle, so a tap on one sub-screen (even the neutered mantra_selection circle) can never use up the next sub-screen's one-advance guard and freeze the flow", () => {
  assert.ok(circleStepRenderer.includes('stepId="encoding_mantra_selection"'));
  assert.ok(circleStepRenderer.includes("stepId={`encoding_${encodingPhase}`}"));
  // ARC Act Restructure task: ability_encoding is now 2-phase, same as
  // regular encoding -- its own stepId must be phase-qualified too
  // (never the old static "ability_encoding"), so a tap on its
  // "spreading" circle can never use up "imagery"'s own one-advance
  // guard and freeze the flow, same stuck-flow-fix precedent as
  // regular encoding's own stepId above.
  assert.ok(circleStepRenderer.includes("stepId={`ability_encoding_${encodingPhase}`}"));
  assert.ok(!circleStepRenderer.includes('stepId="ability_encoding"'), "the old static, non-phase-qualified stepId must be fully gone");
});

test("with no positive feeling to reinforce (ARC Act / ARC Urge going straight to action), the screen passes an effective encoding phase of 'imagery' -- no mantra question, no empty spreading screen -- and handleEncodingAdvance reads that same effective phase; ARC Acceptance Redesign task: mode arc_urge_acceptance instead gets an effective phase of 'spreading' while still on the raw 'mantra_selection' state, since its own mantra is fixed and never chosen; ARC Act Restructure task: ability_encoding gets a THIRD override, always starting fresh at 'spreading' regardless of whatever raw state the prior 'encoding' step left behind", () => {
  assert.ok(
    screen.includes('session && session.currentStep === "encoding" && shouldSkipFeelingEncoding(session)\n      ? "imagery"')
  );
  assert.ok(
    screen.includes(
      'session && session.currentStep === "encoding" && session.mode === "arc_urge_acceptance" && encodingPhase === "mantra_selection"\n      ? "spreading"'
    )
  );
  assert.ok(
    screen.includes('session && session.currentStep === "ability_encoding" && encodingPhase !== "imagery"\n      ? "spreading"'),
    "ability_encoding never has its own mantra_selection sub-phase either -- it always starts fresh at spreading, only its own explicit tap (handleAbilityEncodingAdvance) ever moves it to imagery"
  );
  assert.ok(screen.includes("encodingPhase={effectiveEncodingPhase}"));
  const handlerIndex = screen.indexOf("function handleEncodingAdvance()");
  assert.ok(screen.slice(handlerIndex, handlerIndex + 200).includes('if (effectiveEncodingPhase === "spreading") {'));
});

test("EntryUpgrade task: the mount effect's resumePausedSession branch (mode task only) loads and resumes the exact paused session for this taskId via arc/pausedActNowSession.ts's own storage, clearing it once consumed, and is checked BEFORE the existingRun/fresh-session logic", () => {
  assert.ok(screen.includes("if (resumePausedSession && taskId) {"));
  const resumeIndex = screen.indexOf("if (resumePausedSession && taskId) {");
  const resumeBody = screen.slice(resumeIndex, resumeIndex + 400);
  assert.ok(resumeBody.includes("const paused = await loadPausedActNowSession(taskId);"));
  assert.ok(resumeBody.includes("await clearPausedActNowSession(taskId);"));
  assert.ok(resumeBody.includes("setSession(paused);"));
  assert.ok(resumeBody.includes('setPhase("flow");'));
  // the resume branch must come before the ordinary fresh-session creation line this file already checks above.
  const freshIndex = screen.indexOf('let fresh = createActNowSession(taskId, new Date().toISOString(), "task", skipCompetingUrgeGate ?? false);');
  assert.ok(resumeIndex < freshIndex, "resumePausedSession must be checked before the fresh session is ever constructed");
});

test("EntryUpgrade task: ActNowFlowScreen's own skipCompetingUrgeGate/resumePausedSession props both default to null and are accepted alongside every existing prop", () => {
  assert.ok(screen.includes("skipCompetingUrgeGate = null,"));
  assert.ok(screen.includes("resumePausedSession = null,"));
  assert.ok(screen.includes("skipCompetingUrgeGate?: boolean | null;"));
  assert.ok(screen.includes("resumePausedSession?: boolean | null;"));
});

test("EntryUpgrade task: app/act-now.tsx reads the new resume/skipCompetingUrgeGate route params (both optional strings) and threads them onto ActNowFlowScreen as booleans", () => {
  assert.ok(route.includes("resume?: string;"));
  assert.ok(route.includes("skipCompetingUrgeGate?: string;"));
  assert.ok(route.includes('resumePausedSession={resume === "true"}'));
  assert.ok(route.includes('skipCompetingUrgeGate={skipCompetingUrgeGate === "true"}'));
});

test("EntryUpgrade task: renderCompetingUrgeStep's onAdvance now calls handleCompetingUrgeStepAdvance (not the generic inline advance) for all 3 competing-urge steps, including competing_urge_outside_view -- the one step the new crossover choice intercepts", () => {
  const fnIndex = screen.indexOf("function renderCompetingUrgeStep()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 800);
  assert.ok(fnBody.includes("onAdvance={handleCompetingUrgeStepAdvance}"));
  assert.ok(!fnBody.includes("onAdvance={() => updateSession((current) => advanceActNowSession(current))}"), "the old inline generic advance must be fully replaced here");
});

test("EntryUpgrade task: handleCompetingUrgeStepAdvance shows the new crossover-choice phase ONLY for competing_urge_outside_view in mode task -- every other step/mode keeps advancing generically exactly as before this task", () => {
  const fnIndex = screen.indexOf("function handleCompetingUrgeStepAdvance()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 500);
  assert.ok(fnBody.includes('if (session.currentStep === "competing_urge_outside_view" && mode === "task") {'));
  assert.ok(fnBody.includes('setPhase("competing_urge_crossover_choice");'));
  assert.ok(fnBody.includes("updateSession((current) => advanceActNowSession(current));"), "every other step/mode must still fall through to the generic advance");
});

test("EntryUpgrade task: continuePastCompetingUrgeCrossover ('המשך') is the plain generic advance back to phase 'flow' -- proceeding exactly as if the red button were never shown", () => {
  const fnIndex = screen.indexOf("function continuePastCompetingUrgeCrossover()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes("updateSession((current) => advanceActNowSession(current));"));
  assert.ok(fnBody.includes('setPhase("flow");'));
});

test("EntryUpgrade task: pauseForCompetingUrgeCrossover (the red 'הדחף עדיין חזק' button) persists this exact session via savePausedActNowSession before revealing the picker in place -- never navigates away itself (AddictionProfilePicker owns the actual startAddictionSession + navigation)", () => {
  const fnIndex = screen.indexOf("async function pauseForCompetingUrgeCrossover()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes("await savePausedActNowSession(taskId, session);"));
  assert.ok(fnBody.includes("setCrossoverPickerVisible(true);"));
  assert.ok(!fnBody.includes("router."), "this handler must never navigate directly -- AddictionProfilePicker owns that once revealed");
});

test("EntryUpgrade task: the competing_urge_crossover_choice phase renders either the המשך/red-button pair or AddictionProfilePicker (skipCompetingUrgeGate) in its place, keyed by the local crossoverPickerVisible toggle, never both at once", () => {
  assert.ok(screen.includes('if (phase === "competing_urge_crossover_choice") {'));
  const phaseIndex = screen.indexOf('if (phase === "competing_urge_crossover_choice") {');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 900);
  assert.ok(phaseBody.includes("crossoverPickerVisible ? ("));
  assert.ok(phaseBody.includes("<AddictionProfilePicker returnToTaskId={taskId} skipCompetingUrgeGate />"));
  assert.ok(phaseBody.includes("onPress={continuePastCompetingUrgeCrossover}"));
  assert.ok(phaseBody.includes("onPress={() => void pauseForCompetingUrgeCrossover()}"));
  assert.ok(phaseBody.includes("הדחף עדיין חזק"));
  assert.ok(screen.includes('import AddictionProfilePicker from "./components/AddictionProfilePicker.tsx";'));
});

test("EntryUpgrade task: the red crossover button has its own solid-red dangerButton style, distinct from the blue outlined secondaryButton", () => {
  assert.ok(screen.includes('dangerButton: { backgroundColor: "#D32F2F"'));
  assert.ok(screen.includes("dangerButtonText:"));
});
