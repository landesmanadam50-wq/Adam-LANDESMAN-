import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcRoutineFlowScreen.test.ts
 *
 * ARC Routine task, Stage 3: source-text regression guard for
 * live/ArcRoutineFlowScreen.tsx and app/arc-routine.tsx -- no React
 * Native component test renderer exists in this codebase, same
 * convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcRoutineFlowScreen.tsx");
const route = readSource("app/arc-routine.tsx");
const layout = readSource("app/_layout.tsx");

test("the route parses taskIds as a comma-joined list and nextTaskId as an optional param", () => {
  assert.ok(route.includes('taskIds={(taskIds ?? "").split(",").filter(Boolean)}'));
  assert.ok(route.includes("nextTaskId={nextTaskId ?? null}"));
});

test("the route is registered in app/_layout.tsx", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-routine"'));
});

test("every outer step renders via one switch on session.currentOuterStep, covering all 6 steps", () => {
  const switchIndex = screen.indexOf("switch (session.currentOuterStep) {");
  assert.ok(switchIndex !== -1);
  const switchBody = screen.slice(switchIndex, screen.indexOf("\n}", switchIndex));
  for (const step of ['"history_review"', '"set_expectations"', '"imagery"', '"finale"', '"body_scan"', '"rest"']) {
    assert.ok(switchBody.includes(`case ${step}:`), `missing case for ${step}`);
  }
});

test("the imagery step resolves its stage via resolveArcRoutineImageryStage and its mantra via resolveArcRoutineImageryMantra, never hardcoding either", () => {
  const fnIndex = screen.indexOf("function renderImagery() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function renderFinale", fnIndex));
  assert.ok(fnBody.includes("resolveArcRoutineImageryStage(session!.currentImageryMicroStep)"));
  assert.ok(fnBody.includes("resolveArcRoutineImageryMantra(session!.currentImageryMicroStep, expectation, actionText, bodyLanguageLabel)"));
  assert.ok(fnBody.includes("resolveArcRoutineImageryOpeningRegions(session!.currentImageryMicroStep, expectation.bodyLanguageOptionId)"));
});

test("the body-scan step renders stage=\"routine_body_scan\" with closureRegions driven by resolveArcRoutineBodyScanRegionAtElapsed, and an adjustable TimerDurationStepper", () => {
  const fnIndex = screen.indexOf("function renderBodyScan() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function renderRest", fnIndex));
  assert.ok(fnBody.includes('stage="routine_body_scan"'));
  assert.ok(fnBody.includes("resolveArcRoutineBodyScanRegionAtElapsed(bodyScanElapsedSeconds, session!.bodyScanDurationMinutes)"));
  assert.ok(fnBody.includes("<TimerDurationStepper"));
});

test("the finale step renders ARC_ROUTINE_FINALE_STAGE with a mantra built from resolveArcRoutineFinaleMantra over every task's own action text", () => {
  const fnIndex = screen.indexOf("function renderFinale() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  function renderBodyScan", fnIndex));
  assert.ok(fnBody.includes("stage={ARC_ROUTINE_FINALE_STAGE}"));
  assert.ok(fnBody.includes("resolveArcRoutineFinaleMantra(finaleTasks, lastExpectation?.feelingText || \"\")"));
});

test("startArcRoutineRest creates a kind:\"rest\" TaskTimerRun via createTaskTimerRun, arms the rest notification with the exact 'זמן המנוחה הסתיים' title, saves it, then navigates to /tasks/[id] -- the exact same sequence live/ActiveTaskScreen.tsx's own handleContinuationBreak uses", () => {
  const fnIndex = screen.indexOf("async function startArcRoutineRest(");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('createTaskTimerRun(forTaskId, generateTaskTimerRunId(), restMinutes, nowIso, "rest")'));
  assert.ok(fnBody.includes('"זמן המנוחה הסתיים"'));
  assert.ok(fnBody.includes("await saveTaskTimerRun({ ...run, notificationId });"));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: forTaskId } });'));
});

test("this screen never calls into data/floatingTimerOverlay.ts itself -- live/ActiveTaskScreen.tsx's own mount/focus effect already re-syncs the native overlay from whatever persisted rest run it finds", () => {
  assert.ok(!screen.includes("floatingTimerOverlay"));
});

