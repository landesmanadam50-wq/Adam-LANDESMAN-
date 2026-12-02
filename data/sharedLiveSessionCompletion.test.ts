import test from "node:test";
import assert from "node:assert/strict";

import { recordSharedLiveSessionCompletion } from "./sharedLiveSessionCompletion.ts";
import { recordCombinedSessionCompletion } from "./personalDevelopmentRouteProgressPersistence.ts";
import type { PersonalDevelopmentRouteProgressStorageDependencies } from "./personalDevelopmentRouteProgressPersistence.ts";
import type { PersonalDevelopmentRouteProgressStore } from "./storage.ts";
import type { PersonalDevelopmentSharedFacts } from "../arc/sharedLiveSessionFacts.ts";
import type { CombinedLiveSessionFacts } from "../arc/combinedLiveSessionFacts.ts";

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-01T00:05:00.000Z";

function pdFacts(overrides: Partial<CombinedLiveSessionFacts> = {}): CombinedLiveSessionFacts {
  return {
    sessionId: "session-1",
    routeConfigId: "route-1",
    mode: "full",
    cadence: "reactive",
    configuredItemIds: ["t1"],
    selectedItemIds: ["t1"],
    practicedItemIds: ["t1"],
    completedTypes: ["thought"],
    primaryFactorId: "t1",
    stateProfileId: null,
    stateIncluded: false,
    stateInclusionDecision: null,
    presenceSelectedForSession: false,
    presenceMode: "skipped",
    reassessmentAnswer: null,
    factorRatingHistory: [],
    desiredStateRating: null,
    actionOutcomeKind: "factor_only",
    stateActionReached: false,
    stateActionCompleted: false,
    factorActionReached: true,
    factorActionCompleted: true,
    sharedActionCompleted: false,
    beneficialActionPolicy: "required",
    stateActionSkipped: false,
    factorActionSkipped: false,
    sharedActionSkipped: false,
    terminalCompleted: true,
    stageAtStart: 1,
    ...overrides,
  };
}

function pdSharedFacts(overrides: Partial<CombinedLiveSessionFacts> = {}): PersonalDevelopmentSharedFacts {
  return { track: "personal_development", facts: pdFacts(overrides) };
}

function fakePdDeps(initial: PersonalDevelopmentRouteProgressStore = {}): PersonalDevelopmentRouteProgressStorageDependencies {
  let store = initial;
  return {
    loadStore: async () => store,
    saveStore: async (next) => {
      store = next;
    },
  };
}

// --- Dispatch ---

test("a personal_development facts object is tagged and routed to the PD outcome shape", async () => {
  const outcome = await recordSharedLiveSessionCompletion(pdSharedFacts(), NOW, { personalDevelopment: fakePdDeps() });
  assert.equal(outcome.track, "personal_development");
  assert.equal(outcome.outcome.kind, "applied");
});

// --- Compatibility: the PD branch is a pure, unmodified delegation ---

test("the PD branch produces byte-identical results to calling recordCombinedSessionCompletion directly", async () => {
  const deps = fakePdDeps();
  const direct = await recordCombinedSessionCompletion(pdFacts({ sessionId: "compat-1" }), NOW, deps);

  const deps2 = fakePdDeps();
  const viaShared = await recordSharedLiveSessionCompletion(pdSharedFacts({ sessionId: "compat-1" }), NOW, { personalDevelopment: deps2 });

  assert.deepEqual(viaShared.outcome, direct, "identical outcome object -- the shared controller never reshapes it");
});

test("the PD branch preserves PD's own idempotency ledger exactly -- a duplicate session is still a no-op", async () => {
  const deps = fakePdDeps();
  await recordSharedLiveSessionCompletion(pdSharedFacts({ sessionId: "dup-1" }), NOW, { personalDevelopment: deps });
  const retry = await recordSharedLiveSessionCompletion(pdSharedFacts({ sessionId: "dup-1" }), LATER, { personalDevelopment: deps });
  assert.equal(retry.outcome.kind, "duplicate_session");
});
