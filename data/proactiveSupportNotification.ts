/**
 * data/proactiveSupportNotification.ts
 *
 * ARCHI -- Proactive Support During Task LIVE task, sections 1-4: fired
 * at the two moments a trainee is most likely to be wrestling with a
 * thought, an urge, or a dip in motivation mid-task -- pausing the
 * timer (live/ActiveTaskScreen.tsx's handlePause), or leaving the app
 * while the timer is running (the AppState listener there). This
 * module never decides anything new, it only decides WHEN to ask, with
 * an explicit taskId always carried through.
 *
 * ARCHI -- Unified ARC Simplification task: the old 3-way smiley rating
 * (😟 פחות טוב / 🙂 סבבה, routed into the now-removed full/shortened ARC
 * depth choice) is replaced by ONE "קשה לפעול" action, opening the new
 * unified Act Now flow (/act-now) for this exact task. ARC Urge stays
 * independent per the user's own explicit instruction -- its own
 * action (🧠 מחשבה / דחף, unchanged, still routed through
 * data/emotionalCheckInRouting.ts's openUrgeArc) is untouched. The
 * body tap keeps meaning "continue -- nothing is wrong," dismissing the
 * notification and re-foregrounding Task LIVE for the same active task
 * (handleEmotionalCheckInChoice's own "next_task" branch, verified to
 * ignore taskId and just resolve whatever task is currently active --
 * which, mid-task, is this exact task, and route `/tasks/[id]` IS Task
 * LIVE itself, with no autoStart, so the timer and remaining duration
 * are never touched, and the task is never completed, restarted, or
 * switched) -- unconditionally; the other action is unaffected by any
 * of this.
 *
 * `task.taskIsOnPhone` (per the user's own explicit clarification) is
 * checked ONCE, inside displayProactiveSupportNotification below --
 * never at tap time. While it's true, this notification is never sent
 * in the first place, for EITHER trigger (the explicit pause included --
 * this supersedes the task's own earlier draft wording, which only
 * exempted the app-exit trigger). The body-tap handler can therefore
 * assume unconditionally that a notification which exists was sent
 * while taskIsOnPhone was false, and never re-checks it.
 *
 * Reuses EMOTIONAL_CHECKIN_CHANNEL_ID (same quiet, LOW-importance,
 * lock-screen-visible tier as the generic check-in) -- no new channel.
 * Single deterministic id, same "replace, never duplicate" discipline
 * every notification in this app already follows.
 */

import notifee, { AndroidVisibility, EventType } from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { router } from "expo-router";

import { ensureEmotionalCheckInChannelAsync, ensureNotifeePermissionAsync, EMOTIONAL_CHECKIN_CHANNEL_ID } from "./alarmChannel.ts";
import { handleEmotionalCheckInChoice } from "./emotionalCheckInRouting.ts";
import { getTask } from "./storage.ts";

const PROACTIVE_SUPPORT_NOTIFICATION_ID = "archi-proactive-support-notification";

const ACTION_ACT_NOW = "proactive_support_act_now";
const ACTION_URGE = "proactive_support_urge";

/**
 * Section 4's own "prevent duplicate notifications when the trainee
 * both pauses the timer AND exits the app" -- the single deterministic
 * id above already keeps the OS from ever showing two stacked cards
 * regardless; this in-memory (not persisted -- doesn't need to survive
 * a restart, and both trigger sites run in the same JS session) guard
 * only avoids pointlessly re-posting/re-alerting for the same episode.
 * Same "debounce constant" idiom modules/floating-timer-overlay's own
 * OverlayService.kt already uses repeatedly (e.g. MOOD_TAP_DEBOUNCE_MS).
 */
const DUPLICATE_SUPPRESSION_WINDOW_MS = 3000;
let lastDisplayedAtMs = 0;

/** Never throws -- a failed display just means the quiet prompt silently didn't appear this time, never a crash. Exported only for tests to reset the debounce window between cases. */
export function resetProactiveSupportDebounceForTests(): void {
  lastDisplayedAtMs = 0;
}

/**
 * The one exported entry point both trigger sites call unconditionally
 * (the explicit pause button and the app-exit listener alike) -- this
 * is the SINGLE place that decides whether to actually send anything.
 * taskIsOnPhone is checked FIRST, before the debounce window is even
 * touched, so a suppressed call never consumes/resets it.
 */
export async function displayProactiveSupportNotification(taskId: string, now: Date): Promise<void> {
  const task = await getTask(taskId);
  if (task?.taskIsOnPhone) return;

  const nowMs = now.getTime();
  if (nowMs - lastDisplayedAtMs < DUPLICATE_SUPPRESSION_WINDOW_MS) return;
  lastDisplayedAtMs = nowMs;
  try {
    await ensureNotifeePermissionAsync();
    await ensureEmotionalCheckInChannelAsync();
    await notifee.displayNotification({
      id: PROACTIVE_SUPPORT_NOTIFICATION_ID,
      title: "איך הולך עם המשימה?",
      body: "קשה לך לפעול? יש גם דחף או מחשבה שמפריעים?\n\nלחיצה על ההתראה עצמה ממשיכה במשימה.",
      data: { kind: "proactiveSupport", taskId },
      android: {
        channelId: EMOTIONAL_CHECKIN_CHANNEL_ID,
        visibility: AndroidVisibility.PUBLIC,
        autoCancel: true,
        pressAction: { id: "default" },
        actions: [
          { title: "קשה לפעול", pressAction: { id: ACTION_ACT_NOW } },
          { title: "🧠 מחשבה / דחף", pressAction: { id: ACTION_URGE } },
        ],
      },
    });
  } catch (error) {
    console.error("displayProactiveSupportNotification failed", error);
  }
}

export async function cancelProactiveSupportNotification(): Promise<void> {
  try {
    await notifee.cancelNotification(PROACTIVE_SUPPORT_NOTIFICATION_ID);
  } catch {
    // Best-effort -- nothing to cancel is not an error.
  }
}

/**
 * Routed in from data/taskAlarm.ts's own shared handleTaskAlarmEvent
 * (data.kind === "proactiveSupport") -- there is only ever ONE
 * onBackgroundEvent/onForegroundEvent registration app-wide; see
 * app/_layout.tsx's doc.
 */
export async function handleProactiveSupportNotificationEvent(event: Event): Promise<void> {
  if (event.type !== EventType.ACTION_PRESS && event.type !== EventType.PRESS) return;
  const data = event.detail.notification?.data;
  const taskId = typeof data?.taskId === "string" ? data.taskId : null;
  if (!taskId) return;

  if (event.type === EventType.ACTION_PRESS) {
    const actionId = event.detail.pressAction?.id;
    await cancelProactiveSupportNotification();
    if (actionId === ACTION_ACT_NOW) {
      router.push({ pathname: "/act-now", params: { taskId } });
      return;
    }
    if (actionId === ACTION_URGE) {
      await handleEmotionalCheckInChoice("urge", taskId);
    }
    return;
  }

  // EventType.PRESS: a bare tap on the notification body -- "continue,
  // nothing is wrong." Unconditional: taskIsOnPhone is checked once, at
  // SEND time (displayProactiveSupportNotification above) -- a
  // notification that exists was, by construction, sent while
  // taskIsOnPhone was false, so this branch never re-checks it.
  // Dismisses and re-foregrounds Task LIVE for the same active task,
  // never completing, restarting, or switching it, and never touching
  // the timer or its remaining duration (see this file's own doc).
  await cancelProactiveSupportNotification();
  await handleEmotionalCheckInChoice("next_task", taskId);
}
