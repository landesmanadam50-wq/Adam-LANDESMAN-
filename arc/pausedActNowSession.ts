/**
 * arc/pausedActNowSession.ts
 *
 * EntryUpgrade task: a narrow, deliberate exception to
 * arc/actNowFlow.ts's own documented invariant that `ActNowSessionState`
 * is "plain in-memory screen state, never written to data/storage.ts."
 * That invariant still holds for the ordinary case (finishing or
 * abandoning a session) -- this module exists ONLY to let the trainee
 * cross over mid-exercise from ARC Act into an ARC Urge (addiction)
 * episode via live/ActNowFlowScreen.tsx's own "הדחף עדיין חזק" red
 * button, and later resume the EXACT paused ARC Act session, unchanged,
 * once that episode closes -- never a general auto-save of every
 * session.
 *
 * Keyed by taskId (one paused session per task, read-modify-write over
 * a full list -- the same convention arc/taskOccurrenceOverride.ts
 * already uses for its own per-taskId records), since mode "task" is
 * the only mode this crossover ever applies to and every mode-"task"
 * session already carries its own taskId.
 */

import type { ActNowSessionState } from "./actNowFlow.ts";

export interface PausedActNowSession {
  taskId: string;
  session: ActNowSessionState;
  pausedAt: string;
}

export function findPausedActNowSession(taskId: string, all: PausedActNowSession[]): PausedActNowSession | null {
  return all.find((entry) => entry.taskId === taskId) ?? null;
}

/** Upserts one entry -- replaces any existing paused session for the same taskId (a second crossover for the same task replaces the first, never accumulates), otherwise appends. */
export function upsertPausedActNowSession(all: PausedActNowSession[], entry: PausedActNowSession): PausedActNowSession[] {
  const index = all.findIndex((candidate) => candidate.taskId === entry.taskId);
  if (index === -1) return [...all, entry];
  const copy = [...all];
  copy[index] = entry;
  return copy;
}

export function removePausedActNowSession(all: PausedActNowSession[], taskId: string): PausedActNowSession[] {
  return all.filter((entry) => entry.taskId !== taskId);
}
