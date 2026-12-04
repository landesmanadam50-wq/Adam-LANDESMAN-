import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcRoutineHomeScreen.test.ts
 *
 * ARC Routine task, section 11 (Stage 5): source-text regression guard
 * for live/ArcRoutineHomeScreen.tsx and app/arc-routine-setup.tsx -- no
 * React Native component test renderer exists in this codebase, same
 * convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcRoutineHomeScreen.tsx");
const route = readSource("app/arc-routine-setup.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and renders ArcRoutineHomeScreen with no params", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-routine-setup"'));
  assert.ok(route.includes("<ArcRoutineHomeScreen />"));
});

test("loads the next routine's own tasks via resolveArcRoutineTaskLiveContext (the SAME reuse every other ARC Routine entry point uses, never a second scheduling engine)", () => {
  assert.match(screen, /import \{ resolveArcRoutineTaskLiveContext \} from "\.\.\/data\/dailyPlan\.ts";/);
  assert.ok(screen.includes("resolveArcRoutineTaskLiveContext(null)"));
});

test("seeds expectations via the SAME resolveArcRoutineSeededExpectations function live/ArcRoutineFlowScreen.tsx's own mount effect uses, never a second, independently-written suggestion algorithm", () => {
  assert.match(screen, /import \{ resolveArcRoutineSeededExpectations \} from "\.\.\/arc\/arcRoutineFlow\.ts";/);
  assert.ok(screen.includes("resolveArcRoutineSeededExpectations(nextTasks, historySummaries)"));
});

test("renders the per-task editor via the SHARED ArcRoutineExpectationEditor component -- never a second, independently-written editing UI", () => {
  assert.match(screen, /import ArcRoutineExpectationEditor from "\.\/components\/ArcRoutineExpectationEditor\.tsx";/);
  assert.ok(screen.includes("<ArcRoutineExpectationEditor task={task} expectation={expectation} onChange={(patch) => updateExpectation(task.id, patch)} />"));
});

test("offers both the body-scan and rest durations via the shared TimerDurationStepper, each independently adjustable", () => {
  const stepperCount = screen.split("<TimerDurationStepper").length - 1;
  assert.equal(stepperCount, 2, "exactly 2 duration steppers -- body scan and rest");
  assert.ok(screen.includes(">משך סריקת הגוף<"));
  assert.ok(screen.includes(">משך המנוחה<"));
});

test("startNow carries the trainee's own already-edited expectations and both durations through to /arc-routine as route params, never losing the edits made on this screen", () => {
  const fnBody = screen.slice(screen.indexOf("function startNow() {"), screen.indexOf("function startNow() {") + 500);
  assert.ok(fnBody.includes('pathname: "/arc-routine"'));
  assert.ok(fnBody.includes("taskIds: tasks.map((task) => task.id).join(\",\"),"));
  assert.ok(fnBody.includes("preparedExpectations: JSON.stringify(expectations),"));
  assert.ok(fnBody.includes("bodyScanDurationMinutes: String(bodyScanDurationMinutes),"));
  assert.ok(fnBody.includes("restDurationMinutes: String(restDurationMinutes),"));
});

test("this screen is additive -- it is never imported by live/ActiveTaskScreen.tsx, so it can never replace Task LIVE's own post-3rd-task button", () => {
  const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
  assert.ok(!activeTaskScreen.includes("ArcRoutineHomeScreen"));
});
