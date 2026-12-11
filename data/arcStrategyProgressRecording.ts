/**
 * data/arcStrategyProgressRecording.ts
 *
 * ARC Strategy task, Stage 7: the thin storage wrapper every existing
 * task-completion call site calls as a sibling addition (never a
 * replacement) alongside its own existing completion logic (completeTask/
 * appendTaskOccurrenceCompletion, recordSilentTaskCompletionReward, etc.)
 * -- there is no single centralized "task completed" hook anywhere in
 * this codebase (confirmed: `completeTask`/the recurring-occurrence
 * equivalent is independently called from live/ActiveTaskScreen.tsx,
 * live/ManifestTaskLiveScreen.tsx, and build/ManifestGoalsScreen.tsx --
 * build/TodayScreen.tsx/build/DailyScheduleScreen.tsx also called it
 * before MethodUnify task, Stage 29 deleted both as unreachable from
 * any real navigation), so a new post-completion concern is added the
 * same way every other one already is: as its own sibling call at
 * each site.
 *
 * A no-op whenever the completed Task has no `arcStrategyTodoItemId`
 * link (true of the overwhelming majority of ordinary tasks) or the
 * linked todo item no longer exists (deleted after this Task instance
 * was created) -- never throws, so a strategy link can never make an
 * otherwise-ordinary task completion fail.
 */

import { createArcStrategyTodoCompletion, generateArcStrategyTodoCompletionId, upsertArcStrategyTodoItemInList } from "../arc/arcStrategyTodo.ts";
import type { Task } from "../arc/tasks.ts";
import { appendArcStrategyTodoCompletion, loadArcStrategyTodoItems, saveArcStrategyTodoItems } from "./storage.ts";

/**
 * Appends one ArcStrategyTodoCompletion for the linked todo item,
 * regardless of its own `kind` -- both a recurring and a one_time item
 * get exactly one of these per completed Task instance, so the
 * stage-progress display's own history reads the same way for either.
 * ADDITIONALLY, for a `kind === "one_time"` item only, sets that
 * item's own `completedAt` once (idempotent -- a no-op if already
 * set): a one-time strategic todo is marked permanently done the
 * moment its one linked Task completes, and is never offered again as
 * still-pending (arc/arcStrategyTodo.ts's own
 * resolveArcStrategyTodosForDateRange already excludes it once
 * completedAt is set). A recurring item never gets a completedAt here
 * -- its own progress lives entirely in the growing completions list.
 */
export async function recordArcStrategyProgressIfLinked(task: Task, now: Date): Promise<void> {
  if (!task.arcStrategyTodoItemId) return;
  const items = await loadArcStrategyTodoItems();
  const item = items.find((candidate) => candidate.id === task.arcStrategyTodoItemId);
  if (!item) return;

  const nowIso = now.toISOString();
  await appendArcStrategyTodoCompletion(createArcStrategyTodoCompletion(generateArcStrategyTodoCompletionId(), item.id, task.id, nowIso));

  if (item.kind === "one_time" && item.completedAt === null) {
    await saveArcStrategyTodoItems(upsertArcStrategyTodoItemInList(items, { ...item, completedAt: nowIso, updatedAt: nowIso }));
  }
}
