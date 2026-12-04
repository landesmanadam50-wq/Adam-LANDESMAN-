/**
 * arc/positiveMemoryHistoryForRoutine.ts
 *
 * ARC Routine task, section 4: "pull each [of the next 3 tasks'] own
 * history (positive moments, positive emotions, past outcomes)" to
 * suggest positive expectations + mantras. Built directly on the
 * existing arc/positiveMemory.ts's own resolvePositiveMemoriesForTask
 * -- never re-filtering the finalized PositiveMemory bank by hand a
 * second time. Pure, no caching.
 */

import { resolvePositiveMemoriesForTask } from "./positiveMemory.ts";
import type { PositiveMemory } from "./positiveMemory.ts";

export interface ArcRoutineTaskHistorySummary {
  taskId: string;
  recentMoments: string[];
  recentFeelings: string[];
  recentOutcomes: string[];
  hasHistory: boolean;
}

/** Most-recently-updated memories first -- a trainee's most recent experience with a task is the most useful suggestion, same "newest first" convention arc/positiveMemoryDraft.ts's own sortPositiveMemoryDraftsNewestFirst already establishes. */
function sortNewestFirst(memories: PositiveMemory[]): PositiveMemory[] {
  return [...memories].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/**
 * One summary per given taskId, in the SAME order as `taskIds` --
 * never re-sorted, so the caller (which already knows the next-3
 * tasks' own schedule order) can zip this result back against its own
 * task list positionally. A task with no memories at all still gets
 * an entry (hasHistory: false, every list empty) -- "if no history,
 * the user defines expectations themselves" is the CALLER's own
 * branch on this flag, never a missing array entry it would have to
 * guard against.
 */
export function resolveArcRoutineHistoryForTasks(memories: readonly PositiveMemory[], taskIds: readonly string[]): ArcRoutineTaskHistorySummary[] {
  return taskIds.map((taskId) => {
    const forTask = sortNewestFirst(resolvePositiveMemoriesForTask(memories as PositiveMemory[], taskId));
    const recentMoments = forTask.flatMap((memory) => memory.moments.filter((moment) => moment.trim() !== ""));
    const recentFeelings = forTask.flatMap((memory) => memory.feelings.map((entry) => entry.feeling).filter((feeling) => feeling.trim() !== ""));
    const recentOutcomes = forTask.map((memory) => memory.successDescription).filter((outcome): outcome is string => !!outcome && outcome.trim() !== "");
    return { taskId, recentMoments, recentFeelings, recentOutcomes, hasHistory: forTask.length > 0 };
  });
}
