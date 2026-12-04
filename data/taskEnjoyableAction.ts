/**
 * data/taskEnjoyableAction.ts
 *
 * ARC Enjoy task: AsyncStorage-backed orchestration for
 * arc/taskEnjoyableAction.ts's pure TaskEnjoyableAction model --
 * save/edit/delete/like/record-usage. Unlike data/taskReflection.ts's
 * own IO wrapper, no alarm-refresh side effect is needed here: an
 * enjoyable action never feeds any notification's title/body text.
 */

import {
  createTaskEnjoyableAction,
  enjoyableActionsForTask,
  incrementEnjoyableActionUsage,
  removeEnjoyableActionFromList,
  setEnjoyableActionLiked,
  upsertEnjoyableActionInList,
  type TaskEnjoyableAction,
} from "../arc/taskEnjoyableAction.ts";
import { generateTaskEnjoyableActionId } from "../arc/tasks.ts";
import { loadTaskEnjoyableActions, saveTaskEnjoyableActions } from "./storage.ts";

/** Saves a brand-new enjoyable action for this task. A blank text is never saved -- mirrors every other optional free-text field in this codebase (the trainee simply skipped it). */
export async function saveNewEnjoyableAction(taskId: string, text: string, durationMinutes: number, now: Date = new Date()): Promise<TaskEnjoyableAction | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const actions = await loadTaskEnjoyableActions();
  const action = createTaskEnjoyableAction(generateTaskEnjoyableActionId(), taskId, trimmed, durationMinutes, now.toISOString());
  await saveTaskEnjoyableActions([...actions, action]);
  return action;
}

/** Every enjoyable action saved for this task -- survives recurring occurrences, task-time changes, and daily schedule resets for free (taskId-keyed, no date component at all). */
export async function listEnjoyableActionsForTask(taskId: string): Promise<TaskEnjoyableAction[]> {
  const actions = await loadTaskEnjoyableActions();
  return enjoyableActionsForTask(actions, taskId);
}

/** Corrects an existing enjoyable action's text/duration in place -- never creates a new history row for it. A blank text is a no-op, same convention as saveNewEnjoyableAction. */
export async function editEnjoyableAction(id: string, text: string, durationMinutes: number, now: Date = new Date()): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  const actions = await loadTaskEnjoyableActions();
  const existing = actions.find((action) => action.id === id);
  if (!existing) return;
  await saveTaskEnjoyableActions(upsertEnjoyableActionInList(actions, { ...existing, text: trimmed, durationMinutes, updatedAt: now.toISOString() }));
}

/** `now` is accepted only to match this module's own `(id, ..., now?)` convention shared with every sibling mutator here -- deletion itself needs no timestamp. */
export async function deleteEnjoyableAction(id: string, now: Date = new Date()): Promise<void> {
  void now;
  const actions = await loadTaskEnjoyableActions();
  const existing = actions.find((action) => action.id === id);
  if (!existing) return;
  await saveTaskEnjoyableActions(removeEnjoyableActionFromList(actions, id));
}

export async function toggleEnjoyableActionLiked(id: string, liked: boolean, now: Date = new Date()): Promise<void> {
  const actions = await loadTaskEnjoyableActions();
  const existing = actions.find((action) => action.id === id);
  if (!existing) return;
  await saveTaskEnjoyableActions(upsertEnjoyableActionInList(actions, setEnjoyableActionLiked(existing, liked, now.toISOString())));
}

/** ARC Enjoy, section 3: "the more the user tries actions... the more the app learns" -- recorded every time this action is actually chosen to start a task with. */
export async function recordEnjoyableActionUsage(id: string, now: Date = new Date()): Promise<void> {
  const actions = await loadTaskEnjoyableActions();
  const existing = actions.find((action) => action.id === id);
  if (!existing) return;
  await saveTaskEnjoyableActions(upsertEnjoyableActionInList(actions, incrementEnjoyableActionUsage(existing, now.toISOString())));
}
