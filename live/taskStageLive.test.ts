import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/taskStageLive.test.ts
 *
 * Unified Task Stages task: source-text regression guard for
 * live/ActiveTaskScreen.tsx's own stage-aware timer/✓-completion
 * wiring -- not callable from a plain `node --test` run (React Native
 * component, same convention as every other screen test). The pure
 * stage/progress model is exercised directly in arc/taskStage.test.ts
 * and arc/taskStageProgress.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActiveTaskScreen.tsx");

// --- performStart: first stage's own duration, fresh progress ---

test("performStart starts the FIRST configured stage's own duration (never the whole task's total at once) and creates a fresh TaskStageProgress for it -- a legacy (no stages) task falls back to task.expectedDurationMinutes exactly as before", () => {
  const fnIndex = screen.indexOf("async function performStart()");
  // Window widened (9900 -> 10700 -> 11000 -> 11600 -> 12600): ARC Enjoy
  // task's own enjoyOverride computation, inserted right before the
  // staged/firstStage lines, pushed every later line further from the
  // anchor. staged/firstStage/freshStageProgress now read from
  // effectiveStagesForStart (enjoyOverride ?? task.actionStages) rather
  // than task.actionStages directly -- a task with no chosen enjoyable
  // action (enjoyOverride null) resolves to task.actionStages exactly
  // as before this feature existed. ARCPlay Stage 7: effectiveStagesForStart
  // now reads from activeOverride (arcPlayOverride ?? enjoyOverride),
  // mutually exclusive by construction -- a task with neither chosen
  // still resolves to task.actionStages exactly as before. ARCPlay
  // Stage 8: widened again (12600 -> 13200) for the new
  // arcPlayLevelDecisionDone/feedback-state reset block.
  const fnBody = screen.slice(fnIndex, fnIndex + 13200);
  assert.ok(fnBody.includes("const effectiveStagesForStart = activeOverride ?? task.actionStages;"));
  assert.ok(fnBody.includes("const staged = hasConfiguredActionStages(effectiveStagesForStart);"));
  assert.ok(fnBody.includes("const firstStage = staged ? resolveFirstActionStage(effectiveStagesForStart!) : null;"));
  // Smart To-Do List task, section 6, and ARCHI -- To-Do Bank +
  // Duration/Split Selection task, section 3/4: the duration
  // calculation also checks pendingSplitSegment/isTodoSplit now, but
  // still falls back to task.expectedDurationMinutes ?? 25 for every
  // ordinary (non-split, non-staged) task exactly as before. firstStage
  // still takes priority over both.
  assert.ok(
    fnBody.includes(
      "const durationMinutes = firstStage\n      ? firstStage.durationMinutes\n      : pendingSplitSegment\n      ? pendingSplitSegment.durationMinutes\n      : isTodoSplit\n      ? splitMinutes\n      : task.expectedDurationMinutes ?? 25;"
    )
  );
  // ARCPlay Stage 7: overrideStages now carries activeOverride
  // (arcPlayOverride ?? enjoyOverride), and a new overrideSource field
  // tags which one (or neither) was actually used.
  assert.ok(
    fnBody.includes(
      "const freshStageProgress = firstStage\n      ? { ...createTaskStageProgress(task.id, firstStage.id), overrideStages: activeOverride, overrideSource: activeOverrideSource }\n      : null;"
    )
  );
  assert.ok(fnBody.includes("await saveTaskStageProgress(freshStageProgress);"));
});

// --- ARC Enjoy task, section 3/4: the enjoyable-action chooser + the transient 2-stage override ---

// ARCPlay Stage 7: the enjoy-chooser gate itself moved out of
// handleStart() and into proceedPastArcPlayChoice() -- handleStart()
// now checks the NEW ARC Play chooser gate first (a separate, already-
// tested branch), falling through to proceedPastArcPlayChoice() either
// immediately (no game) or after the ARC Play chooser's own "המשימה
// המלאה" choice. The enjoy-chooser gate's own logic is unchanged.
test("the enjoy-chooser gate in proceedPastArcPlayChoice() only ever appears for a task with NO editor-configured Task.actionStages AND at least one saved TaskEnjoyableAction -- otherwise performStart() runs immediately, exactly as before this feature existed", () => {
  const fnIndex = screen.indexOf("async function proceedPastArcPlayChoice()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!hasConfiguredActionStages(task.actionStages)) {"));
  assert.ok(fnBody.includes("const saved = await listEnjoyableActionsForTask(task.taskIdentityId);"));
  assert.ok(fnBody.includes("if (saved.length > 0) {"));
  assert.ok(fnBody.includes("setShowEnjoyChooserGate(true);"));
  // The fallthrough "await performStart();" at the very end of
  // proceedPastArcPlayChoice() is reached unconditionally whenever the
  // gate above did NOT return -- i.e. a task with its own configured
  // stages, or with zero saved enjoyable actions, starts exactly as it
  // always has.
  assert.ok(fnBody.trimEnd().endsWith("await performStart();"));
});

