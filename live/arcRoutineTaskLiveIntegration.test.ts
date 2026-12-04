import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcRoutineTaskLiveIntegration.test.ts
 *
 * ARC Routine task, Stage 4: source-text regression guard for the
 * Task LIVE completion block's new always-visible documentation link
 * and 4-option post-3rd-task menu (live/ActiveTaskScreen.tsx), the new
 * resolveArcRoutineTaskLiveContext IO wrapper (data/dailyPlan.ts), and
 * the proactive entry point on build/TodayScreen.tsx. No React Native
 * component test renderer exists in this codebase, same convention as
 * every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

function sliceFn(source: string, fnStart: string, windowSize: number): string {
  const fnIndex = source.indexOf(fnStart);
  assert.ok(fnIndex !== -1, `expected to find "${fnStart}"`);
  return source.slice(fnIndex, fnIndex + windowSize);
}

const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const todayScreen = readSource("build/TodayScreen.tsx");

test("the documentation link is always rendered, unconditionally, inside the completion block -- before the rest of the block's own conditional content", () => {
  const blockIndex = activeTaskScreen.indexOf('{!showIdentityInsightPrompt && (task.status === "completed" || taskCompleting) ? (');
  assert.ok(blockIndex !== -1);
  const linkIndex = activeTaskScreen.indexOf('onPress={() => router.push({ pathname: "/tasks/[id]/reflect", params: { id: task.id } })}', blockIndex);
  const gateIndex = activeTaskScreen.indexOf("arcRoutineContext?.progress.justFinishedRoutineOfThree", blockIndex);
  assert.ok(linkIndex !== -1 && gateIndex !== -1);
  assert.ok(linkIndex < gateIndex, "the documentation link must render before the conditional 4-option menu, and unconditionally within the completed block");
});

test("the 4-option menu (ARC Routine prep / rest-without-exercise / next task) renders ONLY when justFinishedRoutineOfThree AND at least one real next-routine task exists", () => {
  const fnBody = sliceFn(activeTaskScreen, "{arcRoutineContext?.progress.justFinishedRoutineOfThree", 400);
  assert.ok(fnBody.includes("arcRoutineContext.nextRoutineTasks.length > 0 ? ("));
});

test("the 4-option menu includes: ARC Routine prep (navigateToNextArcRoutine), an adjustable rest-without-exercise stepper (handleArcRoutineRestWithoutExercise), and the UNCHANGED handleNextTask -- never gating or altering handleNextTask itself", () => {
  const menuBody = sliceFn(activeTaskScreen, "arcRoutineContext.nextRoutineTasks.length > 0 ? (", 1400);
  assert.ok(menuBody.includes("onPress={navigateToNextArcRoutine}"));
  assert.ok(menuBody.includes("<TimerDurationStepper"));
  assert.ok(menuBody.includes("onStart={handleArcRoutineRestWithoutExercise}"));
  assert.ok(menuBody.includes("onPress={handleNextTask}"));
  assert.ok(menuBody.includes("😄 מעולה · המשימה הבאה"));
});

test("navigateToNextArcRoutine scopes the exercise to exactly the already-resolved next-routine task ids, comma-joined, never re-resolving the schedule a second time in this function", () => {
  const fnBody = sliceFn(activeTaskScreen, "function navigateToNextArcRoutine() {", 400);
  assert.ok(fnBody.includes("arcRoutineContext.nextRoutineTasks.map((entry) => entry.task.id).join(\",\")"));
  assert.ok(fnBody.includes('router.push({ pathname: "/arc-routine", params: { taskIds } });'));
});

test("handleArcRoutineRestWithoutExercise creates a kind:\"rest\" TaskTimerRun scoped to the NEXT ROUTINE's own first task (never the already-completed current task), reusing this screen's own local scheduleRestTimerNotification closure, then navigates to that task's own Task LIVE screen", () => {
  const fnBody = sliceFn(activeTaskScreen, "async function handleArcRoutineRestWithoutExercise() {", 700);
  assert.ok(fnBody.includes("const nextTask = arcRoutineContext?.nextRoutineTasks[0]?.task ?? null;"));
  assert.ok(fnBody.includes('createTaskTimerRun(nextTask.id, generateTaskTimerRunId(), restWithoutExerciseMinutes, nowIso, "rest")'));
  assert.ok(fnBody.includes("const notificationId = await scheduleRestTimerNotification(run, nextTask);"));
  assert.ok(fnBody.includes("await saveTaskTimerRun({ ...run, notificationId });"));
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: nextTask.id } });'));
});

test("the arcRoutineContext loader is gated on the exact same condition as the completion block itself, and is built from resolveArcRoutineTaskLiveContext (never a second independent schedule reload)", () => {
  const effectBody = sliceFn(activeTaskScreen, "useEffect(() => {\n    if (!task) return;\n    if (!(task.status === \"completed\" || taskCompleting)) return;", 500);
  assert.ok(effectBody.includes("resolveArcRoutineTaskLiveContext(task.id, new Date())"));
  assert.match(activeTaskScreen, /import \{ resolveArcRoutineTaskLiveContext \} from "\.\.\/data\/dailyPlan\.ts";/);
});

test("every pre-existing option in the completion block survives this change -- the single-button path for the ordinary (not-just-finished-a-routine) case still renders handleNextTask unconditionally", () => {
  const menuBody = sliceFn(activeTaskScreen, "{arcRoutineContext?.progress.justFinishedRoutineOfThree", 2200);
  assert.ok(menuBody.includes(") : (\n              <Pressable style={styles.secondaryButton} onPress={handleNextTask}>"));
});

test("build/TodayScreen.tsx: the proactive ARC Routine entry point is visible whenever at least one real upcoming task exists, built from the SAME resolveArcRoutineTaskLiveContext reuse (never a second scheduling engine), and opens the dedicated Stage 5 planning screen (which resolves its own next-routine tasks independently, so no taskIds param is needed here)", () => {
  assert.match(todayScreen, /import \{ resolveArcRoutineTaskLiveContext \} from "\.\.\/data\/dailyPlan\.ts";/);
  assert.ok(todayScreen.includes("resolveArcRoutineTaskLiveContext(null)"));
  assert.ok(todayScreen.includes("{nextRoutineTasks.length > 0 && ("));
  const buttonBody = sliceFn(todayScreen, "{nextRoutineTasks.length > 0 && (", 300);
  assert.ok(buttonBody.includes('router.push("/arc-routine-setup")'));
});

test("build/TodayScreen.tsx: this new entry point never replaces the existing Task LIVE post-3rd-task button -- it is additive, a completely separate screen/button", () => {
  assert.ok(!todayScreen.includes("justFinishedRoutineOfThree"), "TodayScreen's own proactive entry point never gates on the routine-just-finished flag -- that belongs only to Task LIVE's completion block");
});
