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
  assert.ok(gateBody.includes("const saved = await listEnjoyableActionsForTask(task.id);"));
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
  assert.ok(fnBody.includes("const created = await saveNewEnjoyableAction(task.id, trimmed, newEnjoyActionMinutes);"));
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
