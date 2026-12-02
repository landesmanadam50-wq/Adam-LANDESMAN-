import test from "node:test";
import assert from "node:assert/strict";

import { toPersonalDevelopmentSharedFacts } from "./sharedLiveSessionFacts.ts";
import { toCombinedLiveSessionFacts } from "./combinedLiveSessionFacts.ts";
import { createCombinedLiveSession } from "./combinedLiveSession.ts";
import type { CreateCombinedLiveSessionInput } from "./combinedLiveSession.ts";
import { createEmptyPersonalDevelopmentRouteConfig } from "./personalDevelopmentRouteConfig.ts";
import type { PersonalDevelopmentRouteConfig } from "./personalDevelopmentRouteConfig.ts";

const NOW = "2026-01-01T00:00:00.000Z";

function config(overrides: Partial<PersonalDevelopmentRouteConfig> = {}): PersonalDevelopmentRouteConfig {
  return { ...createEmptyPersonalDevelopmentRouteConfig("route1", "prog1", NOW), ...overrides };
}

function baseCombinedInput(overrides: Partial<CreateCombinedLiveSessionInput> = {}): CreateCombinedLiveSessionInput {
  return { mode: "full", config: config(), items: [], stateProfiles: [], presenceArcs: [], startedAt: NOW, stageAtStart: 1, generateSessionId: () => "session-1", ...overrides };
}

// --- Personal Development wrapper ---

test("toPersonalDevelopmentSharedFacts tags the track and delegates entirely to toCombinedLiveSessionFacts", () => {
  const state = createCombinedLiveSession(baseCombinedInput());
  const wrapped = toPersonalDevelopmentSharedFacts(state);
  assert.equal(wrapped.track, "personal_development");
  assert.deepEqual(wrapped.facts, toCombinedLiveSessionFacts(state));
});

test("toPersonalDevelopmentSharedFacts forwards the cadence argument unchanged", () => {
  const state = createCombinedLiveSession(baseCombinedInput());
  const wrapped = toPersonalDevelopmentSharedFacts(state, "proactive");
  assert.equal(wrapped.facts.cadence, "proactive");
});

test("toPersonalDevelopmentSharedFacts defaults cadence to reactive, same as toCombinedLiveSessionFacts", () => {
  const state = createCombinedLiveSession(baseCombinedInput());
  const wrapped = toPersonalDevelopmentSharedFacts(state);
  assert.equal(wrapped.facts.cadence, "reactive");
});
