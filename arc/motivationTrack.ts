/**
 * arc/motivationTrack.ts
 *
 * ARC Motivation -- the pure data model for a user's personal
 * motivation "tracks" (e.g. exercise, learning, work, cleaning,
 * creating, project work). A track links to tasks/To-Do items and
 * pre-configures hindering/supportive emotions+sensations, mantras,
 * supportive actions, and one or more "difficulty types" each with its
 * own optional-step preferences (arc/stepPreferences.ts).
 *
 * Same pure, storage-free, React-free split as arc/emotionTrack.ts and
 * arc/arcAddiction.ts; persistence lives in data/motivationTrackStorage.ts.
 *
 * A track never runs its own regulation engine: entering it only
 * threads motivationTrackId/motivationDifficultyId onto the EXISTING
 * arc/newArcLiveSteps.ts session -- see data/emotionalCheckInRouting.ts.
 */

import {
  normalizeBodyScanContractionSelections,
  normalizeBodyScanHeavinessSelections,
  normalizeBodyScanOpeningSelections,
  type BodyScanContractionSelection,
  type BodyScanHeavinessSelection,
  type BodyScanOpeningSelection,
} from "./bodyScanSelection.ts";
import {
  clampTrainingDurationSeconds,
  normalizeTrainingProgression,
  type TrainingProgression,
} from "./progressiveTrainingProgression.ts";
import { normalizeStepPreferences, type StepPreferences } from "./stepPreferences.ts";
import { normalizeTrackBodySensations, type TrackBodySensation } from "./trackBodySensation.ts";

export type { TrackBodySensation } from "./trackBodySensation.ts";

/** ARC Act progressive training task: the action-performance timer's own starting point and default growth step, before any training has adjusted them. */
export const DEFAULT_ACT_DURATION_SECONDS = 60;
export const DEFAULT_ACT_STEP_SECONDS = 15;

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

export interface MotivationDifficultyConfig {
  id: string;
  /** The difficulty type's own label, e.g. "קשה לי להתחיל", "אני מוסח". */
  label: string;
  /** @deprecated superseded by contractionRegions/heavinessRegions below -- kept for backward compatibility, no UI writes it any more. */
  hinderingSensations: TrackBodySensation[];
  /** Same rationale as arc/emotionTrack.ts's InterferingEmotionConfig.contractionRegions -- this difficulty's own contraction regions, real BodyScanContractionSelection shape. */
  contractionRegions: BodyScanContractionSelection[];
  /** Same rationale, this difficulty's own heaviness/closedness regions. */
  heavinessRegions: BodyScanHeavinessSelection[];
  /** null => inherit the track-level default (all steps included); set => this difficulty's own combination. */
  stepPreferences: StepPreferences | null;
}

