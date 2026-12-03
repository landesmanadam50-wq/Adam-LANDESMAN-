/**
 * arc/actNowSmallActionTimer.ts
 *
 * ARCHI -- Unified ARC Simplification (Stage 2): the "small-action
 * timer" that appears in the floating overlay once the "Need ARC"
 * (Act Now) flow's encoding step hands off to performing the first,
 * small concrete action the trainee named in the goal-setting intro.
 * Deliberately SEPARATE from -- and never resets/modifies -- the main
 * arc/taskTimer.ts's own TaskTimerRun; this is its own single-slot
 * run, cloned from taskTimer.ts's pause-free elapsed-time math (no
 * pause/resume: a small action timer that can be paused mid-way isn't
 * part of the spec, which only ever asks for "ask the user to continue
 * the main task or tap 'Need ARC' again" once it ends).
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module. The actual AsyncStorage key
 * this run is persisted under (so it survives backgrounding, mirroring
 * arc/taskTimer.ts's own TaskTimerRun) is added in data/storage.ts as
 * part of Stage 3's wiring work, not here.
 */

export interface ActNowSmallActionTimerRun {
  taskId: string | null;
  /** ISO timestamp -- the one anchor every elapsed-time read is computed from, same convention as arc/taskTimer.ts's own TaskTimerRun. */
  startedAt: string;
  durationMinutes: number;
  /**
   * Need ARC / ARC Focus / ARC Behaviour Expansion task, section 2: the
   * exact chosen first-action text (arc/actNowFlow.ts's own
   * firstActionText at the moment this run was created), carried on the
   * run itself -- rather than only in the screen's own React session
   * state -- so it survives a cold app restart/resume mid-run, when the
   * session that produced it is never reconstructed. Frozen once, at
   * creation; this run is never re-created for the same episode, so
   * there's nothing to re-sync it against later.
   */
  firstActionText: string;
  /** Set once the trainee finishes early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
}

export function createActNowSmallActionTimerRun(taskId: string | null, durationMinutes: number, now: string, firstActionText: string): ActNowSmallActionTimerRun {
  return { taskId, startedAt: now, durationMinutes, firstActionText, completedAt: null };
}

export interface ActNowSmallActionTimerStatus {
  elapsedSeconds: number;
  remainingSeconds: number;
  complete: boolean;
}

/** Every read recomputes fully from `now` -- no counter, no accumulation of tick deltas, so backgrounding for any length of time never desyncs the displayed remaining time (same contract as arc/taskTimer.ts's own getTaskTimerStatus). */
export function getActNowSmallActionTimerStatus(run: ActNowSmallActionTimerRun, now: number = Date.now()): ActNowSmallActionTimerStatus {
  const startedMs = new Date(run.startedAt).getTime();
  const elapsedSeconds = Math.max(0, (now - startedMs) / 1000);
  const totalSeconds = run.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  return { elapsedSeconds, remainingSeconds, complete: run.completedAt !== null || elapsedSeconds >= totalSeconds };
}

/** Idempotent: calling it again on an already-finished run leaves completedAt at its original value -- same convention as arc/taskTimer.ts's own finishTaskTimerRunEarly. */
export function finishActNowSmallActionTimerRunEarly(run: ActNowSmallActionTimerRun, now: string): ActNowSmallActionTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
