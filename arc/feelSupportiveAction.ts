/**
 * arc/feelSupportiveAction.ts
 *
 * Automatic Preference Learning task: a trainee's own saved, reusable
 * "supportive action" (a walk, music, journaling, rest...) offered at
 * the end of ARC Feel -- never tied to any task, scoped by `feelingKey`
 * instead (arc/arcFeel.ts's own resolveArcFeelKey). Same "small,
 * mutable CRUD-list record, its own duration + like/usage bookkeeping"
 * shape as arc/taskEnjoyableAction.ts's own TaskEnjoyableAction, but
 * richer: `likeCount` accumulates (never a boolean toggle) and
 * `lastUsedAt`/`lastLikedAt` are tracked explicitly, because the
 * auto-select rule needs BOTH "the highest likeCount" AND, on a tie,
 * "whichever one most recently received a like" -- `updatedAt` alone
 * (shared by every mutation) can't distinguish a like from a mere
 * usage bump the way it can for TaskEnjoyableAction/SavedArcExercise,
 * which only ever need a single boolean liked flag.
 *
 * Deliberately its own record, not routed through
 * arc/arcEnjoyPreferences.ts's generic ArcEnjoyPreference system --
 * same precedent as TaskEnjoyableAction/SavedArcExercise already
 * keeping their own liked/usageCount fields rather than a generic-
 * preference detour, because a supportive action needs a NAME and a
 * DURATION, which the generic preference system has no field for.
 */

export interface FeelSupportiveAction {
  id: string;
  feelingKey: string;
  text: string;
  durationMinutes: number;
  likeCount: number;
  usageCount: number;
  lastUsedAt: string | null;
  lastLikedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function generateFeelSupportiveActionId(): string {
  return `feel-supportive-action-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createFeelSupportiveAction(id: string, feelingKey: string, text: string, durationMinutes: number, now: string): FeelSupportiveAction {
  return { id, feelingKey, text, durationMinutes, likeCount: 0, usageCount: 0, lastUsedAt: null, lastLikedAt: null, createdAt: now, updatedAt: now };
}

/** Backfills a record saved before any of these fields existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeFeelSupportiveAction(action: FeelSupportiveAction): FeelSupportiveAction {
  return {
    ...action,
    likeCount: action.likeCount ?? 0,
    usageCount: action.usageCount ?? 0,
    lastUsedAt: action.lastUsedAt ?? null,
    lastLikedAt: action.lastLikedAt ?? null,
  };
}

export function feelSupportiveActionsForFeeling(actions: readonly FeelSupportiveAction[], feelingKey: string): FeelSupportiveAction[] {
  return actions.filter((action) => action.feelingKey === feelingKey);
}

export function upsertFeelSupportiveActionInList(actions: FeelSupportiveAction[], updated: FeelSupportiveAction): FeelSupportiveAction[] {
  const index = actions.findIndex((action) => action.id === updated.id);
  if (index === -1) return [...actions, updated];
  const next = [...actions];
  next[index] = updated;
  return next;
}

export function removeFeelSupportiveActionFromList(actions: FeelSupportiveAction[], id: string): FeelSupportiveAction[] {
  return actions.filter((action) => action.id !== id);
}

/** +1 on usageCount, stamps lastUsedAt/updatedAt -- called once a run of this action actually starts, regardless of whether it's later finished early. */
export function incrementFeelSupportiveActionUsage(action: FeelSupportiveAction, now: string): FeelSupportiveAction {
  return { ...action, usageCount: action.usageCount + 1, lastUsedAt: now, updatedAt: now };
}

/** +1 on likeCount, stamps lastLikedAt/updatedAt -- never resets, same ever-growing semantics as arc/arcEnjoyPreferences.ts's own incrementPreference. */
export function incrementFeelSupportiveActionLike(action: FeelSupportiveAction, now: string): FeelSupportiveAction {
  return { ...action, likeCount: action.likeCount + 1, lastLikedAt: now, updatedAt: now };
}

/**
 * Automatic Preference Learning task: the single learned winner for
 * pre-selecting (never auto-starting) on the always-shown supportive-
 * action selection screen -- highest likeCount; ties broken by the
 * LATEST lastLikedAt ("the last option that received a like," per
 * spec). An action with likeCount 0 never wins -- null when nothing
 * for this feeling has ever been liked, so the caller shows the
 * picker with nothing pre-selected.
 */
export function resolveAutoSelectedSupportiveAction(actions: readonly FeelSupportiveAction[]): FeelSupportiveAction | null {
  let best: FeelSupportiveAction | null = null;
  for (const action of actions) {
    if (action.likeCount === 0) continue;
    if (!best || action.likeCount > best.likeCount || (action.likeCount === best.likeCount && (action.lastLikedAt ?? "") > (best.lastLikedAt ?? ""))) {
      best = action;
    }
  }
  return best;
}
