/**
 * arc/savedArcExercise.ts
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 1: the
 * one shared, reusable "ARC exercise" record -- created either by
 * ARC Behaviour's own manual component-builder, or automatically by
 * Need ARC itself, and selectable/reusable by either side from then on.
 * Supersedes arc/actNowSaving.ts's ActNowSnapshot (single-value-per-task,
 * never more than one) with a genuine multi-entry-per-task CRUD-list
 * record -- same "no Task-side pointer field, query by taskId" shape as
 * arc/taskEnjoyableAction.ts's own TaskEnjoyableAction, which this module
 * mirrors deliberately (including resolvePreferredSavedArcExercise's
 * exact tie-breaking order, copied verbatim rather than routed through
 * arc/arcEnjoyPreferences.ts -- see the plan's own "Correction 3").
 *
 * arc/actNowSaving.ts itself is untouched by this stage -- its own
 * exports stay available for whichever later stage wires the actual
 * migration off of it; this module only reads its ActNowSnapshot TYPE
 * (never its functions) for fromLegacyActNowSnapshot below.
 */

import type { ActNowSessionState, ActNowStepId, BodyLanguageOptionId } from "./actNowFlow.ts";
import type { BodyScanContractionSelection, BodyScanOpeningSelection } from "./bodyScanSelection.ts";
import type { ActNowSnapshot } from "./actNowSaving.ts";

export type SavedArcExerciseSource = "need_arc" | "arc_behaviour";

