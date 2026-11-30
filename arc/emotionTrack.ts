/**
 * arc/emotionTrack.ts
 *
 * ARC Emotion -- the pure data model for a user's personal emotional
 * "tracks" (e.g. calm, confidence, joy, self-acceptance, love,
 * patience). A track pre-configures a target positive emotion plus one
 * or more interfering/unpleasant emotions, each with its own body
 * sensations and its own optional-step preferences (arc/stepPreferences.ts).
 *
 * This is a pure, storage-free, React-free module (persistence lives in
 * data/emotionTrackStorage.ts) so it is unit-tested directly, following
 * the exact same split arc/arcAddiction.ts already uses.
 *
 * A track never runs its own regulation engine: entering it only
 * threads emotionTrackId/emotionInterfererId onto the EXISTING
 * arc/newArcLiveSteps.ts session (same mechanism ARC GYM's
 * arcGymSituationId already uses) -- see data/emotionalCheckInRouting.ts.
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

/** ARC Feel progressive training task: the hold timer's own starting point and default growth step, before any training has adjusted them. */
export const DEFAULT_FEEL_HOLD_DURATION_SECONDS = 20;
export const DEFAULT_FEEL_HOLD_STEP_SECONDS = 5;

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

export interface InterferingEmotionConfig {
  id: string;
  /** The interfering/unpleasant emotion's own label, e.g. "חרדה". */
  label: string;
  /** @deprecated superseded by contractionRegions/heavinessRegions below -- kept for backward compatibility, no UI writes it any more. */
  bodySensations: TrackBodySensation[];
  /**
   * ARC Emotion / ARC Motivation personal-track settings task: this
   * interfering emotion's OWN contraction regions, using the exact same
   * BodyScanContractionSelection shape (arc/bodyScanSelection.ts) the
   * live engine's own body_scan_contraction step and ARC Addiction's
   * profile editor already use -- the real, reusable body-animation
   * infrastructure, never a new one.
   */
  contractionRegions: BodyScanContractionSelection[];
  /** Same rationale as contractionRegions above, for this interferer's own heaviness/closedness regions (the real tri-state BodyScanHeavinessSelection). */
  heavinessRegions: BodyScanHeavinessSelection[];
  /** null => inherit the track-level default (all steps included); set => this interferer's own combination. */
  stepPreferences: StepPreferences | null;
}

