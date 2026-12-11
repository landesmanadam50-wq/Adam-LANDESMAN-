import test from "node:test";
import assert from "node:assert/strict";

import { createEmptyTask } from "./tasks.ts";
import {
  createTaskArcBehaviourSettingsFromLegacyTask,
  normalizeTaskArcBehaviourSettings,
  resolveEffectiveTaskArcBehaviourFields,
  resolveTaskArcBehaviourSettings,
  upsertTaskArcBehaviourSettingsInList,
} from "./taskArcBehaviourSettings.ts";
import type { TaskArcBehaviourSettings } from "./taskArcBehaviourSettings.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("resolveTaskArcBehaviourSettings finds by taskIdentityId, null when none exists for this identity", () => {
  const all: TaskArcBehaviourSettings[] = [
    {
      taskIdentityId: "id-1",
      actionTriggerText: "a",
      actionReactionText: "b",
      actionReminderEnabled: true,
      needArcPreTaskMinutesBefore: 5,
      needArcPreTaskAlertDisabled: false,
      requiredMomentumLevel: null,
      abilityBodyLanguageOptionId: null,
      customAbilityBodyLanguageText: null,
      abilityMantraId: null,
      customAbilityMantraText: null,
      updatedAt: NOW,
    },
  ];
  assert.equal(resolveTaskArcBehaviourSettings(all, "id-1")?.actionTriggerText, "a");
  assert.equal(resolveTaskArcBehaviourSettings(all, "id-2"), null);
});

test("createTaskArcBehaviourSettingsFromLegacyTask copies the task's own 4 legacy fields and its taskIdentityId, never mutating the task", () => {
  const task = { ...createEmptyTask("t1", "קריאה", "לפתוח ספר", NOW), taskIdentityId: "identity-1", actionTriggerText: "טריגר", actionReactionText: "תגובה", actionReminderEnabled: true, needArcPreTaskMinutesBefore: 10 };
  const settings = createTaskArcBehaviourSettingsFromLegacyTask(task, NOW);
  assert.deepEqual(settings, {
    taskIdentityId: "identity-1",
    actionTriggerText: "טריגר",
    actionReactionText: "תגובה",
    actionReminderEnabled: true,
    needArcPreTaskMinutesBefore: 10,
    needArcPreTaskAlertDisabled: false,
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
    updatedAt: NOW,
  });
  assert.equal(task.actionTriggerText, "טריגר", "the source task itself must never be mutated");
});

test("createTaskArcBehaviourSettingsFromLegacyTask backfills a task with none of the 4 fields ever set to null/false defaults", () => {
  const task = createEmptyTask("t1", "כותרת", "פעולה", NOW);
  const settings = createTaskArcBehaviourSettingsFromLegacyTask(task, NOW);
  assert.equal(settings.actionTriggerText, null);
  assert.equal(settings.actionReactionText, null);
  assert.equal(settings.actionReminderEnabled, false);
  assert.equal(settings.needArcPreTaskMinutesBefore, null);
  assert.equal(settings.needArcPreTaskAlertDisabled, false, "EntryUpgrade task: a legacy-migrated identity is alert-ELIGIBLE by default (the global default lead time applies), never disabled");
});

