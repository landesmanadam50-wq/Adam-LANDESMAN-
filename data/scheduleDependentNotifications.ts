/**
 * data/scheduleDependentNotifications.ts
 *
 * ARCHI -- Rolling Dynamic Planning / Weekly-Template To-Do Tasks task:
 * the ONE shared "re-sync everything that depends on today's schedule"
 * cascade -- reconcile every planned task's own alarm, then every
 * schedule-dependent notification kind, dynamic-planning last (the same
 * exact sequence live/TaskMoveConfirmationScreen.tsx's own
 * handleApplyMove and live/DynamicPlanningConfirmScreen.tsx's own
 * (former) local recomputeEverything already used). Shared by
 * build/TaskEditorScreen.tsx's handleSave/handleOverrideSave (editing a
 * task's own schedule can open or close a gap for every OTHER task's
 * own Dynamic Planning too, never only the edited task's own
 * notifications), live/DynamicPlanningConfirmScreen.tsx's handleConfirm,
 * and live/components/DynamicPlanningTaskLiveEntry.tsx's inline panel --
 * so no entry point can ever drift from the others with a partial
 * recompute.
 */
import { recomputeDynamicPlanningNotification } from "./dynamicPlanningNotification.ts";
import { recomputeFreeTimeWindowNotification } from "./freeTimeWindowNotification.ts";
import { recomputeNeedArcPreTaskAlert } from "./needArcPreTaskNotification.ts";
import { recomputeReplanTimeNotification } from "./replanTimeNotification.ts";
import { recomputeTaskMemoryReminderNotification } from "./taskActionReminderNotification.ts";
import { recomputeTaskNotStartedNotification } from "./taskNotStartedNotification.ts";

export async function recomputeAllScheduleDependentNotifications(now: Date = new Date()): Promise<void> {
  const { reconcileTaskAlarms } = await import("./taskAlarm.ts");
  await reconcileTaskAlarms(now);
  await recomputeTaskNotStartedNotification(now);
  await recomputeReplanTimeNotification(now);
  await recomputeTaskMemoryReminderNotification(now);
  await recomputeNeedArcPreTaskAlert(now);
  await recomputeFreeTimeWindowNotification(now);
  await recomputeDynamicPlanningNotification(now);
}
