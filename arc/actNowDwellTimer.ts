/**
 * arc/actNowDwellTimer.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, section 5: a
 * user-paced timer for the "שהייה בתחושה" (dwelling-with-the-sensation)
 * step of the Need ARC flow -- the trainee picks a duration, starts it,
 * can pause/resume it, and can move on to the next step early, before
 * the time is up. Never a gate: the flow's own ordinary advance stays
 * unconditionally available regardless of this timer's state.
 *
 * A direct structural clone of arc/taskTimer.ts's own pause/resume math
 * (accumulatedPauseSeconds freezes elapsed time during a pause; resume
 * folds the real pause duration back in) -- deliberately its own
 * module/storage slot rather than reusing TaskTimerRun itself (which
 * would conflict with the live main-task timer's single slot) or
 * retrofitting arc/actNowSmallActionTimer.ts (deliberately pause-free
 * by its own documented design -- left untouched).
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module.
 */

export interface ActNowDwellTimerRun {
  taskId: string | null;
  /** ISO timestamp -- the one anchor every elapsed-time read is computed from, same convention as arc/taskTimer.ts's own TaskTimerRun. */
  startedAt: string;
  durationMinutes: number;
  /** ISO timestamp of the current pause, or null while running. */
  pausedAt: string | null;
  /** Total real seconds already spent paused across every previous pause/resume cycle -- excluded from elapsed time. */
  accumulatedPauseSeconds: number;
  /** Set once the trainee skips ahead early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
}

export function createActNowDwellTimerRun(taskId: string | null, durationMinutes: number, now: string): ActNowDwellTimerRun {
  return { taskId, startedAt: now, durationMinutes, pausedAt: null, accumulatedPauseSeconds: 0, completedAt: null };
}

export interface ActNowDwellTimerStatus {
  elapsedSeconds: number;
  remainingSeconds: number;
  complete: boolean;
  paused: boolean;
}

/** Every read recomputes fully from `now` -- no counter, no accumulation of tick deltas, so backgrounding or a pause of any length never desyncs the displayed remaining time. */
export function getActNowDwellTimerStatus(run: ActNowDwellTimerRun, now: number = Date.now()): ActNowDwellTimerStatus {
  const startedMs = new Date(run.startedAt).getTime();
  const currentPauseSeconds = run.pausedAt ? Math.max(0, (now - new Date(run.pausedAt).getTime()) / 1000) : 0;
  const elapsedSeconds = Math.max(0, (now - startedMs) / 1000 - run.accumulatedPauseSeconds - currentPauseSeconds);
  const totalSeconds = run.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const paused = run.pausedAt !== null;
  return { elapsedSeconds, remainingSeconds, complete: !paused && elapsedSeconds >= totalSeconds, paused };
}

/** No-op if already paused -- never double-counts a pause gap. */
export function pauseActNowDwellTimerRun(run: ActNowDwellTimerRun, now: string): ActNowDwellTimerRun {
  if (run.pausedAt !== null) return run;
  return { ...run, pausedAt: now };
}

/** No-op if not currently paused. Folds the just-finished pause's own real duration into accumulatedPauseSeconds, never estimated. */
export function resumeActNowDwellTimerRun(run: ActNowDwellTimerRun, now: string): ActNowDwellTimerRun {
  if (run.pausedAt === null) return run;
  const pauseDurationSeconds = Math.max(0, (new Date(now).getTime() - new Date(run.pausedAt).getTime()) / 1000);
  return { ...run, pausedAt: null, accumulatedPauseSeconds: run.accumulatedPauseSeconds + pauseDurationSeconds };
}

/** Moving on to the next step before the timer naturally completes. Idempotent: calling it again on an already-finished run leaves completedAt at its original value. */
export function finishActNowDwellTimerRunEarly(run: ActNowDwellTimerRun, now: string): ActNowDwellTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
