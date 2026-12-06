/**
 * data/taskActionReminderNotification.ts
 *
 * ARCHI -- Unified ARC Simplification, Stage 4: replaces the removed
 * ARC Memory track (arc/arcGym.ts's ArcGymMemoryExercise,
 * Task.linkedArcGymMemoryExerciseIds) with a plain behavioral reminder
 * living directly on the Task itself (Task.actionTriggerText/
 * actionReactionText/actionReminderEnabled, arc/tasks.ts) -- a real,
 * outside-the-app OS reminder notification that fires 5 minutes before
 * a fixed or To-Do task's resolved start time, showing that task's own
 * trigger/action verbatim, never reworded, mirroring the user's own
 * worked example exactly (trigger "כשאני מרגיש צורך לפתוח את הטלפון
 * בזמן הלימודים", action "אני מניח את הטלפון בצד וממשיך לקרוא" ->
 * "כשאני מרגיש צורך לפתוח את הטלפון בזמן הלימודים, תזכור אני מניח את
 * הטלפון בצד וממשיך לקרוא").
 *
 * This is a direct structural copy of this same module's own PRE-
 * removal implementation (see git history prior to commit be235d8),
 * which was itself a copy of data/taskNotStartedNotification.ts's
 * silent-arm + foreground-service pattern -- the one already proven to
 * fire reliably even while the app is closed. Same guarantees as
 * before: `armTaskActionReminderAlarm` arms ONE deterministic
 * `TriggerNotification` id for whichever today-scheduled task with
 * actionReminderEnabled has the soonest upcoming (start - 5min) moment;
 * cancel-then-rearm on every call gives "reschedule automatically if
 * the task's time changes" and "cancel if the task is deleted/disabled"
 * for free, and the single deterministic id prevents duplicate
 * reminders.
 *
 * `recomputeTaskMemoryReminderNotification` (name kept from before this
 * rename for minimal call-site churn across the 8 existing mutation
 * sites -- task add/edit/delete/postpone/reorder, performStart,
 * FlexibleDailyScreen.reload(), data/taskAlarm.ts's foreground-service
 * dispatch) is the ONE exported entry point every one of them calls.
 */

import notifee, { AlarmType, EventType, TriggerType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import type { ScheduledPlanEntry } from "../arc/dailyPlan.ts";
import { resolveEffectiveTaskArcBehaviourFields } from "../arc/taskArcBehaviourSettings.ts";
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import { resolveTodaysScheduledPlan } from "./dailyPlan.ts";
import { ALARM_FOREGROUND_SERVICE_TYPES, ensureNotifeePermissionAsync, ensureNotifeeReminderChannelAsync, NOTIFEE_REMINDER_CHANNEL_ID, SILENT_DELIVERY_CHANNEL_ID } from "./alarmChannel.ts";
import { getTask, loadTaskArcBehaviourSettings } from "./storage.ts";

const TASK_MEMORY_REMINDER_ARM_ID = "archi-task-memory-reminder-arm";
const TASK_MEMORY_REMINDER_NOTIFICATION_ID = "archi-task-memory-reminder-notification";
const REMINDER_LEAD_MINUTES = 5;

/** `effectiveStartTime` is always a plain "HH:MM" clock time FOR TODAY -- same helper as data/taskNotStartedNotification.ts's own resolveEntryStartDate. */
function resolveEntryStartDate(entry: ScheduledPlanEntry, now: Date): Date | null {
  if (!entry.effectiveStartTime) return null;
  const [hoursText, minutesText] = entry.effectiveStartTime.split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
}

function resolveReminderFireDate(entry: ScheduledPlanEntry, now: Date): Date | null {
  const startDate = resolveEntryStartDate(entry, now);
  if (!startDate) return null;
  return new Date(startDate.getTime() - REMINDER_LEAD_MINUTES * 60 * 1000);
}

/** Exported for tests -- the exact body template the worked example in this file's own doc comment above expects, built directly from this ONE task's own trigger/action, never a joined list of several (the old ArcGymMemoryExercise-based version could show more than one; the new per-task model always shows exactly one). */
export function buildTaskActionReminderBody(triggerText: string, reactionText: string): string {
  return `כש${triggerText}, תזכור ${reactionText}.`;
}

async function cancelArmedTaskActionReminderAlarm(): Promise<void> {
  try {
    await notifee.cancelTriggerNotification(TASK_MEMORY_REMINDER_ARM_ID);
  } catch {
    // Best-effort -- nothing to cancel is not an error.
  }
}

/** TaskIdentity Stage 3: these 3 fields are now identity-shared (arc/taskArcBehaviourSettings.ts) -- resolveEffectiveTaskArcBehaviourFields prefers the real per-identity record, falling back to the task's own deprecated legacy fields for an identity never yet migrated. */
function taskQualifiesForActionReminder(entry: ScheduledPlanEntry, allSettings: TaskArcBehaviourSettings[]): boolean {
  const effective = resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings);
  return effective.actionReminderEnabled && !!effective.actionTriggerText && !!effective.actionReactionText;
}

/**
 * Finds the soonest today-scheduled entry with actionReminderEnabled
 * and both trigger/action fields set, with a resolved, still-future
 * (start - 5min) moment, and arms exactly one silent placeholder
 * trigger for it -- cancelling any previous arm first, so there is
 * never more than one armed at a time (the "soonest" one; once it
 * fires, the next recompute call re-arms for whichever is next).
 */
