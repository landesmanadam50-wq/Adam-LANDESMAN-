/**
 * data/needArcPreTaskNotification.ts
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: schedules
 * the planned pre-task Need ARC practice -- a silent-arm + foreground-
 * service placeholder, cancel-then-rearm on every call, mirroring
 * data/taskActionReminderNotification.ts's own exact pattern. The lead
 * time is per-task (TaskArcBehaviourSettings.needArcPreTaskMinutesBefore)
 * rather than a fixed constant.
 *
 * EntryUpgrade task: eligibility is now EVERY scheduled task, not only
 * ones linked to an arc_behaviour-sourced SavedArcExercise (that
 * requirement is gone -- the trainee may now be heading into ARC Act,
 * ARC Urge, or straight to the task, decided only once the chooser
 * opens, never pre-decided by what the task happens to have saved).
 * `resolveEffectiveNeedArcPreTaskLeadMinutes` (arc/taskArcBehaviourSettings.ts)
 * supplies NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES whenever a task has
 * never had its own lead time configured, so every task is eligible by
 * default; `needArcPreTaskAlertDisabled` is the one explicit opt-out
 * (live/ArcBehaviourLiveScreen.tsx's own "מעולה"/great-path choice sets
 * it; live/TaskMomentumScreen.tsx's new section lets the trainee set it
 * -- or override the lead time -- for any task directly, without going
 * through ARC Behaviour at all).
 *
 * On fire, this persists a single-slot NeedArcPreTaskAlertState
 * (data/storage.ts) that the floating overlay's idle payload reads to
 * surface a dedicated alert row (arc/floatingTimerOverlayPayload.ts),
 * and additionally displays one ordinary (non-blocking, swipeable)
 * notifee notification as a backup channel for when the overlay is
 * off/unavailable. Both the overlay's own tap and the notification's
 * tap route through `clearNeedArcPreTaskAlert` before navigating to
 * `/task-pre-action-choice?taskId=X` (EntryUpgrade task: the new
 * three-way "מה אתה מרגיש כרגע?" chooser -- no longer straight to ARC
 * Act), so the alert disappears on entry and never reappears for that
 * task occurrence.
 */