test("handleStart() offers the ARC Play chooser gate first (only for a task with no configured stages AND an existing game), falling through to proceedPastArcPlayChoice() either immediately or via the chooser's own 'המשימה המלאה' choice -- never both gates shown at once", () => {
  const fnIndex = screen.indexOf("async function handleStart()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (arcPlayGame && !hasConfiguredActionStages(task.actionStages)) {"));
  assert.ok(fnBody.includes("setShowArcPlayChooserGate(true);"));
  assert.ok(fnBody.trimEnd().endsWith("await proceedPastArcPlayChoice();"));
});

test("performStart() computes enjoyOverride as a 2-entry stage breakdown (kind \"small\" for the chosen enjoyable action, kind \"main\" for the rest of the task) ONLY when chosenEnjoyableAction is set AND the task has no editor-configured stages of its own -- never both an enjoy override AND the task's own actionStages honored at once", () => {
  const fnIndex = screen.indexOf("async function performStart()");
  const fnBody = screen.slice(fnIndex, fnIndex + 12600);
  const overrideIndex = fnBody.indexOf("const enjoyOverride: TaskActionStage[] | null =");
  assert.ok(overrideIndex !== -1);
  const overrideBody = fnBody.slice(overrideIndex, overrideIndex + 900);
  assert.ok(overrideBody.includes("chosenEnjoyableAction && !hasConfiguredActionStages(task.actionStages)"));
  assert.ok(overrideBody.includes('createTaskActionStage("enjoy_action", "small", chosenEnjoyableAction.text, chosenEnjoyableAction.durationMinutes)'));
  assert.ok(overrideBody.includes('"rest_of_task",\n              "main",'));
  assert.ok(overrideBody.includes("Math.max(1, (task.expectedDurationMinutes ?? 25) - chosenEnjoyableAction.durationMinutes)"));
  // Reset immediately after being read, so it can never leak into a
  // LATER, unrelated start of this same task.
  assert.ok(fnBody.includes("setChosenEnjoyableAction(null);"));
});

test("Task.actionStages itself is never assigned/written anywhere in performStart() -- the enjoy override only ever lives inside the fresh TaskStageProgress.overrideStages, never persisted onto the Task record (persistTask/upsertTask never receive an actionStages field in this function)", () => {
  const fnIndex = screen.indexOf("async function performStart()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n\n  async function openLinkedAction", fnIndex));
  assert.ok(!/\bactionStages\s*:/.test(fnBody), "performStart() must never write an actionStages field onto any persisted record");
});

// --- handleCompleteStage: idempotency, advance vs. final completion ---

test("handleCompleteStage guards against a second call before state catches up (completingStage) AND against re-completing an already-completed active stage -- 'repeated taps cannot complete multiple stages accidentally'", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("if (!task || !timerRun || !stageProgress || completingStage) return;"));
  assert.ok(fnBody.includes("if (isStageCompleted(stageProgress, stageProgress.activeStageId)) return;"));
});

test("handleCompleteStage never requires the timer to reach zero -- it checks no remaining-time condition at all, only stage completion state", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 2000);
  assert.ok(!fnBody.includes("remainingSeconds <= 0"));
  assert.ok(!fnBody.includes("status.complete"));
});

test("when there IS a next stage, handleCompleteStage advances progress and starts that stage's own fresh TaskTimerRun -- the SAME single slot (saveTaskTimerRun), never a second/competing timer", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 2000);
  assert.ok(fnBody.includes("const nextStage = resolveNextActionStage(stages, stageProgress.activeStageId);"));
  assert.ok(fnBody.includes("const advancedProgress = advanceStageProgress(completedProgress, nextStage.id);"));
  assert.ok(fnBody.includes("const nextRun = createTaskTimerRun(task.id, generateTaskTimerRunId(), nextStage.durationMinutes, new Date().toISOString());"));
  assert.ok(fnBody.includes("await saveTaskTimerRun(nextRunWithNotification);"));
  assert.ok(fnBody.includes("await updateFloatingTimerOverlay(nextRunWithNotification, task, advancedProgress, nextScheduledTaskForOverlay);"));
});