test("upsertTaskArcBehaviourSettingsInList inserts a new identity and replaces an existing one in place, keyed by taskIdentityId", () => {
  const first: TaskArcBehaviourSettings = {
    taskIdentityId: "id-1",
    actionTriggerText: null,
    actionReactionText: null,
    actionReminderEnabled: false,
    needArcPreTaskMinutesBefore: null,
    needArcPreTaskAlertDisabled: false,
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
    updatedAt: NOW,
  };
  const inserted = upsertTaskArcBehaviourSettingsInList([], first);
  assert.equal(inserted.length, 1);

  const second: TaskArcBehaviourSettings = {
    taskIdentityId: "id-2",
    actionTriggerText: null,
    actionReactionText: null,
    actionReminderEnabled: false,
    needArcPreTaskMinutesBefore: null,
    needArcPreTaskAlertDisabled: false,
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
    updatedAt: NOW,
  };
  const withSecond = upsertTaskArcBehaviourSettingsInList(inserted, second);
  assert.equal(withSecond.length, 2);

  const updatedFirst: TaskArcBehaviourSettings = { ...first, actionTriggerText: "חדש", updatedAt: "2026-02-01T00:00:00.000Z" };
  const replaced = upsertTaskArcBehaviourSettingsInList(withSecond, updatedFirst);
  assert.equal(replaced.length, 2, "replacing an existing identity must never grow the list");
  assert.equal(resolveTaskArcBehaviourSettings(replaced, "id-1")?.actionTriggerText, "חדש");
  assert.equal(resolveTaskArcBehaviourSettings(replaced, "id-2")?.actionTriggerText, null, "the other identity's own record must be untouched");
});

test("normalizeTaskArcBehaviourSettings backfills a record saved before a later field existed", () => {
  const raw = { taskIdentityId: "id-1", updatedAt: NOW } as TaskArcBehaviourSettings;
  const normalized = normalizeTaskArcBehaviourSettings(raw);
  assert.equal(normalized.actionTriggerText, null);
  assert.equal(normalized.actionReactionText, null);
  assert.equal(normalized.actionReminderEnabled, false);
  assert.equal(normalized.needArcPreTaskMinutesBefore, null);
  assert.equal(normalized.needArcPreTaskAlertDisabled, false);
  assert.equal(normalized.requiredMomentumLevel, null);
  assert.equal(normalized.abilityBodyLanguageOptionId, null);
  assert.equal(normalized.customAbilityBodyLanguageText, null);
  assert.equal(normalized.abilityMantraId, null);
  assert.equal(normalized.customAbilityMantraText, null);
});

test("resolveEffectiveTaskArcBehaviourFields prefers a real settings record for this identity over the task's own legacy fields", () => {
  const task = { ...createEmptyTask("t1", "כותרת", "פעולה", NOW), taskIdentityId: "identity-1", actionTriggerText: "ישן", needArcPreTaskMinutesBefore: 99 };
  const settings: TaskArcBehaviourSettings[] = [
    {
      taskIdentityId: "identity-1",
      actionTriggerText: "חדש",
      actionReactionText: "תגובה חדשה",
      actionReminderEnabled: true,
      needArcPreTaskMinutesBefore: 7,
      needArcPreTaskAlertDisabled: true,
      requiredMomentumLevel: null,
      abilityBodyLanguageOptionId: null,
      customAbilityBodyLanguageText: null,
      abilityMantraId: null,
      customAbilityMantraText: null,
      updatedAt: NOW,
    },
  ];
  const effective = resolveEffectiveTaskArcBehaviourFields(task, settings);
  assert.equal(effective.actionTriggerText, "חדש");
  assert.equal(effective.needArcPreTaskMinutesBefore, 7);
  assert.equal(effective.needArcPreTaskAlertDisabled, true, "the real settings record's own flag must win over the task's legacy fields too (which have no equivalent concept)");
});

test("resolveEffectiveTaskArcBehaviourFields falls back to the task's own legacy fields when this identity has no settings record yet (pre-migration backward compatibility)", () => {
  const task = { ...createEmptyTask("t1", "כותרת", "פעולה", NOW), taskIdentityId: "identity-1", actionTriggerText: "ישן", actionReactionText: "תגובה ישנה", actionReminderEnabled: true, needArcPreTaskMinutesBefore: 42 };
  const effective = resolveEffectiveTaskArcBehaviourFields(task, []);
  assert.equal(effective.actionTriggerText, "ישן");
  assert.equal(effective.actionReactionText, "תגובה ישנה");
  assert.equal(effective.actionReminderEnabled, true);
  assert.equal(effective.needArcPreTaskMinutesBefore, 42);
  assert.equal(effective.needArcPreTaskAlertDisabled, false, "no settings record yet, and the legacy Task type has no equivalent field -- never disabled by default");
});
