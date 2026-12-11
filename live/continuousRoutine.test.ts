import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/continuousRoutine.test.ts
 *
 * Continuous vs. Spaced Routines task: source-text regression guard
 * for the completion call site (live/ActiveTaskScreen.tsx) and
 * live/SessionReflectionScreen.tsx's own continuous-summary exit path
 * -- these touch AsyncStorage/navigation, which isn't callable from a
 * plain `node --test` run, same convention as every other screen test
 * in this codebase. The pure mode/rotation/next-task logic is fully
 * exercised in arc/dailyRoutine.test.ts, and the resolution I/O
 * (including the "default to spaced, never continuous by accident"
 * rule) in data/dailyRoutine.test.ts.
 *
 * MethodUnify Stage 29 (mandatory removal pass) deleted
 * build/DailyScheduleScreen.tsx, build/TodayScreen.tsx and
 * build/RoutineSetupScreen.tsx -- all three were already unreachable
 * from real navigation before this pass (build/FlexibleDailyScreen.tsx
 * is the real, current home screen and never implements its own
 * handleComplete at all; tapping a task there always opens Task LIVE,
 * i.e. live/ActiveTaskScreen.tsx, for actual completion). Their own
 * dedicated tests below were removed along with them -- ActiveTaskScreen's
 * own coverage (which stays) already proves the real, always-reachable
 * path.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const reflectionScreen = readSource("live/SessionReflectionScreen.tsx");
const reflectRoute = readSource("app/tasks/[id]/reflect.tsx");

// --- The one real completion call site: silent reward, skip or summarize ---

for (const [name, source, fnStart, windowSize] of [
  // Unified ARC & Productivity Update task, requirement 9: widened for
  // the ad-hoc-group + combined-smiles accumulation code this branch
  // now carries. Widened again by the ARC Reminders task's own
  // additions earlier in handleComplete (soundAlreadyPlayedForThisRun,
  // the identity-insight-prompt branch's own recordSilentTaskCompletionReward
  // + conditional sound call) -- those sit BEFORE this continuous-
  // routine block, pushing it further into the function body.
  ["live/ActiveTaskScreen.tsx's handleComplete", activeTaskScreen, "async function handleComplete()", 11500],
] as const) {
  test(`${name} resolves the continuous-routine outcome and, when continuous, records the smile reward silently (never opening the smiling-exercise screen)`, () => {
    const fnIndex = source.indexOf(fnStart);
    const fnBody = source.slice(fnIndex, fnIndex + windowSize);
    assert.ok(fnBody.includes("resolveContinuousRoutineOutcome(task"), `${name} must call resolveContinuousRoutineOutcome`);
    assert.ok(fnBody.includes("if (continuousOutcome.isContinuous) {"));
    assert.ok(fnBody.includes("recordSilentTaskCompletionReward(task.id"));
  });

  test(`${name} opens the ONE summary reflection (continuousRoutineSummary=1) only when no next task remains in the continuous period`, () => {
    const fnIndex = source.indexOf(fnStart);
    const fnBody = source.slice(fnIndex, fnIndex + windowSize);
    assert.ok(fnBody.includes('continuousRoutineSummary: "1"'));
    const continuousBlockIndex = fnBody.indexOf("if (continuousOutcome.isContinuous)");
    const continuousBlock = fnBody.slice(continuousBlockIndex, continuousBlockIndex + 500);
    assert.ok(continuousBlock.includes("if (!continuousOutcome.nextTaskInPeriod)") || continuousBlock.includes("if (continuousOutcome.nextTaskInPeriod)"), "must branch on whether a next task remains");
  });

  test(`${name} never navigates to the smiling-exercise screen (post-task-reward) when the outcome is continuous`, () => {
    const fnIndex = source.indexOf(fnStart);
    const fnBody = source.slice(fnIndex, fnIndex + windowSize);
    const continuousBlockIndex = fnBody.indexOf("if (continuousOutcome.isContinuous)");
    const returnIndex = fnBody.indexOf("return;", continuousBlockIndex);
    const continuousBlock = fnBody.slice(continuousBlockIndex, returnIndex);
    assert.ok(!continuousBlock.includes("post-task-reward"), "the continuous branch must return before ever reaching the post-task-reward navigation");
  });
}

test("ActiveTaskScreen's continuous branch navigates DIRECTLY to the next task in the period (router.replace), skipping reflect entirely, when one remains", () => {
  const fnIndex = activeTaskScreen.indexOf("async function handleComplete()");
  const fnBody = activeTaskScreen.slice(fnIndex, fnIndex + 11500);
  assert.ok(fnBody.includes('router.replace({ pathname: "/tasks/[id]", params: { id: continuousOutcome.nextTaskInPeriod.id } });'));
});