export interface MotivationTrack {
  id: string;
  name: string;
  /** Fixed-task / To-Do item ids this track is linked from (see arc/taskLinkedAction.ts's "motivation_track" kind). */
  linkedTaskIds: string[];
  difficulties: MotivationDifficultyConfig[];
  hinderingEmotionLabels: string[];
  supportiveEmotionLabels: string[];
  /** @deprecated superseded by supportiveOpeningRegions below -- kept for backward compatibility, no UI writes it any more. */
  supportiveSensations: TrackBodySensation[];
  /** Same rationale as arc/emotionTrack.ts's EmotionTrack.supportiveOpeningRegions -- this track's own supportive/opening body regions, real BodyScanOpeningSelection shape. */
  supportiveOpeningRegions: BodyScanOpeningSelection[];
  supportiveActions: string[];
  mantras: string[];
  /**
   * ARC Act progressive training task ("turn ARCHI... into a system
   * that gradually trains... capability to act"): the free-text action
   * being trained (e.g. "לפתוח את המחשב ולהתחיל לכתוב"), and the
   * current, live target for how long the trainee performs it in ARC
   * Act's own post-practice training step. "" / the default duration
   * when the trainee never defined a trained action yet.
   */
  actActionText: string;
  actCurrentDurationSeconds: number;
  actProgression: TrainingProgression;
  /** Track-level default step preferences, used when a difficulty has none of its own. null => every optional step included. */
  stepPreferences: StepPreferences | null;
  /** ARC Emotion / ARC Motivation Phase 2 task: same role as EmotionTrack.ownedManifestId (arc/emotionTrack.ts) -- this track's own, dedicated PurposeManifest, created lazily. null for every track that has never defined a new behavior directly from the track. */
  ownedManifestId: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

export function generateMotivationTrackId(): string {
  return `motivation-track-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateMotivationDifficultyId(): string {
  return `motivation-difficulty-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

function trimStringList(values: string[] | undefined): string[] {
  return (values ?? []).map((text) => text.trim()).filter((text) => text.length > 0);
}

export function createMotivationTrack(
  id: string,
  fields: {
    name: string;
    linkedTaskIds?: string[];
    difficulties?: MotivationDifficultyConfig[];
    hinderingEmotionLabels?: string[];
    supportiveEmotionLabels?: string[];
    supportiveSensations?: TrackBodySensation[];
    supportiveOpeningRegions?: BodyScanOpeningSelection[];
    supportiveActions?: string[];
    mantras?: string[];
    actActionText?: string;
    actCurrentDurationSeconds?: number;
    actProgression?: TrainingProgression;
  },
  now: string
): MotivationTrack {
  return {
    id,
    name: fields.name.trim(),
    linkedTaskIds: fields.linkedTaskIds ?? [],
    difficulties: fields.difficulties ?? [],
    hinderingEmotionLabels: trimStringList(fields.hinderingEmotionLabels),
    supportiveEmotionLabels: trimStringList(fields.supportiveEmotionLabels),
    supportiveSensations: fields.supportiveSensations ?? [],
    supportiveOpeningRegions: fields.supportiveOpeningRegions ?? [],
    supportiveActions: trimStringList(fields.supportiveActions),
    mantras: trimStringList(fields.mantras),
    actActionText: (fields.actActionText ?? "").trim(),
    actCurrentDurationSeconds: clampTrainingDurationSeconds(fields.actCurrentDurationSeconds ?? DEFAULT_ACT_DURATION_SECONDS),
    actProgression: normalizeTrainingProgression(fields.actProgression, DEFAULT_ACT_STEP_SECONDS),
    stepPreferences: null,
    ownedManifestId: null,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createMotivationDifficulty(
  id: string,
  label: string,
  hinderingSensations: TrackBodySensation[] = [],
  contractionRegions: BodyScanContractionSelection[] = [],
  heavinessRegions: BodyScanHeavinessSelection[] = []
): MotivationDifficultyConfig {
  return { id, label: label.trim(), hinderingSensations, contractionRegions, heavinessRegions, stepPreferences: null };
}

export interface MotivationTrackValidation {
  valid: boolean;
  errors: string[];
}

export function validateMotivationTrack(track: Pick<MotivationTrack, "name">): MotivationTrackValidation {
  const errors: string[] = [];
  if (track.name.trim().length === 0) errors.push("יש לתת שם למסלול.");
  return { valid: errors.length === 0, errors };
}

export function updateMotivationTrack(track: MotivationTrack, patch: Partial<Omit<MotivationTrack, "id" | "createdAt">>, now: string): MotivationTrack {
  const merged: MotivationTrack = { ...track, ...patch, id: track.id, createdAt: track.createdAt, updatedAt: now };
  return normalizeMotivationTrack(merged);
}

/** Resolves which step preferences apply for a given difficulty: its own override if set, else the track-level default (both may be null => full step set). */
export function resolveMotivationTrackStepPreferences(track: MotivationTrack, difficultyId: string | null): StepPreferences | null {
  if (difficultyId) {
    const difficulty = track.difficulties.find((entry) => entry.id === difficultyId);
    if (difficulty?.stepPreferences) return difficulty.stepPreferences;
  }
  return track.stepPreferences;
}

/** Whether `taskId` is linked to this track -- used by the ARC Act overlay button's auto-detect. */
export function isTaskLinkedToMotivationTrack(track: MotivationTrack, taskId: string): boolean {
  return track.linkedTaskIds.includes(taskId);
}

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

function normalizeStepPreferencesOrNull(raw: unknown): StepPreferences | null {
  if (!raw || typeof raw !== "object") return null;
  const normalized = normalizeStepPreferences(raw);
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeStringList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((text): text is string => typeof text === "string" && text.trim().length > 0).map((text) => text.trim()) : [];
}

function normalizeDifficulty(raw: unknown): MotivationDifficultyConfig | null {
  const value = (raw ?? {}) as Partial<MotivationDifficultyConfig>;
  if (typeof value.label !== "string" || value.label.trim().length === 0) return null;
  return {
    id: typeof value.id === "string" && value.id.length > 0 ? value.id : generateMotivationDifficultyId(),
    label: value.label.trim(),
    hinderingSensations: normalizeTrackBodySensations(value.hinderingSensations),
    contractionRegions: normalizeBodyScanContractionSelections(value.contractionRegions),
    heavinessRegions: normalizeBodyScanHeavinessSelections(value.heavinessRegions),
    stepPreferences: normalizeStepPreferencesOrNull(value.stepPreferences),
  };
}

/** Defensive normalization applied on every load -- a damaged or older record never crashes the route. */
export function normalizeMotivationTrack(raw: MotivationTrack): MotivationTrack {
  const value = (raw ?? {}) as Partial<MotivationTrack>;
  const now = new Date(0).toISOString();
  const difficulties = Array.isArray(value.difficulties)
    ? value.difficulties.map(normalizeDifficulty).filter((entry): entry is MotivationDifficultyConfig => entry !== null)
    : [];
  return {
    id: typeof value.id === "string" && value.id.length > 0 ? value.id : generateMotivationTrackId(),
    name: typeof value.name === "string" ? value.name.trim() : "",
    linkedTaskIds: Array.isArray(value.linkedTaskIds) ? value.linkedTaskIds.filter((id): id is string => typeof id === "string" && id.length > 0) : [],
    difficulties,
    hinderingEmotionLabels: normalizeStringList(value.hinderingEmotionLabels),
    supportiveEmotionLabels: normalizeStringList(value.supportiveEmotionLabels),
    supportiveSensations: normalizeTrackBodySensations(value.supportiveSensations),
    supportiveOpeningRegions: normalizeBodyScanOpeningSelections(value.supportiveOpeningRegions),
    supportiveActions: normalizeStringList(value.supportiveActions),
    mantras: normalizeStringList(value.mantras),
    actActionText: typeof value.actActionText === "string" ? value.actActionText.trim() : "",
    actCurrentDurationSeconds: clampTrainingDurationSeconds(typeof value.actCurrentDurationSeconds === "number" ? value.actCurrentDurationSeconds : DEFAULT_ACT_DURATION_SECONDS),
    actProgression: normalizeTrainingProgression(value.actProgression, DEFAULT_ACT_STEP_SECONDS),
    stepPreferences: normalizeStepPreferencesOrNull(value.stepPreferences),
    ownedManifestId: typeof value.ownedManifestId === "string" ? value.ownedManifestId : null,
    archived: value.archived === true,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : now,
  };
}

// ---------------------------------------------------------------------------
// List helpers
// ---------------------------------------------------------------------------

export function upsertMotivationTrackInList(tracks: readonly MotivationTrack[], track: MotivationTrack): MotivationTrack[] {
  const index = tracks.findIndex((existing) => existing.id === track.id);
  if (index === -1) return [...tracks, track];
  const next = [...tracks];
  next[index] = track;
  return next;
}

export function deleteMotivationTrackFromList(tracks: readonly MotivationTrack[], id: string): MotivationTrack[] {
  return tracks.filter((track) => track.id !== id);
}

/** Links a task to this track -- idempotent, used by the TaskLinkedActionPicker wiring. */
export function linkTaskToMotivationTrack(track: MotivationTrack, taskId: string): MotivationTrack {
  if (track.linkedTaskIds.includes(taskId)) return track;
  return { ...track, linkedTaskIds: [...track.linkedTaskIds, taskId] };
}

export function unlinkTaskFromMotivationTrack(track: MotivationTrack, taskId: string): MotivationTrack {
  if (!track.linkedTaskIds.includes(taskId)) return track;
  return { ...track, linkedTaskIds: track.linkedTaskIds.filter((id) => id !== taskId) };
}
