/**
 * arc/taskEnjoyableAction.ts
 *
 * ARC Enjoy task, section 2: "what part did you enjoy most about this
 * task?" -- a trainee's own saved, reusable enjoyable action for a
 * SPECIFIC task, each with its own chosen duration (how long to spend
 * on it at the START of the task next time), a like signal, and a
 * usage counter. Deliberately its own dedicated, taskId-keyed CRUD-list
 * record -- same "small, mutable (editable/deletable) history" shape as
 * arc/taskReflection.ts's own TaskReflection, never folded into
 * arc/positiveMemory.ts's own PositiveMemory (that record is a
 * from-scratch-every-save documentation entry, not a reusable,
 * start-of-task action template).
 *
 * Recurring-task requirement (ARC Enjoy, section 2): satisfied for
 * free, with no extra modeling -- a recurring task's every occurrence
 * shares the exact same Task.id, so keying an enjoyable action by
 * taskId alone already gives every occurrence of a recurring task the
 * same shared, reusable list, surviving a task-time change or a daily
 * schedule reset exactly like arc/taskReflection.ts's own history does.
 */

export interface TaskEnjoyableAction {
  id: string;
  taskId: string;
  text: string;
  durationMinutes: number;
  liked: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export function createTaskEnjoyableAction(id: string, taskId: string, text: string, durationMinutes: number, now: string): TaskEnjoyableAction {
  return { id, taskId, text, durationMinutes, liked: false, usageCount: 0, createdAt: now, updatedAt: now };
}

/** Backfills a record saved before `liked`/`usageCount` existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeTaskEnjoyableAction(action: TaskEnjoyableAction): TaskEnjoyableAction {
  return { ...action, liked: action.liked ?? false, usageCount: action.usageCount ?? 0 };
}

export function enjoyableActionsForTask(actions: TaskEnjoyableAction[], taskId: string): TaskEnjoyableAction[] {
  return actions.filter((action) => action.taskId === taskId);
}

/**
 * ARC Enjoy, section 3: "ARCHI will suggest starting from the
 * preferred enjoyable action" -- a plain, explainable default (liked
 * first, then the most-used, then the most recently touched), never
 * randomized. The task-start chooser always lets the trainee override
 * this via an equally-tappable alternative/"define new"/"skip," which
 * is what actually satisfies "never absolute" here -- not randomness
 * in which one gets suggested first. null for an empty list.
 */
export function resolvePreferredEnjoyableAction(actions: TaskEnjoyableAction[]): TaskEnjoyableAction | null {
  if (actions.length === 0) return null;
  const sorted = [...actions].sort((a, b) => {
    if (a.liked !== b.liked) return a.liked ? -1 : 1;
    if (a.usageCount !== b.usageCount) return b.usageCount - a.usageCount;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  return sorted[0];
}

export function upsertEnjoyableActionInList(actions: TaskEnjoyableAction[], updated: TaskEnjoyableAction): TaskEnjoyableAction[] {
  const index = actions.findIndex((action) => action.id === updated.id);
  if (index === -1) return [...actions, updated];
  const next = [...actions];
  next[index] = updated;
  return next;
}

export function removeEnjoyableActionFromList(actions: TaskEnjoyableAction[], id: string): TaskEnjoyableAction[] {
  return actions.filter((action) => action.id !== id);
}

export function setEnjoyableActionLiked(action: TaskEnjoyableAction, liked: boolean, now: string): TaskEnjoyableAction {
  return { ...action, liked, updatedAt: now };
}

export function incrementEnjoyableActionUsage(action: TaskEnjoyableAction, now: string): TaskEnjoyableAction {
  return { ...action, usageCount: action.usageCount + 1, updatedAt: now };
}
