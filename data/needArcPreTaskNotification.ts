/**
 * data/needArcPreTaskNotification.ts
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: schedules
 * the planned pre-task Need ARC practice -- a silent-arm + foreground-
 * service placeholder, cancel-then-rearm on every call, mirroring
 * data/taskActionReminderNotification.ts's own exact pattern. Differs
 * from that module in two ways: the lead time is per-task
 * (`Task.needArcPreTaskMinutesBefore`, arc/tasks.ts) rather than a
 * fixed constant, and eligibility additionally requires a linked
 * arc_behaviour-sourced SavedArcExercise for the task (set by
 * ArcBehaviourLiveScreen.tsx's own "Need ARC" choice) -- a task with
 * the lead time set but no exercise yet has nothing to practice.
 *
 * On fire, this persists a single-slot NeedArcPreTaskAlertState
 * (data/storage.ts) that the floating overlay's idle payload reads to
 * surface a dedicated alert row (arc/floatingTimerOverlayPayload.ts),
 * and additionally displays one ordinary (non-blocking, swipeable)
 * notifee notification as a backup channel for when the overlay is
 * off/unavailable. Both the overlay's own tap and the notification's
 * tap route through `clearNeedArcPreTaskAlert` before navigating to
 * `/act-now?taskId=X` (auto-prefilled from the task's own saved
 * exercise, per live/ActNowFlowScreen.tsx's existing mount-effect
 * lookup -- no new prefill code needed here), so the alert disappears
 * on entry and never reappears for that task occurrence.
 */

import notifee, { AlarmType, EventType, TriggerType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import type { ScheduledPlanEntry } from "../arc/dailyPlan.ts";
import { savedArcExercisesForTask } from "../arc/savedArcExercise.ts";
import { resolveEffectiveTaskArcBehaviourFields } from "../arc/taskArcBehaviourSettings.ts";
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import { resolveTodaysScheduledPlan } from "./dailyPlan.ts";
import { ALARM_FOREGROUND_SERVICE_TYPES, ensureNotifeePermissionAsync, ensureNotifeeReminderChannelAsync, NOTIFEE_REMINDER_CHANNEL_ID, SILENT_DELIVERY_CHANNEL_ID } from "./alarmChannel.ts";
import { clearNeedArcPreTaskAlertState, getTask, loadSavedArcExercises, loadTaskArcBehaviourSettings, saveNeedArcPreTaskAlertState } from "./storage.ts";

const NEED_ARC_PRE_TASK_ARM_ID = "archi-need-arc-pre-task-arm";
const NEED_ARC_PRE_TASK_NOTIFICATION_ID = "archi-need-arc-pre-task-notification";

/** `effectiveStartTime` is always a plain "HH:MM" clock time FOR TODAY -- same helper as data/taskActionReminderNotification.ts's own resolveEntryStartDate. */
function resolveEntryStartDate(entry: ScheduledPlanEntry, now: Date): Date | null {
  if (!entry.effectiveStartTime) return null;
  const [hoursText, minutesText] = entry.effectiveStartTime.split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
}

/** TaskIdentity Stage 3: the lead-time setting is now identity-shared (arc/taskArcBehaviourSettings.ts) -- resolveEffectiveTaskArcBehaviourFields prefers the real per-identity record, falling back to the task's own deprecated legacy field for an identity never yet migrated. */
function resolveFireDate(entry: ScheduledPlanEntry, allSettings: TaskArcBehaviourSettings[], now: Date): Date | null {
  const leadMinutes = resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings).needArcPreTaskMinutesBefore;
  if (leadMinutes === null) return null;
  const startDate = resolveEntryStartDate(entry, now);
  if (!startDate) return null;
  return new Date(startDate.getTime() - leadMinutes * 60 * 1000);
}

async function cancelArmedNeedArcPreTaskAlarm(): Promise<void> {
  try {
    await notifee.cancelTriggerNotification(NEED_ARC_PRE_TASK_ARM_ID);
  } catch {
    // Best-effort -- nothing to cancel is not an error.
  }
}

/** A task qualifies only once BOTH the lead time is set AND it has a linked, reusable Need ARC exercise -- a lead time alone has nothing to practice yet. */
async function taskQualifiesForNeedArcPreTaskAlert(
  entry: ScheduledPlanEntry,
  allExercises: Awaited<ReturnType<typeof loadSavedArcExercises>>,
  allSettings: TaskArcBehaviourSettings[]
): Promise<boolean> {
  if (resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings).needArcPreTaskMinutesBefore === null) return false;
  return savedArcExercisesForTask(allExercises, entry.task.taskIdentityId).some((exercise) => exercise.source === "arc_behaviour");
}

/**
 * Finds the soonest today-scheduled, qualifying entry and arms exactly
 * one silent placeholder trigger for it -- cancelling any previous arm
 * first, so there is never more than one armed at a time.
 */
