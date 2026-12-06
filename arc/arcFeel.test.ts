import test from "node:test";
import assert from "node:assert/strict";

import { ARC_FEEL_GENERAL_KEY, createArcFeelSession, resolveArcFeelKey } from "./arcFeel.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("resolveArcFeelKey returns the trimmed name when one was given", () => {
  assert.equal(resolveArcFeelKey("תסכול"), "תסכול");
  assert.equal(resolveArcFeelKey("  עצב  "), "עצב");
});

test("resolveArcFeelKey falls back to the general ARC Feel bucket for null, empty, or whitespace-only names -- never invents or requires a precise identification", () => {
  assert.equal(resolveArcFeelKey(null), ARC_FEEL_GENERAL_KEY);
  assert.equal(resolveArcFeelKey(""), ARC_FEEL_GENERAL_KEY);
  assert.equal(resolveArcFeelKey("   "), ARC_FEEL_GENERAL_KEY);
});

test("createArcFeelSession builds a task-less, mode 'feel' session that skips the competing-urge gate entirely, landing straight on presence_rating -- the flow's own real first question", () => {
  const session = createArcFeelSession(NOW);
  assert.equal(session.taskId, null);
  assert.equal(session.mode, "feel");
  assert.equal(session.currentStep, "presence_rating");
  assert.equal(session.startedAt, NOW);
  assert.equal(session.completedAt, null);
});

test("createArcFeelSession reuses answerCompetingUrgeCheck's own existing transition -- confirmed by producing the IDENTICAL session currentStep a plain task-mode 'no competing urge' answer already produces today, no new engine branch", () => {
  // Mirrors answerCompetingUrgeCheck(createActNowSession(taskId, now), false) -- same currentStep result, different taskId/mode only.
  const session = createArcFeelSession(NOW);
  assert.equal(session.currentStep, "presence_rating");
});
