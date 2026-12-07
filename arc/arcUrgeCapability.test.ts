import test from "node:test";
import assert from "node:assert/strict";

import { createArcUrgeCapabilitySession } from "./arcUrgeCapability.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("createArcUrgeCapabilitySession creates a task-less session (mode arc_urge_capability, taskId null), with the competing-urge gate forced unconditionally to its 'yes' branch", () => {
  const session = createArcUrgeCapabilitySession(NOW, "before_task");
  assert.equal(session.mode, "arc_urge_capability");
  assert.equal(session.taskId, null);
  assert.equal(session.currentStep, "competing_urge_stop", "never competing_urge_check -- the trainee can never see or answer a skip option");
  assert.equal(session.taskPhase, "before_task");
  assert.equal(session.startedAt, NOW);
});

test("each of the 3 taskPhase values is carried through verbatim, and nothing else about the fresh session differs between them", () => {
  for (const taskPhase of ["mid_task", "before_task", "between_tasks"] as const) {
    const session = createArcUrgeCapabilitySession(NOW, taskPhase);
    assert.equal(session.taskPhase, taskPhase);
    assert.equal(session.currentStep, "competing_urge_stop");
    assert.equal(session.mode, "arc_urge_capability");
  }
});
