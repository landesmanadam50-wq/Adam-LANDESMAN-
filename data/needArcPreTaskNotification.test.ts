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
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/needArcPreTaskNotification.ts");

test("resolveFireDate and taskQualifiesForNeedArcPreTaskAlert resolve the lead time via the identity-shared resolveEffectiveTaskArcBehaviourFields, never the deprecated Task.needArcPreTaskMinutesBefore field directly", () => {
  assert.match(module_, /import\s*\{[\s\S]*?resolveEffectiveTaskArcBehaviourFields[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskArcBehaviourSettings\.ts["']/);
  assert.ok(!module_.includes("entry.task.needArcPreTaskMinutesBefore"), "must never read the deprecated Task field directly any more");

  const fireDateFnIndex = module_.indexOf("function resolveFireDate(");
  const fireDateFnBody = module_.slice(fireDateFnIndex, fireDateFnIndex + 400);
  assert.ok(fireDateFnBody.includes("resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings).needArcPreTaskMinutesBefore"));

  const qualifiesFnIndex = module_.indexOf("async function taskQualifiesForNeedArcPreTaskAlert(");
  const qualifiesFnBody = module_.slice(qualifiesFnIndex, qualifiesFnIndex + 500);
  assert.ok(qualifiesFnBody.includes("resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings).needArcPreTaskMinutesBefore === null"));
});

test("armNeedArcPreTaskAlarm loads TaskArcBehaviourSettings once per pass and threads it through both qualification and fire-date resolution", () => {
  const fnIndex = module_.indexOf("async function armNeedArcPreTaskAlarm(");
  const fnBody = module_.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("const allSettings = await loadTaskArcBehaviourSettings();"));
  assert.ok(fnBody.includes("taskQualifiesForNeedArcPreTaskAlert(entry, allExercises, allSettings)"));
  assert.ok(fnBody.includes("resolveFireDate(entry, allSettings, now)"));
});

test("displayNeedArcPreTaskAlertForTask re-reads the task fresh, resolves its identity's effective lead time, and is a silent no-op for a missing or non-qualifying task", () => {
  const fnIndex = module_.indexOf("export async function displayNeedArcPreTaskAlertForTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("if (!task) return;"));
  assert.ok(fnBody.includes("resolveEffectiveTaskArcBehaviourFields(task, allSettings).needArcPreTaskMinutesBefore === null"));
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
