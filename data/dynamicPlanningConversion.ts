/**
 * data/dynamicPlanningConversion.ts
 *
 * ARCHI -- Rolling Dynamic Planning / Weekly-Template To-Do Tasks
 * cross-cutting fix: the ONE "confirm this gap's candidate" write,
 * shared by live/DynamicPlanningConfirmScreen.tsx's own full-screen
 * handleConfirm and live/components/DynamicPlanningTaskLiveEntry.tsx's
 * own inline panel, so the two entry points can never diverge.
 *
 * A one-off candidate (recurrence.kind "once") is converted exactly as
 * it always was: a single Task field edit (isTodoItem:false, plus a
 * real scheduledTime/expectedDurationMinutes) -- already a full
 * "oneoff" fixed entry by construction (arc/dailyPlan.ts's own
 * resolveDailyPlan), never a second task.
 *
 * A RECURRING candidate (Weekly-Template To-Do Tasks task) must never
 * have its own Task record mutated that way -- that would make every
 * OTHER occurrence of its weekly recurrence fixed too, not just today.
 * Instead this upserts a TaskOccurrenceOverride for (task.id,
 * occurrenceDateLocal) with materializedAsFixedToday:true alongside the
 * confirmed scheduledTime/expectedDurationMinutes -- the template's own
 * isTodoItem/recurrence are never touched, and a day reset
 * (resetDayOccurrenceOverrides) automatically reverts this, since it is
 * only ever a per-date override.
 */
import type { Task } from "../arc/tasks.ts";
import { buildTaskOccurrenceOverride, findTaskOccurrenceOverride } from "../arc/taskOccurrenceOverride.ts";
import { loadTaskOccurrenceOverrides, upsertTask, upsertTaskOccurrenceOverrideEntry } from "./storage.ts";

export async function confirmDynamicPlanningCandidate(
  task: Task,
  occurrenceDateLocal: string,
  scheduledTime: string,
  expectedDurationMinutes: number,
  now: Date
): Promise<void> {
  const nowIso = now.toISOString();
  if (task.recurrence.kind !== "recurring") {
    await upsertTask({ ...task, isTodoItem: false, scheduledTime, expectedDurationMinutes, updatedAt: nowIso });
    return;
  }
  const overrides = await loadTaskOccurrenceOverrides();
  const existing = findTaskOccurrenceOverride(task.id, occurrenceDateLocal, overrides);
  await upsertTaskOccurrenceOverrideEntry(
    buildTaskOccurrenceOverride(
      task,
      occurrenceDateLocal,
      existing,
      { scheduledTime, expectedDurationMinutes, materializedAsFixedToday: true, timeIsManual: true },
      nowIso
    )
  );
}

/**
 * The matching "move an existing To-Do into this gap" write -- sets its
 * own pin to directly after `precedingTaskId`. A one-off candidate still
 * writes Task.todoPinnedAfterTaskId directly (unchanged); a recurring
 * one writes today's own TaskOccurrenceOverride.todoPinnedAfterTaskId
 * instead, the exact same today-only convention
 * build/FlexibleDailyScreen.tsx's own handleTodoDragEnd already uses --
 * never the weekly template's own weeklyTodoPinnedAfterTaskIdByDay.
 */
export async function pinTodoIntoDynamicPlanningGap(task: Task, occurrenceDateLocal: string, precedingTaskId: string, now: Date): Promise<void> {
  const nowIso = now.toISOString();
  if (task.recurrence.kind !== "recurring") {
    await upsertTask({ ...task, todoPinnedAfterTaskId: precedingTaskId, updatedAt: nowIso });
    return;
  }
  const overrides = await loadTaskOccurrenceOverrides();
  const existing = findTaskOccurrenceOverride(task.id, occurrenceDateLocal, overrides);
  await upsertTaskOccurrenceOverrideEntry(buildTaskOccurrenceOverride(task, occurrenceDateLocal, existing, { todoPinnedAfterTaskId: precedingTaskId }, nowIso));
}
