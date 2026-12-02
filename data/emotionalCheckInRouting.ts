/**
 * data/emotionalCheckInRouting.ts
 *
 * Originally the back end of the old 3-way smiley check-in ("😟 Full
 * ARC / 🙂 Shortened ARC / 😄 Next Task"). ARCHI -- Unified ARC
 * Simplification removed every surface that showed that smiley rating
 * (the Android Home Screen Widget and app/check-in.tsx, the lock-screen
 * check-in notification and its settings screen, and the smiley
 * buttons inside data/proactiveSupportNotification.ts/
 * data/taskTransitionNotification.ts, all replaced by a single "קשה
 * לפעול" action opening the new unified Act Now flow, /act-now) --
 * `openFullArc`/`openShortenedArc` and the `"full_arc"`/`"shortened_arc"`
 * choice values had zero remaining real callers and were removed along
 * with them. What's left is the reusable plumbing still actually in
 * use: `openUrgeArc` (ARC Urge, kept independent per the spec),
 * `resolveAndOpenNextTask`'s "what's current/next" resolution, and
 * `handleArcFocusCheckInChoice`'s direct-into-ARC-Focus routing.
 *
 * "Next Task" reuses arc/tasks.ts's findActiveTask and
 * arc/dailyPlan.ts's resolveDailyPlan/applyScheduleMode/
 * resolveCurrentTaskState -- the exact same Flexible Daily Timetable
 * resolution build/FlexibleDailyScreen.tsx's own reload() already
 * performs, never a second, parallel "what's next" engine. ARC Urge
 * reuses the same `/tasks/[id]/arc?spontaneous=1&skipEmotionSelection=1`
 * route the old Full ARC flow used, never a second engine.
 */

import { router } from "expo-router";

import { findActiveTask } from "../arc/tasks.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import { applyScheduleMode, resolveCurrentTaskState, resolveDailyPlan } from "../arc/dailyPlan.ts";
import { resolveEffectiveScheduleMode } from "../arc/weeklyScheduleMode.ts";
import { parseCalendarDate, todayLocalDateString } from "../program/dateUtils.ts";
import { loadDailyScheduleModeOverrides, loadTaskOccurrenceCompletions, loadTaskOccurrenceOverrides, loadTasks, loadWeeklyScheduleModeSettings } from "./storage.ts";

// ARCHI -- Two Additions to the Existing Floating Cube task, addition
// 2: "urge" is a fourth, independent choice -- reuses this exact same
// shared dispatcher/deep-link mechanism (archi://check-in?choice=urge)
// rather than inventing a second decision layer, but is never part of
// the original 3-way "how do you feel" question; its own two UI call
// sites (the Home screen's own "דחף" button, the floating cube's own
// expanded panel) invoke it directly, independent of whichever of the
// three mood buttons (if any) the trainee also sees.
export type EmotionalCheckInChoice = "next_task" | "urge";

/**
 * `replace: true` navigates without leaving a stub screen sitting in
 * the navigation history as an extra back-stop; every other caller
 * omits it and gets the ordinary `router.push` every other navigation
 * in this app already uses, so the trainee can still press back to
 * where they actually came from.
 */
interface NavigateOptions {
  replace?: boolean;
  /**
   * Morning Flow Simplification task, section 1: set only by
   * live/DailyStartupSequenceOverlay.tsx's own "checkin" step -- a
   * pure NAVIGATION hint, never persisted on the ARC session itself.
   * Threaded through to /tasks/[id]/arc so live/NewArcLiveScreen.tsx's
   * own returnToTask() knows to come back to Home ("/") -- where the
   * overlay, still mounted, resumes the rest of the morning sequence --
   * instead of its ordinary standalone/task destination.
   */
  morningFlowCheckIn?: boolean;
}

/**
 * Typed-routes compatibility (type-only, no runtime change): the ARC
 * openers build their params as a plain Record<string, string> that
 * always contains `id`, which expo-router's generated route types can't
 * see -- so that one shape is accepted explicitly here.
 */
type NavigateTarget = Parameters<typeof router.push>[0] | { pathname: "/tasks/[id]/arc"; params: Record<string, string> };

function navigateTo(requested: NavigateTarget, options: NavigateOptions): void {
  const target = requested as Parameters<typeof router.push>[0];
  if (options.replace) {
    router.replace(target);
    return;
  }
  router.push(target);
}

/**
 * "If a task is already active, link the ARC session to it; otherwise
 * run it standalone (the existing emotion-only completion path, never
 * inventing a task)." The one shared resolution openUrgeArc's own
 * default callers use when they don't already know a specific taskId.
 */
export async function resolveHomeCheckInTaskId(): Promise<string> {
  const tasks = await loadTasks();
  return findActiveTask(tasks)?.id ?? STANDALONE_ARC_TASK_ID;
}

