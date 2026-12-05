import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/activeTaskScreen.test.ts
 *
 * Hebrew BUILD/LIVE rework spec, Stage E: source-text regression guard
 * for the Tasks routes and the active-task timer screen -- this
 * codebase has no React Native component test renderer, so this
 * asserts directly on the real source text. The timer's own pure logic
 * is covered by arc/taskTimer.test.ts; the end-of-timer choice logic by
 * arc/taskTimerEndChoice.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActiveTaskScreen.tsx");
const listScreen = readSource("build/TasksListScreen.tsx");
const taskRoute = readSource("app/tasks/[id].tsx");
const listRoute = readSource("app/tasks/index.tsx");
const layout = readSource("app/_layout.tsx");

test("both routes are registered in app/_layout.tsx", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/index"/);
  assert.match(layout, /<Stack\.Screen name="tasks\/\[id\]"/);
});

test("the timer status is computed via the shared pure arc/taskTimer.ts functions -- never a duplicated/local elapsed-time calculation", () => {
  assert.match(screen, /import\s*\{[\s\S]*?getTaskTimerStatus[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskTimer\.ts["']/);
  assert.ok(screen.includes("getTaskTimerStatus("));
  // Must re-render on an interval (not a one-shot read) so the timer stays live.
  assert.match(screen, /setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);
});

test("on focus, the screen checks for an already-persisted TaskTimerRun for THIS task before anything else -- resume, never duplicate", () => {
  const reloadIndex = screen.indexOf("const reload = useCallback");
  // Window widened (4000 -> 4200): ARCHI -- Rolling Dynamic Planning /
  // Weekly-Template To-Do Tasks cross-cutting fix's own
  // setEffectiveIsTodoItem(...) call, inserted right after setTask(...),
  // pushed every later line further from reloadIndex.
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 4200);
  assert.ok(reloadBody.includes("loadTaskTimerRun()"));
  assert.ok(reloadBody.includes("loadedRun.taskId === taskId"));
});

test("ARC Reminders task, requirement 5/8: 'הטיימר הסתיים' now DOES auto-trigger 'המשימה הושלמה' -- the old 3-choice end-of-timer prompt is retired, and a dedicated effect calls completeTask (via handleComplete) the instant the timer naturally ends, with zero tap required", () => {
  assert.ok(!screen.includes("styles.endPromptBlock"), "the old 3-choice end-of-timer prompt block must be gone");
  assert.ok(!screen.includes("TASK_TIMER_END_CHOICE_LABELS"), "the old shared label set must no longer be rendered here");
  // The new auto-trigger effect: recomputes "ended" itself and calls
  // handleComplete() directly once the main timer run ends.
  const autoCompleteEffectIndex = screen.indexOf("const autoCompletedForRunId = useRef<string | null>(null);");
  assert.ok(autoCompleteEffectIndex !== -1, "the new auto-complete-on-timer-end ref must exist");
  assert.ok(screen.includes("autoCompletedForRunId.current = timerRun.runId;"));
  assert.ok(screen.includes("handleComplete();"), "the auto-trigger effect must call the SAME handleComplete() the manual button already uses");
  assert.ok(screen.includes("onPress={handleComplete}"), "marking complete must remain its own, separate, always-available manual action too");
  const handleCompleteIndex = screen.indexOf("async function handleComplete()");
  assert.ok(screen.slice(handleCompleteIndex, handleCompleteIndex + 6500).includes("completedTask = { ...completeTask(task, now)"));
});

test("ARC Reminders task, requirement 8: the three end-of-timer choices (ARC/Rest/'המשימה הבאה') and their shared TASK_TIMER_END_CHOICE_LABELS import are removed from ActiveTaskScreen.tsx entirely -- the module itself (arc/taskTimerEndChoice.ts) still exists and is still tested on its own, just no longer imported/rendered here", () => {
  assert.ok(!screen.includes('from "../arc/taskTimerEndChoice.ts"'), "ActiveTaskScreen.tsx must no longer import anything from the retired end-of-timer-choice module");
  assert.ok(!screen.includes("Object.keys(TASK_TIMER_END_CHOICE_LABELS)"));
  assert.ok(!screen.includes("const [endChoice, setEndChoice]"), "the endChoice state driving that removed prompt must also be gone");
});

test("Simplified-architecture task, Phase 1 (superseded by ARC Reminders requirement 8): the old per-build ARC-before-moving-on branching stays removed -- there is no 'start ARC before completing' end-of-timer choice left to open any screen at all; needing ARC after a task ends is now reachable only via the new task-transition notification's own 😟/🙂 actions (data/taskTransitionNotification.ts)", () => {
  assert.ok(!screen.includes("resolveArcChoiceDestination"), "the old per-build branching must stay removed from ActiveTaskScreen");
  assert.ok(!screen.includes('if (choice === "start_arc")'), "the retired end-of-timer ARC choice branch must not reappear");
});

test("pause/resume/finish-early are wired to the shared pure functions, never a local reimplementation", () => {
  assert.ok(screen.includes("pauseTaskTimerRun(timerRun"));
  assert.ok(screen.includes("resumeTaskTimerRun(timerRun"));
  assert.ok(screen.includes("finishTaskTimerRunEarly(timerRun"));
});

// Unified Emotional Check-In and Task Postponement System, section 4:
// EVERY "דחייה" entry point (Task LIVE's own button, and Today's/
// ExternalInterruptionScreen's openPostpone param, which both land
// here too) now opens the intervention screen FIRST -- "מה מונע ממך
// להתחיל את המשימה?" -- never the old detailed reason/category/
// return-time form (live/PostponementScreen.tsx) directly. That form
// remains fully intact, still reachable, just no longer the first
// screen "דחייה" opens.
test("'דחיית המשימה' opens the postponement intervention screen (live/PostponementObstacleScreen.tsx), never a bare inline reason-only prompt and never the old detailed form directly", () => {
  const matches = screen.match(/pathname:\s*"\/tasks\/\[id\]\/postpone-obstacle",\s*params:\s*\{\s*id:\s*task\.id\s*\}/g) ?? [];
  assert.ok(matches.length >= 1, "the postpone button must open the intervention screen");
  const autoMatches = screen.match(/pathname:\s*"\/tasks\/\[id\]\/postpone-obstacle",\s*params:\s*\{\s*id:\s*taskId\s*\}/g) ?? [];
  assert.ok(autoMatches.length >= 1, "Today's/ExternalInterruption's openPostpone param must also land on the intervention screen");
});

test("the Tasks list screen creates a task via arc/tasks.ts's createEmptyTask + data/storage.ts's upsertTask, never a parallel creation path, and navigates to the detail route by id", () => {
  assert.match(listScreen, /import\s*\{[\s\S]*?createEmptyTask[\s\S]*?\}\s*from\s*["']\.\.\/arc\/tasks\.ts["']/);
  assert.ok(listScreen.includes("upsertTask(task)"));
  assert.match(listScreen, /pathname:\s*"\/tasks\/\[id\]"/);
});

test("the detail route passes the id param straight through to ActiveTaskScreen", () => {
  assert.match(taskRoute, /from ["']\.\.\/\.\.\/live\/ActiveTaskScreen\.tsx["']/);
  assert.ok(taskRoute.includes("taskId={id}"));
});

test("the list route renders TasksListScreen", () => {
  assert.match(listRoute, /from ["']\.\.\/\.\.\/build\/TasksListScreen\.tsx["']/);
});

// --- Floating task timer task: task-timer-completion ring (requirement 4) ----

test("starting/resuming the timer arms the real ~10s end-of-timer ring (data/taskAlarm.ts's armTaskTimerEndAlarm) for the exact remaining duration, and never claims one will arrive (its own null-on-failure contract is respected, never overridden)", () => {
  assert.match(screen, /import\s*\{[\s\S]*?armTaskTimerEndAlarm[\s\S]*?\}\s*from\s*["']\.\.\/data\/taskAlarm\.ts["']/);
  const scheduleFnIndex = screen.indexOf("async function scheduleTaskTimerNotification");
  const scheduleFnBody = screen.slice(scheduleFnIndex, scheduleFnIndex + 500);
  assert.ok(scheduleFnBody.includes("armTaskTimerEndAlarm(currentTask.id, currentTask.title"));
  assert.ok(screen.includes("scheduleTaskTimerNotification(run, task)"), "handleStart must schedule");
  assert.ok(screen.includes("scheduleTaskTimerNotification(resumed, task)"), "handleResume must re-schedule for the remaining time");
});

test("pausing and finishing early both cancel the armed end-of-timer ring -- never leaving a stale one armed", () => {
  assert.match(screen, /import\s*\{[\s\S]*?cancelTaskTimerEndAlarm[\s\S]*?\}\s*from\s*["']\.\.\/data\/taskAlarm\.ts["']/);
  const pauseIndex = screen.indexOf("async function handlePause");
  assert.ok(screen.slice(pauseIndex, pauseIndex + 200).includes("cancelTaskTimerEndAlarm(timerRun.notificationId)"));
  const finishIndex = screen.indexOf("async function handleFinishEarly");
  assert.ok(screen.slice(finishIndex, finishIndex + 200).includes("cancelTaskTimerEndAlarm(timerRun.notificationId)"));
});

// --- Productivity roadmap, Stage J ------------------------------------

test("subtasks are rendered with a completion toggle (toggleTaskSubtaskCompletion) and a separate 'select as current action' tap (setTaskCurrentAction) -- never the same gesture", () => {
  assert.match(screen, /import\s*\{[\s\S]*?setTaskCurrentAction[\s\S]*?toggleTaskSubtaskCompletion[\s\S]*?\}\s*from\s*["']\.\.\/arc\/tasks\.ts["']/);
  assert.ok(screen.includes("toggleTaskSubtaskCompletion(task, subtask.id, new Date().toISOString())"));
  assert.ok(screen.includes("setTaskCurrentAction(task, subtask.title, new Date().toISOString())"));
});

test("the rest sub-timer is persisted through the SAME timestamp-based TaskTimerRun storage as the main timer, tagged kind 'rest' -- it must survive backgrounding/app-restart exactly like the main timer already does. Surviving entry point after the ARC Reminders task's removal of the end-of-timer 'rest' choice: a standalone break calendar entry's own rest timer (performStart's own 'calendarEntryKind === \"break\"' branch) -- the Cubes feature's own split-segment break advance (advanceToNextSplitSegment) is the other.", () => {
  assert.match(screen, /import\s*\{[\s\S]*?saveTaskTimerRun[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
  const startRestIndex = screen.indexOf('createTaskTimerRun(task.id, generateTaskTimerRunId(), restMinutes, new Date().toISOString(), "rest")');
  assert.ok(startRestIndex !== -1, "starting a rest period (the standalone break calendar entry's own path) must create a run explicitly tagged kind \"rest\"");
  const nearbyBody = screen.slice(startRestIndex, startRestIndex + 500);
  assert.ok(nearbyBody.includes("await saveTaskTimerRun(restWithNotification)"), "the rest run must be persisted, not kept as local-only React state");
});

test("on reload, a persisted run tagged kind 'rest' restores into restRun, never timerRun -- resuming mid-rest after an app restart must not look like the main timer restarting", () => {
  const reloadIndex = screen.indexOf("const reload = useCallback");
  // Window widened (4500 -> 4700): ARCHI -- Rolling Dynamic Planning /
  // Weekly-Template To-Do Tasks cross-cutting fix's own
  // setEffectiveIsTodoItem(...) call, inserted right after setTask(...),
  // pushed every later line further from reloadIndex.
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 4700);
  assert.ok(reloadBody.includes('matchingRun.kind === "rest"'));
  assert.ok(reloadBody.includes("setRestRun(restMatch)"));
});

test("app/_layout.tsx's handleReminderResponse deep-links a tapped 'taskTimerEnded' notification straight to that task's own screen -- the spec's own sanctioned fallback when not all three choices fit in the notification itself", () => {
  const kindCheckIndex = layout.indexOf('kind === "taskTimerEnded"');
  assert.ok(kindCheckIndex !== -1);
  const branchBody = layout.slice(kindCheckIndex, kindCheckIndex + 320);
  assert.match(branchBody, /pathname:\s*"\/tasks\/\[id\]"/);
});

// --- Floating ARC button task -----------------------------------------

test("test 2: the route accepts and forwards needArc, and the screen consumes it in its own auto-action effect, routing to the task's existing ARC chooser (never a new one, never hardcoding Full or Mini)", () => {
  assert.match(taskRoute, /needArc\?:\s*string/);
  assert.ok(taskRoute.includes('needArc={needArc === "1"}'));
  assert.match(screen, /needArc\?:\s*boolean/);
  const needArcFnIndex = screen.indexOf("async function handleNeedArc()");
  assert.ok(needArcFnIndex !== -1);
  const needArcFnBody = screen.slice(needArcFnIndex, screen.indexOf("\n  }", needArcFnIndex));
  assert.ok(needArcFnBody.includes('router.push({ pathname: "/tasks/[id]/arc-window", params: { id: task.id } })'));
});

test("test 3: handleNeedArc pauses the work timer via the SAME handlePause() condition handleNextTask already uses -- never a duplicated pause path, never a reset", () => {
  const needArcFnIndex = screen.indexOf("async function handleNeedArc()");
  const needArcFnBody = screen.slice(needArcFnIndex, screen.indexOf("\n  }", needArcFnIndex));
  const nextTaskFnIndex = screen.indexOf("async function handleNextTask()");
  const nextTaskFnBody = screen.slice(nextTaskFnIndex, screen.indexOf("\n  }", nextTaskFnIndex));
  const pauseCondition = "if (timerRun && !restRun && status && !status.paused && !timerRunEnded) await handlePause();";
  assert.ok(nextTaskFnBody.includes(pauseCondition), "sanity check: this is the exact existing condition being reused");
  assert.ok(needArcFnBody.includes(pauseCondition));
});

test("next-task picker task: handleNextTask navigates to the new picker with excludeTaskId, never auto-resolving straight to a task anymore", () => {
  const nextTaskFnIndex = screen.indexOf("async function handleNextTask()");
  const nextTaskFnBody = screen.slice(nextTaskFnIndex, screen.indexOf("\n  }", nextTaskFnIndex));
  assert.ok(nextTaskFnBody.includes('router.push({ pathname: "/next-task-picker", params: { excludeTaskId: task.id } })'));
  assert.ok(!nextTaskFnBody.includes("navigateToNextOrTasksList("), "the explicit button press must no longer auto-navigate straight to a resolved task");
});

test("next-task picker task: navigateToNextOrTasksList (the auto-resolution engine) is left completely unchanged and still used by the continuation loop's hard stop and the skip-task flow -- only the explicit button press was rewired", () => {
  const fnIndex = screen.indexOf("async function navigateToNextOrTasksList(excludeTaskId: string)");
  assert.ok(fnIndex !== -1, "the auto-resolution function itself must still exist, untouched");
  const otherCallSites = [...screen.matchAll(/await navigateToNextOrTasksList\(/g)];
  assert.equal(otherCallSites.length, 2, "exactly the continuation-loop hard-stop and the skip-task flow should still call it -- handleNextTask no longer does");
});

test("next-task picker task: handlePause checkpoints the run's worked seconds and records them on the task BEFORE persisting the paused state", () => {
  const fnIndex = screen.indexOf("async function handlePause()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("resolveTaskTimerWorkedSecondsDelta(timerRun, nowMs)"));
  assert.ok(fnBody.includes("checkpointTaskTimerWorkedSeconds(pauseTaskTimerRun(timerRun, nowIso), nowMs)"));
  assert.ok(fnBody.includes("recordTaskWorkedMinutes(pausedTask, workedMinutesDelta, nowIso)"));
});

test("next-task picker task: handleFinishEarly checkpoints the run's worked seconds and records them on the task BEFORE persisting the finished state", () => {
  const fnIndex = screen.indexOf("async function handleFinishEarly()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("resolveTaskTimerWorkedSecondsDelta(timerRun, nowMs)"));
  assert.ok(fnBody.includes("checkpointTaskTimerWorkedSeconds(finishTaskTimerRunEarly(timerRun, nowIso), nowMs)"));
  assert.ok(fnBody.includes("recordTaskWorkedMinutes(task, workedMinutesDelta, nowIso)"));
});

test("next-task picker task: the screen imports the new checkpoint functions from arc/taskTimer.ts and recordTaskWorkedMinutes from arc/tasks.ts", () => {
  assert.match(screen, /import\s*\{[\s\S]*?checkpointTaskTimerWorkedSeconds[\s\S]*?resolveTaskTimerWorkedSecondsDelta[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskTimer\.ts["']/);
  assert.match(screen, /import\s*\{[\s\S]*?recordTaskWorkedMinutes[\s\S]*?\}\s*from\s*["']\.\.\/arc\/tasks\.ts["']/);
});

test("the auto-action effect checks needArc before the 'a timer is already running' early-return (unlike autoStart, needArc must act WHILE a timer is running), and marks autoActionConsumed synchronously so a second deep-link into the same screen instance can never trigger it twice", () => {
  const effectIndex = screen.indexOf("useEffect(() => {\n    if (autoActionConsumed.current) return;");
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(effectIndex, screen.indexOf("}, [task, timerRun, restRun, autoStart, openPostpone, needArc, taskId]);", effectIndex));
  const needArcIndex = effectBody.indexOf("if (needArc) {");
  const timerRunCheckIndex = effectBody.indexOf("if (timerRun || restRun) {");
  assert.ok(needArcIndex !== -1 && timerRunCheckIndex !== -1 && needArcIndex < timerRunCheckIndex, "needArc must be checked BEFORE the timer-already-running early-return");
  const needArcBranch = effectBody.slice(needArcIndex, timerRunCheckIndex);
  assert.ok(needArcBranch.includes("autoActionConsumed.current = true;"));
  assert.ok(needArcBranch.includes("handleNeedArc();"));
});

test("ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 10: the '🎯 תרגול ARC Behaviour' button is now UNCONDITIONAL on every task (the earlier actionTriggerText/actionReactionText gate is gone -- ArcBehaviourLiveScreen's own define_trigger phase handles that case inline), and still opens /tasks/[id]/arc-behaviour with this exact task's id", () => {
  assert.ok(!screen.includes("!!task.actionTriggerText && !!task.actionReactionText"), "the old gate must be fully removed, not just unreachable");
  const buttonIndex = screen.indexOf('pathname: "/tasks/[id]/arc-behaviour"');
  assert.ok(buttonIndex !== -1);
  const buttonBody = screen.slice(buttonIndex - 100, buttonIndex + 300);
  assert.ok(buttonBody.includes("params: { id: task.id }"));
  assert.ok(buttonBody.includes("🎯 תרגול ARC Behaviour"));
});

test("bug fix: the '🎯 תרגול ARC Behaviour' button is reachable for the WHOLE lifetime of a task -- both before starting it AND while its timer is actively running/paused -- not only in the pre-start render block (a user-reported gap: the button vanished entirely the moment a task was started, exactly when a competing urge/trigger is most likely to come up)", () => {
  const occurrences = screen.split('pathname: "/tasks/[id]/arc-behaviour"').length - 1;
  assert.equal(occurrences, 2, "the button must appear in both the not-yet-started block and the timer-running block");
  const runningBlockIndex = screen.indexOf('{!timerEnded && !restRun && timerRun && !timerRunEnded && status && (');
  const notStartedBlockIndex = screen.indexOf("!showIdentityInsightPrompt && !timerRun && !restRun && !timerEnded && !continuationLoop");
  assert.ok(runningBlockIndex !== -1 && notStartedBlockIndex !== -1 && runningBlockIndex < notStartedBlockIndex);
  const runningBlockBody = screen.slice(runningBlockIndex, notStartedBlockIndex);
  assert.ok(runningBlockBody.includes('pathname: "/tasks/[id]/arc-behaviour"'), "the running-timer block must also render the ARC Behaviour button");
  assert.ok(runningBlockBody.includes("🎯 תרגול ARC Behaviour"));
});
