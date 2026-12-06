/**
 * arc/arcStrategyTodo.ts
 *
 * ARC Strategy task: the lightweight, pre-Task "what would help" list
 * each ArcStrategyStage carries -- recurring items (ongoing actions
 * repeated throughout the stage) and one-time items (done once during
 * the stage), deliberately WITHOUT any execution time/day of their own
 * ("the user must never be forced to set exact execution times/days
 * here -- that only happens in the weekly/daily layers"). These are
 * NOT Task rows: a todo item only becomes an ordinary arc/tasks.ts Task
 * once the user explicitly schedules it (Stage 10/11), at which point
 * the resulting Task links BACK to this item via its own
 * `arcStrategyTodoItemId` field (Stage 7) -- never the other way
 * around, and never a second copy of the task data.
 *
 * `kind` governs COMPLETION semantics only -- it is orthogonal to the
 * eventual scheduled Task's own `recurrence.kind`. A "recurring" todo
 * (e.g. "use the app daily") may be scheduled as either a single
 * recurring weekly Task or as several independent one-off Task
 * instances over time; a "one_time" todo (e.g. "build the APK") must
 * only ever produce a `recurrence.kind === "once"` Task (enforced in
 * Stage 10's task-editor wiring, not here).
 *
 * No AsyncStorage, no navigation, no React -- pure functions only, same
 * split as every other arc/*.ts module; data/storage.ts is the thin I/O
 * wrapper.
 */

import type { ArcStrategyStage } from "./arcStrategy.ts";
import type { Task } from "./tasks.ts";

export type ArcStrategyTodoKind = "recurring" | "one_time";