export interface SavedArcExercise {
  id: string;
  source: SavedArcExerciseSource;
  /** null ONLY for a standalone (task-less) arc_behaviour record (a later stage's concern) -- a need_arc-sourced record is always task-linked, since Need ARC itself is always invoked with a task context. */
  taskId: string | null;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  firstActionText: string;
  desiredSuccessText: string | null;
  contractionRegions: BodyScanContractionSelection[];
  openingRegions: BodyScanOpeningSelection[];
  selectedBodyLanguageOptionIds: BodyLanguageOptionId[];
  /** Set only when source === "arc_behaviour" -- the trigger the trainee defined for this behavior. null for a need_arc-sourced record. */
  triggerText: string | null;
  /** Set only when source === "arc_behaviour" -- the desired reaction/behavior following triggerText. null for a need_arc-sourced record. */
  reactionText: string | null;
  /** null = "all steps" (always true for a need_arc-sourced record, which never excludes any of Need ARC's own 11 steps). An explicit subset of ARC Behaviour's own 4 togglable steps (cut_thought/widen_field/sound_awareness/dwell_in_sensation) for an arc_behaviour-sourced record built via the manual component picker. */
  componentStepIds: ActNowStepId[] | null;
  liked: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export function generateSavedArcExerciseId(): string {
  return `saved-arc-exercise-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Builds a record from a session's current fields -- the same field
 * set arc/actNowSaving.ts's own captureActNowSnapshot already captures,
 * plus the new source/trigger/reaction/componentStepIds fields supplied
 * via `extra` (none of which exist on ActNowSessionState itself).
 * `taskId` defaults to the session's own taskId unless `extra.taskId`
 * explicitly overrides it (needed for a future standalone-ARC-Behaviour
 * stage, where the session itself may carry a real taskId: null while
 * the caller still wants a task-scoped record, or vice versa).
 */
export function createSavedArcExerciseFromSession(
  session: ActNowSessionState,
  id: string,
  source: SavedArcExerciseSource,
  now: string,
  extra?: { taskId?: string | null; triggerText?: string | null; reactionText?: string | null; componentStepIds?: ActNowStepId[] | null }
): SavedArcExercise {
  return {
    id,
    source,
    taskId: extra?.taskId !== undefined ? extra.taskId : session.taskId,
    selectedFeeling: session.selectedFeeling,
    customFeelingText: session.customFeelingText,
    resolvedFeelingMantra: session.resolvedFeelingMantra,
    firstActionText: session.firstActionText,
    desiredSuccessText: session.desiredSuccessText,
    contractionRegions: session.contractionRegions,
    openingRegions: session.openingRegions,
    selectedBodyLanguageOptionIds: session.selectedBodyLanguageOptionIds,
    triggerText: extra?.triggerText ?? null,
    reactionText: extra?.reactionText ?? null,
    componentStepIds: extra?.componentStepIds ?? null,
    liked: false,
    usageCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * The inverse of createSavedArcExerciseFromSession -- applied when a
 * matching exercise auto-appears for whichever task Need ARC is running
 * against, or when ARC Behaviour re-opens one of its own saved
 * exercises to edit/re-practice it. Mirrors
 * arc/actNowSaving.ts's own applyActNowSnapshotToSession exactly for
 * every field ActNowSessionState actually has room for.
 *
 * Deliberately does NOT thread triggerText/reactionText through onto
 * the session: ActNowSessionState has no field to receive them (its own
 * "action" concept is firstActionText alone), and adding one is out of
 * this stage's scope. A later stage's ARC-Behaviour builder screen reads
 * exercise.triggerText/reactionText directly off the SavedArcExercise
 * record itself (to seed its own trigger/reaction display or an inline
 * edit form), never through this function.
 */
export function applySavedArcExerciseToSession(session: ActNowSessionState, exercise: SavedArcExercise): ActNowSessionState {
  return {
    ...session,
    selectedFeeling: exercise.selectedFeeling,
    customFeelingText: exercise.customFeelingText,
    resolvedFeelingMantra: exercise.resolvedFeelingMantra,
    firstActionText: exercise.firstActionText,
    desiredSuccessText: exercise.desiredSuccessText,
    contractionRegions: exercise.contractionRegions,
    openingRegions: exercise.openingRegions,
    selectedBodyLanguageOptionIds: exercise.selectedBodyLanguageOptionIds,
  };
}

/** Backfills a record saved before a later field existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeSavedArcExercise(raw: SavedArcExercise): SavedArcExercise {
  return {
    ...raw,
    taskId: raw.taskId ?? null,
    selectedFeeling: raw.selectedFeeling ?? null,
    customFeelingText: raw.customFeelingText ?? null,
    resolvedFeelingMantra: raw.resolvedFeelingMantra ?? "",
    firstActionText: raw.firstActionText ?? "",
    desiredSuccessText: raw.desiredSuccessText ?? null,
    contractionRegions: Array.isArray(raw.contractionRegions) ? raw.contractionRegions : [],
    openingRegions: Array.isArray(raw.openingRegions) ? raw.openingRegions : [],
    selectedBodyLanguageOptionIds: Array.isArray(raw.selectedBodyLanguageOptionIds) ? raw.selectedBodyLanguageOptionIds : [],
    triggerText: raw.triggerText ?? null,
    reactionText: raw.reactionText ?? null,
    componentStepIds: raw.componentStepIds ?? null,
    liked: raw.liked ?? false,
    usageCount: raw.usageCount ?? 0,
  };
}

export function savedArcExercisesForTask(exercises: SavedArcExercise[], taskId: string): SavedArcExercise[] {
  return exercises.filter((exercise) => exercise.taskId === taskId);
}

/** Standalone (task-less) ARC Behaviour exercises only -- a need_arc-sourced record is never standalone, since Need ARC itself is always invoked with a task context. */
export function savedArcExercisesStandalone(exercises: SavedArcExercise[]): SavedArcExercise[] {
  return exercises.filter((exercise) => exercise.taskId === null && exercise.source === "arc_behaviour");
}

export function upsertSavedArcExerciseInList(exercises: SavedArcExercise[], exercise: SavedArcExercise): SavedArcExercise[] {
  const index = exercises.findIndex((entry) => entry.id === exercise.id);
  if (index === -1) return [...exercises, exercise];
  const next = exercises.slice();
  next[index] = exercise;
  return next;
}

export function removeSavedArcExerciseFromList(exercises: SavedArcExercise[], id: string): SavedArcExercise[] {
  return exercises.filter((exercise) => exercise.id !== id);
}

export function setSavedArcExerciseLiked(exercise: SavedArcExercise, liked: boolean, now: string): SavedArcExercise {
  return { ...exercise, liked, updatedAt: now };
}

export function incrementSavedArcExerciseUsage(exercise: SavedArcExercise, now: string): SavedArcExercise {
  return { ...exercise, usageCount: exercise.usageCount + 1, updatedAt: now };
}

/**
 * Selection among a task's several saved exercises -- a plain,
 * explainable default (liked first, then the most-used, then the most
 * recently touched), never randomized. Copied verbatim from
 * arc/taskEnjoyableAction.ts's own resolvePreferredEnjoyableAction
 * (same tie-breaking order) rather than routed through
 * arc/arcEnjoyPreferences.ts's weighted-draw machinery -- deliberately
 * self-contained and deterministic, per the plan's own "Correction 3."
 * null for an empty list.
 */
export function resolvePreferredSavedArcExercise(exercises: SavedArcExercise[]): SavedArcExercise | null {
  if (exercises.length === 0) return null;
  const sorted = [...exercises].sort((a, b) => {
    if (a.liked !== b.liked) return a.liked ? -1 : 1;
    if (a.usageCount !== b.usageCount) return b.usageCount - a.usageCount;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  return sorted[0];
}

/**
 * Converts one legacy arc/actNowSaving.ts ActNowSnapshot into a
 * SavedArcExercise, source "need_arc", for the one-time storage
 * migration a later stage wires up. Returns null for a `taskId: null`
 * legacy snapshot -- a standalone Need ARC snapshot never had a stable
 * identity worth preserving (confirmed: no free-text-action identity
 * mechanism exists anywhere in this codebase), so there is nothing
 * meaningful to carry forward for it.
 */
export function fromLegacyActNowSnapshot(snapshot: ActNowSnapshot, now: string): SavedArcExercise | null {
  if (snapshot.taskId === null) return null;
  return {
    id: snapshot.id,
    source: "need_arc",
    taskId: snapshot.taskId,
    selectedFeeling: snapshot.selectedFeeling,
    customFeelingText: snapshot.customFeelingText,
    resolvedFeelingMantra: snapshot.resolvedFeelingMantra,
    firstActionText: snapshot.firstActionText,
    desiredSuccessText: snapshot.desiredSuccessText,
    contractionRegions: snapshot.contractionRegions,
    openingRegions: snapshot.openingRegions,
    selectedBodyLanguageOptionIds: snapshot.selectedBodyLanguageOptionIds,
    triggerText: null,
    reactionText: null,
    componentStepIds: null,
    liked: false,
    usageCount: 0,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt ?? now,
  };
}
