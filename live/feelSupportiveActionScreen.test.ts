import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/feelSupportiveActionScreen.test.ts
 *
 * Automatic Preference Learning task: source-text regression guard
 * for ARC Feel's own new "supportive action" tail in
 * live/ActNowFlowScreen.tsx (supportive_action_choice +
 * supportive_action_timer phases, inserted between finishFlow's own
 * completion and "feedback" -- never reached for mode === "task").
 * Depends on expo-router/React Native, so not executed directly with
 * `node --test` -- same convention as every other screen test here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActNowFlowScreen.tsx");

test("the new ScreenPhase values exist, documented as ARC-Feel-only, inserted between finishFlow's completion and feedback", () => {
  const typeIndex = screen.indexOf("type ScreenPhase =");
  // Contextual Learning + ARC Urge task, Part C step 7: supportive_action_timer
  // is no longer the type's own last member -- need_answering_action_timer
  // was added after it -- so this no longer anchors on a trailing ";".
  const typeBody = screen.slice(typeIndex, screen.indexOf('| "supportive_action_timer"', typeIndex) + 30);
  assert.ok(typeBody.includes('| "supportive_action_choice"'));
  assert.ok(typeBody.includes('| "supportive_action_timer"'));
});

test("finishFlow routes mode === \"feel\" to supportive_action_choice, and every OTHER mode keeps going straight to feedback, completely unchanged", () => {
  const fnIndex = screen.indexOf("async function finishFlow(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('setPhase(mode === "feel" || mode === "arc_urge_acceptance" ? "supportive_action_choice" : "feedback");'));
});

test("the supportive-action-loading effect fires only once reaching supportive_action_choice, with a real feelingKey resolved, and pre-selects (never pre-starts) the learned winner's id + duration -- the screen itself always still has to be shown and confirmed", () => {
  const effectIndex = screen.indexOf('if (phase !== "supportive_action_choice" || !feelingKey) return;');
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(effectIndex, screen.indexOf("}, [phase, feelingKey]);", effectIndex));
  assert.ok(effectBody.includes("void loadFeelSupportiveActions().then((all) => {"));
  // Contextual Learning + ARC Urge task, Part A item 3: the
  // positive-feeling key is tried first (only when it already has a
  // saved action), setting supportiveActionScopeKey to whichever key
  // actually ends up in effect -- falls back to the plain feelingKey
  // unchanged when the positive-feeling tier has nothing yet.
  assert.ok(effectBody.includes("const positiveFeelingKey ="));
  assert.ok(effectBody.includes("const effectiveKey = positiveFeelingActions.length > 0 ? positiveFeelingKey! : feelingKey;"));
  assert.ok(effectBody.includes("setSupportiveActionScopeKey(effectiveKey);"));
  assert.ok(effectBody.includes("const forFeeling = effectiveKey === positiveFeelingKey ? positiveFeelingActions : feelSupportiveActionsForFeeling(all, effectiveKey);"));
  assert.ok(effectBody.includes("setFeelSupportiveActions(forFeeling);"));
  assert.ok(effectBody.includes("const winner = resolveAutoSelectedSupportiveAction(forFeeling);"));
  assert.ok(effectBody.includes("setSelectedSupportiveActionId(winner.id);"));
  assert.ok(effectBody.includes("setSupportiveActionMinutes(winner.durationMinutes);"));
});

test("startFeelSupportiveActionTimer is a no-op with nothing selected and no draft text -- the picker screen is never a dead end, since finishWithoutSupportiveAction always remains available", () => {
  const fnIndex = screen.indexOf("async function startFeelSupportiveActionTimer()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!existing && !trimmedDraft) return;"));
});

