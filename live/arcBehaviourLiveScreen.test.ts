import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcBehaviourLiveScreen.test.ts
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task, Stage 4:
 * source-text regression guard for live/ArcBehaviourLiveScreen.tsx --
 * the interactive exercise built on Task.actionTriggerText/
 * actionReactionText, same convention as every other RN-component test
 * in this repo (no React Native component test renderer exists here).
 *
 * The former 3rd "תרגיל מותאם אישית" (custom exercise) choice, its
 * manual step-picker builder, and the standalone (task-less) entry
 * point are all retired -- the adaptive algorithm has no "pre-choose
 * which optional steps" concept any more, and the one surviving
 * task-less entry point is the Home screen's own "feeling" button,
 * which already goes straight to /act-now. This screen is now always
 * task-linked (`taskId: string`, never null).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcBehaviourLiveScreen.tsx");
const route = readSource("app/tasks/[id]/arc-behaviour.tsx");
const standaloneRoute = readSource("app/arc-behaviour.tsx");
const layout = readSource("app/_layout.tsx");

test("ARC Behaviour was removed: the per-task route stays registered only to redirect old deep links to the task itself", () => {
  assert.ok(layout.includes('name="tasks/[id]/arc-behaviour"'));
  assert.ok(!route.includes("ArcBehaviourLiveScreen"));
  assert.ok(route.includes('router.replace({ pathname: "/tasks/[id]", params: { id } })'));
});

test("the standalone route (/arc-behaviour) is registered and redirects straight to /act-now -- the task-less entry point is retired, the Home screen's own 'feeling' button already reaches the same destination", () => {
  assert.ok(layout.includes('name="arc-behaviour"'));
  assert.ok(standaloneRoute.includes('router.replace("/act-now")'));
  assert.ok(!standaloneRoute.includes("ArcBehaviourLiveScreen"), "the standalone route must never render the task-linked screen directly");
});

test("ArcBehaviourLiveScreen's own prop type accepts exactly { taskId: string } -- never a nullable taskId or a standaloneBehaviourId, since this screen is always task-linked now", () => {
  assert.ok(screen.includes("export default function ArcBehaviourLiveScreen({ taskId }: { taskId: string })"));
  assert.ok(!screen.includes("isStandalone"), "the standalone branch is fully retired, not merely unreachable");
  assert.ok(!screen.includes("standaloneBehaviourId"));
});

test("the former manual exercise builder and its component picker are fully retired: no exercise_list/builder_setup/steps phase, no chooseCustomExercise/openBuilderForNew/openBuilderForEdit/submitBuilderSetup/finishBuilderAndStartImagery/practiceExercise functions", () => {
  for (const removed of [
    '"exercise_list"',
    '"builder_setup"',
    '"steps"',
    "chooseCustomExercise",
    "openBuilderForNew",
    "openBuilderForEdit",
    "submitBuilderSetup",
    "finishBuilderAndStartImagery",
    "practiceExercise",
    "builderSelectedStepIds",
    "builderMantraText",
    "editingExerciseId",
    "ArcBehaviourComponentPicker",
  ]) {
    assert.ok(!screen.includes(removed), `${removed} must be fully removed`);
  }
});

test("the choice phase shows the trigger prominently, then the shared Need ARC / מעולה 😊 choice component -- exactly 2 buttons, no 3rd option", () => {
  const phaseIndex = screen.indexOf('if (phase === "choice")');
  // Window widened (500 -> 650): MethodUnify Stage 22's own "✏️ ערוך
  // הגדרות" manual-edit entry link was inserted right after the title,
  // before NeedArcOrGreatPathChoice, pushing it out of the old window.
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 650);
  assert.ok(phaseBody.includes("{session.triggerText}"));
  assert.ok(phaseBody.includes("<NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={() => void chooseGreatPath()} />"));
});