test("completing the trigger or small action never marks the whole task complete -- only when nextStage is null (the main action was just completed) does this delegate to the EXISTING handleComplete(), never a second/competing completion path", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 2000);
  assert.ok(fnBody.includes("if (!nextStage) {"));
  assert.ok(fnBody.includes("await handleComplete();"));
  // Must never call completeTask/upsertTask with a "completed" status directly from this function -- that stays entirely inside handleComplete.
  const finalBranchIndex = fnBody.indexOf("if (!nextStage) {");
  const finalBranchBody = fnBody.slice(finalBranchIndex, finalBranchIndex + 200);
  assert.ok(!finalBranchBody.includes("completeTask("));
});

test("handleCompleteStage never calls any reward/reinforcement function itself (recordSilentTaskCompletionReward, resolveContinuousRoutineOutcome) -- those stay entirely inside the one shared handleComplete(), so completing the main stage can never double-award a smile or a duplicate completion record", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes("recordSilentTaskCompletionReward("));
  assert.ok(!fnBody.includes("resolveContinuousRoutineOutcome("));
});

test("handleCompleteStage cancels the current stage's own timer-end alarm before advancing or completing -- the SAME cancelTaskTimerEndAlarm every other end-of-run path already uses", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("await cancelTaskTimerEndAlarm(timerRun.notificationId);"));
});

// --- The ✓ button: Task LIVE screen + deep link from the floating overlay ---

