/**
 * data/taskMemoryReminderNotification.ts
 *
 * Unified ARC Simplification, Stage 2: ARC Memory (arc/arcGym.ts's
 * ArcGymMemoryExercise, and Task.linkedArcGymMemoryExerciseIds) is
 * removed. This module is intentionally left INERT for now -- it arms
 * and displays nothing -- rather than deleted outright, since every
 * exported function here is still called from other mutation sites
 * (task add/edit/delete/postpone/reorder, performStart,
 * FlexibleDailyScreen.reload(), data/taskAlarm.ts's foreground-service
 * dispatch). Stage 4 generalizes this onto the new direct
 * Task.actionTriggerText/actionReactionText/actionReminderEnabled
 * fields (renaming the file to data/taskActionReminderNotification.ts)
 * -- this inert shell is only the Stage 2 compile-safety stopgap.
 */

import notifee, { EventType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

const TASK_MEMORY_REMINDER_NOTIFICATION_ID = "archi-task-memory-reminder-notification";

/** Inert: arms nothing. Kept as a no-op so every existing call site keeps compiling until Stage 4's generalization. */
export async function recomputeTaskMemoryReminderNotification(_now: Date = new Date()): Promise<void> {
  return;
}

/** Inert: displays nothing. */
export async function displayTaskMemoryReminderForTask(_taskId: string, _now: Date = new Date()): Promise<void> {
  return;
}

/** Inert: displays nothing. */
export async function handleTaskMemoryReminderAlarmFired(_taskId: string, _now: Date = new Date()): Promise<void> {
  return;
}

/**
 * Routed in from data/taskAlarm.ts's shared handleTaskAlarmEvent
 * (data.kind === "taskMemoryReminder") -- kept functional (not inert)
 * since a reminder displayed by a PRE-Stage-2 build could still be
 * sitting in the OS notification tray; tapping it must still open the
 * task, never crash.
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
  router.push({ pathname: "/tasks/[id]", params: { id: taskId } });
}
