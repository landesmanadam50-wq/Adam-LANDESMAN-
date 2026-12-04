import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcBehaviourLiveScreen.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: source-
 * text regression guard for live/ArcBehaviourLiveScreen.tsx -- the new
 * interactive exercise built on Task.actionTriggerText/
 * actionReactionText, same convention as every other RN-component test
 * in this repo (no React Native component test renderer exists here).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcBehaviourLiveScreen.tsx");
const route = readSource("app/tasks/[id]/arc-behaviour.tsx");
const standaloneRoute = readSource("app/arc-behaviour.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered and forwards taskId straight through", () => {
  assert.ok(layout.includes('name="tasks/[id]/arc-behaviour"'));
  assert.ok(route.includes("ArcBehaviourLiveScreen"));
  assert.ok(route.includes("taskId={id}"));
});

// --- ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8: standalone ---

test("the standalone route (/arc-behaviour) is registered and passes taskId={null}, never a real taskId", () => {
  assert.ok(layout.includes('name="arc-behaviour"'));
  assert.ok(standaloneRoute.includes("ArcBehaviourLiveScreen"));
  assert.ok(standaloneRoute.includes("taskId={null}"));
  assert.ok(standaloneRoute.includes("standaloneBehaviourId={behaviourId"));
});

test("ArcBehaviourLiveScreen's own prop type accepts taskId: string | null, deriving isStandalone from it rather than a separate boolean prop", () => {
  assert.ok(screen.includes("taskId: string | null; standaloneBehaviourId?: string | null"));
  assert.ok(screen.includes("const isStandalone = taskId === null;"));
});

test("standalone mode's own mount-effect branch never calls getTask, loads only savedArcExercisesStandalone, and goes straight to exercise_list (existing exercises) or the builder (none yet) -- never define_trigger or choice, which only apply when a real Task exists", () => {
  const effectIndex = screen.indexOf("if (isStandalone) {", screen.indexOf("useEffect(() => {\n    let cancelled = false;"));
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(effectIndex, effectIndex + 900);
  assert.ok(effectBody.includes("savedArcExercisesStandalone(all)"));
  assert.ok(effectBody.includes('setPhase("exercise_list")'));
  assert.ok(effectBody.includes("openBuilderForNew()"));
  assert.ok(!effectBody.includes("getTask(taskId)"), "standalone mode must never read a Task record");
});

test("the 3 task-linked-only navigation/selection functions (chooseGreatPath, chooseNeedArc, chooseCustomExercise) each guard on isStandalone first, since none of them makes sense without a real task", () => {
  for (const fnName of ["function chooseGreatPath()", "function chooseNeedArc()"]) {
    const fnIndex = screen.indexOf(fnName);
    const fnBody = screen.slice(fnIndex, fnIndex + 150);
    assert.ok(fnBody.includes("if (isStandalone) return;"), `${fnName} must guard on isStandalone`);
  }
  const chooseCustomIndex = screen.indexOf("async function chooseCustomExercise()");
  const chooseCustomBody = screen.slice(chooseCustomIndex, chooseCustomIndex + 150);
  assert.ok(chooseCustomBody.includes("if (isStandalone) return;"));
});

test("submitBuilderSetup creates a brand-new ArcBehaviourSession from standaloneTriggerDraftText/standaloneReactionDraftText when standalone (never requiring an already-set `session`, unlike task-linked mode), and silently refuses to proceed when either draft is blank", () => {
  const fnIndex = screen.indexOf("function submitBuilderSetup()");
  const fnBody = screen.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("if (isStandalone) {"));
  assert.ok(fnBody.includes("standaloneTriggerDraftText.trim()"));
  assert.ok(fnBody.includes("standaloneReactionDraftText.trim()"));
  assert.ok(fnBody.includes("if (!trimmedTrigger || !trimmedReaction) return;"));
  assert.ok(fnBody.includes("createArcBehaviourSession(sessionTaskId, trimmedTrigger, trimmedReaction, nowIso)"));
  assert.ok(fnBody.includes("if (!session) return;"), "task-linked mode must still refuse without an existing session");
});

test("finishBuilderAndStartImagery persists a genuinely null taskId (never the STANDALONE_ARC_TASK_ID sentinel) onto the SavedArcExercise when standalone -- the sentinel is only for ArcBehaviourSession/ArcBehaviourImageryTimerRun's own non-nullable taskId field", () => {
  const fnIndex = screen.indexOf("async function finishBuilderAndStartImagery()");
  const fnBody = screen.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("taskId: isStandalone ? null : taskId,"));
});

test("finishImageryStep returns to the standalone hub (/arc-behaviour) instead of /tasks/[id] when standalone", () => {
  const fnIndex = screen.indexOf("async function finishImageryStep()");
  const fnBody = screen.slice(fnIndex, fnIndex + 1100);
  assert.ok(fnBody.includes('if (isStandalone) {\n      router.replace("/arc-behaviour");\n      return;\n    }'));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });'));
});

// --- ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 9: per-exercise like toggle ---