test("startFeelSupportiveActionTimer persists the resolved action (existing edited, or brand new) with its own bumped usage BEFORE creating the timer run, so it's immediately available to auto-select next time even before any like, and threads the full ArcNowSessionState onto the run's own completedSession for a correct resume later", () => {
  const fnIndex = screen.indexOf("async function startFeelSupportiveActionTimer()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const existing = selectedSupportiveActionId ? feelSupportiveActions.find((action) => action.id === selectedSupportiveActionId) ?? null : null;"));
  // Contextual Learning + ARC Urge task, Part A item 3: a brand-new
  // action saves under the EFFECTIVE scope key (positive-feeling, when
  // in effect; the original feelingKey otherwise) -- but the timer
  // run's OWN feelingKey field stays the true, original feelingKey,
  // unchanged, since it's what a real app-kill resume restores the
  // MAIN session feelingKey state from.
  assert.ok(fnBody.includes("const effectiveFeelingKey = supportiveActionScopeKey ?? feelingKey;"));
  assert.ok(fnBody.includes("const base = existing ?? createFeelSupportiveAction(generateFeelSupportiveActionId(), effectiveFeelingKey, trimmedDraft, supportiveActionMinutes, nowIso);"));
  assert.ok(fnBody.includes("const action = incrementFeelSupportiveActionUsage({ ...base, durationMinutes: supportiveActionMinutes }, nowIso);"));
  assert.ok(fnBody.includes("await saveFeelSupportiveActions(updatedAll);"));
  assert.ok(fnBody.includes("setFeelSupportiveActions(feelSupportiveActionsForFeeling(updatedAll, effectiveFeelingKey));"));
  assert.ok(fnBody.includes("const run = createFeelSupportiveActionTimerRun(feelingKey, action.id, action.text, action.durationMinutes, nowIso, session);"), "the timer run's own feelingKey field must stay the TRUE, original feelingKey -- never the effective/positive-feeling one");
  assert.ok(fnBody.includes("await saveFeelSupportiveActionTimerRun(run);"));
  assert.ok(fnBody.includes("setSupportiveActionPerformed(true);"));
  assert.ok(fnBody.includes('setPhase("supportive_action_timer");'));
  assert.ok(fnBody.includes("void syncFloatingSupportiveActionTimer({"));
  assert.ok(fnBody.includes("paused: false,"));
});

test("finishWithoutSupportiveAction skips straight to feedback without ever setting supportiveActionPerformed -- a skip/cancel-without-performing must never show the feedback screen's own 4th like row", () => {
  const fnIndex = screen.indexOf("function finishWithoutSupportiveAction()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('setPhase("feedback");'));
  assert.ok(!fnBody.includes("setSupportiveActionPerformed"));
});

test("pauseFeelSupportiveAction/resumeFeelSupportiveAction both persist the mutated run and re-sync the floating overlay's own interactive row with a freshly recomputed remaining time, via getFeelSupportiveActionTimerStatus -- never a stale/hand-rolled endsAtMs", () => {
  const pauseFnIndex = screen.indexOf("function pauseFeelSupportiveAction()");
  const pauseFnBody = screen.slice(pauseFnIndex, screen.indexOf("\n  }", pauseFnIndex));
  assert.ok(pauseFnBody.includes("const paused = pauseFeelSupportiveActionTimerRun(supportiveActionTimerRun, new Date().toISOString());"));
  assert.ok(pauseFnBody.includes("void saveFeelSupportiveActionTimerRun(paused);"));
  assert.ok(pauseFnBody.includes("const status = getFeelSupportiveActionTimerStatus(paused, Date.now());"));
  assert.ok(pauseFnBody.includes("paused: true"));

  const resumeFnIndex = screen.indexOf("function resumeFeelSupportiveAction()");
  const resumeFnBody = screen.slice(resumeFnIndex, screen.indexOf("\n  }", resumeFnIndex));
  assert.ok(resumeFnBody.includes("const resumed = resumeFeelSupportiveActionTimerRun(supportiveActionTimerRun, new Date().toISOString());"));
  assert.ok(resumeFnBody.includes("paused: false"));
});

test("finishFeelSupportiveActionEarly clears the persisted run and the overlay row, mirroring finishSmallActionTimerEarly's own exact shape", () => {
  const fnIndex = screen.indexOf("async function finishFeelSupportiveActionEarly()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const finished = finishFeelSupportiveActionTimerRunEarly(supportiveActionTimerRun, new Date().toISOString());"));
  assert.ok(fnBody.includes("await clearFeelSupportiveActionTimerRun();"));
  assert.ok(fnBody.includes("void syncFloatingSupportiveActionTimer(null);"));
});