async function armNeedArcPreTaskAlarm(scheduled: ScheduledPlanEntry[], now: Date): Promise<void> {
  await cancelArmedNeedArcPreTaskAlarm();

  const allExercises = await loadSavedArcExercises();
  const allSettings = await loadTaskArcBehaviourSettings();
  let soonest: { entry: ScheduledPlanEntry; fireAt: Date } | null = null;
  for (const entry of scheduled) {
    if (!(await taskQualifiesForNeedArcPreTaskAlert(entry, allExercises, allSettings))) continue;
    const fireAt = resolveFireDate(entry, allSettings, now);
    if (!fireAt || fireAt.getTime() <= now.getTime()) continue;
    if (!soonest || fireAt.getTime() < soonest.fireAt.getTime()) soonest = { entry, fireAt };
  }
  if (!soonest) return;

  try {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.createTriggerNotification(
      {
        id: NEED_ARC_PRE_TASK_ARM_ID,
        title: soonest.entry.task.title,
        body: "",
        data: { kind: "needArcPreTaskAlertArm", taskId: soonest.entry.task.id },
        android: {
          channelId: SILENT_DELIVERY_CHANNEL_ID,
          asForegroundService: true,
          foregroundServiceTypes: ALARM_FOREGROUND_SERVICE_TYPES,
          pressAction: { id: "default" },
        },
      },
      {
        type: TriggerType.TIMESTAMP,
        timestamp: soonest.fireAt.getTime(),
        alarmManager: { type: AlarmType.SET_ALARM_CLOCK },
      }
    );
  } catch (error) {
    console.error("armNeedArcPreTaskAlarm failed", error);
  }
}

/**
 * The one real-effect function once the arm actually fires -- re-reads
 * the task and its saved exercise fresh (never trusts stale arm-time
 * data), persists the alert state the floating overlay reads, and
 * displays the backup notification. A task that no longer qualifies
 * (lead time cleared, exercise deleted) is a silent no-op.
 */
export async function displayNeedArcPreTaskAlertForTask(taskId: string, now: Date = new Date()): Promise<void> {
  const task = await getTask(taskId);
  if (!task) return;
  const allSettings = await loadTaskArcBehaviourSettings();
  if (resolveEffectiveTaskArcBehaviourFields(task, allSettings).needArcPreTaskMinutesBefore === null) return;
  const allExercises = await loadSavedArcExercises();
  const hasExercise = savedArcExercisesForTask(allExercises, task.taskIdentityId).some((exercise) => exercise.source === "arc_behaviour");
  if (!hasExercise) return;

  await saveNeedArcPreTaskAlertState({ taskId, armedAt: now.toISOString() });

  try {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.displayNotification({
      id: NEED_ARC_PRE_TASK_NOTIFICATION_ID,
      title: task.title,
      body: "הגיע הזמן לתרגל Need ARC",
      data: { kind: "needArcPreTaskAlert", taskId: task.id },
      android: {
        channelId: NOTIFEE_REMINDER_CHANNEL_ID,
        pressAction: { id: "default" },
      },
    });
  } catch (error) {
    console.error("displayNeedArcPreTaskAlertForTask failed", taskId, error);
  }
}

/**
 * The one exported entry point every mutation site calls -- re-resolves
 * today's plan fresh and re-arms the soonest qualifying alert. Wired
 * into the existing recomputeAllScheduleDependentNotifications cascade
 * (data/scheduleDependentNotifications.ts), so every one of its own
 * existing call sites (task create/edit/postpone/complete) covers this
 * for free; also called directly wherever a task is deleted, and from
 * ArcBehaviourLiveScreen.tsx itself the moment the lead time is
 * set/changed/cleared (so "מעולה" clearing it, or a fresh "Need ARC"
 * completion setting it, both take effect immediately rather than
 * waiting for an unrelated recompute).
 */
export async function recomputeNeedArcPreTaskAlert(now: Date = new Date()): Promise<void> {
  const scheduled = await resolveTodaysScheduledPlan(now);
  await armNeedArcPreTaskAlarm(scheduled, now);
}

/**
 * Routed from data/taskAlarm.ts's own foreground-service dispatch once
 * the silent arm placeholder actually fires.
 */
export async function handleNeedArcPreTaskAlarmFired(taskId: string, now: Date = new Date()): Promise<void> {
  await displayNeedArcPreTaskAlertForTask(taskId, now);
}

/**
 * Clears the persisted alert state and cancels the real notification
 * (best-effort -- nothing to cancel is not an error) -- the ONE
 * function both the notification's own tap handler and the floating
 * overlay's own deep-link handler call before navigating into the
 * exercise, so the alert never reappears for that task occurrence.
 */
export async function clearNeedArcPreTaskAlert(): Promise<void> {
  await clearNeedArcPreTaskAlertState();
  try {
    await notifee.cancelNotification(NEED_ARC_PRE_TASK_NOTIFICATION_ID);
  } catch {
    // Best-effort.
  }
}

/**
 * Routed in from data/taskAlarm.ts's shared handleTaskAlarmEvent
 * (data.kind === "needArcPreTaskAlert") -- clears the alert, then opens
 * Need ARC directly for this task (never the ARC Behaviour screen --
 * the whole point of this alert is to land straight in the practice
 * itself, auto-prefilled from the task's own saved exercise).
 */
export async function handleNeedArcPreTaskAlertEvent(event: Event): Promise<void> {
  if (event.type !== EventType.PRESS) return;
  const data = event.detail.notification?.data;
  const taskId = typeof data?.taskId === "string" ? data.taskId : null;
  if (!taskId) return;
  await clearNeedArcPreTaskAlert();
  router.push({ pathname: "/act-now", params: { taskId } });
}
