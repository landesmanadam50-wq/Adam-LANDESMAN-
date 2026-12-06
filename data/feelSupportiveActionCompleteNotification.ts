/**
 * data/feelSupportiveActionCompleteNotification.ts
 *
 * Automatic Preference Learning task: a single notifee TIMESTAMP trigger
 * (AlarmManager SET_ALARM_CLOCK -- exact, survives Doze and a killed
 * app), armed the moment ARC Feel's own supportive-action timer starts
 * or resumes, so the trainee is notified even after leaving the ARC
 * Feel screen or the app entirely. Mirrors
 * data/arcAddictionWaitNotification.ts's own "track the currently-armed
 * end time in memory, re-arm only when it actually changed" shape --
 * simpler than that module since there is no ongoing countdown
 * notification here, just the one end-of-timer alert.
 *
 * Canceled on pause (nothing to count down to while paused) and on
 * finish-early (nothing left to notify about); re-armed on resume for
 * the freshly recomputed end time. A real app kill+relaunch needs no
 * extra re-arm call of its own: the native AlarmManager trigger armed
 * before the kill survives it exactly like every other notifee
 * TIMESTAMP trigger in this app already does, and a run that was paused
 * before the kill has nothing armed to begin with.
 *
 * A tap just opens ARC Feel -- live/ActNowFlowScreen.tsx's own mount
 * effect already resumes straight into the supportive_action_timer
 * phase (now showing its own "finished" state) whenever an uncompleted
 * run still exists, with no extra route param needed, so this
 * notification carries no payload beyond its own kind.
 */

import notifee, { AlarmType, EventType, TriggerType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import type { FeelSupportiveActionTimerRun } from "../arc/feelSupportiveActionTimer.ts";
import { getFeelSupportiveActionTimerStatus } from "../arc/feelSupportiveActionTimer.ts";
import { ensureNotifeePermissionAsync, ensureNotifeeReminderChannelAsync, NOTIFEE_REMINDER_CHANNEL_ID } from "./alarmChannel.ts";

const FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID = "archi-feel-supportive-action-complete";

/** The end time the trigger is currently armed for (in-memory) -- avoids re-creating an identical trigger on every call. */
let armedFireAtMs: number | null = null;

async function safely(label: string, action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (error) {
    console.warn(`[feelSupportiveActionCompleteNotification] ${label} failed`, error);
  }
}

/**
 * Arms (or re-arms, if the real end time actually changed) a single
 * TIMESTAMP trigger for the moment this run's own remaining time
 * reaches zero. A no-op while paused or already complete -- there is
 * nothing to count down to in either case; the caller is expected to
 * have called cancelFeelSupportiveActionCompleteNotification itself
 * when pausing or finishing.
 */
export async function armFeelSupportiveActionCompleteNotification(run: FeelSupportiveActionTimerRun, now: number = Date.now()): Promise<void> {
  const status = getFeelSupportiveActionTimerStatus(run, now);
  if (status.paused || status.complete) return;
  const fireAtMs = now + status.remainingSeconds * 1000;
  if (armedFireAtMs === fireAtMs) return;
  await cancelFeelSupportiveActionCompleteNotification();
  await safely("arm", async () => {
    await ensureNotifeePermissionAsync();
    await ensureNotifeeReminderChannelAsync();
    await notifee.createTriggerNotification(
      {
        id: FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID,
        title: run.actionText,
        body: "הפעולה התומכת הסתיימה",
        data: { kind: "feelSupportiveActionComplete" },
        android: {
          channelId: NOTIFEE_REMINDER_CHANNEL_ID,
          pressAction: { id: "default", launchActivity: "default" },
        },
      },
      { type: TriggerType.TIMESTAMP, timestamp: fireAtMs, alarmManager: { type: AlarmType.SET_ALARM_CLOCK } }
    );
    armedFireAtMs = fireAtMs;
  });
}

/**
 * Cancels the pending trigger (best-effort) and dismisses the
 * notification if it has already fired/been displayed -- called on
 * pause, on finish-early (in-app or via the floating overlay's own
 * deep-link commands), and internally right before re-arming for a new
 * end time.
 */
export async function cancelFeelSupportiveActionCompleteNotification(): Promise<void> {
  armedFireAtMs = null;
  await safely("cancel trigger", () => notifee.cancelTriggerNotification(FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID));
  await safely("cancel displayed", () => notifee.cancelNotification(FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID));
}

/**
 * Routed in from data/taskAlarm.ts's shared handleTaskAlarmEvent
 * (data.kind === "feelSupportiveActionComplete") -- same single-
 * dispatcher discipline every other notification kind in this app
 * already follows. A bare tap just opens ARC Feel; its own mount effect
 * resolves the resume itself, so there is nothing else for this handler
 * to do.
 */
export async function handleFeelSupportiveActionCompleteEvent(event: Event): Promise<void> {
  if (event.type !== EventType.PRESS) return;
  router.push("/arc-feel");
}
