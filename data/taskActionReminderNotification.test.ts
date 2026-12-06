import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/taskActionReminderNotification.test.ts
 *
 * ARCHI -- Unified ARC Simplification, Stage 4: real generalization of
 * the renamed data/taskMemoryReminderNotification.ts onto
 * Task.actionTriggerText/actionReactionText/actionReminderEnabled.
 * Source-text regression guard, same convention as every other
 * notifee-backed module in this app (importing this module pulls in
 * @notifee/react-native and expo-router, which pull in react-native
 * itself -- not callable from a plain `node --test` run).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/taskActionReminderNotification.ts");

test("buildTaskActionReminderBody builds the exact 'כש<trigger>, תזכור <action>.' template from the task's own fields", () => {
  assert.ok(module_.includes("export function buildTaskActionReminderBody(triggerText: string, reactionText: string): string {"));
  assert.ok(module_.includes("return `כש${triggerText}, תזכור ${reactionText}.`;"));
});

test("a qualifying entry requires actionReminderEnabled AND both actionTriggerText/actionReactionText set -- never just one of the three -- resolved via the identity-shared resolveEffectiveTaskArcBehaviourFields (TaskIdentity Stage 3), never the deprecated Task fields directly", () => {
  assert.match(module_, /import\s*\{[\s\S]*?resolveEffectiveTaskArcBehaviourFields[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskArcBehaviourSettings\.ts["']/);
  const fnIndex = module_.indexOf("function taskQualifiesForActionReminder(");
  const fnBody = module_.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings)"));
  assert.ok(fnBody.includes("effective.actionReminderEnabled && !!effective.actionTriggerText && !!effective.actionReactionText"));
});

test("armTaskActionReminderAlarm re-arms the soonest qualifying entry's (start - 5min) moment via a single deterministic trigger id, cancelling any previous arm first -- no ArcGymMemoryExercise join anymore", () => {
  const fnIndex = module_.indexOf("async function armTaskActionReminderAlarm(");
  const fnBody = module_.slice(fnIndex, fnIndex + 1400);
  assert.ok(fnBody.includes("await cancelArmedTaskActionReminderAlarm();"));
  assert.ok(fnBody.includes("taskQualifiesForActionReminder(entry, allSettings)"));
  assert.ok(fnBody.includes('id: TASK_MEMORY_REMINDER_ARM_ID'));
  assert.ok(!module_.includes("import type { ArcGymMemoryExercise }"));
  assert.ok(!module_.includes("loadArcGymMemoryExercises"));
  assert.ok(!module_.includes("entry.task.linkedArcGymMemoryExerciseIds"));
});

test("REMINDER_LEAD_MINUTES is still exactly 5, same lead time as before this rename", () => {
  assert.ok(module_.includes("const REMINDER_LEAD_MINUTES = 5;"));
});

test("displayTaskMemoryReminderForTask re-reads the task fresh and is a silent no-op for a missing or non-qualifying task -- never a stale/empty notification", () => {
  const fnIndex = module_.indexOf("export async function displayTaskMemoryReminderForTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("if (!task) return;"));
  assert.ok(fnBody.includes("if (!effective.actionReminderEnabled || !effective.actionTriggerText || !effective.actionReactionText) return;"));
  assert.ok(fnBody.includes("buildTaskActionReminderBody(effective.actionTriggerText, effective.actionReactionText)"));
});

test("recomputeTaskMemoryReminderNotification (name kept for minimal call-site churn) re-resolves today's plan and re-arms, never displaying anything itself", () => {
  const fnIndex = module_.indexOf("export async function recomputeTaskMemoryReminderNotification(");
  const fnBody = module_.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes("await armTaskActionReminderAlarm(scheduled, now);"));
});

test("handleTaskMemoryReminderAlarmFired and the notification-press handler are both still exported and functional (not inert)", () => {
  assert.ok(module_.includes("export async function handleTaskMemoryReminderAlarmFired(taskId: string, now: Date = new Date()): Promise<void> {"));
  assert.ok(module_.includes("await displayTaskMemoryReminderForTask(taskId, now);"));
  assert.ok(module_.includes("export async function handleTaskMemoryReminderNotificationEvent(event: Event): Promise<void> {"));
  assert.ok(!module_.includes("Inert:"));
});

test("handleTaskMemoryReminderNotificationEvent routes to /tasks/[id]/arc-behaviour when the task's own IDENTITY STILL qualifies at tap time (re-fetched fresh, resolved via resolveEffectiveTaskArcBehaviourFields), falling back to the ordinary /tasks/[id] open otherwise", () => {
  const fnIndex = module_.indexOf("export async function handleTaskMemoryReminderNotificationEvent(event: Event): Promise<void> {");
  const fnBody = module_.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("const task = await getTask(taskId);"));
  assert.ok(fnBody.includes("resolveEffectiveTaskArcBehaviourFields(task, allSettings)"));
  assert.ok(fnBody.includes("if (effective?.actionTriggerText && effective?.actionReactionText) {"));
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId } });'));
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]", params: { id: taskId } });'), "the fallback open must still exist for a task that no longer qualifies");
});

test("every call site across the app imports from the renamed file path, never the old one", () => {
  const callSites = [
    "data/taskAlarm.ts",
    "data/scheduleDependentNotifications.ts",
    "build/FlexibleDailyScreen.tsx",
    "build/TaskEditorScreen.tsx",
    "live/ActiveTaskScreen.tsx",
    "live/TaskMoveConfirmationScreen.tsx",
  ];
  for (const relativePath of callSites) {
    const source = readSource(relativePath);
    assert.ok(source.includes("taskActionReminderNotification.ts"), `${relativePath} must import from the renamed file`);
    assert.ok(!source.includes('"./taskMemoryReminderNotification.ts"') && !source.includes('"../data/taskMemoryReminderNotification.ts"'), `${relativePath} must not still import the old file path`);
  }
});