test("exercise_list renders a per-exercise like toggle wired to setSavedArcExerciseLiked (arc/savedArcExercise.ts) -- independent of the generic 'exercise_session'/'arc_behaviour' like toggle on the imagery phase", () => {
  const listIndex = screen.indexOf('if (phase === "exercise_list")');
  const listBody = screen.slice(listIndex, listIndex + 1200);
  assert.ok(listBody.includes("toggleExerciseLiked(exercise)"));
  assert.ok(listBody.includes('{exercise.liked ? "♥" : "♡"}'));
  const toggleFnIndex = screen.indexOf("async function toggleExerciseLiked(exercise: SavedArcExercise)");
  const toggleFnBody = screen.slice(toggleFnIndex, toggleFnIndex + 400);
  assert.ok(toggleFnBody.includes("setSavedArcExerciseLiked(exercise, !exercise.liked, new Date().toISOString())"));
  assert.ok(!toggleFnBody.includes("arcEnjoyPreferences"), "must never route through the generic category-based like mechanism");
});

test("a task missing actionTriggerText/actionReactionText renders a real inline 'define_trigger' form (ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: replaces the old dead-end 'missing_fields' message), never crashing", () => {
  assert.ok(screen.includes('setPhase("define_trigger")'));
  assert.ok(screen.includes("!loadedTask.actionTriggerText || !loadedTask.actionReactionText"));
  // The form's own submit writes back to the SAME 3 Task fields the
  // Task Editor itself already writes -- never a new field, never a
  // second mechanism.
  const submitFnIndex = screen.indexOf("async function handleDefineTriggerSubmit()");
  const submitFnBody = screen.slice(submitFnIndex, submitFnIndex + 600);
  assert.ok(submitFnBody.includes("actionTriggerText: trimmedTrigger"));
  assert.ok(submitFnBody.includes("actionReactionText: trimmedReaction"));
  assert.ok(submitFnBody.includes("actionReminderEnabled: reminderDraftEnabled"));
  assert.ok(submitFnBody.includes("await upsertTask(updatedTask)"));
});

test("the choice phase shows the trigger prominently, then the shared Need ARC / מעולה 😊 choice component", () => {
  const phaseIndex = screen.indexOf('if (phase === "choice")');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 500);
  assert.ok(phaseBody.includes("{session.triggerText}"));
  assert.ok(phaseBody.includes("<NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />"));
});

test("'מעולה' routes to /great-path-choice with origin 'arc_behaviour' and this exact taskId", () => {
  const fnIndex = screen.indexOf("function chooseGreatPath()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/great-path-choice"'));
  assert.ok(fnBody.includes('origin: "arc_behaviour", taskId'));
});

test("'Need ARC' routes to /act-now with returnTo 'arc_behaviour' and this exact taskId", () => {
  const fnIndex = screen.indexOf("function chooseNeedArc()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/act-now"'));
  assert.ok(fnBody.includes('taskId, returnTo: "arc_behaviour"'));
});

test("once a matching SupportiveExperienceContext exists (origin.kind 'arc_behaviour' + matching taskId), the screen renders the imagery step instead of the choice buttons", () => {
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
  // this check now lives inside the shared proceedWithTriggerSet()
  // function (factored out of the mount effect's own inline IIFE so
  // the new "define_trigger" form's submit handler can reuse it too),
  // rather than directly inside the mount effect's own useEffect body.
  const fnIndex = screen.indexOf("async function proceedWithTriggerSet(currentTask: Task)");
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

test("finishing the imagery step clears the ARC Behaviour session, the shared supportive context, and the timer run together, then returns to the task -- never leaking stale data into a later, unrelated exercise", () => {
  const fnIndex = screen.indexOf("async function finishImageryStep()");
  // Window widened (700 -> 1200): ARC Behaviour / Need ARC Shared
  // Exercise Templates task, Stage 7's own practicedExerciseId ->
  // incrementSavedArcExerciseUsage block was inserted before these
  // existing, still-unconditional cleanup calls.
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes("await clearArcBehaviourImageryTimerRun()"));
  assert.ok(fnBody.includes("await clearArcBehaviourSession()"));
  assert.ok(fnBody.includes("await clearSupportiveExperienceContext()"));
  assert.ok(fnBody.includes('pathname: "/tasks/[id]"'));
});

test("both paths (Need ARC hand-off and the great-path picker) converge onto the SAME imagery render -- no separate rendering branch per path", () => {
  const imageryOccurrences = screen.split('if (phase === "imagery")').length - 1 + (screen.match(/\/\/ phase === "imagery"/g)?.length ?? 0);
  assert.ok(imageryOccurrences <= 1, "there must be exactly one imagery-step render path, reached via the shared `phase` state regardless of which choice led here");
});

// --- ARC Enjoy task, section 1/7: the generic "I liked this exercise" toggle ---

test("the imagery phase has an always-visible, inline like toggle (category exercise_session, fixed id arc_behaviour) -- this flow has NO stable finish screen, so the toggle sits on the only real screen state rather than a lingering summary screen", () => {
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
  // widened from an exact-string import match once sortByPreferenceBoost
  // (the new "steps" phase's own choose_body_language sort) was added
  // to this same import statement.
  assert.ok(screen.includes("import { isLiked, sortByPreferenceBoost, toggleLike } from \"../arc/arcEnjoyPreferences.ts\";"));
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
