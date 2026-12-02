import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/emotionalCheckInRouting.test.ts
 *
 * Unified Emotional Check-In and Task Postponement System: this module
 * depends on expo-router's `router` and data/storage.ts's AsyncStorage-
 * backed loaders, so (same convention as data/taskAlarm.test.ts and
 * data/floatingTimerOverlay.test.ts) it isn't executed directly with
 * `node --test` -- this is a source-text regression guard for the
 * wiring itself. The real DECISION logic it calls into
 * (arc/tasks.ts's findActiveTask, arc/dailyPlan.ts's
 * resolveCurrentTaskState) has its own genuine, fully-executed unit
 * tests in arc/tasks.test.ts and arc/dailyPlan.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/emotionalCheckInRouting.ts");

test("Unified ARC Simplification: openFullArc/openShortenedArc are fully removed -- zero remaining real callers once every smiley check-in surface was replaced by a single 'קשה לפעול' action opening /act-now", () => {
  assert.ok(!module_.includes("export async function openFullArc("));
  assert.ok(!module_.includes("export async function openShortenedArc("));
});

test("required test 6 (Next Task selection): resolveAndOpenNextTask checks an already-active task FIRST, before ever resolving today's Flexible Daily Timetable", () => {
  const fnIndex = module_.indexOf("export async function resolveAndOpenNextTask(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\nexport ", fnIndex + 50));
  const activeCheckIndex = fnBody.indexOf("findActiveTask(tasks)");
  const planIndex = fnBody.indexOf("resolveDailyPlan(");
  assert.ok(activeCheckIndex !== -1 && planIndex !== -1 && activeCheckIndex < planIndex, "the active-task short-circuit must be checked before the daily plan is ever resolved");
});

test("required test 6 continued: a next task found in the daily plan is opened WITHOUT autoStart -- 'open the task without automatically starting its timer'", () => {
  assert.ok(!module_.includes('autoStart: "1"'), "this module must never pass autoStart -- opening a task here is never the same as starting it");
  // Unified ARC Simplification: ARC Result is removed, so resolved
  // real tasks now go through the plain navigateToTask helper (which
  // itself opens "/tasks/[id]" verbatim), never a bare navigateTo call.
  assert.ok(module_.includes("await navigateToTask(target.task.id, options);"));
});

