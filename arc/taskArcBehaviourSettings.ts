/**
 * arc/taskArcBehaviourSettings.ts
 *
 * TaskIdentity Stage 3 (Persistent Task Identity task, spec section 2):
 * extracts the 4 ARC Behaviour fields that used to live directly on a
 * Task row (actionTriggerText/actionReactionText/actionReminderEnabled/
 * needArcPreTaskMinutesBefore, arc/tasks.ts) into their own per-TASK-
 * IDENTITY record -- exactly one row per taskIdentityId, never per Task
 * row -- so every occurrence of the same real-world task (Stage 1's
 * several independent Task rows sharing one taskIdentityId) reads and
 * writes the exact same trigger/reaction/reminder/lead-time setting
 * live, rather than each occurrence carrying its own copy-forward-once
 * snapshot.
 *
 * Task's own 4 fields stay on the type for backward-compatible READS
 * ONLY (see each field's own @deprecated doc in arc/tasks.ts) -- never
 * written going forward by any code in this app. A genuinely legacy
 * task (saved before this stage, still the sole row for its own
 * identity) is lazily, non-destructively migrated into a real
 * TaskArcBehaviourSettings record the first time its identity is
 * touched (data/storage.ts's resolveOrMigrateTaskArcBehaviourSettings),
 * mirroring this codebase's own established "deprecate, don't delete,
 * lazy-migrate on read" convention (e.g. SavedArcExercise's own
 * ActNowSnapshot migration).
 */

import type { Task } from "./tasks.ts";
import type { BodyLanguageOptionId } from "./actNowFlow.ts";
import type { AbilityMantraOptionId } from "./abilityMantraCatalog.ts";

export interface TaskArcBehaviourSettings {
  taskIdentityId: string;
  actionTriggerText: string | null;
  actionReactionText: string | null;
  actionReminderEnabled: boolean;
  needArcPreTaskMinutesBefore: number | null;
  /**
   * EntryUpgrade task: an explicit opt-out, independent of
   * `needArcPreTaskMinutesBefore` -- generalizing the pre-task alert's
   * own eligibility to every scheduled task (data/needArcPreTaskNotification.ts's
   * own global default lead time, NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES,
   * applies whenever `needArcPreTaskMinutesBefore` is null) means `null`
   * can no longer double as "never alert for this task" the way it
   * used to (live/ArcBehaviourLiveScreen.tsx's own "מעולה"/great-path
   * choice relied on exactly that). This field carries that same "never
   * alert" intent instead, independent of the lead-time number: `true`
   * always suppresses the alert regardless of
   * `needArcPreTaskMinutesBefore`'s own value; `false` (the default)
   * alerts at the task's own override lead time when set, or the
   * global default otherwise.
   */
  needArcPreTaskAlertDisabled: boolean;
  /**
   * MethodUnify task: the ability profile ARC Behaviour configures
   * once per taskIdentityId, auto-applied every time ARC Act starts,
   * with no re-pick (confirmed decision). `requiredMomentumLevel` IS
   * the required ability level directly, same 0-10 scale ("same
   * number", per the user's own answer) -- never a separate derived
   * value. All 4 are null until the user explicitly configures this
   * identity's ability profile; ARC Act skips ability_rating entirely
   * when requiredMomentumLevel is null (never invent a default).
   */
  requiredMomentumLevel: number | null;
  abilityBodyLanguageOptionId: BodyLanguageOptionId | "custom" | null;
  customAbilityBodyLanguageText: string | null;
  abilityMantraId: AbilityMantraOptionId | "custom" | null;
  customAbilityMantraText: string | null;
  updatedAt: string;
}

/** One record per taskIdentityId -- null when this identity has never had a settings record created/migrated yet. */
export function resolveTaskArcBehaviourSettings(all: readonly TaskArcBehaviourSettings[], taskIdentityId: string): TaskArcBehaviourSettings | null {
  return all.find((entry) => entry.taskIdentityId === taskIdentityId) ?? null;
}

/** The one-time migration source -- builds a fresh record straight from a legacy Task row's own 4 fields, never mutating the Task itself. */
export function createTaskArcBehaviourSettingsFromLegacyTask(task: Task, now: string): TaskArcBehaviourSettings {
  return {
    taskIdentityId: task.taskIdentityId,
    actionTriggerText: task.actionTriggerText ?? null,
    actionReactionText: task.actionReactionText ?? null,
    actionReminderEnabled: task.actionReminderEnabled ?? false,
    needArcPreTaskMinutesBefore: task.needArcPreTaskMinutesBefore ?? null,
    needArcPreTaskAlertDisabled: false,
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
    updatedAt: now,
  };
}

