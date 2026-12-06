/**
 * arc/taskIdentityLibrary.ts
 *
 * Persistent Task Identity task: a pure, read-only VIEW over the
 * existing Task table -- never a second, duplicated "task template"
 * storage collection. Groups every Task row by `taskIdentityId`
 * (arc/tasks.ts) and picks one representative per identity (the most
 * recently updated row), so the task editor's own "pick an existing
 * task instead of typing a new one" picker has exactly one entry per
 * real-world task, regardless of how many live/archived/completed
 * occurrences currently exist for it.
 *
 * Not to be confused with arc/taskLibraryUsage.ts, an unrelated,
 * pre-existing module ("which tasks reference this ArcBuild/ArcGoal/
 * StateProfile") -- deliberately named differently to avoid any
 * confusion between the two.
 *
 * Pure, no React/AsyncStorage -- same split as every other arc/*.ts
 * module; the caller loads the Task[] via data/storage.ts.
 */

import type { Task } from "./tasks.ts";
import { TIME_PLANNING_TASK_ID } from "./tasks.ts";

export interface TaskIdentityLibraryEntry {
  taskIdentityId: string;
  /** The most recently updated Task row sharing this identity -- used to pre-fill a new occurrence's own identity-like fields (title, description, etc.), never its schedule/status fields. */
  representative: Task;
  /** How many Task rows (any status) currently share this identity -- purely informational for the picker UI. */
  occurrenceCount: number;
}

/**
 * The reserved time-planning task (arc/tasks.ts's own
 * TIME_PLANNING_TASK_ID) is a singleton utility task, never a
 * real-world task identity a trainee would want to "add again" --
 * excluded here the same way it already excludes itself from
 * arc/dailyPlan.ts's resolveDailyPlan.
 */
export function resolveTaskIdentityLibrary(tasks: readonly Task[]): TaskIdentityLibraryEntry[] {
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    if (task.id === TIME_PLANNING_TASK_ID) continue;
    const existing = groups.get(task.taskIdentityId);
    if (existing) existing.push(task);
    else groups.set(task.taskIdentityId, [task]);
  }
  const entries: TaskIdentityLibraryEntry[] = [];
  for (const [taskIdentityId, occurrences] of groups) {
    const representative = [...occurrences].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    entries.push({ taskIdentityId, representative, occurrenceCount: occurrences.length });
  }
  return entries.sort((a, b) => b.representative.updatedAt.localeCompare(a.representative.updatedAt));
}

/** Plain case-insensitive substring match over the representative's own title -- the picker's own search box, never a second/fuzzy matching engine. */
export function filterTaskIdentityLibrary(entries: readonly TaskIdentityLibraryEntry[], query: string): TaskIdentityLibraryEntry[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...entries];
  return entries.filter((entry) => entry.representative.title.toLowerCase().includes(trimmed));
}