export interface EmotionTrack {
  id: string;
  name: string;
  /** The positive emotion this track cultivates, e.g. "רוגע". */
  targetPositiveEmotion: string;
  interferingEmotions: InterferingEmotionConfig[];
  /** @deprecated superseded by supportiveOpeningRegions below -- kept for backward compatibility, no UI writes it any more. */
  supportiveBodySensations: TrackBodySensation[];
  /**
   * ARC Emotion / ARC Motivation personal-track settings task: the
   * positive emotion's own supportive/opening body regions, using the
   * exact same BodyScanOpeningSelection shape (arc/bodyScanSelection.ts)
   * the live engine's own supportive_area_select/body_scan_opening_region
   * steps already use. Doubles as the ARC Feel progressive-training
   * timer's own target posture (see feelHoldInitialDurationSeconds and
   * friends below) -- one field, two consumers, never duplicated.
   */
  supportiveOpeningRegions: BodyScanOpeningSelection[];
  customMantras: string[];
  /**
   * ARC Feel progressive training task ("turn ARCHI... into a system
   * that gradually trains emotional... capabilities"): the current,
   * live target for how long the trainee holds the supportive body
   * language (supportiveOpeningRegions above) during Encoding, in
   * ARC Feel's own post-practice training step -- grown by
   * feelHoldProgression after a round completed in full, or left
   * unchanged ("hold" mode / an explicit shorten), never auto-lowered.
   */
  feelHoldCurrentDurationSeconds: number;
  feelHoldProgression: TrainingProgression;
  /** An optional supportive action to perform after the hold (e.g. "לצאת להליכה קצרה") -- null when the trainee never defined one, which this track must never force. */
  feelSupportiveActionText: string | null;
  /** null exactly when feelSupportiveActionText is null. */
  feelSupportiveActionDurationSeconds: number | null;
  /** Track-level default step preferences, used when an interferer has none of its own. null => every optional step included. */
  stepPreferences: StepPreferences | null;
  /**
   * ARC Emotion / ARC Motivation Phase 2 task: the id of this track's
   * own, dedicated PurposeManifest (arc/purposeManifest.ts's own
   * ownerEmotionTrackId points back here) -- created lazily the first
   * time this track's trainee defines a new behavior directly from the
   * track, rather than picking an existing one from the Manifest. null
   * for every track that has never done so (the common case), which is
   * byte-for-byte today's behavior: nothing about ARC Behaviour
   * practice changes until a track actually uses this new capability.
   */
  ownedManifestId: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

export function generateEmotionTrackId(): string {
  return `emotion-track-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateInterferingEmotionId(): string {
  return `emotion-interferer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

export function createEmotionTrack(
  id: string,
  fields: {
    name: string;
    targetPositiveEmotion?: string;
    interferingEmotions?: InterferingEmotionConfig[];
    supportiveBodySensations?: TrackBodySensation[];
    supportiveOpeningRegions?: BodyScanOpeningSelection[];
    customMantras?: string[];
    feelHoldCurrentDurationSeconds?: number;
    feelHoldProgression?: TrainingProgression;
    feelSupportiveActionText?: string | null;
    feelSupportiveActionDurationSeconds?: number | null;
  },
  now: string
): EmotionTrack {
  return {
    id,
    name: fields.name.trim(),
    targetPositiveEmotion: (fields.targetPositiveEmotion ?? "").trim(),
    interferingEmotions: fields.interferingEmotions ?? [],
    supportiveBodySensations: fields.supportiveBodySensations ?? [],
    supportiveOpeningRegions: fields.supportiveOpeningRegions ?? [],
    customMantras: (fields.customMantras ?? []).map((text) => text.trim()).filter((text) => text.length > 0),
    feelHoldCurrentDurationSeconds: clampTrainingDurationSeconds(fields.feelHoldCurrentDurationSeconds ?? DEFAULT_FEEL_HOLD_DURATION_SECONDS),
    feelHoldProgression: normalizeTrainingProgression(fields.feelHoldProgression, DEFAULT_FEEL_HOLD_STEP_SECONDS),
    feelSupportiveActionText: fields.feelSupportiveActionText?.trim() || null,
    feelSupportiveActionDurationSeconds: fields.feelSupportiveActionText?.trim() ? clampTrainingDurationSeconds(fields.feelSupportiveActionDurationSeconds ?? DEFAULT_FEEL_HOLD_DURATION_SECONDS) : null,
    stepPreferences: null,
    ownedManifestId: null,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createInterferingEmotion(
  id: string,
  label: string,
  bodySensations: TrackBodySensation[] = [],
  contractionRegions: BodyScanContractionSelection[] = [],
  heavinessRegions: BodyScanHeavinessSelection[] = []
): InterferingEmotionConfig {
  return { id, label: label.trim(), bodySensations, contractionRegions, heavinessRegions, stepPreferences: null };
}

export interface EmotionTrackValidation {
  valid: boolean;
  errors: string[];
}

export function validateEmotionTrack(track: Pick<EmotionTrack, "name">): EmotionTrackValidation {
  const errors: string[] = [];
  if (track.name.trim().length === 0) errors.push("יש לתת שם למסלול.");
  return { valid: errors.length === 0, errors };
}

export function updateEmotionTrack(track: EmotionTrack, patch: Partial<Omit<EmotionTrack, "id" | "createdAt">>, now: string): EmotionTrack {
  const merged: EmotionTrack = { ...track, ...patch, id: track.id, createdAt: track.createdAt, updatedAt: now };
  return normalizeEmotionTrack(merged);
}

/** Resolves which step preferences apply for a given interferer: its own override if set, else the track-level default (both may be null => full step set). */
export function resolveEmotionTrackStepPreferences(track: EmotionTrack, interfererId: string | null): StepPreferences | null {
  if (interfererId) {
    const interferer = track.interferingEmotions.find((entry) => entry.id === interfererId);
    if (interferer?.stepPreferences) return interferer.stepPreferences;
  }
  return track.stepPreferences;
}

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

function normalizeStepPreferencesOrNull(raw: unknown): StepPreferences | null {
  if (!raw || typeof raw !== "object") return null;
  const normalized = normalizeStepPreferences(raw);
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeInterferingEmotion(raw: unknown): InterferingEmotionConfig | null {
  const value = (raw ?? {}) as Partial<InterferingEmotionConfig>;
  if (typeof value.label !== "string" || value.label.trim().length === 0) return null;
  return {
    id: typeof value.id === "string" && value.id.length > 0 ? value.id : generateInterferingEmotionId(),
    label: value.label.trim(),
    bodySensations: normalizeTrackBodySensations(value.bodySensations),
    contractionRegions: normalizeBodyScanContractionSelections(value.contractionRegions),
    heavinessRegions: normalizeBodyScanHeavinessSelections(value.heavinessRegions),
    stepPreferences: normalizeStepPreferencesOrNull(value.stepPreferences),
  };
}

/** Defensive normalization applied on every load -- a damaged or older record never crashes the route. */
export function normalizeEmotionTrack(raw: EmotionTrack): EmotionTrack {
  const value = (raw ?? {}) as Partial<EmotionTrack>;
  const now = new Date(0).toISOString();
  const interferingEmotions = Array.isArray(value.interferingEmotions)
    ? value.interferingEmotions.map(normalizeInterferingEmotion).filter((entry): entry is InterferingEmotionConfig => entry !== null)
    : [];
  return {
    id: typeof value.id === "string" && value.id.length > 0 ? value.id : generateEmotionTrackId(),
    name: typeof value.name === "string" ? value.name.trim() : "",
    targetPositiveEmotion: typeof value.targetPositiveEmotion === "string" ? value.targetPositiveEmotion.trim() : "",
    interferingEmotions,
    supportiveBodySensations: normalizeTrackBodySensations(value.supportiveBodySensations),
    supportiveOpeningRegions: normalizeBodyScanOpeningSelections(value.supportiveOpeningRegions),
    customMantras: Array.isArray(value.customMantras)
      ? value.customMantras.filter((text): text is string => typeof text === "string" && text.trim().length > 0).map((text) => text.trim())
      : [],
    feelHoldCurrentDurationSeconds: clampTrainingDurationSeconds(typeof value.feelHoldCurrentDurationSeconds === "number" ? value.feelHoldCurrentDurationSeconds : DEFAULT_FEEL_HOLD_DURATION_SECONDS),
    feelHoldProgression: normalizeTrainingProgression(value.feelHoldProgression, DEFAULT_FEEL_HOLD_STEP_SECONDS),
    feelSupportiveActionText: typeof value.feelSupportiveActionText === "string" && value.feelSupportiveActionText.trim().length > 0 ? value.feelSupportiveActionText.trim() : null,
    feelSupportiveActionDurationSeconds:
      typeof value.feelSupportiveActionText === "string" && value.feelSupportiveActionText.trim().length > 0
        ? clampTrainingDurationSeconds(typeof value.feelSupportiveActionDurationSeconds === "number" ? value.feelSupportiveActionDurationSeconds : DEFAULT_FEEL_HOLD_DURATION_SECONDS)
        : null,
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

export function upsertEmotionTrackInList(tracks: readonly EmotionTrack[], track: EmotionTrack): EmotionTrack[] {
  const index = tracks.findIndex((existing) => existing.id === track.id);
  if (index === -1) return [...tracks, track];
  const next = [...tracks];
  next[index] = track;
  return next;
}

export function deleteEmotionTrackFromList(tracks: readonly EmotionTrack[], id: string): EmotionTrack[] {
  return tracks.filter((track) => track.id !== id);
}
