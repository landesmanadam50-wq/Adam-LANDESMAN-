/**
 * arc/nextTaskPicker.ts
 *
 * "Need ARC" / ARC Focus / ARC Behaviour Expansion task, section 1
 * ("בחירת המשימה הבאה"): the trainee's own explicit "המשימה הבאה"
 * button press no longer auto-navigates straight to whatever the app
 * resolves as "most urgent" -- it opens a picker showing the task
 * currently scheduled for now (if any) plus every overdue task, each
 * with a name + remaining time, so the trainee picks which one to do.
 *
 * Reuses arc/dailyPlan.ts's own resolveCurrentTaskState exactly as
 * already built -- "the one central current/next/overdue decision"
 * every other navigation/suggestion call site already goes through --
 * never a second, parallel current/overdue computation.
 *
 * A task already actively worked on for >= 5 cumulative minutes
 * (Task.cumulativeWorkedMinutes) is excluded from THIS LIST ONLY -- the
 * real schedule/state passed in is never mutated or filtered; a caller
 * that still needs the unfiltered state reads it directly from
 * resolveCurrentTaskState itself.
 */

import type { CurrentTaskState, ScheduledPlanEntry } from "./dailyPlan.ts";

const WORKED_MINUTES_EXCLUSION_THRESHOLD = 5;

export interface NextTaskPickerCandidate {
  entry: ScheduledPlanEntry;
  isOverdue: boolean;
  /** expectedDurationMinutes minus cumulativeWorkedMinutes, floored at 0 -- null when the entry has no expectedDurationMinutes at all. */
  remainingMinutes: number | null;
}

export function resolveNextTaskPickerCandidates(state: CurrentTaskState): NextTaskPickerCandidate[] {
  const all: { entry: ScheduledPlanEntry; isOverdue: boolean }[] = [
    ...(state.current ? [{ entry: state.current, isOverdue: false }] : []),
    ...state.overdue.map((entry) => ({ entry, isOverdue: true })),
  ];
  return all
    .filter(({ entry }) => entry.task.cumulativeWorkedMinutes < WORKED_MINUTES_EXCLUSION_THRESHOLD)
    .map(({ entry, isOverdue }) => ({
      entry,
      isOverdue,
      remainingMinutes: entry.expectedDurationMinutes === null ? null : Math.max(0, entry.expectedDurationMinutes - entry.task.cumulativeWorkedMinutes),
    }));
}
