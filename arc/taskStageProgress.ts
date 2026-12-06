/**
 * arc/taskStageProgress.ts
 *
 * Unified Task Stages task: which of a task's own configured action
 * stages (arc/taskStage.ts) is currently active, and which are already
 * completed, for the CURRENT task-start session only -- single-slot,
 * exactly mirroring arc/taskTimer.ts's own single-slot TaskTimerRun
 * (data/storage.ts persists both side by side, cleared together --
 * see that file's own doc). A fresh TaskStageProgress is created every
 * time a staged task is (re)started, never reused across a later
 * occurrence of a recurring task -- "completed" here is per-run, never
 * baked into the stage template itself.
 *
 * ARC Enjoy task: `overrideStages` lets a single run use a stage
 * breakdown that did NOT come from the task's own permanent, editor-
 * configured Task.actionStages -- set only when the trainee chose an
 * enjoyable action at start time (a 2-entry [enjoy action, rest of
 * task] breakdown, synthesized fresh each run), absent/null for every
 * other run. Task.actionStages itself is never read, written, or
 * mutated by that choice -- resolveEffectiveActionStages below is the
 * ONE place "which stages array is actually active" gets decided, so
 * every caller that used to read task.actionStages directly reads this
 * instead, with zero other behavior change when overrideStages is
 * absent.
 */

import type { TaskActionStage } from "./taskStage.ts";

export interface TaskStageProgress {
  taskId: string;
  activeStageId: string;
  completedStageIds: string[];
  overrideStages?: TaskActionStage[] | null;
  /**
   * ARCPlay Stage 7: which mechanism produced `overrideStages`, if
   * any -- "arc_enjoy" for ARC Enjoy's own 2-stage breakdown,
   * "arc_play" for a level's own breakdown (arc/arcPlayGame.ts's
   * buildArcPlayOverrideStages). Additive and optional so every
   * pre-existing record (and every ordinary, non-overridden run)
   * normalizes to null, completely unaffected. The two sources are
   * mutually exclusive by construction -- live/ActiveTaskScreen.tsx's
   * own start-of-task chooser only ever sets ONE of chosenArcPlayLevel/
   * chosenEnjoyableAction per run, never both -- so this is a plain
   * tag, never a precedence rule between the two.
   */
  overrideSource?: "arc_enjoy" | "arc_play" | null;
}

export function createTaskStageProgress(taskId: string, activeStageId: string): TaskStageProgress {
  return { taskId, activeStageId, completedStageIds: [], overrideStages: null, overrideSource: null };
}

/** Backfills a record saved before a later field existed. */
export function normalizeTaskStageProgress(progress: TaskStageProgress): TaskStageProgress {
  return {
    ...progress,
    completedStageIds: Array.isArray(progress.completedStageIds) ? progress.completedStageIds : [],
    overrideStages: progress.overrideStages ?? null,
    overrideSource: progress.overrideSource ?? null,
  };
}

/**
 * The one place "which stages array is actually active" is decided --
 * an ARC-Enjoy-chosen overrideStages always wins when present, never
 * layered with/compared against the task's own actionStages; otherwise
 * falls back to the task's own breakdown (or null, for a legacy task
 * with no breakdown at all) exactly as every caller already behaved
 * before this field existed.
 */
export function resolveEffectiveActionStages(stageProgress: TaskStageProgress | null, taskActionStages: TaskActionStage[] | null): TaskActionStage[] | null {
  return stageProgress?.overrideStages ?? taskActionStages;
}

export function isStageCompleted(progress: TaskStageProgress, stageId: string): boolean {
  return progress.completedStageIds.includes(stageId);
}

/**
 * Requirement 4's own "idempotent so repeated taps cannot complete
 * multiple stages accidentally": marking a stage already in
 * completedStageIds a second time is a complete no-op (same object
 * identity even), so a double-tap before the UI re-renders can never
 * advance twice or append a duplicate id.
 */
export function markStageCompleted(progress: TaskStageProgress, stageId: string): TaskStageProgress {
  if (isStageCompleted(progress, stageId)) return progress;
  return { ...progress, completedStageIds: [...progress.completedStageIds, stageId] };
}

export function advanceStageProgress(progress: TaskStageProgress, nextStageId: string): TaskStageProgress {
  return { ...progress, activeStageId: nextStageId };
}

/** "Preserve overall task progress" -- the sum of completed stages' own planned durations, for a simple "X of Y minutes done" readout; never re-derives completion from elapsed timer seconds, only from what was actually confirmed done. */
export function resolveCompletedDurationMinutes(stages: { id: string; durationMinutes: number }[], progress: TaskStageProgress): number {
  return stages.filter((stage) => isStageCompleted(progress, stage.id)).reduce((total, stage) => total + stage.durationMinutes, 0);
}