// --- Incomplete routines resume without losing progress ---

test("the 'next task in period' calculation (arc/dailyRoutine.ts's resolveNextContinuousTaskInPeriod) is recomputed fresh from live Task/completion data every time -- there is no separate 'routine progress' record that could desync or need resuming", () => {
  assert.ok(!activeTaskScreen.includes("RoutineProgress"), "no separate progress-tracking entity exists for continuous routines -- completion state lives on the Tasks/TaskOccurrenceCompletion themselves, already durable and already resumable");
});

// --- Spaced routines: unaffected, exact pre-existing behavior ---

// ARC Reminders task, requirement 8: ActiveTaskScreen's own non-continuous
// fallback no longer force-navigates to reflect at all -- it records the
// reward/sound itself (same as the continuous branch above already did)
// and recomputes the one transition notification instead, staying on
// screen so the pre-existing "המשימה הושלמה" block can render in place.
test("ActiveTaskScreen's non-continuous fallback (isContinuous false) records the reward/sound and recomputes the transition notification instead of navigating to reflect", () => {
  const fnIndex = activeTaskScreen.indexOf("async function handleComplete()");
  const continuousBlockIndex = activeTaskScreen.indexOf("if (continuousOutcome.isContinuous) {", fnIndex);
  const afterContinuousBlockIndex = activeTaskScreen.indexOf("return;\n    }\n", continuousBlockIndex);
  const afterContinuousBlock = activeTaskScreen.slice(afterContinuousBlockIndex, afterContinuousBlockIndex + 1500);
  assert.ok(afterContinuousBlock.includes("await recordSilentTaskCompletionReward(task.id, new Date());"));
  assert.ok(afterContinuousBlock.includes("await recomputeTaskTransitionNotification(task.id);"));
  assert.ok(!afterContinuousBlock.includes('router.replace({ pathname: "/tasks/[id]/reflect"'), "the non-continuous fallback must never force-navigate to reflect any more");
});

// --- The one summary reflection at the end of a continuous routine ---

// Unified ARC & Productivity Update task, requirement 9 ("one
// combined smile-reward experience at the end"): continuousRoutineSummary
// now ALSO opens the shared post-task-reward screen (never straight
// home any more), passing the routine's own combined smile total
// through combinedSmiles -- for BOTH the save and skip buttons, since
// both still call this same goToPostTaskReward function.
test("SessionReflectionScreen's continuousRoutineSummary flag opens the SAME shared post-task-reward screen every other completion path uses, passing the routine's combined smile total through, for BOTH its save and skip buttons (both call goToPostTaskReward)", () => {
  const fnIndex = reflectionScreen.indexOf("function goToPostTaskReward()");
  const fnBody = reflectionScreen.slice(fnIndex, fnIndex + 500);
  assert.ok(fnBody.includes("if (continuousRoutineSummary) {"));
  assert.ok(fnBody.includes('pathname: "/tasks/[id]/post-task-reward"'));
  assert.ok(fnBody.includes('source: "today"'));
  assert.ok(fnBody.includes("combinedSmiles"));
});

test("a normal (non-continuous) reflection is completely unaffected -- continuousRoutineSummary defaults to false and still opens the smiling-exercise screen", () => {
  assert.ok(reflectionScreen.includes("continuousRoutineSummary = false"));
  assert.ok(reflectionScreen.includes('router.replace({ pathname: "/tasks/[id]/post-task-reward", params: { id: taskId } });'));
});

test("the reflect route passes continuousRoutineSummary straight through from its own query param", () => {
  assert.ok(reflectRoute.includes('continuousRoutineSummary === "1"'));
});

// MethodUnify Stage 29 (mandatory removal pass) deleted
// build/RoutineSetupScreen.tsx, the only UI that ever called
// setPeriodRoutineMode -- it was already unreachable from real
// navigation (only build/DailyScheduleScreen.tsx, itself already dead,
// ever linked to it) before this pass, so this is not a new
// regression. The underlying data/logic this screen edited is
// untouched: a pre-existing DailyRoutineTemplate with a period already
// set to "continuous" keeps working exactly as before (grandfathered),
// read by data/dailyRoutine.ts's resolveContinuousRoutineOutcome
// (tested above) exactly as it always was. Only editing that setting
// for NEW tasks is gone, and no current screen ever assigns a new task
// a non-null routinePeriodId any more (arc/tasks.ts defaults it to
// null) -- the ad-hoc ContinuousRoutineGroup mechanism tested
// elsewhere is the real, current replacement.