test("a ✓ button is rendered in the active-timer block, calling handleCompleteStage, ONLY when a stage is actually active -- a legacy task's screen never shows it", () => {
  assert.match(screen, /\{activeStage && \(\s*<Pressable style=\{\[styles\.primaryButton, completingStage && styles\.disabledButton\]\} onPress=\{handleCompleteStage\} disabled=\{completingStage\}>/);
});

test("the floating overlay's own ✓ button deep-links here with completeStage=1, consumed by the SAME auto-action effect that already handles needArc=1 and autoStart -- checked before the generic 'timer already running' early-return, since this action is only meaningful while a timer IS running", () => {
  const effectIndex = screen.indexOf("if (autoActionConsumed.current) return;");
  // Window widened (4400 -> 5100): ARC Enjoy task, section 5's own
  // resumeEnjoyStage check/comment, inserted between completeStage's
  // own check and the generic "timer already running" catch-all,
  // pushed the catch-all further from the anchor.
  const effectBody = screen.slice(effectIndex, effectIndex + 5100);
  const completeStageIndex = effectBody.indexOf("if (completeStage) {");
  const timerRunningIndex = effectBody.indexOf("if (timerRun || restRun) {");
  assert.ok(completeStageIndex !== -1 && timerRunningIndex !== -1 && completeStageIndex < timerRunningIndex);
  assert.ok(effectBody.slice(completeStageIndex, completeStageIndex + 150).includes("handleCompleteStage();"));
});

test("completeStage is accepted as a prop, defaulting to false, so every pre-existing call site (no deep link) is unaffected", () => {
  assert.match(screen, /completeStage = false,/);
  assert.match(screen, /completeStage\?: boolean;/);
});

// --- Current action / next action / overall progress display ---

test("the top-of-screen action label shows the ACTIVE STAGE's own description (never task.currentAction) once stages are active, with the pre-existing label/value shown unchanged for a legacy task", () => {
  assert.ok(screen.includes('{activeStage ? "הפעולה הנוכחית" : "הפעולה הראשונה"}'));
  assert.ok(screen.includes("{activeStage ? activeStage.description : task.currentAction ?? task.firstAction}"));
});

test("the next stage's own description is shown in a distinct hint line, and overall progress is the completed/total MINUTES readout -- both only rendered once a stage is active", () => {
  assert.ok(screen.includes("{nextStageAfterActive && <Text style={styles.hint}>{`הפעולה הבאה: ${nextStageAfterActive.description}`}</Text>}"));
  assert.ok(screen.includes("התקדמות במשימה: ${completedStageMinutes} מתוך ${totalStageMinutes} דקות"));
});

test("handleCompleteStage reads the EFFECTIVE stages (an ARC-Enjoy overrideStages when present, else the task's own actionStages) via resolveEffectiveActionStages -- so completing the enjoy-action stage of a chosen-enjoyable-action run advances into the rest-of-task stage via the exact same single code path a legacy staged task already uses", () => {
  const fnIndex = screen.indexOf("async function handleCompleteStage()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("const stages = resolveEffectiveActionStages(stageProgress, task.actionStages);"));
  assert.ok(!fnBody.includes("const stages = task.actionStages;"));
});

test("the render block's activeStage/nextStageAfterActive/completedStageMinutes/totalStageMinutes are ALL derived from the one shared effectiveStages (resolveEffectiveActionStages), never from task.actionStages directly -- so the existing 'current action'/'next action'/progress-minutes UI already generalizes to an ARC-Enjoy override with zero further rendering changes", () => {
  const blockIndex = screen.indexOf("const effectiveStages = resolveEffectiveActionStages(stageProgress, task.actionStages);");
  assert.ok(blockIndex !== -1);
  const blockBody = screen.slice(blockIndex, blockIndex + 700);
  assert.ok(blockBody.includes("const activeStage = stageProgress && effectiveStages ? effectiveStages.find((stage) => stage.id === stageProgress.activeStageId) ?? null : null;"));
  assert.ok(blockBody.includes("const nextStageAfterActive = stageProgress && effectiveStages && activeStage ? resolveNextActionStage(effectiveStages, activeStage.id) : null;"));
  assert.ok(blockBody.includes("const completedStageMinutes = stageProgress && effectiveStages ? resolveCompletedDurationMinutes(effectiveStages, stageProgress) : 0;"));
  assert.ok(blockBody.includes("const totalStageMinutes = effectiveStages ? sumActionStageDurations(effectiveStages) : 0;"));
});

// --- Clearing stage progress alongside the timer run ---

// ARC Reminders task, requirement 5/8: superseded -- the whole
// end-of-timer choice UI (ARC/Rest/"המשימה הבאה", including the
// 'start_arc' end-choice and its own rest-starting choice, which used
// to use a local `minutes` const) is gone entirely. clearEndedTimer is
// now the ONLY remaining place that resets stageProgress to null -- the
// standalone "break" calendar entry's own rest timer (performStart,
// using its own `restMinutes` const) is a different, pre-existing path
// that was never part of the end-of-timer prompt and never touched
// stageProgress either.
test("ARC Reminders task, requirement 5/8 (superseded): the 'start_arc' end-choice and the end-of-timer rest-starting choice no longer exist -- clearEndedTimer is now the ONLY place that resets stageProgress to null", () => {
  assert.ok(!screen.includes('if (choice === "start_arc")'));
  const clearIndex = screen.indexOf("async function clearEndedTimer()");
  assert.ok(screen.slice(clearIndex, clearIndex + 500).includes("setStageProgress(null);"));
  const occurrences = screen.split("setStageProgress(null);").length - 1;
  assert.equal(occurrences, 1, "clearEndedTimer must be the only remaining call site now that the end-of-timer choice UI is gone");
});

// --- Floating overlay stays in sync with the full screen's own stage state ---

test("entering ARC from ANY stage (handleNeedArc) only ever pauses the current timer run -- it never touches TaskStageProgress, so returning from ARC resumes at exactly the same active stage, regardless of which stage was active when ARC was entered", () => {
  const fnIndex = screen.indexOf("async function handleNeedArc()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes("setStageProgress"));
  assert.ok(!fnBody.includes("saveTaskStageProgress"));
  assert.ok(fnBody.includes("await handlePause();"));
});

test("reload() loads the persisted TaskStageProgress alongside the TaskTimerRun, scoped to this exact task, and restores it into the overlay payload -- a process restart mid-stage resumes at the correct active stage in BOTH places", () => {
  const reloadIndex = screen.indexOf("const reload = useCallback");
  // Window widened (4900 -> 5000): ARCHI -- Rolling Dynamic Planning /
  // Weekly-Template To-Do Tasks cross-cutting fix's own
  // setEffectiveIsTodoItem(...) call, inserted right after setTask(...),
  // pushed every later line further from reloadIndex.
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 5000);
  assert.ok(reloadBody.includes("loadTaskStageProgress()"));
  assert.ok(reloadBody.includes('setStageProgress(taskMatch && loadedStageProgress && loadedStageProgress.taskId === taskId ? loadedStageProgress : null);'));
});
