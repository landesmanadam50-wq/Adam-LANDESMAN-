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
import { resolveOpeningRegionsForBodyLanguageOptions } from "./actNowFlow.ts";
import type { BodyScanContractionSelection, BodyScanOpeningSelection } from "./bodyScanSelection.ts";
import type { ActNowSnapshot } from "./actNowSaving.ts";

export type SavedArcExerciseSource = "need_arc" | "arc_behaviour" | "arc_feel";

export interface SavedArcExercise {
  id: string;
  source: SavedArcExerciseSource;
  /**
   * null for a standalone (task-less) arc_behaviour record, for every
   * arc_feel-sourced record (which is scoped by `feelingKey` instead,
   * never by a task), and for a need_arc-sourced record created from a
   * task-less Need ARC session (standalone entry points, e.g. Home's
   * own "feeling" cube, already run Need ARC with no task today).
   */
  taskId: string | null;
  /**
   * ARC Feel task: set ONLY for an arc_feel-sourced record -- the
   * feeling/sensation key (arc/arcFeel.ts's own resolveArcFeelKey) this
   * exercise's likes/history/preferred-status are scoped to. A
   * deliberately SEPARATE field from `taskId` (never an overload of
   * it) so `taskId` stays self-documenting as "a real task" everywhere
   * else in this codebase. null for every need_arc/arc_behaviour
   * record.
   */
  feelingKey: string | null;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  firstActionText: string;
  desiredSuccessText: string | null;
  contractionRegions: BodyScanContractionSelection[];
  openingRegions: BodyScanOpeningSelection[];
  selectedBodyLanguageOptionIds: BodyLanguageOptionId[];
  /**
   * ARC Method Upgrade task, Part A: the independent positive sibling
   * of selectedBodyLanguageOptionIds above -- defaults to `[]` for
   * every record saved before this field existed (normalizeSavedArcExercise
   * below), so an old record's regulation body language keeps its
   * exact prior meaning while the new positive step still runs its own
   * auto-select-by-likes freely for it, never pre-filled from this
   * empty array.
   */
  selectedPositiveBodyLanguageOptionIds: BodyLanguageOptionId[];
  /** Set only when source === "arc_behaviour" -- the trigger the trainee defined for this behavior. null for a need_arc-sourced record. */
  triggerText: string | null;
  /** Set only when source === "arc_behaviour" -- the desired reaction/behavior following triggerText. null for a need_arc-sourced record. */
  reactionText: string | null;
  /**
   * @deprecated Need ARC: Adaptive Habit Preparation & Task Support task:
   * the manual component picker this field fed is retired -- the
   * adaptive algorithm has no "pre-choose which optional steps"
   * concept any more, so this is never read for step-filtering
   * anywhere. Kept only so a record saved before this change keeps
   * loading/normalizing without crashing; never written with a real
   * value going forward (always null for a record saved by the
   * current code).
   */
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
  extra?: { taskId?: string | null; feelingKey?: string | null; triggerText?: string | null; reactionText?: string | null; componentStepIds?: ActNowStepId[] | null }
): SavedArcExercise {
  return {
    id,
    source,
    taskId: extra?.taskId !== undefined ? extra.taskId : session.taskId,
    feelingKey: extra?.feelingKey ?? null,
    selectedFeeling: session.selectedFeeling,
    customFeelingText: session.customFeelingText,
    resolvedFeelingMantra: session.resolvedFeelingMantra,
    firstActionText: session.firstActionText,
    desiredSuccessText: session.desiredSuccessText,
    contractionRegions: session.contractionRegions,
    openingRegions: session.openingRegions,
    selectedBodyLanguageOptionIds: session.selectedBodyLanguageOptionIds,
    selectedPositiveBodyLanguageOptionIds: session.selectedPositiveBodyLanguageOptionIds,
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
 * against. Mirrors arc/actNowSaving.ts's own applyActNowSnapshotToSession,
 * but only for the FIXED settings the Need ARC: Adaptive Habit
 * Preparation & Task Support task's own design keeps reusable across
 * occurrences -- feeling + body-language. It deliberately does NOT
 * reapply firstActionText/desiredSuccessText any more: the action is
 * now always auto-derived fresh from the task's own current title
 * (live/ActNowFlowScreen.tsx's mount effect), never from whatever text
 * happened to be saved earlier, so a later task-title edit is always
 * reflected. It also never touches the adaptive fields
 * (presenceRating/unpleasantFeelingChoice/unpleasantFeelingName/
 * acceptanceChoice) -- those have no counterpart on SavedArcExercise at
 * all, by design (section 8's own "never persist adaptive answers as
 * fixed choices" rule): every session decides them fresh.
 *
 * Deliberately does NOT thread triggerText/reactionText through onto
 * the session either: ActNowSessionState has no field to receive them
 * (its own "action" concept is firstActionText alone).
 */
export function applySavedArcExerciseToSession(session: ActNowSessionState, exercise: SavedArcExercise): ActNowSessionState {
  return {
    ...session,
    selectedFeeling: exercise.selectedFeeling,
    customFeelingText: exercise.customFeelingText,
    resolvedFeelingMantra: exercise.resolvedFeelingMantra,
    contractionRegions: exercise.contractionRegions,
    openingRegions: exercise.openingRegions,
    selectedBodyLanguageOptionIds: exercise.selectedBodyLanguageOptionIds,
    // ARC Method Upgrade task, Part A: the positive sibling -- empty
    // for every pre-existing record (normalizeSavedArcExercise's own
    // default), which leaves choose_positive_body_language's own
    // auto-select-by-likes free to run for it, never pre-filled from
    // nothing. positiveOpeningRegions is re-derived here (never stored
    // on the record itself) via the same union function the session's
    // own togglePositiveBodyLanguageOption/reuseRegulationBodyLanguageForPositive use.
    selectedPositiveBodyLanguageOptionIds: exercise.selectedPositiveBodyLanguageOptionIds,
    positiveOpeningRegions: resolveOpeningRegionsForBodyLanguageOptions(exercise.selectedPositiveBodyLanguageOptionIds),
  };
}

/** Backfills a record saved before a later field existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeSavedArcExercise(raw: SavedArcExercise): SavedArcExercise {
  return {
    ...raw,
    taskId: raw.taskId ?? null,
    feelingKey: raw.feelingKey ?? null,
    selectedFeeling: raw.selectedFeeling ?? null,
    customFeelingText: raw.customFeelingText ?? null,
    resolvedFeelingMantra: raw.resolvedFeelingMantra ?? "",
    firstActionText: raw.firstActionText ?? "",
    desiredSuccessText: raw.desiredSuccessText ?? null,
    contractionRegions: Array.isArray(raw.contractionRegions) ? raw.contractionRegions : [],
    openingRegions: Array.isArray(raw.openingRegions) ? raw.openingRegions : [],
    selectedBodyLanguageOptionIds: Array.isArray(raw.selectedBodyLanguageOptionIds) ? raw.selectedBodyLanguageOptionIds : [],
    selectedPositiveBodyLanguageOptionIds: Array.isArray(raw.selectedPositiveBodyLanguageOptionIds) ? raw.selectedPositiveBodyLanguageOptionIds : [],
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

/** ARC Feel task: the exact mirror of savedArcExercisesForTask above, scoped by feelingKey instead -- every arc_feel-sourced record carries one, every need_arc/arc_behaviour record never does, so this can never pick up a task-scoped record by accident. */
export function savedArcExercisesForFeeling(exercises: SavedArcExercise[], feelingKey: string): SavedArcExercise[] {
  return exercises.filter((exercise) => exercise.feelingKey === feelingKey);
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
    feelingKey: null,
    selectedFeeling: snapshot.selectedFeeling,
    customFeelingText: snapshot.customFeelingText,
    resolvedFeelingMantra: snapshot.resolvedFeelingMantra,
    firstActionText: snapshot.firstActionText,
    desiredSuccessText: snapshot.desiredSuccessText,
    contractionRegions: snapshot.contractionRegions,
    openingRegions: snapshot.openingRegions,
    selectedBodyLanguageOptionIds: snapshot.selectedBodyLanguageOptionIds,
    // ARC Method Upgrade task, Part A: a legacy snapshot predates the
    // regulation/positive split entirely -- never anything to carry
    // forward here.
    selectedPositiveBodyLanguageOptionIds: [],
    triggerText: null,
    reactionText: null,
    componentStepIds: null,
    liked: false,
    usageCount: 0,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt ?? now,
  };
}