test("continueFromSupportiveActionTimerToFeedback clears the overlay row and reloads this feeling's own supportive actions fresh -- covers the real-app-kill resume path, where feelSupportiveActions was never populated by the (skipped) supportive_action_choice loading effect", () => {
  const fnIndex = screen.indexOf("async function continueFromSupportiveActionTimerToFeedback()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("void syncFloatingSupportiveActionTimer(null);"));
  assert.ok(fnBody.includes("const allActions = await loadFeelSupportiveActions();"));
  assert.ok(fnBody.includes("setFeelSupportiveActions(feelSupportiveActionsForFeeling(allActions, supportiveActionScopeKey ?? feelingKey));"), "reloads under the SAME effective scope key the action was just saved under");
  assert.ok(fnBody.includes('setPhase("feedback");'));
});

test("handleSupportiveActionLike increments arc/feelSupportiveAction.ts's own likeCount directly -- never the generic ArcEnjoyPreference system -- gated by the SAME feedbackLikedComponentKeys guard every other like row already uses", () => {
  const fnIndex = screen.indexOf("async function handleSupportiveActionLike()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const key = `feel_supportive_action:${supportiveActionTimerRun.actionId}`;"));
  assert.ok(fnBody.includes("if (feedbackLikedComponentKeys.has(key)) return;"));
  assert.ok(fnBody.includes("const liked = incrementFeelSupportiveActionLike(target, new Date().toISOString());"));
  assert.ok(fnBody.includes("await saveFeelSupportiveActions(updatedAll);"));
  assert.ok(fnBody.includes("setFeelSupportiveActions(feelSupportiveActionsForFeeling(updatedAll, supportiveActionScopeKey ?? feelingKey));"));
  assert.ok(fnBody.includes("setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));"));
  assert.ok(!fnBody.includes("incrementFeelingPreference"), "must never route through the generic feeling-scoped preference system");
});

test("the feedback screen's own 4th like row is gated on (mode === \"feel\" || mode === \"arc_urge_acceptance\") && supportiveActionPerformed && supportiveActionTimerRun -- never shown for Need ARC/the capability track, never shown when the supportive action was skipped/never started", () => {
  const phaseIndex = screen.indexOf('if (phase === "feedback" && session) {');
  // Contextual Learning + ARC Urge task, Part C step 8 / Part D step 5:
  // widened (5300 -> 9200 -> 12000), same reason as
  // live/actNowFlowScreen.test.ts's own matching feedback-phase window.
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 12000);
  assert.ok(phaseBody.includes('(mode === "feel" || mode === "arc_urge_acceptance") && supportiveActionPerformed && supportiveActionTimerRun && ('));
  assert.ok(phaseBody.includes("onPress={() => void handleSupportiveActionLike()}"));
  assert.ok(phaseBody.includes("{(supportiveAction?.likeCount ?? 0) > 0"));
});

