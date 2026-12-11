import { test } from "node:test";
import assert from "node:assert/strict";

import { applyTaskMomentumDraft, createTaskMomentumDraft, resolveTaskMomentumButtonLabel, resolveTaskMomentumLevel } from "./taskMomentum.ts";
import type { TaskArcBehaviourSettings } from "./taskArcBehaviourSettings.ts";

function settings(overrides: Partial<TaskArcBehaviourSettings> = {}): TaskArcBehaviourSettings {
  return {
    taskIdentityId: "identity-1",
    actionTriggerText: "trigger",
    actionReactionText: "reaction",
    actionReminderEnabled: true,
    needArcPreTaskMinutesBefore: null,
    needArcPreTaskAlertDisabled: false,
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("button label shows the level when set", () => {
  assert.equal(resolveTaskMomentumButtonLabel(null), "⚡ מומנטום");
  assert.equal(resolveTaskMomentumButtonLabel(6), "⚡ מומנטום 6");
  assert.equal(resolveTaskMomentumButtonLabel(0), "⚡ מומנטום 0");
});

test("resolveTaskMomentumLevel reads by task identity", () => {
  const all = [settings({ requiredMomentumLevel: 7 })];
  assert.equal(resolveTaskMomentumLevel(all, "identity-1"), 7);
  assert.equal(resolveTaskMomentumLevel(all, "other"), null);
});

test("applying a draft keeps trigger/reaction fields and drops custom text for non-custom picks", () => {
  const base = settings({ customAbilityMantraText: "old" });
  const draft = { ...createTaskMomentumDraft(base), requiredMomentumLevel: 8, abilityMantraId: "capable" as const, customAbilityMantraText: "ignored" };
  const updated = applyTaskMomentumDraft(base, draft, "2026-02-02T00:00:00.000Z");
  assert.equal(updated.requiredMomentumLevel, 8);
  assert.equal(updated.abilityMantraId, "capable");
  assert.equal(updated.customAbilityMantraText, null);
  assert.equal(updated.actionTriggerText, "trigger");
  assert.equal(updated.actionReactionText, "reaction");
  assert.equal(updated.updatedAt, "2026-02-02T00:00:00.000Z");
});

test("custom picks keep trimmed text", () => {
  const draft = { ...createTaskMomentumDraft(settings()), abilityBodyLanguageOptionId: "custom" as const, customAbilityBodyLanguageText: "  זקוף  " };
  assert.equal(applyTaskMomentumDraft(settings(), draft, "x").customAbilityBodyLanguageText, "זקוף");
});

test("EntryUpgrade task: the draft carries the pre-task-alert override/disabled fields through create and apply, independent of the momentum/ability fields", () => {
  const base = settings({ needArcPreTaskMinutesBefore: 10, needArcPreTaskAlertDisabled: true });
  const draft = createTaskMomentumDraft(base);
  assert.equal(draft.needArcPreTaskMinutesBefore, 10);
  assert.equal(draft.needArcPreTaskAlertDisabled, true);

  const reactivated = applyTaskMomentumDraft(base, { ...draft, needArcPreTaskMinutesBefore: 8, needArcPreTaskAlertDisabled: false }, "x");
  assert.equal(reactivated.needArcPreTaskMinutesBefore, 8);
  assert.equal(reactivated.needArcPreTaskAlertDisabled, false);
});
