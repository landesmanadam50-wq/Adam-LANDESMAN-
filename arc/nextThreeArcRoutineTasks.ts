/**
 * arc/nextThreeArcRoutineTasks.ts
 *
 * ARC Routine task, section 1/4: "identify the next 3 tasks" in the
 * Flexible Daily Schedule's own already-resolved, chronologically
 * ordered plan -- the ONE candidate-filtering rule every ARC Routine
 * entry point (Task LIVE's post-completion menu, the dedicated ARC
 * Routine screen, the proactive Today-screen entry point) reads
 * through, never a second independently-maintained "what's coming up"
 * list.
 *
 * Built directly on arc/dailyPlan.ts's own resolveCurrentTaskState,
 * which already resolves "not completed, not archived, window not yet
 * started" in the exact chronological order the real Flexible Daily
 * Schedule displays -- this module only adds the TWO things that
 * function alone doesn't do: returning more than one upcoming entry,
 * and excluding a bare calendar entry (a break/ARC-Routine-rest slot
 * itself) that has no real action to prepare for. Pure, no caching --
 * recomputed fresh on every call from whatever `scheduled` the caller
 * passes, exactly like every other arc/dailyPlan.ts reader, which is
 * what makes "next 3 tasks" automatically stay correct after a
 * reorder/postpone/out-of-order completion with zero extra plumbing.
 */

import type { ScheduledPlanEntry } from "./dailyPlan.ts";
import type { Task } from "./tasks.ts";

export interface ArcRoutineUpcomingTask {
  task: Task;
  scheduled: ScheduledPlanEntry;
}

/** A bare calendar entry (a break, or an ARC-Routine-created rest slot) has no real action to prepare expectations/imagery for -- never counted as one of the "next 3 tasks." */
function isRealArcRoutineCandidate(entry: ScheduledPlanEntry): boolean {
  return entry.task.calendarEntryKind !== "break" && entry.task.calendarEntryKind !== "arc";
}

/**
 * Exactly resolveCurrentTaskState's own candidate filter (not
 * completed today, not archived, and -- the one addition this module
 * makes -- not a bare break/ARC calendar entry), sliced to the first
 * 3. `scheduled` is already chronologically ordered (resolveDailyPlan
 * + applyScheduleMode), so this naturally includes a still-overdue
 * task before a later not-yet-started one, exactly matching what the
 * real Flexible Daily Schedule itself shows as "coming up" -- never a
 * second, independently-derived notion of order.
 *
 * `excludeTaskId` drops the caller's own (possibly just-finished)
 * task, same null-safe exclusion convention resolveCurrentTaskState
 * itself takes.
 */
export function resolveNextArcRoutineTasks(scheduled: ScheduledPlanEntry[], now: Date, excludeTaskId: string | null = null): ArcRoutineUpcomingTask[] {
  void now; // reserved for a future "only what's realistically reachable today" refinement -- not needed for the current filter, kept in the signature to match every sibling resolver's own (scheduled, now, ...) shape.
  const candidates = scheduled.filter(
    (entry) => entry.task.id !== excludeTaskId && !entry.isCompletedToday && entry.task.status !== "archived" && isRealArcRoutineCandidate(entry)
  );
  return candidates.slice(0, 3).map((entry) => ({ task: entry.task, scheduled: entry }));
}