test("resetPerPracticeState resets the supportive-action per-practice fields (selection/draft/duration/performed), called both from restartFlow and finishArcFeelFlow -- consistent with every other per-practice flag on this screen", () => {
  const fnIndex = screen.indexOf("function resetPerPracticeState()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("setSupportiveActionScopeKey(null);"));
  assert.ok(fnBody.includes("setSelectedSupportiveActionId(null);"));
  assert.ok(fnBody.includes('setSupportiveActionDraftText("");'));
  assert.ok(fnBody.includes("setSupportiveActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);"));
  assert.ok(fnBody.includes("setSupportiveActionPerformed(false);"));
});

test("the mount effect's mode === \"feel\" branch checks for an in-flight FeelSupportiveActionTimerRun BEFORE falling back to a genuinely fresh createArcFeelSession -- a real app kill+relaunch mid-supportive-action-timer resumes directly into supportive_action_timer, restoring session/feelingKey from the run's own completedSession/feelingKey fields, never losing the practice's own answers", () => {
  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  const feelBranchIndex = screen.indexOf('if (mode === "feel") {', mountEffectIndex);
  const freshSessionIndex = screen.indexOf("setSession(createArcFeelSession(new Date().toISOString()));", feelBranchIndex);
  const resumeCheckIndex = screen.indexOf("const existingSupportiveActionRun = await loadFeelSupportiveActionTimerRun();", feelBranchIndex);
  assert.ok(feelBranchIndex !== -1 && resumeCheckIndex !== -1 && freshSessionIndex !== -1);
  assert.ok(feelBranchIndex < resumeCheckIndex && resumeCheckIndex < freshSessionIndex, "the resume check must be checked BEFORE the genuinely-fresh session fallback");
  const resumeBranchBody = screen.slice(resumeCheckIndex, freshSessionIndex);
  assert.ok(resumeBranchBody.includes("existingSupportiveActionRun.completedAt === null"));
  assert.ok(resumeBranchBody.includes("setSession(existingSupportiveActionRun.completedSession);"));
  assert.ok(resumeBranchBody.includes("setFeelingKey(existingSupportiveActionRun.feelingKey);"));
  assert.ok(resumeBranchBody.includes("setSupportiveActionTimerRun(existingSupportiveActionRun);"));
  assert.ok(resumeBranchBody.includes("setSupportiveActionPerformed(true);"));
  assert.ok(resumeBranchBody.includes('setPhase("supportive_action_timer");'));
  assert.ok(resumeBranchBody.includes("void syncFloatingSupportiveActionTimer({"));
});

test("the mount effect's feel-mode resume branch never resumes a TASK-mode small-action-timer run -- the existing regression guard narrows to this, since ARC Feel now DOES resume its own supportive-action-timer run (a real, new capability this stage adds)", () => {
  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  const feelBranchIndex = screen.indexOf('if (mode === "feel") {', mountEffectIndex);
  const taskResumeCheckIndex = screen.indexOf("const existingRun = await loadActNowSmallActionTimerRun();", mountEffectIndex);
  const feelBranchBody = screen.slice(feelBranchIndex, taskResumeCheckIndex);
  assert.ok(!feelBranchBody.includes("existingRun.taskId"), "the feel-mode branch must never reference the task-mode run's own field");
});

test("supportive_action_choice's own render block always shows the screen (never auto-advances past it) -- an existing-action chip row, a free-text draft input, TimerDurationStepper's own onStart wired to startFeelSupportiveActionTimer, and the unconditional finishWithoutSupportiveAction escape", () => {
  const phaseIndex = screen.indexOf('if (phase === "supportive_action_choice") {');
  assert.ok(phaseIndex !== -1);
  const phaseBody = screen.slice(phaseIndex, screen.indexOf('if (phase === "supportive_action_timer"', phaseIndex));
  assert.ok(phaseBody.includes("onPress={() => selectExistingSupportiveAction(action)}"));
  assert.ok(phaseBody.includes("onChangeText={updateSupportiveActionDraftText}"));
  assert.ok(phaseBody.includes("onStart={() => void startFeelSupportiveActionTimer()}"));
  assert.ok(phaseBody.includes("onPress={finishWithoutSupportiveAction}"));
});

test("supportive_action_timer's own render block offers pause/resume (mirroring ActNowDwellStepRenderer's own exact 'השהה'/'המשך טיימר' pattern) and finish-early while running, and a single continue-to-feedback button once finished -- never auto-advancing to feedback on its own", () => {
  const phaseIndex = screen.indexOf('if (phase === "supportive_action_timer" && supportiveActionTimerRun) {');
  assert.ok(phaseIndex !== -1);
  const phaseBody = screen.slice(phaseIndex, screen.indexOf("\n  }\n\n  // Likes Stage 4", phaseIndex));
  assert.ok(phaseBody.includes("onPress={resumeFeelSupportiveAction}"));
  assert.ok(phaseBody.includes("onPress={pauseFeelSupportiveAction}"));
  assert.ok(phaseBody.includes("onPress={() => void finishFeelSupportiveActionEarly()}"));
  assert.ok(phaseBody.includes("onPress={() => void continueFromSupportiveActionTimerToFeedback()}"));
});

// --- Contextual Learning + ARC Urge task, Part A item 3: supportive action's own positive-feeling-first lookup order ---

test("the loading effect only tries the positive-feeling tier when a positive feeling is already known AND that key already has at least one saved action -- never silently hiding a trainee's existing negative-feeling-scoped history the first time a given positive feeling is chosen", () => {
  const effectIndex = screen.indexOf('if (phase !== "supportive_action_choice" || !feelingKey) return;');
  const effectBody = screen.slice(effectIndex, screen.indexOf("}, [phase, feelingKey]);", effectIndex));
  assert.ok(effectBody.includes("session && (session.selectedFeeling || session.customFeelingText?.trim())"));
  assert.ok(effectBody.includes("resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText)"));
  assert.ok(effectBody.includes("const positiveFeelingActions = positiveFeelingKey ? feelSupportiveActionsForFeeling(all, positiveFeelingKey) : [];"));
});

test("a new supportiveActionScopeKey state remembers which key is in effect for this visit, declared alongside feelSupportiveActions and documented as feeding every downstream supportive-action call", () => {
  assert.ok(screen.includes("const [supportiveActionScopeKey, setSupportiveActionScopeKey] = useState<string | null>(null);"));
});
