import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/needArcPreTaskNotification.test.ts
 *
 * TaskIdentity Stage 3: source-text regression guard for
 * data/needArcPreTaskNotification.ts -- same convention as every other
 * notifee-backed module in this app (importing this module pulls in
 * @notifee/react-native and expo-router, which pull in react-native
 * itself -- not callable from a plain `node --test` run). Covers the
 * module's switch from reading Task.needArcPreTaskMinutesBefore
 * directly to resolving it via the identity-shared
 * TaskArcBehaviourSettings (arc/taskArcBehaviourSettings.ts).
 *
 * EntryUpgrade task: eligibility is now generalized to every scheduled
 * task (the old `taskQualifiesForNeedArcPreTaskAlert`/linked-exercise
 * requirement is gone entirely) -- resolveEffectiveNeedArcPreTaskLeadMinutes
 * (arc/taskArcBehaviourSettings.ts) is the one function both
 * resolveFireDate and displayNeedArcPreTaskAlertForTask now use.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/needArcPreTaskNotification.ts");

test("resolveFireDate resolves the lead time via the identity-shared resolveEffectiveNeedArcPreTaskLeadMinutes/resolveEffectiveTaskArcBehaviourFields, never the deprecated Task.needArcPreTaskMinutesBefore field directly, and taskQualifiesForNeedArcPreTaskAlert (the old linked-exercise gate) no longer exists at all", () => {
  assert.match(module_, /import\s*\{[\s\S]*?resolveEffectiveNeedArcPreTaskLeadMinutes[\s\S]*?resolveEffectiveTaskArcBehaviourFields[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskArcBehaviourSettings\.ts["']/);
  assert.ok(!module_.includes("entry.task.needArcPreTaskMinutesBefore"), "must never read the deprecated Task field directly any more");
  assert.ok(!module_.includes("taskQualifiesForNeedArcPreTaskAlert"), "the old linked-exercise eligibility gate must be fully removed -- resolveFireDate alone decides qualification now");
  assert.ok(!module_.includes("savedArcExercisesForTask"), "no SavedArcExercise lookup of any kind should remain in this module");

  const fireDateFnIndex = module_.indexOf("function resolveFireDate(");
  const fireDateFnBody = module_.slice(fireDateFnIndex, fireDateFnIndex + 500);
  assert.ok(fireDateFnBody.includes("resolveEffectiveNeedArcPreTaskLeadMinutes(resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings), NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES)"));
});

test("armNeedArcPreTaskAlarm loads TaskArcBehaviourSettings once per pass and threads it through fire-date resolution alone -- no separate qualification pass, no SavedArcExercise load at all any more", () => {
  const fnIndex = module_.indexOf("async function armNeedArcPreTaskAlarm(");
  const fnBody = module_.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("const allSettings = await loadTaskArcBehaviourSettings();"));
  assert.ok(fnBody.includes("resolveFireDate(entry, allSettings, now)"));
  assert.ok(!fnBody.includes("loadSavedArcExercises"));
});

test("displayNeedArcPreTaskAlertForTask re-reads the task fresh, resolves its identity's effective lead time (generalized -- no linked-exercise requirement), and is a silent no-op for a missing or explicitly-disabled task", () => {
  const fnIndex = module_.indexOf("export async function displayNeedArcPreTaskAlertForTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("if (!task) return;"));
  assert.ok(fnBody.includes("resolveEffectiveNeedArcPreTaskLeadMinutes(resolveEffectiveTaskArcBehaviourFields(task, allSettings), NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES) === null"));
});

test("the generalized NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES constant is exported and set to 5, matching the user's own spec", () => {
  assert.ok(module_.includes("export const NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES = 5;"));
});

test("the notification's tap target (handleNeedArcPreTaskAlertEvent) now opens the new three-way chooser, never straight into ARC Act", () => {
  const fnIndex = module_.indexOf("export async function handleNeedArcPreTaskAlertEvent(");
  const fnBody = module_.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('router.push({ pathname: "/task-pre-action-choice", params: { taskId } });'));
  assert.ok(!fnBody.includes('"/act-now"'), "must never jump straight into ARC Act any more");
});

test("the per-INSTANCE alert state (NeedArcPreTaskAlertState) is still keyed by the Task row's own id, never the shared taskIdentityId -- each occurrence gets its own independent alert even though the lead-time SETTING is identity-shared", () => {
  assert.ok(module_.includes("await saveNeedArcPreTaskAlertState({ taskId, armedAt: now.toISOString() });"));
});

test("recomputeNeedArcPreTaskAlert/clearNeedArcPreTaskAlert/the fired-alarm and notification-press handlers are all still exported and functional", () => {
  assert.ok(module_.includes("export async function recomputeNeedArcPreTaskAlert(now: Date = new Date()): Promise<void> {"));
  assert.ok(module_.includes("export async function clearNeedArcPreTaskAlert(): Promise<void> {"));
  assert.ok(module_.includes("export async function handleNeedArcPreTaskAlarmFired(taskId: string, now: Date = new Date()): Promise<void> {"));
  assert.ok(module_.includes("export async function handleNeedArcPreTaskAlertEvent(event: Event): Promise<void> {"));
});

test("bug fix: recomputeNeedArcPreTaskAlert clears the currently-persisted NeedArcPreTaskAlertState before re-arming the next one, whenever its own task is deleted, already completed, or no longer part of today's schedule -- otherwise an alert fired for a task the trainee finished (or postponed) some OTHER way than tapping it stayed stuck on the floating overlay's own orange banner forever, even once a genuinely different task became current", () => {
  const fnIndex = module_.indexOf("export async function recomputeNeedArcPreTaskAlert(now: Date = new Date()): Promise<void> {");
  assert.ok(fnIndex !== -1);
  const fnBody = module_.slice(fnIndex, fnIndex + 1450);
  assert.ok(fnBody.includes("const scheduled = await resolveTodaysScheduledPlan(now);"));
  assert.ok(fnBody.includes("const currentAlert = await loadNeedArcPreTaskAlertState();"));
  assert.ok(fnBody.includes("const alertedTask = await getTask(currentAlert.taskId);"));
  assert.ok(fnBody.includes("const stillScheduledToday = scheduled.some((entry) => entry.task.id === currentAlert.taskId);"));
  assert.ok(fnBody.includes('if (!alertedTask || alertedTask.status === "completed" || !stillScheduledToday) {'));
  assert.ok(fnBody.includes("await clearNeedArcPreTaskAlert();"));
  assert.ok(fnBody.includes("await armNeedArcPreTaskAlarm(scheduled, now);"));
  assert.ok(module_.includes('import { clearNeedArcPreTaskAlertState, getTask, loadNeedArcPreTaskAlertState, loadTaskArcBehaviourSettings, saveNeedArcPreTaskAlertState } from "./storage.ts";'));
});
