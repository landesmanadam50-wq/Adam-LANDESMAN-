/**
 * arc/arcBehaviourSession.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: the new
 * interactive exercise built on top of the existing static
 * Task.actionTriggerText/actionReactionText/actionReminderEnabled
 * fields (arc/tasks.ts) -- which, before this stage, had zero exercise
 * behind them beyond a 5-minutes-before notification
 * (data/taskActionReminderNotification.ts). "ARC Behaviour" as an old
 * standalone feature was fully, cleanly deleted in an earlier project;
 * this is brand-new work, not a revival.
 *
 * Single resumable slot persistence (data/storage.ts's own
 * loadArcBehaviourSession/saveArcBehaviourSession/
 * clearArcBehaviourSession, mirroring loadArcFocusSession's exact
 * shape) -- at most one ARC Behaviour practice is in flight at a time.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module.
 */

export interface ArcBehaviourSession {
  id: string;
  taskId: string;
  triggerText: string;
  reactionText: string;
  /** Links to the one shared arc/supportiveExperienceContext.ts record once this practice's own choice (either "Need ARC" or "מעולה") has resolved a feeling + body-language pick. null until then. */
  supportiveExperienceContextId: string | null;
  createdAt: string;
  /** Set exactly once, the moment the trainee first starts the imagery/rehearsal step's own timer -- never re-set on resume. */
  startedAt: string | null;
  completedAt: string | null;
}

export function generateArcBehaviourSessionId(): string {
  return `arc-behaviour-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createArcBehaviourSession(taskId: string, triggerText: string, reactionText: string, now: string): ArcBehaviourSession {
  return {
    id: generateArcBehaviourSessionId(),
    taskId,
    triggerText,
    reactionText,
    supportiveExperienceContextId: null,
    createdAt: now,
    startedAt: null,
    completedAt: null,
  };
}

export function setArcBehaviourSessionContextId(session: ArcBehaviourSession, supportiveExperienceContextId: string): ArcBehaviourSession {
  return { ...session, supportiveExperienceContextId };
}

/** Idempotent -- a repeated call never overwrites an already-set startedAt. */
export function startArcBehaviourSession(session: ArcBehaviourSession, now: string): ArcBehaviourSession {
  if (session.startedAt !== null) return session;
  return { ...session, startedAt: now };
}

/** Idempotent -- a repeated call never overwrites an already-set completedAt. */
export function completeArcBehaviourSession(session: ArcBehaviourSession, now: string): ArcBehaviourSession {
  if (session.completedAt !== null) return session;
  return { ...session, completedAt: now };
}

/**
 * The imagery/rehearsal step's own trigger+action framing, built fresh
 * from this session's own real trigger/reaction text -- never generic,
 * matching the user's own worked example: "דמיין את עצמך פוגש את X,
 * ומבצע את Y."
 */
export function resolveArcBehaviourImageryPrompt(triggerText: string, reactionText: string): string {
  return `דמיין את עצמך פוגש את ${triggerText}, ומבצע את ${reactionText}.`;
}

/**
 * Defensive normalizer for a loaded JSON blob -- same "never throw,
 * never block on a stale/partial persisted value" convention as
 * arc/arcFocusSession.ts's own migrateLegacyArcFocusSession. Returns
 * null only when the blob is missing its own id/taskId/triggerText/
 * reactionText and so cannot be recovered as a resumable session at
 * all.
 */
export function migrateLegacyArcBehaviourSession(raw: unknown, now: string): ArcBehaviourSession | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== "string" || !value.id) return null;
  if (typeof value.taskId !== "string" || !value.taskId) return null;
  if (typeof value.triggerText !== "string" || typeof value.reactionText !== "string") return null;

  return {
    id: value.id,
    taskId: value.taskId,
    triggerText: value.triggerText,
    reactionText: value.reactionText,
    supportiveExperienceContextId: typeof value.supportiveExperienceContextId === "string" ? value.supportiveExperienceContextId : null,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : now,
    startedAt: typeof value.startedAt === "string" ? value.startedAt : null,
    completedAt: typeof value.completedAt === "string" ? value.completedAt : null,
  };
}