import notifee, { AlarmType, EventType, TriggerType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import type { ScheduledPlanEntry } from "../arc/dailyPlan.ts";
import { resolveEffectiveNeedArcPreTaskLeadMinutes, resolveEffectiveTaskArcBehaviourFields } from "../arc/taskArcBehaviourSettings.ts";
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import { resolveTodaysScheduledPlan } from "./dailyPlan.ts";
import { ALARM_FOREGROUND_SERVICE_TYPES, ensureNotifeePermissionAsync, ensureNotifeeReminderChannelAsync, NOTIFEE_REMINDER_CHANNEL_ID, SILENT_DELIVERY_CHANNEL_ID } from "./alarmChannel.ts";
import { clearNeedArcPreTaskAlertState, getTask, loadNeedArcPreTaskAlertState, loadTaskArcBehaviourSettings, saveNeedArcPreTaskAlertState } from "./storage.ts";

const NEED_ARC_PRE_TASK_ARM_ID = "archi-need-arc-pre-task-arm";
const NEED_ARC_PRE_TASK_NOTIFICATION_ID = "archi-need-arc-pre-task-notification";

/** EntryUpgrade task: the proposed default lead time for a task that has never had this configured -- matches the user's own spec ("ברירת המחדל תהיה 5 דקות"), and live/ArcBehaviourLiveScreen.tsx's own pre-existing DEFAULT_SCHEDULE_MINUTES constant for the exact same number. */
export const NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES = 5;

/** `effectiveStartTime` is always a plain "HH:MM" clock time FOR TODAY -- same helper as data/taskActionReminderNotification.ts's own resolveEntryStartDate. */
function resolveEntryStartDate(entry: ScheduledPlanEntry, now: Date): Date | null {
  if (!entry.effectiveStartTime) return null;
  const [hoursText, minutesText] = entry.effectiveStartTime.split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
}

/** TaskIdentity Stage 3: the lead-time setting is now identity-shared (arc/taskArcBehaviourSettings.ts) -- resolveEffectiveTaskArcBehaviourFields prefers the real per-identity record, falling back to the task's own deprecated legacy field for an identity never yet migrated. EntryUpgrade task: resolveEffectiveNeedArcPreTaskLeadMinutes supplies the global default whenever no override was ever set, and null only when explicitly disabled. */
function resolveFireDate(entry: ScheduledPlanEntry, allSettings: TaskArcBehaviourSettings[], now: Date): Date | null {
  const leadMinutes = resolveEffectiveNeedArcPreTaskLeadMinutes(resolveEffectiveTaskArcBehaviourFields(entry.task, allSettings), NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES);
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

/**
 * Finds the soonest today-scheduled, qualifying entry and arms exactly
 * one silent placeholder trigger for it -- cancelling any previous arm
 * first, so there is never more than one armed at a time. EntryUpgrade
 * task: qualification is now resolveFireDate's own job entirely
 * (returns null for a task this trainee explicitly disabled it for --
 * every other scheduled task qualifies, per the generalized eligibility
 * described in this module's own doc comment).
 */
async function armNeedArcPreTaskAlarm(scheduled: ScheduledPlanEntry[], now: Date): Promise<void> {
  await cancelArmedNeedArcPreTaskAlarm();

  const allSettings = await loadTaskArcBehaviourSettings();
  let soonest: { entry: ScheduledPlanEntry; fireAt: Date } | null = null;
  for (const entry of scheduled) {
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
 * the task fresh (never trusts stale arm-time data), persists the
 * alert state the floating overlay reads, and displays the backup
 * notification. A task that no longer qualifies (explicitly disabled
 * since the arm was set) is a silent no-op. EntryUpgrade task: no
 * longer requires a linked SavedArcExercise -- generalized eligibility,
 * same as armNeedArcPreTaskAlarm above.
 */
export async function displayNeedArcPreTaskAlertForTask(taskId: string, now: Date = new Date()): Promise<void> {
  const task = await getTask(taskId);
  if (!task) return;
  const allSettings = await loadTaskArcBehaviourSettings();
  if (resolveEffectiveNeedArcPreTaskLeadMinutes(resolveEffectiveTaskArcBehaviourFields(task, allSettings), NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES) === null) return;

  await saveNeedArcPreTaskAlertState({ taskId, armedAt: now.toISOString() });

  try {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.displayNotification({
      id: NEED_ARC_PRE_TASK_NOTIFICATION_ID,
      title: task.title,
      body: "הגיע הזמן לתרגל ARC Act",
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

  // Bug fix: the single-slot NeedArcPreTaskAlertState (what the floating
  // overlay's own orange "X · הגיע הזמן לתרגל ARC Act" banner currently
  // shows) was otherwise cleared ONLY when the trainee tapped it
  // (clearNeedArcPreTaskAlert, called from the overlay/notification tap
  // handlers) -- never by this cascade's own re-arm below, which only
  // ever looks AHEAD to the next soonest alarm. A task whose alert fired
  // and was then completed (or postponed/deleted) some OTHER way -- the
  // trainee simply did it and moved on, never reopening the chooser --
  // left a permanently stale banner for it, even once a genuinely
  // different task became current. This cascade already runs on every
  // task create/edit/postpone/complete, so clearing the stale alert here
  // keeps the banner honest without a second, independent trigger.
  const currentAlert = await loadNeedArcPreTaskAlertState();
  if (currentAlert) {
    const alertedTask = await getTask(currentAlert.taskId);
    const stillScheduledToday = scheduled.some((entry) => entry.task.id === currentAlert.taskId);
    if (!alertedTask || alertedTask.status === "completed" || !stillScheduledToday) {
      await clearNeedArcPreTaskAlert();
    }
  }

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
 * the new three-way "מה אתה מרגיש כרגע?" chooser for this task
 * (EntryUpgrade task: no longer straight into ARC Act -- the trainee
 * decides between ARC Act, ARC Urge, or going straight to the task
 * once there).
 */
export async function handleNeedArcPreTaskAlertEvent(event: Event): Promise<void> {
  if (event.type !== EventType.PRESS) return;
  const data = event.detail.notification?.data;
  const taskId = typeof data?.taskId === "string" ? data.taskId : null;
  if (!taskId) return;
  await clearNeedArcPreTaskAlert();
  router.push({ pathname: "/task-pre-action-choice", params: { taskId } });
}