test("'Need ARC' routes to /act-now with returnTo 'arc_behaviour' and this exact taskId", () => {
  const fnIndex = screen.indexOf("function chooseNeedArc()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/act-now"'));
  assert.ok(fnBody.includes('taskId, returnTo: "arc_behaviour"'));
});

test("'מעולה' routes to /great-path-choice with origin 'arc_behaviour' and this exact taskId, and -- Need ARC: Adaptive Habit Preparation & Task Support task -- clears any scheduled pre-task Need ARC practice for this task's own IDENTITY first (TaskIdentity Stage 3: TaskArcBehaviourSettings, never the deprecated Task field)", () => {
  const fnIndex = screen.indexOf("async function chooseGreatPath()");
  const fnBody = screen.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("needArcPreTaskMinutesBefore: null"));
  assert.ok(fnBody.includes("await upsertTaskArcBehaviourSettingsEntry(updatedSettings)"));
  assert.ok(fnBody.includes("await recomputeNeedArcPreTaskAlert(new Date())"));
  assert.ok(fnBody.includes("await clearNeedArcPreTaskAlert()"));
  assert.ok(fnBody.includes('pathname: "/great-path-choice"'));
  assert.ok(fnBody.includes('origin: "arc_behaviour", taskId'));
});

test("a task identity missing actionTriggerText/actionReactionText renders a real inline 'define_trigger' form, never crashing", () => {
  assert.ok(screen.includes('setPhase("define_trigger")'));
  assert.ok(screen.includes("!loadedSettings.actionTriggerText || !loadedSettings.actionReactionText"));
  // TaskIdentity Stage 3: the form's own submit writes to this task
  // IDENTITY's own TaskArcBehaviourSettings record -- never the
  // deprecated Task.actionTriggerText/actionReactionText/
  // actionReminderEnabled fields directly.
  const submitFnIndex = screen.indexOf("async function handleDefineTriggerSubmit()");
  const submitFnBody = screen.slice(submitFnIndex, submitFnIndex + 600);
  assert.ok(submitFnBody.includes("actionTriggerText: trimmedTrigger"));
  assert.ok(submitFnBody.includes("actionReactionText: trimmedReaction"));
  assert.ok(submitFnBody.includes("actionReminderEnabled: reminderDraftEnabled"));
  assert.ok(submitFnBody.includes("await upsertTaskArcBehaviourSettingsEntry(updatedSettings)"));
});

