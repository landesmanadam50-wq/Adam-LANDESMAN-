/**
 * arc/actNowSaving.ts
 *
 * ARCHI -- Unified ARC Simplification (Stage 2): the new per-task
 * "remember what I set up last time" saving for the "קשה לפעול" (Act
 * Now) flow -- a fresh, small, independent module (its own
 * ActNowSnapshot shape), deliberately NOT threading arc/arcSaving.ts's
 * trigger-centric ArcTrigger/ArcSavedBodyOption types (those are being
 * deleted along with the rest of the old trigger-based ARC Save UI;
 * the new per-task auto-apply model replaces that whole concept).
 *
 * Mirrors arc/arcSaving.ts's own CRUD-on-array pattern: pure functions
 * only, no React, no AsyncStorage -- the actual AsyncStorage key this
 * list is persisted under (plus the new Task.savedActNowExerciseId
 * field linking a task to one of these snapshots) is added as part of
 * Stage 3's wiring work, not here.
 */

import type { BodyScanContractionSelection, BodyScanOpeningSelection } from "./bodyScanSelection.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";

/**
 * Everything from a completed ActNowSessionState worth remembering per
 * task -- deliberately excludes the purely transient fields
 * (`currentStep`, `heardSoundText`, `startedAt`/`completedAt`), which
 * only ever make sense for a single, in-progress session, not a
 * reusable saved snapshot.
 */
export interface ActNowSnapshot {
  id: string;
  taskId: string | null;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  firstActionText: string;
  desiredSuccessText: string | null;
  contractionRegions: BodyScanContractionSelection[];
  openingRegions: BodyScanOpeningSelection[];
  createdAt: string;
  updatedAt: string;
}

export function generateActNowSnapshotId(): string {
  return `act-now-snapshot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Captures a completed (or in-progress -- callers decide when) session into its own reusable snapshot record. */
export function captureActNowSnapshot(session: ActNowSessionState, id: string, now: string): ActNowSnapshot {
  return {
    id,
    taskId: session.taskId,
    selectedFeeling: session.selectedFeeling,
    customFeelingText: session.customFeelingText,
    resolvedFeelingMantra: session.resolvedFeelingMantra,
    firstActionText: session.firstActionText,
    desiredSuccessText: session.desiredSuccessText,
    contractionRegions: session.contractionRegions,
    openingRegions: session.openingRegions,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * The inverse of captureActNowSnapshot -- applied when a task's own
 * saved snapshot auto-appears ("זה מה שהגדרת בפעם הקודמת -- המשך /
 * ערוך"). Never touches `currentStep`/timestamps; the caller decides
 * where in the flow to resume from.
 */
export function applyActNowSnapshotToSession(session: ActNowSessionState, snapshot: ActNowSnapshot): ActNowSessionState {
  return {
    ...session,
    selectedFeeling: snapshot.selectedFeeling,
    customFeelingText: snapshot.customFeelingText,
    resolvedFeelingMantra: snapshot.resolvedFeelingMantra,
    firstActionText: snapshot.firstActionText,
    desiredSuccessText: snapshot.desiredSuccessText,
    contractionRegions: snapshot.contractionRegions,
    openingRegions: snapshot.openingRegions,
  };
}

export function updateActNowSnapshot(
  snapshot: ActNowSnapshot,
  patch: Partial<Pick<ActNowSnapshot, "selectedFeeling" | "customFeelingText" | "resolvedFeelingMantra" | "firstActionText" | "desiredSuccessText" | "contractionRegions" | "openingRegions">>,
  now: string
): ActNowSnapshot {
  return { ...snapshot, ...patch, updatedAt: now };
}

export function upsertActNowSnapshotInList(snapshots: ActNowSnapshot[], snapshot: ActNowSnapshot): ActNowSnapshot[] {
  const index = snapshots.findIndex((entry) => entry.id === snapshot.id);
  if (index === -1) return [...snapshots, snapshot];
  const next = snapshots.slice();
  next[index] = snapshot;
  return next;
}

export function deleteActNowSnapshotFromList(snapshots: ActNowSnapshot[], id: string): ActNowSnapshot[] {
  return snapshots.filter((entry) => entry.id !== id);
}

export function findActNowSnapshotById(snapshots: ActNowSnapshot[], id: string): ActNowSnapshot | null {
  return snapshots.find((entry) => entry.id === id) ?? null;
}
