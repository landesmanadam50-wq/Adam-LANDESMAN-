/**
 * arc/arcRoutineProgress.ts
 *
 * ARC Routine task, section 1/2: "group tasks into routines of 3" --
 * this module is the ONE place that decides how many REAL (non-break/
 * non-ARC) tasks have already been completed today, and therefore
 * which routine-of-3 "slot" the day is currently in. Deliberately
 * derived fresh from the day's own already-resolved, already-
 * persisted completions every time it's called -- no new storage, no
 * counter to keep in sync, which is exactly what makes "the routine-
 * counting mechanism survives app restart" (section 12) true for
 * free: there is nothing to restore, since there is nothing stateful
 * to begin with.
 *
 * Pure, no caching -- same convention as every other arc/dailyPlan.ts
 * reader.
 */

import type { ScheduledPlanEntry } from "./dailyPlan.ts";

export const ARC_ROUTINE_SIZE = 3;

export interface ArcRoutineProgressToday {
  /** How many real (non-break/non-ARC) tasks have been completed today, regardless of which routine they fell into. */
  realTasksCompletedToday: number;
  routineSize: number;
  /** 1-3: how many of the CURRENT (just-finished-or-in-progress) routine's 3 tasks are done. Reads as a full 3 exactly when `justFinishedRoutineOfThree` is true -- a fresh routine's own count only starts incrementing again once a task from it actually completes. */
  completedInCurrentRoutine: number;
  /** True exactly when the most recently completed real task was the 3rd of its own routine -- the Task LIVE completion screen's own gate for showing the 4-option ARC Routine menu instead of the plain "next task" button. */
  justFinishedRoutineOfThree: boolean;
  /** 1-indexed: which routine (today) the most recently completed task belonged to; 0 before the first real completion of the day. */
  routineNumberToday: number;
}

function isRealArcRoutineCompletion(entry: ScheduledPlanEntry): boolean {
  return entry.isCompletedToday && entry.task.calendarEntryKind !== "break" && entry.task.calendarEntryKind !== "arc";
}

/**
 * `dateLocal` is accepted (and documented, per the approved plan) for
 * symmetry with every other arc/dailyPlan.ts-reading resolver's own
 * (scheduled, dateLocal) shape, even though this function's own math
 * never needs to re-derive "today" itself -- `scheduled` is already
 * the caller's own resolved plan FOR that date, so isCompletedToday
 * already means exactly "completed today" with no second check.
 */
export function resolveArcRoutineProgressToday(scheduled: ScheduledPlanEntry[], dateLocal: string): ArcRoutineProgressToday {
  void dateLocal;
  const realTasksCompletedToday = scheduled.filter(isRealArcRoutineCompletion).length;
  if (realTasksCompletedToday === 0) {
    return { realTasksCompletedToday: 0, routineSize: ARC_ROUTINE_SIZE, completedInCurrentRoutine: 0, justFinishedRoutineOfThree: false, routineNumberToday: 0 };
  }
  const completedInCurrentRoutine = ((realTasksCompletedToday - 1) % ARC_ROUTINE_SIZE) + 1;
  const routineNumberToday = Math.floor((realTasksCompletedToday - 1) / ARC_ROUTINE_SIZE) + 1;
  const justFinishedRoutineOfThree = realTasksCompletedToday % ARC_ROUTINE_SIZE === 0;
  return { realTasksCompletedToday, routineSize: ARC_ROUTINE_SIZE, completedInCurrentRoutine, justFinishedRoutineOfThree, routineNumberToday };
}
