import test from "node:test";
import assert from "node:assert/strict";

import { createArcUrgeAcceptanceSession } from "./arcUrgeAcceptance.ts";
import { advanceActNowSession } from "./actNowFlow.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("createArcUrgeAcceptanceSession creates a task-less session (mode arc_urge_acceptance, taskId null), starting at side_view_imagery -- never the competing-urge gate at all", () => {
  const session = createArcUrgeAcceptanceSession(NOW);
  assert.equal(session.mode, "arc_urge_acceptance");
  assert.equal(session.taskId, null);
  assert.equal(session.currentStep, "side_view_imagery");
  assert.equal(session.startedAt, NOW);
  assert.equal(session.taskPhase, null, "taskPhase is a capability-track-only concept -- irrelevant here, left at its default");
});

test("side_view_imagery advances directly to presence_rating -- ARC Feel's own real first adaptive question, same as this track reuses the entire existing 'has_feeling' path structurally unchanged", () => {
  const session = advanceActNowSession(createArcUrgeAcceptanceSession(NOW));
  assert.equal(session.currentStep, "presence_rating");
});
