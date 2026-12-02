/**
 * data/pendingSharedActionExecutionPersistence.ts
 *
 * Adaptive ARC architecture task (unified PD/ARC Goal), Phase 4: the
 * orchestration layer between arc/pendingSharedActionExecution.ts's own
 * pure state machine and data/storage.ts's PendingSharedActionExecutionStore
 * persistence -- mirrors data/personalDevelopmentRouteProgressPersistence.ts's
 * own "load -> pure apply -> save" shape.
 *
 * (ARC Goal removal, Unified ARC Simplification: this module used to
 * also own commitArcGoalProgressIfReady -- the ArcGoal progress-write
 * code path -- removed along with ARC Goal, including its own
 * data/arcGoalSessionProgressPersistence.ts dependency.)
 *
 * Same accepted non-atomicity caveat as the sibling persistence
 * modules: plain load -> update -> save sequences, not atomic
 * transactions, no locking.
 */

import { loadPendingSharedActionExecutionStore, savePendingSharedActionExecutionStore } from "./storage.ts";
import type { PendingSharedActionExecutionStore } from "./storage.ts";
import {
  confirmPendingActionRole,
  createPendingSharedActionExecution,
  resolvePendingSharedActionExecutionKey,
} from "../arc/pendingSharedActionExecution.ts";
import type { PendingActionRoleId, PendingSharedActionExecution } from "../arc/pendingSharedActionExecution.ts";
import type { LiveSessionTrack } from "../arc/sharedLiveSessionFacts.ts";

export interface PendingSharedActionExecutionStorageDependencies {
  loadStore: () => Promise<PendingSharedActionExecutionStore>;
  saveStore: (store: PendingSharedActionExecutionStore) => Promise<void>;
}

const defaultPendingSharedActionExecutionStorageDependencies: PendingSharedActionExecutionStorageDependencies = {
  loadStore: loadPendingSharedActionExecutionStore,
  saveStore: savePendingSharedActionExecutionStore,
};

export async function loadPendingSharedActionExecution(
  track: LiveSessionTrack,
  ownerId: string,
  deps: PendingSharedActionExecutionStorageDependencies = defaultPendingSharedActionExecutionStorageDependencies
): Promise<PendingSharedActionExecution | null> {
  const store = await deps.loadStore();
  return store[resolvePendingSharedActionExecutionKey(track, ownerId)] ?? null;
}

/**
 * Starts a brand-new session's queue and persists it immediately --
 * replaces any prior record for this (track, ownerId) wholesale, exactly
 * mirroring arc/pendingSharedActionExecution.ts's own
 * createPendingSharedActionExecution doc ("never reuses a stale queue
 * from an earlier session").
 */
export async function startPendingSharedActionExecution(
  track: LiveSessionTrack,
  ownerId: string,
  sessionId: string,
  roleIds: PendingActionRoleId[],
  now: string,
  deps: PendingSharedActionExecutionStorageDependencies = defaultPendingSharedActionExecutionStorageDependencies
): Promise<PendingSharedActionExecution> {
  const store = await deps.loadStore();
  const key = resolvePendingSharedActionExecutionKey(track, ownerId);
  const execution = createPendingSharedActionExecution(track, ownerId, sessionId, roleIds, now);
  await deps.saveStore({ ...store, [key]: execution });
  return execution;
}

export type ConfirmActionRoleOutcome = { kind: "confirmed"; execution: PendingSharedActionExecution } | { kind: "no_pending_execution" };

/** Loads the record, applies the pure confirmPendingActionRole, and saves the WHOLE store back -- always, even on a no-op confirmation (an unknown or already-confirmed role), since the write is cheap and this keeps the persisted `updatedAt` semantics identical to the pure function's own (a genuine no-op never changes it). Reports "no_pending_execution" rather than fabricating one when no session has been started for this owner yet. */
export async function confirmActionRoleAndPersist(
  track: LiveSessionTrack,
  ownerId: string,
  roleId: PendingActionRoleId,
  now: string,
  deps: PendingSharedActionExecutionStorageDependencies = defaultPendingSharedActionExecutionStorageDependencies
): Promise<ConfirmActionRoleOutcome> {
  const store = await deps.loadStore();
  const key = resolvePendingSharedActionExecutionKey(track, ownerId);
  const existing = store[key];
  if (!existing) return { kind: "no_pending_execution" };
  const confirmed = confirmPendingActionRole(existing, roleId, now);
  await deps.saveStore({ ...store, [key]: confirmed });
  return { kind: "confirmed", execution: confirmed };
}
