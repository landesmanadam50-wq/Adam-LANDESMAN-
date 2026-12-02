import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/actNowBlockingAlert.test.ts
 *
 * ARCHI -- Unified ARC Simplification, Stage 4: source-text regression
 * guard for the new blocking "לפעול עכשיו" alert pipeline -- importing
 * this module pulls in @notifee/react-native and expo-router (which
 * pull in react-native itself), not callable from a plain `node --test`
 * run, same convention as every other notifee-backed module here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/actNowBlockingAlert.ts");
const taskAlarm = readSource("data/taskAlarm.ts");
const taskNotStarted = readSource("data/taskNotStartedNotification.ts");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const blockScreen = readSource("live/ActNowBlockScreen.tsx");
const blockRoute = readSource("app/act-now-block.tsx");
const layout = readSource("app/_layout.tsx");

test("resolveShouldBlockForTask never blocks when the task is marked taskIsOnPhone, but only for the left_app trigger -- the not_started trigger ignores that flag", () => {
  const fnIndex = module_.indexOf("export async function resolveShouldBlockForTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes('if (trigger === "left_app" && task.taskIsOnPhone) return false;'));
});

test("resolveShouldBlockForTask never blocks a completed/archived task, while the screen is locked/off, while an old-engine ARC session or the small-action timer is active, or while the trainee is on a planned break", () => {
  const fnIndex = module_.indexOf("export async function resolveShouldBlockForTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes('if (task.status === "completed" || task.status === "archived") return false;'));
  assert.ok(fnBody.includes("if (await isScreenLockedOrOffAsync()) return false;"));
  assert.ok(fnBody.includes("if (arcSession && !isNewArcLiveSessionStale(arcSession, now)) return false;"));
  assert.ok(fnBody.includes("if (smallActionRun && smallActionRun.completedAt === null) return false;"));
  assert.ok(fnBody.includes('if (current && current.task.calendarEntryKind === "break") return false;'));
});

test("displayActNowBlockingAlert persists the owed state and displays a loud, full-screen-capable notification on the real task alarm channel -- reusing buildAlarmAndroidConfig, never a hand-rolled config", () => {
  const fnIndex = module_.indexOf("export async function displayActNowBlockingAlert(");
  const fnBody = module_.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("await saveActNowBlockingAlertState({ taskId: task.id, reason, armedAt: now.toISOString() });"));
  assert.ok(fnBody.includes("android: buildAlarmAndroidConfig([], TASK_ALARM_CHANNEL_ID),"));
});

test("clearActNowBlockingAlert stops the ring, ends the foreground service, cancels the notification, and clears the persisted owed state -- the one place all four happen together", () => {
  const fnIndex = module_.indexOf("export async function clearActNowBlockingAlert(");
  const fnBody = module_.slice(fnIndex, fnIndex + 500);
  assert.ok(fnBody.includes("stopRinging();"));
  assert.ok(fnBody.includes("endForegroundServiceForId(ACT_NOW_BLOCK_NOTIFICATION_ID);"));
  assert.ok(fnBody.includes("await notifee.cancelNotification(ACT_NOW_BLOCK_NOTIFICATION_ID);"));
  assert.ok(fnBody.includes("await clearActNowBlockingAlertState();"));
});

test("fireActNowBlockingAlertForNotStartedTask re-verifies resolveShouldBlockForTask itself right before displaying, never trusting the arm-time decision retroactively", () => {
  const fnIndex = module_.indexOf("export async function fireActNowBlockingAlertForNotStartedTask(");
  const fnBody = module_.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('if (!(await resolveShouldBlockForTask(task, "not_started", now))) return;'));
  assert.ok(fnBody.includes('await displayActNowBlockingAlert(task, "not_started", now);'));
});

test("the 5-second ring cap is a real, fixed literal -- the user's own explicit spec -- not the generic 2-minute task-alarm ring", () => {
  assert.ok(module_.includes("export const ACT_NOW_BLOCK_RING_TIMEOUT_MS = 5 * 1000;"));
});

// --- data/taskAlarm.ts's own shared foreground-service/dispatcher extension ---

test("registerTaskAlarmForegroundService recognizes the actNowBlock kind, excludes it from isTaskStartAlarm (it carries a taskId for routing only, never a real task-start alarm), and gives it its own 5-second ring timeout that never cancels the notification itself", () => {
  assert.ok(taskAlarm.includes('const isActNowBlockAlarm = notification.data?.kind === "actNowBlock";'));
  assert.ok(taskAlarm.includes("const isTaskStartAlarm = taskId !== null && !isTimerEndAlarm && !isActNowBlockAlarm;"));
  const branchIndex = taskAlarm.indexOf("if (isActNowBlockAlarm) {");
  const branchBody = taskAlarm.slice(branchIndex, branchIndex + 700);
  assert.ok(branchBody.includes("stopRinging();"));
  assert.ok(branchBody.includes("stop();"));
  assert.ok(!branchBody.includes("cancelNotification"), "the ring stopping must never also cancel the still-owed alert's own notification");
});