export function upsertTaskArcBehaviourSettingsInList(all: readonly TaskArcBehaviourSettings[], entry: TaskArcBehaviourSettings): TaskArcBehaviourSettings[] {
  const index = all.findIndex((existing) => existing.taskIdentityId === entry.taskIdentityId);
  if (index === -1) return [...all, entry];
  const next = all.slice();
  next[index] = entry;
  return next;
}

/** Backfills a record saved before a later field existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeTaskArcBehaviourSettings(raw: TaskArcBehaviourSettings): TaskArcBehaviourSettings {
  return {
    ...raw,
    actionTriggerText: raw.actionTriggerText ?? null,
    actionReactionText: raw.actionReactionText ?? null,
    actionReminderEnabled: raw.actionReminderEnabled ?? false,
    needArcPreTaskMinutesBefore: raw.needArcPreTaskMinutesBefore ?? null,
    needArcPreTaskAlertDisabled: raw.needArcPreTaskAlertDisabled === true,
    requiredMomentumLevel: raw.requiredMomentumLevel ?? null,
    abilityBodyLanguageOptionId: raw.abilityBodyLanguageOptionId ?? null,
    customAbilityBodyLanguageText: raw.customAbilityBodyLanguageText ?? null,
    abilityMantraId: raw.abilityMantraId ?? null,
    customAbilityMantraText: raw.customAbilityMantraText ?? null,
  };
}

/**
 * The one resolution helper every READ-ONLY consumer (the two
 * notification-scheduling modules) should use: prefers this identity's
 * real settings record when one exists, falling back to the owning
 * Task row's own legacy fields for an identity that has never been
 * migrated yet (e.g. a background notification recompute running
 * before the trainee has ever opened ARC Behaviour or the Task Editor
 * since upgrading). Pure and side-effect-free -- never performs the
 * actual migration write; that only ever happens in
 * data/storage.ts's resolveOrMigrateTaskArcBehaviourSettings, which a
 * live, interactive screen calls instead.
 */
export function resolveEffectiveTaskArcBehaviourFields(
  task: Task,
  allSettings: readonly TaskArcBehaviourSettings[]
): Pick<TaskArcBehaviourSettings, "actionTriggerText" | "actionReactionText" | "actionReminderEnabled" | "needArcPreTaskMinutesBefore" | "needArcPreTaskAlertDisabled"> {
  const settings = resolveTaskArcBehaviourSettings(allSettings, task.taskIdentityId);
  if (settings) {
    return {
      actionTriggerText: settings.actionTriggerText,
      actionReactionText: settings.actionReactionText,
      actionReminderEnabled: settings.actionReminderEnabled,
      needArcPreTaskMinutesBefore: settings.needArcPreTaskMinutesBefore,
      needArcPreTaskAlertDisabled: settings.needArcPreTaskAlertDisabled,
    };
  }
  return {
    actionTriggerText: task.actionTriggerText ?? null,
    actionReactionText: task.actionReactionText ?? null,
    actionReminderEnabled: task.actionReminderEnabled ?? false,
    needArcPreTaskMinutesBefore: task.needArcPreTaskMinutesBefore ?? null,
    needArcPreTaskAlertDisabled: false,
  };
}

/**
 * EntryUpgrade task: the one function both the scheduling module and
 * the settings UI should use to turn the two raw fields above into the
 * actual effective lead time -- `null` means "no alert at all for this
 * task" (either explicitly disabled, or this call's own default
 * fallback decided there's nothing to default to); any other value is
 * genuinely armed at that many minutes before the task starts.
 * Generalizes eligibility to every scheduled task (previously gated on
 * a linked arc_behaviour-sourced SavedArcExercise too, per
 * data/needArcPreTaskNotification.ts's own now-superseded doc comment)
 * by falling back to NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES whenever no
 * per-task override was ever set.
 */
export function resolveEffectiveNeedArcPreTaskLeadMinutes(
  fields: Pick<TaskArcBehaviourSettings, "needArcPreTaskMinutesBefore" | "needArcPreTaskAlertDisabled">,
  defaultLeadMinutes: number
): number | null {
  if (fields.needArcPreTaskAlertDisabled) return null;
  return fields.needArcPreTaskMinutesBefore ?? defaultLeadMinutes;
}
