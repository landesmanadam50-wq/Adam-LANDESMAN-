import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/activeTaskScreen.enjoyChooser.test.ts
 *
 * ARC Enjoy task, section 3/4: source-text regression guard for
 * live/ActiveTaskScreen.tsx's own task-start enjoyable-action chooser
 * and the transient two-stage ("enjoy action" then "rest of task")
 * split it feeds -- this codebase has no React Native component test
 * renderer, same convention as every other screen test. The pure
 * TaskEnjoyableAction/ArcEnjoyPreference model is exercised directly in
 * arc/taskEnjoyableAction.test.ts; the effective-stages resolution in
 * arc/taskStageProgress.test.ts; the stage-advance/render-block wiring
 * itself in live/taskStageLive.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActiveTaskScreen.tsx");

test("the chooser gate is only ever considered for a task with NO editor-configured Task.actionStages -- a task that already has its own stage breakdown is never offered the enjoy-action chooser, even if it also has saved TaskEnjoyableActions", () => {
  const fnIndex = screen.indexOf("async function handleStart()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  const gateIndex = fnBody.indexOf("if (!hasConfiguredActionStages(task.actionStages)) {");
  assert.ok(gateIndex !== -1);
  const gateBody = fnBody.slice(gateIndex, fnBody.indexOf("await performStart();", gateIndex));
  assert.ok(gateBody.includes("const saved = await listEnjoyableActionsForTask(task.taskIdentityId);"));
  assert.ok(gateBody.includes("if (saved.length > 0) {"));
});

test("the enjoy-chooser gate is checked AFTER the Daily Visualization gate's own early-return, never before it or in place of it", () => {
  const fnIndex = screen.indexOf("async function handleStart()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  const visualizationIndex = fnBody.indexOf("if (await isDailyVisualizationNeededNow())");
  const enjoyGateIndex = fnBody.indexOf("if (!hasConfiguredActionStages(task.actionStages))");
  assert.ok(visualizationIndex !== -1 && enjoyGateIndex !== -1 && visualizationIndex < enjoyGateIndex);
});

test("handleStartWithEnjoyableAction records usage (the 'the more they try, the more it learns' signal) BEFORE starting, then calls the real performStart() -- never a parallel/duplicate start path", () => {
  const fnIndex = screen.indexOf("async function handleStartWithEnjoyableAction(action: TaskEnjoyableAction)");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("setChosenEnjoyableAction(action);"));
  assert.ok(fnBody.includes("await recordEnjoyableActionUsage(action.id);"));
  assert.ok(fnBody.includes("await performStart();"));
  // Usage must be recorded before performStart() is invoked.
  assert.ok(fnBody.indexOf("recordEnjoyableActionUsage") < fnBody.indexOf("await performStart();"));
});

test("handleSkipEnjoyChoice starts the task with chosenEnjoyableAction explicitly null -- today's exact unchanged behavior, never an override", () => {
  const fnIndex = screen.indexOf("function handleSkipEnjoyChoice()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("setChosenEnjoyableAction(null);"));
  assert.ok(fnBody.includes("void performStart();"));
});

test("defining a brand-new enjoyable action from the chooser saves it via the SAME saveNewEnjoyableAction data-layer function the reflect screen uses, then immediately starts with it -- never a second/parallel save mechanism", () => {
  const fnIndex = screen.indexOf("async function handleDefineNewEnjoyableActionAndStart()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const created = await saveNewEnjoyableAction(task.taskIdentityId, trimmed, newEnjoyActionMinutes);"));
  assert.ok(fnBody.includes("await handleStartWithEnjoyableAction(created);"));
});

test("the chooser modal shows the learned-preferred action (resolvePreferredEnjoyableAction) as the primary choice, every other saved action as a secondary chip, an inline new-action form, and an unconditional skip-and-start-normally option", () => {
  assert.ok(screen.includes("<Modal visible={showEnjoyChooserGate}"));
  const modalIndex = screen.indexOf("<Modal visible={showEnjoyChooserGate}");
  const modalBody = screen.slice(modalIndex, screen.indexOf("</Modal>", modalIndex));
  assert.ok(modalBody.includes("resolvePreferredEnjoyableAction(enjoyChoicesForTask)"));
  assert.ok(modalBody.includes("handleStartWithEnjoyableAction(preferred)"));
  assert.ok(modalBody.includes("handleStartWithEnjoyableAction(action)"));
  assert.ok(modalBody.includes("handleDefineNewEnjoyableActionAndStart"));
  assert.ok(modalBody.includes("handleSkipEnjoyChoice"));
});

test("Task.actionStages is never assigned anywhere in the new enjoy-chooser/performStart wiring -- only TaskStageProgress.overrideStages ever carries the synthesized 2-stage breakdown", () => {
  const startIndex = screen.indexOf("async function handleStart()");
  const endMarker = screen.indexOf("\n  }\n\n  async function openLinkedAction", startIndex);
  const region = screen.slice(startIndex, endMarker);
  assert.ok(!/task\.actionStages\s*=/.test(region), "task.actionStages must never be assigned to");
  assert.ok(region.includes("overrideStages: enjoyOverride"));
});

// --- ARC Enjoy task, section 5: Need ARC integration (encoding seed + Timer-1 hand-off) ---

test("currentEnjoyActionText is derived from the active stage ONLY when it came from an ARC-Enjoy overrideStages split (never an ordinary editor-configured 'small' stage) -- the 'Need ARC' button passes it through to /act-now only when set, otherwise behaving exactly as before", () => {
  const signalIndex = screen.indexOf("const currentEnjoyActionText =");
  assert.ok(signalIndex !== -1);
  const signalLine = screen.slice(signalIndex, signalIndex + 200);
  assert.ok(signalLine.includes('stageProgress?.overrideStages && activeStage?.kind === "small" ? activeStage.description : null'));

  // There are two "/act-now" push sites in this file (the continuation
  // loop's own unrelated one, and the "Need ARC" button) -- anchor
  // directly on the enjoyActionText param spread, which is unique to
  // the "Need ARC" button's own call.
  const buttonIndex = screen.indexOf("...(currentEnjoyActionText ? { enjoyActionText: currentEnjoyActionText } : {})");
  assert.ok(buttonIndex !== -1);
  const buttonBody = screen.slice(screen.lastIndexOf("onPress={async () => {", buttonIndex), buttonIndex + 100);
  assert.ok(buttonBody.includes("await handlePause();"), "must still pause the main timer first, unconditionally");
  assert.ok(buttonBody.includes('pathname: "/act-now"'));
});

test("resumeEnjoyStage is accepted as a prop (defaulting to false, so every pre-existing call site without it is unaffected) and is wired into the route wrapper app/tasks/[id].tsx exactly like needArc/completeStage/nextTask already are", () => {
  const sigIndex = screen.indexOf("export default function ActiveTaskScreen({");
  const sigBody = screen.slice(sigIndex, sigIndex + 500);
  assert.ok(sigBody.includes("resumeEnjoyStage = false,"));

  const route = readSource("app/tasks/[id].tsx");
  assert.ok(route.includes("resumeEnjoyStage?: string;"));
  assert.ok(route.includes('resumeEnjoyStage={resumeEnjoyStage === "1"}'));
});

test("the resumeEnjoyStage deep link is checked in the auto-action effect at the SAME priority as completeStage (before the generic 'timer already running' catch-all) and calls handleResumeFromEnjoyStage, never performStart/a second TaskTimerRun", () => {
  const effectIndex = screen.indexOf("if (autoActionConsumed.current) return;");
  const effectBody = screen.slice(effectIndex, effectIndex + 5100);
  const completeStageIndex = effectBody.indexOf("if (completeStage) {");
  const resumeEnjoyIndex = effectBody.indexOf("if (resumeEnjoyStage) {");
  const timerRunningIndex = effectBody.indexOf("if (timerRun || restRun) {");
  assert.ok(completeStageIndex !== -1 && resumeEnjoyIndex !== -1 && timerRunningIndex !== -1);
  assert.ok(completeStageIndex < resumeEnjoyIndex && resumeEnjoyIndex < timerRunningIndex);
  assert.ok(effectBody.slice(resumeEnjoyIndex, resumeEnjoyIndex + 150).includes("void handleResumeFromEnjoyStage();"));

  assert.ok(screen.includes("resumeEnjoyStage,"), "must be included in the effect's own dependency array list somewhere on the same line/area");
  const depsLine = screen.slice(screen.indexOf("}, [task, timerRun, restRun, autoStart"), screen.indexOf("}, [task, timerRun, restRun, autoStart") + 250);
  assert.ok(depsLine.includes("resumeEnjoyStage"));
});

test("handleResumeFromEnjoyStage only ever calls the EXISTING, unmodified handleResume() -- never creates a new TaskTimerRun/calls performStart -- and only when the current run still matches this task and is still genuinely paused; otherwise it's a deliberate no-op (the ordinary 'run ended' UI takes over)", () => {
  const fnIndex = screen.indexOf("async function handleResumeFromEnjoyStage()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex) + 3);
  assert.ok(fnBody.includes("timerRun && timerRun.taskId === task?.id && timerRun.pausedAt !== null"));
  assert.ok(fnBody.includes("await handleResume();"));
  assert.ok(!fnBody.includes("performStart"), "must never start a fresh task run");
  assert.ok(!fnBody.includes("createTaskTimerRun"), "must never create a second TaskTimerRun");

  // handleResume() itself must remain completely unmodified by this stage.
  const resumeIndex = screen.indexOf("async function handleResume() {");
  const resumeBody = screen.slice(resumeIndex, screen.indexOf("\n  }", resumeIndex));
  assert.ok(resumeBody.includes("resumeTaskTimerRun(timerRun, new Date().toISOString())"));
  assert.ok(resumeBody.includes("scheduleTaskTimerNotification(resumed, task)"));
  assert.ok(resumeBody.includes("updateFloatingTimerOverlay(resumedWithNotification, task, stageProgress, nextScheduledTaskForOverlay)"));
});
