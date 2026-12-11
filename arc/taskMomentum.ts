import type { BodyLanguageOptionId } from "./actNowFlow.ts";
import type { AbilityMantraOptionId } from "./abilityMantraCatalog.ts";
import { resolveTaskArcBehaviourSettings } from "./taskArcBehaviourSettings.ts";
import type { TaskArcBehaviourSettings } from "./taskArcBehaviourSettings.ts";

/**
 * Per-task momentum rating, edited from its own "⚡ מומנטום" button on
 * every task row in the flexible day and the fixed week (it replaced the
 * removed ARC Behaviour editor). Stored on the task identity's
 * TaskArcBehaviourSettings record, which ARC Act already reads at start
 * (requiredMomentumLevel → ability_rating step).
 */
export interface TaskMomentumDraft {
  requiredMomentumLevel: number | null;
  abilityBodyLanguageOptionId: BodyLanguageOptionId | "custom" | null;
  customAbilityBodyLanguageText: string;
  abilityMantraId: AbilityMantraOptionId | "custom" | null;
  customAbilityMantraText: string;
}

export function createTaskMomentumDraft(settings: TaskArcBehaviourSettings): TaskMomentumDraft {
  return {
    requiredMomentumLevel: settings.requiredMomentumLevel,
    abilityBodyLanguageOptionId: settings.abilityBodyLanguageOptionId,
    customAbilityBodyLanguageText: settings.customAbilityBodyLanguageText ?? "",
    abilityMantraId: settings.abilityMantraId,
    customAbilityMantraText: settings.customAbilityMantraText ?? "",
  };
}

/** Writes only the momentum/ability fields; trigger/reaction/reminder fields are kept untouched. */
export function applyTaskMomentumDraft(settings: TaskArcBehaviourSettings, draft: TaskMomentumDraft, now: string): TaskArcBehaviourSettings {
  return {
    ...settings,
    requiredMomentumLevel: draft.requiredMomentumLevel,
    abilityBodyLanguageOptionId: draft.abilityBodyLanguageOptionId,
    customAbilityBodyLanguageText: draft.abilityBodyLanguageOptionId === "custom" ? draft.customAbilityBodyLanguageText.trim() || null : null,
    abilityMantraId: draft.abilityMantraId,
    customAbilityMantraText: draft.abilityMantraId === "custom" ? draft.customAbilityMantraText.trim() || null : null,
    updatedAt: now,
  };
}

export function resolveTaskMomentumLevel(all: readonly TaskArcBehaviourSettings[], taskIdentityId: string): number | null {
  return resolveTaskArcBehaviourSettings(all, taskIdentityId)?.requiredMomentumLevel ?? null;
}

/** Label of the separate momentum button on a task row: "⚡ מומנטום 6", or "⚡ מומנטום" when unset. */
export function resolveTaskMomentumButtonLabel(level: number | null): string {
  return level === null ? "⚡ מומנטום" : `⚡ מומנטום ${level}`;
}