/**
 * ARCHI -- Unified Final Specification task, section 1 ("מחשבה / דחף"
 * shortcut; the function/choice names below are kept as internal
 * plumbing, unrenamed, since they're never shown to the trainee): opens
 * the existing Full Spontaneous ARC LIVE flow (`/tasks/[id]/arc?spontaneous=1`,
 * arc/newArcLiveTypes.ts's "spontaneous" mode -- never a second engine)
 * with exactly one extra param -- `skipEmotionSelection=1` -- that
 * live/NewArcLiveScreen.tsx threads into the session-creation engine's
 * own skipEmotionSelection argument. That's what actually skips the
 * emotion screen; "מה מופיע אצלי עכשיו?" (cognitive_selector) stays
 * fully reachable and interactive, letting the trainee check any
 * combination of מחשבה/פרשנות/דחף themselves -- never preselected.
 * `taskId: null` means "resolve the active task, or run standalone."
 */
export async function openUrgeArc(taskId: string | null, options: NavigateOptions = {}): Promise<void> {
  const id = taskId ?? (await resolveHomeCheckInTaskId());
  const params: Record<string, string> = { id, spontaneous: "1", skipEmotionSelection: "1" };
  if (options.morningFlowCheckIn) params.morningFlowCheckIn = "1";
  navigateTo({ pathname: "/tasks/[id]/arc", params }, options);
}

async function navigateToTask(taskId: string, options: NavigateOptions): Promise<void> {
  navigateTo({ pathname: "/tasks/[id]", params: { id: taskId } }, options);
}

/**
 * "😄 מעולה -- Next Task": an already-active task's own Task LIVE screen
 * if one exists; otherwise today's EFFECTIVE Flexible Daily Timetable's
 * own current-or-nearest-next entry (never auto-started -- no
 * `autoStart` param, exactly the spec's own "open the task without
 * automatically starting its timer"); otherwise today's planning
 * screen (Home itself, which already shows the Flexible Daily
 * Timetable above/below the check-in bar).
 *
 * Weekly/Flexible-Daily/ARC-LIVE task-sync fix: reads through
 * arc/dailyPlan.ts's own resolveCurrentTaskState -- the one central
 * current/next decision every relevant consumer shares -- so this can
 * never propose a task whose own scheduled window has already passed
 * (e.g. an overnight "go to sleep" task still sitting first in the
 * day's own chronological order).
 */
export async function resolveAndOpenNextTask(options: NavigateOptions = {}): Promise<void> {
  const tasks = await loadTasks();
  const active = findActiveTask(tasks);
  if (active) {
    await navigateToTask(active.id, options);
    return;
  }

  const [overrides, completions, weekdaySettings, dateModeOverrides] = await Promise.all([
    loadTaskOccurrenceOverrides(),
    loadTaskOccurrenceCompletions(),
    loadWeeklyScheduleModeSettings(),
    loadDailyScheduleModeOverrides(),
  ]);
  const dateLocal = todayLocalDateString(new Date());
  const { year, month, day } = parseCalendarDate(dateLocal);
  const dateObj = new Date(year, month - 1, day);
  const weekday = dateObj.getDay();
  const effectiveMode = resolveEffectiveScheduleMode(weekday, dateLocal, weekdaySettings, dateModeOverrides);
  const plan = resolveDailyPlan(tasks, overrides, completions, dateLocal, dateObj);
  const scheduled = applyScheduleMode(plan, effectiveMode);
  const { current, next } = resolveCurrentTaskState(scheduled, new Date(), null, null);
  const target = current ?? next;

  if (target) {
    await navigateToTask(target.task.id, options);
    return;
  }

  navigateTo("/", options);
}

/**
 * The one shared dispatcher for the trainee's raw choice -- `taskId` is
 * null to resolve the active task (or run standalone), or a real id
 * when the caller already knows the exact task. "next_task" ignores
 * `taskId` entirely -- it always resolves its own target fresh.
 */
export async function handleEmotionalCheckInChoice(choice: EmotionalCheckInChoice, taskId: string | null = null, options: NavigateOptions = {}): Promise<void> {
  if (choice === "urge") return openUrgeArc(taskId, options);
  return resolveAndOpenNextTask(options);
}

/**
 * ARC Focus task: opens ARC Focus directly for this practice.
 * `returnToTaskId` is the real scheduled Task this practice is linked
 * to, or null for a standalone/quick-start practice opened directly
 * from ARC GYM -- resolved to the standalone sentinel here.
 */
export async function handleArcFocusCheckInChoice(options: { arcFocusPracticeId: string; returnToTaskId: string | null }): Promise<void> {
  const taskId = options.returnToTaskId ?? STANDALONE_ARC_TASK_ID;
  router.replace({ pathname: "/tasks/[id]/arc-focus", params: { id: taskId, arcFocusPracticeId: options.arcFocusPracticeId } });
}
