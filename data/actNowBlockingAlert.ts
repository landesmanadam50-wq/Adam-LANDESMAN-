/**
 * data/actNowBlockingAlert.ts
 *
 * ARCHI -- Unified ARC Simplification, Stage 4: the new, more assertive
 * "לפעול עכשיו" blocking alert -- a 5-second ring (sound+vibration)
 * plus a full-screen "קשה לפעול" overlay, triggered when (a) a
 * scheduled task's start time passes with nothing started, or (b) the
 * trainee exits the app mid-task without that task being marked
 * "happens on the phone" (Task.taskIsOnPhone).
 *
 * Built entirely on the EXISTING notifee/alarm stack -- never a new
 * WindowManager overlay: `buildAlarmAndroidConfig` (data/taskAlarm.ts)
 * for the loud, full-screen-capable notification content;
 * `startRinging`/`stopRinging` (data/taskAlarmSound.ts) for the
 * sustained ring; data/taskAlarm.ts's own ONE registered
 * `registerForegroundService` handler, extended with one new "kind"
 * branch (`actNowBlock`) that gives this alert its own short, 5-second
 * ring timeout, parallel to the existing `taskTimerEnd` kind's own
 * short-timeout branch -- never the generic 2-minute task-alarm ring.
 *
 * Unlike the task-start alarm (which arms a SILENT placeholder first,
 * then upgrades to loud only once a busy check clears -- required
 * because Android's startForeground() needs an immediate notification
 * before any async check can run), this alert's own busy/"never fire"
 * gate (`resolveShouldBlockForTask` below) is evaluated BEFORE ever
 * displaying anything, by the two trigger funnels that call
 * `displayActNowBlockingAlert` directly (live/ActiveTaskScreen.tsx's
 * own already-running AppState listener for the app-exit trigger;
 * data/taskNotStartedNotification.ts's own already-armed silent
 * trigger's fire handler for the not-started trigger) -- so this
 * module never needs the silent-then-upgrade dance itself.
 *
 * Platform limitation, stated plainly rather than overpromised: Android
 * gives a normal (non-device-owner, non-accessibility-service) app NO
 * way to truly block the home button, recents, or the notification
 * shade. This alert nags/re-surfaces insistently (the full-screen
 * screen it opens re-posts itself if backgrounded while still "owed"),
 * it does not achieve true OS-level lockout.
 */

