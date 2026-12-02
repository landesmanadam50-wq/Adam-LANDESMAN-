import test from "node:test";
import assert from "node:assert/strict";

import { confirmActionRoleAndPersist, loadPendingSharedActionExecution, startPendingSharedActionExecution } from "./pendingSharedActionExecutionPersistence.ts";
import type { PendingSharedActionExecutionStorageDependencies } from "./pendingSharedActionExecutionPersistence.ts";
import type { PendingSharedActionExecutionStore } from "./storage.ts";

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-01T00:05:00.000Z";

const BENEFICIAL_ACTION_ROLE = "beneficial_action";
const IDENTITY_GOAL_ACTION_ROLE = "identity_goal_action";

function fakePendingDeps(initial: PendingSharedActionExecutionStore = {}): PendingSharedActionExecutionStorageDependencies & { savedStores: PendingSharedActionExecutionStore[] } {
  let store = initial;
  const savedStores: PendingSharedActionExecutionStore[] = [];
  return {
    savedStores,
    loadStore: async () => store,
    saveStore: async (next) => {
      store = next;
      savedStores.push(next);
    },
  };
}

test("startPendingSharedActionExecution persists a fresh action_pending record", async () => {
  const deps = fakePendingDeps();
  const execution = await startPendingSharedActionExecution("personal_development", "prog-1", "session-1", [BENEFICIAL_ACTION_ROLE, IDENTITY_GOAL_ACTION_ROLE], NOW, deps);
  assert.equal(execution.status, "action_pending");
  const loaded = await loadPendingSharedActionExecution("personal_development", "prog-1", deps);
  assert.deepEqual(loaded, execution);
});

test("starting a new session replaces any prior record wholesale", async () => {
  const deps = fakePendingDeps();
  await startPendingSharedActionExecution("personal_development", "prog-1", "session-1", [BENEFICIAL_ACTION_ROLE], NOW, deps);
  await confirmActionRoleAndPersist("personal_development", "prog-1", BENEFICIAL_ACTION_ROLE, LATER, deps);
  const fresh = await startPendingSharedActionExecution("personal_development", "prog-1", "session-2", [BENEFICIAL_ACTION_ROLE, IDENTITY_GOAL_ACTION_ROLE], LATER, deps);
  assert.equal(fresh.sessionId, "session-2");
  assert.equal(fresh.actionQueue[0].status, "pending", "the old session's confirmation never carries over");
});

test("confirmActionRoleAndPersist reports no_pending_execution when no session was ever started", async () => {
  const deps = fakePendingDeps();
  const outcome = await confirmActionRoleAndPersist("personal_development", "prog-1", BENEFICIAL_ACTION_ROLE, NOW, deps);
  assert.deepEqual(outcome, { kind: "no_pending_execution" });
});

test("confirmActionRoleAndPersist confirms and persists", async () => {
  const deps = fakePendingDeps();
  await startPendingSharedActionExecution("personal_development", "prog-1", "session-1", [BENEFICIAL_ACTION_ROLE], NOW, deps);
  const outcome = await confirmActionRoleAndPersist("personal_development", "prog-1", BENEFICIAL_ACTION_ROLE, LATER, deps);
  assert.equal(outcome.kind, "confirmed");
  if (outcome.kind !== "confirmed") return;
  assert.equal(outcome.execution.actionQueue[0].status, "confirmed");
  const reloaded = await loadPendingSharedActionExecution("personal_development", "prog-1", deps);
  assert.equal(reloaded?.actionQueue[0].status, "confirmed", "persisted, not just returned");
});