async function armTaskActionReminderAlarm(scheduled: ScheduledPlanEntry[], now: Date): Promise<void> {
  await cancelArmedTaskActionReminderAlarm();

  const allSettings = await loadTaskArcBehaviourSettings();
  let soonest: { entry: ScheduledPlanEntry; fireAt: Date } | null = null;
  for (const entry of scheduled) {
    if (!taskQualifiesForActionReminder(entry, allSettings)) continue;
    const fireAt = resolveReminderFireDate(entry, now);
    if (!fireAt || fireAt.getTime() <= now.getTime()) continue;
    if (!soonest || fireAt.getTime() < soonest.fireAt.getTime()) soonest = { entry, fireAt };
  }
  if (!soonest) return;

  try {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.createTriggerNotification(
      {
        id: TASK_MEMORY_REMINDER_ARM_ID,
        title: soonest.entry.task.title,
        body: "",
        data: { kind: "taskMemoryReminderArm", taskId: soonest.entry.task.id },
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
    console.error("armTaskActionReminderAlarm failed", error);
  }
}

/**
 * The one real-content display function -- called both from the armed
 * alarm's own fire handler (data/taskAlarm.ts's foreground-service
 * dispatch, data.kind === "taskMemoryReminderArm") and directly from
 * performStart for a To-Do task with no scheduled time. Re-reads the
 * task fresh (never trusts stale arm-time data) so an edit made between
 * arming and firing is always reflected; a task that no longer exists,
 * or no longer qualifies, is a silent no-op -- never a stale/empty
 * notification.
 */
export async function displayTaskMemoryReminderForTask(taskId: string, now: Date = new Date()): Promise<void> {
  const task = await getTask(taskId);
  if (!task) return;
  const allSettings = await loadTaskArcBehaviourSettings();
  const effective = resolveEffectiveTaskArcBehaviourFields(task, allSettings);
  if (!effective.actionReminderEnabled || !effective.actionTriggerText || !effective.actionReactionText) return;

  try {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.displayNotification({
      id: TASK_MEMORY_REMINDER_NOTIFICATION_ID,
      title: task.title,
      body: buildTaskActionReminderBody(effective.actionTriggerText, effective.actionReactionText),
      data: { kind: "taskMemoryReminder", taskId: task.id },
      android: {
        channelId: NOTIFEE_REMINDER_CHANNEL_ID,
        pressAction: { id: "default" },
      },
    });
  } catch (error) {
    console.error("displayTaskMemoryReminderForTask failed", taskId, error);
  }
}

/**
 * The one exported entry point every mutation site calls -- re-resolves
 * today's plan fresh and re-arms the soonest qualifying reminder,
 * exactly as data/taskNotStartedNotification.ts's own
 * recomputeTaskNotStartedNotification does for its own alarm. Never
 * displays anything itself -- display only ever happens via
 * displayTaskMemoryReminderForTask, either from the arm's own fire or
 * from the immediate To-Do-task-start path.
 */
export async function recomputeTaskMemoryReminderNotification(now: Date = new Date()): Promise<void> {
  const scheduled = await resolveTodaysScheduledPlan(now);
  await armTaskActionReminderAlarm(scheduled, now);
}

/**
 * Routed from data/taskAlarm.ts's own foreground-service dispatch once
 * the silent arm placeholder actually fires -- displays the real
 * reminder for the exact task the arm carried, then the caller cancels
 * the placeholder notification itself (same two-step pattern as
 * data/taskNotStartedNotification.ts's own isTaskNotStartedArm branch).
 */
export async function handleTaskMemoryReminderAlarmFired(taskId: string, now: Date = new Date()): Promise<void> {
  await displayTaskMemoryReminderForTask(taskId, now);
}

/**
 * Routed in from data/taskAlarm.ts's shared handleTaskAlarmEvent
 * (data.kind === "taskMemoryReminder") -- a bare tap on the real,
 * displayed reminder opens the Need ARC / ARC Focus / ARC Behaviour
 * Expansion task's own new ARC Behaviour exercise directly (Stage 6),
 * rather than just the plain task screen, PROVIDED the task still
 * qualifies at tap time (re-fetched fresh -- it may have been edited/
 * cleared since the reminder was scheduled). Falls back to the
 * pre-existing bare-open-the-task behavior otherwise, same convention
 * every other reminder-style notification in this app already follows.
 */
export async function handleTaskMemoryReminderNotificationEvent(event: Event): Promise<void> {
  if (event.type !== EventType.PRESS) return;
  const data = event.detail.notification?.data;
  const taskId = typeof data?.taskId === "string" ? data.taskId : null;
  if (!taskId) return;
  try {
    await notifee.cancelNotification(TASK_MEMORY_REMINDER_NOTIFICATION_ID);
  } catch {
    // Best-effort.
  }
  const task = await getTask(taskId);
  const allSettings = task ? await loadTaskArcBehaviourSettings() : [];
  const effective = task ? resolveEffectiveTaskArcBehaviourFields(task, allSettings) : null;
  if (effective?.actionTriggerText && effective?.actionReactionText) {
    router.push({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId } });
    return;
  }
  router.push({ pathname: "/tasks/[id]", params: { id: taskId } });
}
