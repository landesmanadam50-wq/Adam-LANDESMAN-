/**
 * arc/needAnsweringAction.ts
 *
 * Contextual Learning + ARC Urge task, Part C step 4: a trainee's own
 * saved, reusable "action that answers the need behind the urge"
 * (offered only when the trainee is between tasks) -- never tied to
 * any task or feeling, scoped by `needKey` instead
 * (arc/needCatalog.ts's own resolveNeedKey). Byte-for-byte structural
 * clone of arc/feelSupportiveAction.ts, a deliberate SIBLING rather
 * than a generalized "scopeKind" parameter on that module -- same
 * precedent as arc/feelingComponentPreferences.ts choosing to be a
 * sibling of arc/taskComponentPreferences.ts rather than a reuse of
 * it, to keep every call site self-documenting about which kind of
 * record/scope it means.
 *
 * Deliberately its own record, not routed through
 * arc/arcEnjoyPreferences.ts's generic ArcEnjoyPreference system --
 * same reasoning as arc/feelSupportiveAction.ts's own header: a
 * need-answering action needs a NAME and a DURATION, which the generic
 * preference system has no field for.
 */

export interface NeedAnsweringAction {
  id: string;
  needKey: string;
  text: string;
  durationMinutes: number;
  likeCount: number;
  usageCount: number;
  lastUsedAt: string | null;
  lastLikedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function generateNeedAnsweringActionId(): string {
  return `need-answering-action-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createNeedAnsweringAction(id: string, needKey: string, text: string, durationMinutes: number, now: string): NeedAnsweringAction {
  return { id, needKey, text, durationMinutes, likeCount: 0, usageCount: 0, lastUsedAt: null, lastLikedAt: null, createdAt: now, updatedAt: now };
}

/** Backfills a record saved before any of these fields existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeNeedAnsweringAction(action: NeedAnsweringAction): NeedAnsweringAction {
  return {
    ...action,
    likeCount: action.likeCount ?? 0,
    usageCount: action.usageCount ?? 0,
    lastUsedAt: action.lastUsedAt ?? null,
    lastLikedAt: action.lastLikedAt ?? null,
  };
}

export function needAnsweringActionsForNeed(actions: readonly NeedAnsweringAction[], needKey: string): NeedAnsweringAction[] {
  return actions.filter((action) => action.needKey === needKey);
}

export function upsertNeedAnsweringActionInList(actions: NeedAnsweringAction[], updated: NeedAnsweringAction): NeedAnsweringAction[] {
  const index = actions.findIndex((action) => action.id === updated.id);
  if (index === -1) return [...actions, updated];
  const next = [...actions];
  next[index] = updated;
  return next;
}

export function removeNeedAnsweringActionFromList(actions: NeedAnsweringAction[], id: string): NeedAnsweringAction[] {
  return actions.filter((action) => action.id !== id);
}

/** +1 on usageCount, stamps lastUsedAt/updatedAt -- called once a run of this action actually starts, regardless of whether it's later finished early. */
export function incrementNeedAnsweringActionUsage(action: NeedAnsweringAction, now: string): NeedAnsweringAction {
  return { ...action, usageCount: action.usageCount + 1, lastUsedAt: now, updatedAt: now };
}

/** +1 on likeCount, stamps lastLikedAt/updatedAt -- never resets, same ever-growing semantics as arc/arcEnjoyPreferences.ts's own incrementPreference. Granted only after the action is actually PERFORMED (Part C step 8), never at mere selection time. */
export function incrementNeedAnsweringActionLike(action: NeedAnsweringAction, now: string): NeedAnsweringAction {
  return { ...action, likeCount: action.likeCount + 1, lastLikedAt: now, updatedAt: now };
}

/**
 * Contextual Learning + ARC Urge task: the single learned winner for
 * pre-selecting (never auto-starting, never auto-performing) on the
 * always-shown "which action answers your need?" screen -- highest
 * likeCount; ties broken by the LATEST lastLikedAt. An action with
 * likeCount 0 never wins -- null when nothing for this need has ever
 * been liked, so the caller shows the picker with nothing pre-selected
 * (no further fallback tier exists for this component, per spec).
 */
export function resolveAutoSelectedNeedAnsweringAction(actions: readonly NeedAnsweringAction[]): NeedAnsweringAction | null {
  let best: NeedAnsweringAction | null = null;
  for (const action of actions) {
    if (action.likeCount === 0) continue;
    if (!best || action.likeCount > best.likeCount || (action.likeCount === best.likeCount && (action.lastLikedAt ?? "") > (best.lastLikedAt ?? ""))) {
      best = action;
    }
  }
  return best;
}