test("handleTaskAlarmEvent routes the actNowBlock kind through the shared handleActNowBlockingAlertEvent, dynamically imported to avoid a static import cycle", () => {
  const branchIndex = taskAlarm.indexOf('if (data.kind === "actNowBlock") {');
  const branchBody = taskAlarm.slice(branchIndex, branchIndex + 250);
  assert.ok(branchBody.includes('const { handleActNowBlockingAlertEvent } = await import("./actNowBlockingAlert.ts");'));
  assert.ok(branchBody.includes("await handleActNowBlockingAlertEvent(event);"));
});

// --- The two trigger funnels, re-routed (never re-detected) ---

test("the not-started-on-time trigger reuses resolveTaskNotStartedAlert's own existing `due` decision and fires the blocking alert alongside the existing quiet notification, never a second, re-derived overdue check", () => {
  const fnIndex = taskNotStarted.indexOf("export async function recomputeTaskNotStartedNotification(");
  const fnBody = taskNotStarted.slice(fnIndex, fnIndex + 2400);
  assert.ok(fnBody.includes("await displayTaskNotStartedNotification(due, moveWindow, now);"));
  assert.ok(fnBody.includes("await fireActNowBlockingAlertForNotStartedTask(due.task.id, now);"));
});

test("the app-exit trigger shares the SAME isScreenLockedOrOffAsync check the existing proactive-support listener already does, then gates on resolveShouldBlockForTask before ever displaying the blocking alert", () => {
  const fnIndex = activeTaskScreen.indexOf('AppState.addEventListener("change"');
  const fnBody = activeTaskScreen.slice(fnIndex, fnIndex + 1300);
  assert.ok(fnBody.includes("isScreenLockedOrOffAsync().then((lockedOrOff) => {"));
  assert.ok(fnBody.includes("void displayProactiveSupportNotification(activeTaskId, new Date());"));
  assert.ok(fnBody.includes('resolveShouldBlockForTask(task, "left_app", now).then((shouldBlock) => {'));
  assert.ok(fnBody.includes('if (shouldBlock) void displayActNowBlockingAlert(task, "left_app", now);'));
});

// --- The new full-screen route itself ---

test("the /act-now-block route is registered with headerShown: false and renders ActNowBlockScreen with its taskId param", () => {
  assert.ok(layout.includes('<Stack.Screen name="act-now-block" options={{ title: "לפעול עכשיו", headerShown: false }} />'));
  assert.ok(blockRoute.includes('from "../live/ActNowBlockScreen.tsx"'));
  assert.ok(blockRoute.includes("<ActNowBlockScreen taskId={taskId} />"));
});

test("ActNowBlockScreen swallows the hardware back key while focused, re-checks whether the alert is still owed on every AppState resume (closing itself if not), and renders an always-present emergency-exit button in its own local error boundary BEFORE the rest of the screen's content", () => {
  assert.ok(blockScreen.includes('BackHandler.addEventListener("hardwareBackPress", () => true);'));
  assert.ok(blockScreen.includes('if (nextState !== "active") return;'));
  assert.ok(blockScreen.includes("if (!owed || owed.taskId !== taskId) router.back();"));
  const emergencyIndex = blockScreen.indexOf("<EmergencyExitBoundary>");
  const contentIndex = blockScreen.indexOf("<View style={styles.content}>");
  assert.ok(emergencyIndex !== -1 && contentIndex !== -1 && emergencyIndex < contentIndex, "the emergency-exit button must render before the rest of the screen's content");
  assert.ok(blockScreen.includes("getDerivedStateFromError()"), "the emergency-exit button has its own small local error boundary, separate from the rest of the screen");
});

test("tapping 'קשה לפעול' and the emergency-exit button both clear the alert first, then diverge -- one opens the real Act Now flow, the other just leaves", () => {
  const actNowIndex = blockScreen.indexOf("async function handleActNow()");
  const actNowBody = blockScreen.slice(actNowIndex, actNowIndex + 200);
  assert.ok(actNowBody.includes("await clearActNowBlockingAlert();"));
  assert.ok(actNowBody.includes('router.replace({ pathname: "/act-now", params: { taskId } });'));

  const exitIndex = blockScreen.indexOf("async function handleEmergencyExit()");
  const exitBody = blockScreen.slice(exitIndex, exitIndex + 200);
  assert.ok(exitBody.includes("await clearActNowBlockingAlert();"));
  assert.ok(exitBody.includes("router.back();"));
});

test("the screen's own on-screen copy states the Android platform limitation plainly -- this is not a true OS-level lockout", () => {
  assert.ok(blockScreen.includes("אנדרואיד לא מאפשר לאפליקציה לחסום לגמרי את הטלפון"));
});