import notifee, { EventType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { resolveCurrentTaskState } from "../arc/dailyPlan.ts";
import { isNewArcLiveSessionStale } from "../arc/newArcLiveTypes.ts";
import { resolveTodaysScheduledPlan } from "./dailyPlan.ts";
import { isScreenLockedOrOffAsync } from "./floatingTimerOverlay.ts";
import {
  clearActNowBlockingAlertState,
  getTask,
  loadActNowBlockingAlertState,
  loadActNowSmallActionTimerRun,
  loadNewArcLiveSession,
  loadTaskTimerRun,
  saveActNowBlockingAlertState,
} from "./storage.ts";
import type { ActNowBlockingAlertState } from "./storage.ts";
import { ensureNotifeePermissionAsync, ensureTaskAlarmChannelAsync, TASK_ALARM_CHANNEL_ID } from "./alarmChannel.ts";
import { stopRinging } from "./taskAlarmSound.ts";
import { buildAlarmAndroidConfig, endForegroundServiceForId } from "./taskAlarm.ts";

export const ACT_NOW_BLOCK_NOTIFICATION_ID = "archi-act-now-block";
/** User's own explicit spec: a 5-second buzz, never the generic 2-minute task-alarm ring. */
export const ACT_NOW_BLOCK_RING_TIMEOUT_MS = 5 * 1000;
const ACT_NOW_BLOCK_KIND = "actNowBlock";

/**
 * The one shared gate both trigger funnels call before ever displaying
 * anything. `trigger` distinguishes the two named "never fire" rules
 * that only apply to one of the two triggers (taskIsOnPhone) from the
 * four that apply to both (screen off, already in an exercise, on a
 * planned break, task ended/cancelled).
 *
 * "Already in an exercise" is checked against the two real persisted
 * signals this codebase has for that: the old engine's own
 * NewArcLiveSessionState (loadNewArcLiveSession, the exact same
 * staleness-checked signal data/taskAlarm.ts's own
 * hasActiveTaskConflict already relies on) and the new Act Now flow's
 * own small-action timer (loadActNowSmallActionTimerRun) -- the new
 * flow's own mid-flow steps (live/ActNowFlowScreen.tsx) have no
 * persisted "in progress" marker of their own in this codebase today
 * (its session state is plain React state, not AsyncStorage-backed),
 * so that one specific window is not covered by this check; this is an
 * honest, known gap rather than a silently invented signal.
 */
export async function resolveShouldBlockForTask(task: Task, trigger: "not_started" | "left_app", now: Date = new Date()): Promise<boolean> {
  if (trigger === "left_app" && task.taskIsOnPhone) return false;
  if (task.status === "completed" || task.status === "archived") return false;
  if (await isScreenLockedOrOffAsync()) return false;

  const [arcSession, smallActionRun, scheduled, activeRun] = await Promise.all([
    loadNewArcLiveSession(),
    loadActNowSmallActionTimerRun(),
    resolveTodaysScheduledPlan(now),
    loadTaskTimerRun(),
  ]);
  if (arcSession && !isNewArcLiveSessionStale(arcSession, now)) return false;
  if (smallActionRun && smallActionRun.completedAt === null) return false;

  const { current } = resolveCurrentTaskState(scheduled, now, activeRun, null);
  if (current && current.task.calendarEntryKind === "break") return false;

  return true;
}

/**
 * Displays the real, loud, full-screen alert for this exact task and
 * arms the 5-second ring (via data/taskAlarm.ts's own shared foreground-
 * service handler, extended with the "actNowBlock" kind branch). Does
 * NOT re-check resolveShouldBlockForTask itself -- callers are expected
 * to have already checked it (both trigger funnels do), so a call here
 * always means "yes, show it now." Persists the "owed" state so the
 * full-screen screen's own re-launch-on-resume guard, and a fresh app
 * launch, can both tell the alert is still pending.
 */
export async function displayActNowBlockingAlert(task: Task, reason: "not_started" | "left_app", now: Date = new Date()): Promise<void> {
  try {
    await ensureNotifeePermissionAsync();
    await ensureTaskAlarmChannelAsync();
    await saveActNowBlockingAlertState({ taskId: task.id, reason, armedAt: now.toISOString() });
    await notifee.displayNotification({
      id: ACT_NOW_BLOCK_NOTIFICATION_ID,
      title: "לפעול עכשיו",
      body: task.title,
      data: { kind: ACT_NOW_BLOCK_KIND, taskId: task.id },
      android: buildAlarmAndroidConfig([], TASK_ALARM_CHANNEL_ID),
    });
  } catch (error) {
    console.error("displayActNowBlockingAlert failed", task.id, error);
  }
}

/**
 * Called from data/taskAlarm.ts's shared foreground-service handler's
 * own new 5-second-timeout branch for this kind, and directly by the
 * full-screen screen's "קשה לפעול"/emergency-exit buttons. Stops the
 * ring, cancels the notification, and clears the persisted "owed"
 * state -- the one place all three of those happen together, so a
 * re-launch-on-resume guard checking loadActNowBlockingAlertState can
 * never see a stale "still owed" after any of these paths runs.
 */
export async function clearActNowBlockingAlert(): Promise<void> {
  stopRinging();
  endForegroundServiceForId(ACT_NOW_BLOCK_NOTIFICATION_ID);
  try {
    await notifee.cancelNotification(ACT_NOW_BLOCK_NOTIFICATION_ID);
  } catch {
    // Best-effort -- nothing to cancel is not an error.
  }
  await clearActNowBlockingAlertState();
}

/** Non-throwing convenience for the full-screen screen's own mount check and AppState-resume guard. */
export async function resolveOwedActNowBlockingAlert(): Promise<ActNowBlockingAlertState | null> {
  return loadActNowBlockingAlertState();
}

/**
 * Routed in from data/taskAlarm.ts's shared handleTaskAlarmEvent
 * (data.kind === "actNowBlock") -- any press (a named action, if ever
 * added, or a bare tap/fullScreenAction) opens the full-screen "קשה
 * לפעול" screen for this exact task. Never auto-clears the alert itself
 * -- only that screen's own "קשה לפעול"/emergency-exit buttons do that,
 * via clearActNowBlockingAlert above.
 */
export async function handleActNowBlockingAlertEvent(event: Event): Promise<void> {
  if (event.type !== EventType.ACTION_PRESS && event.type !== EventType.PRESS) return;
  const data = event.detail.notification?.data;
  const taskId = typeof data?.taskId === "string" ? data.taskId : null;
  if (!taskId) return;
  router.push({ pathname: "/act-now-block", params: { taskId } });
}

/**
 * The not-started trigger funnel's own entry point
 * (data/taskNotStartedNotification.ts calls this instead of its old
 * quiet notification once resolveTaskNotStartedAlert reports a task is
 * due) -- re-checks the task still exists and re-verifies
 * resolveShouldBlockForTask itself (the time between the alert being
 * armed and actually firing can be long enough for the gate's own
 * answer to have changed), so a task started/completed/removed, or a
 * trainee who has since locked the screen, in that window is never
 * blocked retroactively.
 */
export async function fireActNowBlockingAlertForNotStartedTask(taskId: string, now: Date = new Date()): Promise<void> {
  const task = await getTask(taskId);
  if (!task) return;
  if (!(await resolveShouldBlockForTask(task, "not_started", now))) return;
  await displayActNowBlockingAlert(task, "not_started", now);
}