test("required test 6 continued: when no active task and no actionable entry exists, falls back to Home ('/') -- today's own planning screen, never a dead end", () => {
  const fnIndex = module_.indexOf("export async function resolveAndOpenNextTask(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('navigateTo("/", options)'));
});

test("required test 6 continued: resolveAndOpenNextTask resolves the SAME Flexible Daily Timetable recipe (tasks/overrides/completions/weekday settings/date overrides -> resolveDailyPlan -> applyScheduleMode) that build/FlexibleDailyScreen.tsx's own reload() already uses -- never a second, parallel 'what's next' engine", () => {
  assert.ok(module_.includes("resolveEffectiveScheduleMode(weekday, dateLocal, weekdaySettings, dateModeOverrides)"));
  assert.ok(module_.includes("resolveDailyPlan(tasks, overrides, completions, dateLocal, dateObj)"));
  assert.ok(module_.includes("applyScheduleMode(plan, effectiveMode)"));
});

test("Weekly/Flexible-Daily/ARC-LIVE task-sync fix: resolveAndOpenNextTask reads the one central resolveCurrentTaskState, never the superseded resolveNextActionableTask, so it can never propose a task whose own window has already passed", () => {
  assert.ok(module_.includes("resolveCurrentTaskState(scheduled, new Date(), null, null)"), "must resolve current/next through the one shared decision");
  assert.ok(module_.includes("const target = current ?? next;"), "prefers whatever is genuinely current right now, falling back to the nearest not-yet-started entry");
  assert.ok(!module_.includes("resolveNextActionableTask"), "the superseded function must no longer be called here");
});

test("required test 14 (no duplicated ARC sessions): Full/Shortened ARC both route through the ONE existing /tasks/[id]/arc screen -- this module never constructs or writes a NewArcLiveSessionState itself, so the existing resume/conflict logic (live/NewArcLiveScreen.tsx's own reload()) is always what decides resume-vs-fresh, never bypassed", () => {
  assert.ok(!module_.includes("NewArcLiveSessionState"));
  assert.ok(!module_.includes("createNewArcLiveSessionState"));
  assert.ok(!module_.includes("saveNewArcLiveSession"));
});

test("required test 12 (no premature postponement recording) + required test 13 (preserving the smile reward system): this module never records a postponement and never touches the smile-reward state -- choosing a check-in option is never itself a postponement or a reward event", () => {
  assert.ok(!module_.includes("recordPostponement"));
  assert.ok(!module_.includes("postTaskRewards"));
  assert.ok(!module_.includes("PostTaskRewardsState"));
});

test("required test 11 (preserving recurring weekly templates): this module only ever READS weekly schedule-mode settings to resolve today's effective plan -- it never saves/writes the weekly template or weekly schedule-mode settings themselves", () => {
  assert.ok(module_.includes("loadWeeklyScheduleModeSettings"));
  assert.ok(!module_.includes("saveWeeklyScheduleModeSettings"));
  assert.ok(!module_.includes("setWeekdayScheduleMode"));
});

test("required test 16 (preserving active timers): this module never reads or writes a TaskTimerRun -- resolving/opening a route is never itself a pause/resume/stop action; that stays entirely live/ActiveTaskScreen.tsx's/live/NewArcLiveScreen.tsx's own existing job once the target screen itself loads", () => {
  assert.ok(!module_.includes("TaskTimerRun"));
  assert.ok(!module_.includes("loadTaskTimerRun"));
  assert.ok(!module_.includes("saveTaskTimerRun"));
});

test("required test 17 (correct navigation back to Task LIVE): a real taskId passed in (never resolved fresh) is used VERBATIM for ARC Urge -- a caller's own known task is never silently swapped for the active/standalone resolution", () => {
  const urgeArcIndex = module_.indexOf("export async function openUrgeArc(");
  const urgeArcBody = module_.slice(urgeArcIndex, module_.indexOf("\n}", urgeArcIndex));
  assert.ok(urgeArcBody.includes("const id = taskId ?? (await resolveHomeCheckInTaskId());"), "a non-null taskId must short-circuit resolveHomeCheckInTaskId entirely, via ??");
});

test("widget navigation (archi://check-in) requests `replace: true` so its own momentary stub screen never duplicates navigation history -- every other caller (Home, Postponement) keeps the ordinary push", () => {
  assert.ok(module_.includes("interface NavigateOptions"));
  assert.ok(module_.includes("router.replace(target);"));
  assert.ok(module_.includes("router.push(target);"));
});

test("resolveHomeCheckInTaskId links to the already-active task when one exists, falling back to the standalone sentinel -- never inventing a task, matching 'preserve the existing active task' and the existing emotion-only standalone completion path", () => {
  const fnIndex = module_.indexOf("export async function resolveHomeCheckInTaskId(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes("findActiveTask(tasks)?.id ?? STANDALONE_ARC_TASK_ID"));
});

test("handleEmotionalCheckInChoice is the one shared dispatcher left -- only 'urge'/'next_task' remain after Unified ARC Simplification removed the old full_arc/shortened_arc smiley choices entirely", () => {
  const fnIndex = module_.indexOf("export async function handleEmotionalCheckInChoice(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('if (choice === "urge") return openUrgeArc(taskId, options);'), "ARCHI -- Two Additions to the Existing Floating Cube task: the independent 'דחף' choice routes to openUrgeArc");
  assert.ok(fnBody.includes("return resolveAndOpenNextTask(options);"));
  assert.ok(!fnBody.includes("full_arc") && !fnBody.includes("shortened_arc"));
});

// --- ARCHI -- Unified Final Specification task, section 1 (combined "מחשבה / דחף" shortcut) ---

test("openUrgeArc opens the SAME /tasks/[id]/arc route as openFullArc (spontaneous=1 -- a fresh, ad-hoc Full ARC session, never a planned draft or a second engine), with exactly one extra param -- skipEmotionSelection=1", () => {
  const fnIndex = module_.indexOf("export async function openUrgeArc(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('const params: Record<string, string> = { id, spontaneous: "1", skipEmotionSelection: "1" };'));
  assert.ok(fnBody.includes('navigateTo({ pathname: "/tasks/[id]/arc", params }, options);'));
});

test("openUrgeArc resolves the id with the EXACT SAME rule openFullArc/openShortenedArc already use -- a real taskId used verbatim (so it's available regardless of whether a task is active, paused, or not started), else resolveHomeCheckInTaskId()", () => {
  const fnIndex = module_.indexOf("export async function openUrgeArc(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes("const id = taskId ?? (await resolveHomeCheckInTaskId());"));
});

// --- ARCHI -- Remove Mini ARC / Add Time Rating & Short-Depth Tracks task ---

test("openMiniOrFullArcChoice is fully removed -- the Mini-vs-Full-ARC choice screen no longer exists as an entry point anywhere", () => {
  assert.ok(!module_.includes("export async function openMiniOrFullArcChoice("));
  assert.ok(!module_.includes("/arc-mini-or-full-choice"));
});

test("openUrgeArc threads morningFlowCheckIn through to its own params, same convention it always used", () => {
  const fnIndex = module_.indexOf("export async function openUrgeArc(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('if (options.morningFlowCheckIn) params.morningFlowCheckIn = "1";'));
});

// --- ARCHI -- Replan Time task ---

test("Unified ARC Simplification: NavigateOptions' returnToReplan field is fully removed -- live/ReplanTimeScreen.tsx no longer routes through this module at all (see the next test)", () => {
  assert.ok(!module_.includes("returnToReplan"));
});

test("required: live/ReplanTimeScreen.tsx's own single 'קשה לפעול' button opens the new unified Act Now flow (/act-now) directly -- never a second, separately-authored ARC-routing mechanism", () => {
  const replanScreen = readSource("live/ReplanTimeScreen.tsx");
  assert.ok(replanScreen.includes('router.push("/act-now");'));
  assert.ok(!replanScreen.includes("handleEmotionalCheckInChoice"));
});

test("required: openUrgeArc never forwards returnToReplan -- the combined מחשבה/דחף shortcut is not one of Replan's own 3 smileys", () => {
  const fnIndex = module_.indexOf("export async function openUrgeArc(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(!fnBody.includes("returnToReplan"));
});

test("required: resolveAndOpenNextTask ('😄 מעולה') never reads/forwards returnToReplan -- it always resolves its own target fresh, exactly like every other unused NavigateOptions field there", () => {
  const fnIndex = module_.indexOf("export async function resolveAndOpenNextTask(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\nexport async function handleEmotionalCheckInChoice", fnIndex));
  assert.ok(!fnBody.includes("returnToReplan"));
});

// Unified ARC Simplification: ARC Emotion/ARC Motivation (and their
// hasSpecializedTarget/navigateToArcEmotionHome redirect machinery) are
// removed entirely -- a plain check-in now always builds /tasks/[id]/arc
// params directly again, restoring pre-ARC-Emotion behavior.
test("hasSpecializedTarget/navigateToArcEmotionHome are fully removed -- a plain check-in never redirects to a now-deleted ARC Emotion home", () => {
  assert.ok(!module_.includes("function hasSpecializedTarget("));
  assert.ok(!module_.includes("function navigateToArcEmotionHome("));
  assert.ok(!module_.includes("/arc-emotion"));
});