test("the rest step lets the trainee end it early and move straight to the next task, without ever requiring the rest timer to run its full course", () => {
  assert.ok(screen.includes("סיום מוקדם של המנוחה ומעבר לפעולה"));
});

// --- ARC Routine task, Stage 5: preparedExpectations/duration-override wiring from live/ArcRoutineHomeScreen.tsx ---

test("the route parses an optional JSON-encoded preparedExpectations param and optional duration overrides, passed through to ArcRoutineFlowScreen", () => {
  assert.ok(route.includes("parsedPreparedExpectations = JSON.parse(preparedExpectations);"));
  assert.ok(route.includes("preparedExpectations={parsedPreparedExpectations}"));
  assert.ok(route.includes("bodyScanDurationMinutes={bodyScanDurationMinutes ? Number(bodyScanDurationMinutes) : null}"));
  assert.ok(route.includes("restDurationMinutes={restDurationMinutes ? Number(restDurationMinutes) : null}"));
});

test("a malformed preparedExpectations param never crashes the route -- it safely falls back to null (history-derived seeding) rather than throwing", () => {
  const tryIndex = route.indexOf("try {");
  const catchBody = route.slice(tryIndex, route.indexOf("}", route.indexOf("catch")) + 1);
  assert.ok(catchBody.includes("parsedPreparedExpectations = null;"));
});

test("when a prepared expectation exists for a taskId, it REPLACES the history-derived suggestion entirely (never layered/merged) -- a trainee's own more recent edit always wins", () => {
  const effectBody = screen.slice(screen.indexOf("const seeded = resolveArcRoutineSeededExpectations"), screen.indexOf("if (bodyScanDurationMinutes !== null)"));
  assert.ok(effectBody.includes("const prepared = preparedExpectations?.find((entry) => entry.taskId === expectation.taskId);"));
  assert.ok(effectBody.includes("const effective = prepared ?? expectation;"));
});

test("duration overrides from the dedicated screen are applied once, right before the session is set -- never silently ignored", () => {
  assert.ok(screen.includes("if (bodyScanDurationMinutes !== null) initialSession = setArcRoutineBodyScanDurationMinutes(initialSession, bodyScanDurationMinutes);"));
  assert.ok(screen.includes("if (restDurationMinutes !== null) initialSession = setArcRoutineRestDurationMinutes(initialSession, restDurationMinutes);"));
});

test("the set_expectations step now renders through the SHARED ArcRoutineExpectationEditor component (Stage 5), never a second independently-written editing UI", () => {
  assert.match(screen, /import ArcRoutineExpectationEditor from "\.\/components\/ArcRoutineExpectationEditor\.tsx";/);
  const fnBody = screen.slice(screen.indexOf("function renderSetExpectations() {"), screen.indexOf("function renderImagery() {"));
  assert.ok(fnBody.includes("<ArcRoutineExpectationEditor"));
});

// --- ARC Enjoy task, section 1/7: the generic "I liked this exercise" toggle ---

test("renderRest() has a session-level like toggle (category exercise_session, fixed id arc_routine), never gating/altering the rest timer or its early-finish link", () => {
  assert.ok(screen.includes('import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";'));
  const fnIndex = screen.indexOf("function renderRest() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("switch (session.currentOuterStep)", fnIndex));
  assert.ok(fnBody.includes("toggleArcRoutineExerciseLike()"));
  assert.ok(fnBody.includes('isLiked(exerciseLikePrefs, "exercise_session", "arc_routine")'));
  assert.ok(fnBody.includes("onStart={() => restTargetTaskId && void startArcRoutineRest(restTargetTaskId, session!.restDurationMinutes)}"), "the existing rest-timer start control must be unchanged");
  assert.ok(fnBody.includes('onPress={() => restTargetTaskId && router.replace({ pathname: "/tasks/[id]", params: { id: restTargetTaskId } })}'), "the existing early-finish link must be unchanged");
});

test("toggleArcRoutineExerciseLike only ever calls toggleLike/saveArcEnjoyPreferences -- never touches the ArcRoutineSessionState or any TaskTimerRun", () => {
  const fnIndex = screen.indexOf("async function toggleArcRoutineExerciseLike()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('toggleLike(exerciseLikePrefs, "exercise_session", "arc_routine", nextLiked, generateNowIso())'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated)"));
  assert.ok(!fnBody.includes("updateSession("));
  assert.ok(!fnBody.includes("saveTaskTimerRun"));
});