test("mounting resolves this task's own identity settings via resolveOrMigrateTaskArcBehaviourSettings -- a lazy, non-destructive migration off the deprecated legacy Task fields for a task that has never had a real settings record yet", () => {
  assert.match(screen, /import\s*\{[\s\S]*?resolveOrMigrateTaskArcBehaviourSettings[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
  assert.ok(screen.includes("const loadedSettings = await resolveOrMigrateTaskArcBehaviourSettings(loadedTask);"));
});

test("once a matching SupportiveExperienceContext exists (origin.kind 'arc_behaviour' + matching taskId), the screen renders the imagery step instead of the choice buttons", () => {
  const fnIndex = screen.indexOf("async function proceedWithTriggerSet(currentSettings: TaskArcBehaviourSettings)");
  const fnBody = screen.slice(fnIndex, fnIndex + 1400);
  assert.ok(fnBody.includes('context.origin.kind === "arc_behaviour" && context.origin.taskId === taskId'));
  assert.ok(fnBody.includes('setPhase("imagery")'));
});

test("the imagery step always shows the trigger, the reaction text, the resolved imagery prompt, and every one of the context's supportive lines, around the timer controls", () => {
  const imageryIndex = screen.indexOf('// phase === "imagery"');
  const imageryBody = screen.slice(imageryIndex);
  assert.ok(imageryBody.includes("{session.triggerText}"));
  assert.ok(imageryBody.includes("{session.reactionText}"));
  assert.ok(imageryBody.includes("resolveArcBehaviourImageryPrompt(session.triggerText, session.reactionText)"));
  assert.ok(imageryBody.includes("supportiveContext.secondPersonFeelingStatement"));
  assert.ok(imageryBody.includes("supportiveContext.bodyLanguageInstructionLines.map("));
});

test("the imagery step's duration picker/pause/resume/finish controls follow the same pattern as arc/actNowDwellTimer.ts's own dwelling-step UI -- never gating completion", () => {
  assert.ok(screen.includes("IMAGERY_TIMER_DURATION_OPTIONS_MINUTES"));
  assert.ok(screen.includes("pauseImageryTimer"));
  assert.ok(screen.includes("resumeImageryTimer"));
  assert.ok(screen.includes("finishImageryStep"));
});

test("finishing the imagery step clears the ARC Behaviour session, the shared supportive context, and the timer run together -- never leaking stale data into a later, unrelated exercise", () => {
  const fnIndex = screen.indexOf("async function finishImageryStep()");
  const fnEnd = screen.indexOf("\n  /** `schedule_prompt`'s own", fnIndex);
  const fnBody = screen.slice(fnIndex, fnEnd);
  assert.ok(fnBody.includes("await clearArcBehaviourImageryTimerRun()"));
  assert.ok(fnBody.includes("await clearArcBehaviourSession()"));
  assert.ok(fnBody.includes("await clearSupportiveExperienceContext()"));
});

test("Need ARC: Adaptive Habit Preparation & Task Support task: finishing the imagery step offers the 'minutes before the task' schedule prompt ONLY when the just-finished choice was 'Need ARC' (a reusable arc_behaviour-sourced SavedArcExercise now exists for this task) -- 'מעולה' never produces one, so it skips straight back to the task", () => {
  const fnIndex = screen.indexOf("async function finishImageryStep()");
  const fnBody = screen.slice(fnIndex, fnIndex + 950);
  assert.ok(fnBody.includes('savedArcExercisesForTask(allExercises, task?.taskIdentityId ?? taskId).some((exercise) => exercise.source === "arc_behaviour")'));
  assert.ok(fnBody.includes('setPhase("schedule_prompt")'));
  assert.ok(fnBody.includes("navigateAwayFromArcBehaviour()"));
});

test("the schedule_prompt phase asks every time 'Need ARC' is completed (not just the first time) how many minutes before the task to practice -- pre-filled from the task IDENTITY's own current needArcPreTaskMinutesBefore (TaskArcBehaviourSettings) when already set, offering an edit affordance rather than re-asking blind, and 'שמור והמשך' persists it via upsertTaskArcBehaviourSettingsEntry then recomputes the alert", () => {
  const phaseIndex = screen.indexOf('if (phase === "schedule_prompt")');
  // EntryUpgrade task: widened (1600 -> 1750) for the new
  // needArcPreTaskAlertDisabled-based alreadyScheduled computation and
  // its own doc comment, plus the DEFAULT_SCHEDULE_MINUTES display
  // fallback.
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 1750);
  assert.ok(phaseBody.includes("needArcPreTaskMinutesBefore"));
  assert.ok(phaseBody.includes("void saveScheduleAndFinish()"));
  assert.ok(phaseBody.includes("navigateAwayFromArcBehaviour"));

  const saveFnIndex = screen.indexOf("async function saveScheduleAndFinish()");
  const saveFnBody = screen.slice(saveFnIndex, saveFnIndex + 650);
  assert.ok(saveFnBody.includes("needArcPreTaskMinutesBefore: scheduleMinutes"));
  // EntryUpgrade task: explicitly re-activates the alert (clears
  // needArcPreTaskAlertDisabled) -- re-choosing "Need ARC" must undo
  // any earlier "מעולה"-driven disable, never leave it silently off.
  assert.ok(saveFnBody.includes("needArcPreTaskAlertDisabled: false"));
  assert.ok(saveFnBody.includes("await upsertTaskArcBehaviourSettingsEntry(updatedSettings)"));
  assert.ok(saveFnBody.includes("await recomputeNeedArcPreTaskAlert(new Date())"));
  assert.ok(saveFnBody.includes("navigateAwayFromArcBehaviour()"));
});

test("EntryUpgrade task: chooseGreatPath sets needArcPreTaskAlertDisabled (never relies on needArcPreTaskMinutesBefore alone, since a null lead time no longer means 'unscheduled' now that every task has a global default) -- the one explicit opt-out this app offers", () => {
  const fnIndex = screen.indexOf("async function chooseGreatPath()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("!settings.needArcPreTaskAlertDisabled"));
  assert.ok(fnBody.includes("needArcPreTaskAlertDisabled: true"));
  assert.ok(fnBody.includes("await recomputeNeedArcPreTaskAlert(new Date())"));
  assert.ok(fnBody.includes("await clearNeedArcPreTaskAlert()"));
});

test("both paths (Need ARC hand-off and the great-path picker) converge onto the SAME imagery render -- no separate rendering branch per path", () => {
  const imageryOccurrences = screen.split('if (phase === "imagery")').length - 1 + (screen.match(/\/\/ phase === "imagery"/g)?.length ?? 0);
  assert.ok(imageryOccurrences <= 1, "there must be exactly one imagery-step render path, reached via the shared `phase` state regardless of which choice led here");
});

// --- ARC Enjoy task, section 1/7: the generic "I liked this exercise" toggle ---

test("the imagery phase has an always-visible, inline like toggle (category exercise_session, fixed id arc_behaviour) -- this flow has NO stable finish screen, so the toggle sits on the only real screen state rather than a lingering summary screen", () => {
  assert.ok(screen.includes('import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";'));
  const imageryIndex = screen.indexOf('// phase === "imagery"');
  const imageryBody = screen.slice(imageryIndex);
  assert.ok(imageryBody.includes("toggleArcBehaviourExerciseLike()"));
  assert.ok(imageryBody.includes('isLiked(exerciseLikePrefs, "exercise_session", "arc_behaviour")'));
});

test("toggleArcBehaviourExerciseLike never navigates and never calls finishImageryStep() -- it only ever calls toggleLike/saveArcEnjoyPreferences", () => {
  const fnIndex = screen.indexOf("async function toggleArcBehaviourExerciseLike()");
  const fnBody = screen.slice(fnIndex, fnIndex + 350);
  assert.ok(fnBody.includes('toggleLike(exerciseLikePrefs, "exercise_session", "arc_behaviour", nextLiked, new Date().toISOString())'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated)"));
  assert.ok(!fnBody.includes("router."));
  assert.ok(!fnBody.includes("finishImageryStep"));
});

// --- MethodUnify task, Stage 22: the manual field-by-field editor ---

test("the manual-edit entry link is reachable from BOTH choice and imagery (whichever the trainee happens to land on once a supportive context already exists), never only from the one-shot define_trigger phase", () => {
  assert.equal((screen.match(/onPress=\{\(\) => void enterManualEdit\(\)\}/g) ?? []).length, 2, "exactly 2 entry links -- choice and imagery");
});

test("enterManualEdit loads this task identity's existing 'arc_behaviour'-sourced SavedArcExercise (never a different source's record) and pre-fills every draft from it plus the current TaskArcBehaviourSettings", () => {
  const fnIndex = screen.indexOf("async function enterManualEdit()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('savedArcExercisesForTask(allExercises, identityId).find((exercise) => exercise.source === "arc_behaviour") ?? null'));
  assert.ok(fnBody.includes("setEditTriggerText(settings?.actionTriggerText ?? \"\");"));
  assert.ok(fnBody.includes("setEditRequiredMomentumLevel(settings?.requiredMomentumLevel ?? null);"));
  assert.ok(fnBody.includes('setPhase("manual_edit");'));
});

test("handleManualEditSave writes the ability profile + trigger/reaction/reminder onto TaskArcBehaviourSettings, and the feeling/body-language fields onto the task's own SavedArcExercise -- never a session, never a timer", () => {
  const fnIndex = screen.indexOf("async function handleManualEditSave()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("await upsertTaskArcBehaviourSettingsEntry(updatedSettings);"));
  assert.ok(fnBody.includes('const resolvedMantra = resolveFeelingMantra("supportive", editSelectedFeeling, editCustomFeelingText.trim() || null);'));
  assert.ok(fnBody.includes("await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updatedExercise));"));
  assert.ok(!fnBody.includes("createArcBehaviourSession"));
  assert.ok(!fnBody.includes("ImageryTimerRun"));
  assert.ok(fnBody.includes("navigateAwayFromArcBehaviour();"));
});

test("handleManualEditSave never invents a needKey/supportive-action field on either data model -- 'needs'/'supportive actions' are deliberately out of scope (session-time-only concepts with no per-task-identity home)", () => {
  const fnIndex = screen.indexOf("async function handleManualEditSave()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes("needKey"));
  assert.ok(!fnBody.includes("NeedAnsweringAction"));
});

test("the manual_edit phase renders a feeling picker (SUPPORTIVE_FEELINGS + custom text), both body-language slots via the shared ActNowBodyLanguagePicker (never a second, hand-rolled picker), and the ability profile via the shared ArcAddictionRatingRow (0-10, same as ability_rating elsewhere)", () => {
  const phaseIndex = screen.indexOf('if (phase === "manual_edit")');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 6000);
  assert.ok(phaseBody.includes("SUPPORTIVE_FEELINGS.map((feeling) =>"));
  assert.equal((phaseBody.match(/<ActNowBodyLanguagePicker/g) ?? []).length, 2, "exactly 2 body-language pickers -- regulation and positive");
  assert.ok(phaseBody.includes('<ArcAddictionRatingRow value={editRequiredMomentumLevel} onChange={setEditRequiredMomentumLevel} label="מסוגלות נדרשת" />'));
  assert.ok(phaseBody.includes("ABILITY_MANTRA_OPTIONS.map((option) =>"));
});