export interface ArcStrategyTodoItem {
  id: string;
  stageId: string;
  /** Denormalized from the owning stage, for convenience -- the stage's own strategyId never changes once set, so this can never drift. */
  strategyId: string;
  name: string;
  kind: ArcStrategyTodoKind;
  description: string | null;
  /** Same 1-10 scale as arc/tasks.ts's own Task.todoUrgency. */
  urgency: number;
  /** Same 1-10 scale as arc/tasks.ts's own Task.todoImportance. */
  importance: number;
  estimatedDurationMinutes: number | null;
  /** Optional target date -- a soft hint, never an execution time. */
  dueDate: string | null;
  /** Recurring items only -- how many times a week the user WANTS to do this, for the stage-progress display. Null means "no target, just track how many times it's been done." */
  desiredFrequencyPerWeek: number | null;
  /** Set once, the first time this item is ever scheduled into a real Task (Stage 10/11); reused forever after -- the mechanical guarantee that re-scheduling the same strategic todo can never mint a second taskIdentityId for the same real-world action. */
  linkedTaskIdentityId: string | null;
  /** one_time items only -- set once a linked Task instance completes (Stage 7). A recurring item never sets this; its own progress lives entirely in ArcStrategyTodoCompletion entries instead. */
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Append-only -- one real completion event per linked Task instance
 * that finished, mirroring arc/taskOccurrence.ts's own
 * TaskOccurrenceCompletion shape/guarantees exactly. Recorded for BOTH
 * kinds (a one_time item's own completedAt is set separately, but it
 * still gets exactly one of these too, so its history reads the same
 * way a recurring item's does).
 */
export interface ArcStrategyTodoCompletion {
  id: string;
  todoItemId: string;
  taskId: string;
  completedAt: string;
}

/** Same stable-id-string pattern as arc/tasks.ts's generateTaskId. */
export function generateArcStrategyTodoItemId(): string {
  return `arc-strategy-todo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateArcStrategyTodoCompletionId(): string {
  return `arc-strategy-todo-completion-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createArcStrategyTodoItem(
  id: string,
  stageId: string,
  strategyId: string,
  name: string,
  kind: ArcStrategyTodoKind,
  description: string | null,
  urgency: number,
  importance: number,
  estimatedDurationMinutes: number | null,
  dueDate: string | null,
  desiredFrequencyPerWeek: number | null,
  now: string,
): ArcStrategyTodoItem {
  return {
    id,
    stageId,
    strategyId,
    name,
    kind,
    description,
    urgency,
    importance,
    estimatedDurationMinutes,
    dueDate,
    desiredFrequencyPerWeek,
    linkedTaskIdentityId: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function createArcStrategyTodoCompletion(id: string, todoItemId: string, taskId: string, completedAt: string): ArcStrategyTodoCompletion {
  return { id, todoItemId, taskId, completedAt };
}

/** Backfills fields for a round-tripped record that may predate a field addition -- same forward-compatible-normalize convention as every other arc/*.ts record type in this codebase. */
export function normalizeArcStrategyTodoItem(item: ArcStrategyTodoItem): ArcStrategyTodoItem {
  return {
    ...item,
    description: item.description ?? null,
    estimatedDurationMinutes: item.estimatedDurationMinutes ?? null,
    dueDate: item.dueDate ?? null,
    desiredFrequencyPerWeek: item.desiredFrequencyPerWeek ?? null,
    linkedTaskIdentityId: item.linkedTaskIdentityId ?? null,
    completedAt: item.completedAt ?? null,
  };
}

export function upsertArcStrategyTodoItemInList(items: ArcStrategyTodoItem[], item: ArcStrategyTodoItem): ArcStrategyTodoItem[] {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index === -1) return [...items, item];
  const next = [...items];
  next[index] = item;
  return next;
}

export function deleteArcStrategyTodoItemFromList(items: ArcStrategyTodoItem[], id: string): ArcStrategyTodoItem[] {
  return items.filter((item) => item.id !== id);
}

/** This stage's own todo items only, newest-created last (stable, predictable display order). */
export function resolveTodoItemsForStage(items: ArcStrategyTodoItem[], stageId: string): ArcStrategyTodoItem[] {
  return items.filter((item) => item.stageId === stageId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Every stage covering `dateLocal` -- the ONE function both the
 * monthly calendar's capped color-bar renderer and its full-detail tap
 * sheet call (Stage 8), so they can never disagree about which stages
 * cover a given day. String comparison is safe since every date is a
 * strict zero-padded "YYYY-MM-DD" (program/dateUtils.ts's own format
 * guarantee).
 */
export function resolveArcStrategyStagesForDate(stages: ArcStrategyStage[], dateLocal: string): ArcStrategyStage[] {
  return stages.filter((stage) => dateLocal >= stage.startDate && dateLocal <= stage.endDate);
}

/**
 * Candidate todo items for the Weekly/Daily integration areas (Stage
 * 10/11) -- a todo item is "relevant" to a date range if its OWN
 * stage's date range overlaps that range at all (not merely contained
 * within it), since a stage spanning multiple weeks/months should keep
 * surfacing its own todos for every week/day it touches. Two civil-date
 * ranges [a1,a2] and [b1,b2] overlap iff a1 <= b2 AND b1 <= a2.
 */
export function resolveArcStrategyTodosForDateRange(
  todoItems: ArcStrategyTodoItem[],
  stages: ArcStrategyStage[],
  rangeStart: string,
  rangeEnd: string,
): ArcStrategyTodoItem[] {
  const overlappingStageIds = new Set(stages.filter((stage) => stage.startDate <= rangeEnd && rangeStart <= stage.endDate).map((stage) => stage.id));
  return todoItems.filter((item) => overlappingStageIds.has(item.stageId) && item.completedAt === null);
}

/**
 * ARC Strategy task, Stage 12 (adaptive editing): one-off
 * (`recurrence.kind === "once"`) Task instances only, linked to one of
 * THIS stage's own todo items, whose own `scheduledDate` now falls
 * outside the stage's own (possibly just-edited) [startDate, endDate] --
 * surfaced so an edited stage date range can offer "leave it / re-plan
 * it," never an automatic move or silent alteration of an already-
 * scheduled task. A recurring Task's own potential stage-range mismatch
 * is NOT auto-detected here -- a documented v1 scope limit, consistent
 * with `kind` governing completion semantics only (this module's own
 * top-of-file doc comment): a recurring strategy todo scheduled as a
 * recurring weekly Task has no single "scheduled date" to compare
 * against a stage's own range in the first place.
 */
export function resolveArcStrategyTasksOutsideStageRange(stage: ArcStrategyStage, todoItems: ArcStrategyTodoItem[], tasks: Task[]): Task[] {
  const linkedItemIds = new Set(resolveTodoItemsForStage(todoItems, stage.id).map((item) => item.id));
  return tasks.filter(
    (task) =>
      task.arcStrategyTodoItemId !== null &&
      linkedItemIds.has(task.arcStrategyTodoItemId) &&
      task.recurrence.kind === "once" &&
      task.scheduledDate !== null &&
      (task.scheduledDate < stage.startDate || task.scheduledDate > stage.endDate),
  );
}

export interface ArcStrategyOneTimeTodoProgress {
  completed: number;
  total: number;
}

export interface ArcStrategyRecurringTodoProgress {
  todoItemId: string;
  name: string;
  desiredFrequencyPerWeek: number | null;
  completionsTotal: number;
}

export interface ArcStrategyStageProgress {
  oneTime: ArcStrategyOneTimeTodoProgress;
  recurring: ArcStrategyRecurringTodoProgress[];
}

/**
 * "View task completion progress" for one stage -- one-time items
 * report a simple completed/total count (an item's own completedAt is
 * the single source of truth, never re-derived from completions);
 * recurring items report their own total completion count ever
 * recorded alongside their desired weekly frequency, if the user set
 * one -- completing one instance of a recurring item NEVER marks the
 * whole item permanently done, so there is no "completed" count for
 * the recurring half at all, only an ongoing tally.
 */
export function resolveArcStrategyStageProgress(stage: ArcStrategyStage, todoItems: ArcStrategyTodoItem[], completions: ArcStrategyTodoCompletion[]): ArcStrategyStageProgress {
  const itemsForStage = resolveTodoItemsForStage(todoItems, stage.id);
  const oneTimeItems = itemsForStage.filter((item) => item.kind === "one_time");
  const recurringItems = itemsForStage.filter((item) => item.kind === "recurring");

  return {
    oneTime: { completed: oneTimeItems.filter((item) => item.completedAt !== null).length, total: oneTimeItems.length },
    recurring: recurringItems.map((item) => ({
      todoItemId: item.id,
      name: item.name,
      desiredFrequencyPerWeek: item.desiredFrequencyPerWeek,
      completionsTotal: completions.filter((completion) => completion.todoItemId === item.id).length,
    })),
  };
}
