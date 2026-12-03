/**
 * arc/arcBehaviourImageryTimer.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: a
 * user-paced timer for ARC Behaviour's own imagery/rehearsal step -- the
 * trainee picks a duration, starts it, can pause/resume it, and can
 * finish early. A direct structural clone of arc/actNowDwellTimer.ts's
 * own pause/resume math (itself cloned from arc/taskTimer.ts) --
 * deliberately its own module/storage slot rather than reusing either
 * of those: this is a defensive separation, not a functional need
 * (the dwelling timer and this one are never concurrent -- different
 * flows, each clearing its own kind before starting), kept distinct so
 * the two can never collide or be confused even if that assumption is
 * ever violated.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module.
 */

export interface ArcBehaviourImageryTimerRun {
  taskId: string;
  /** ISO timestamp -- the one anchor every elapsed-time read is computed from. */
  startedAt: string;
  durationMinutes: number;
  /** ISO timestamp of the current pause, or null while running. */
  pausedAt: string | null;
  /** Total real seconds already spent paused across every previous pause/resume cycle -- excluded from elapsed time. */
  accumulatedPauseSeconds: number;
  /** Set once the trainee finishes the step early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
}

export function createArcBehaviourImageryTimerRun(taskId: string, durationMinutes: number, now: string): ArcBehaviourImageryTimerRun {
  return { taskId, startedAt: now, durationMinutes, pausedAt: null, accumulatedPauseSeconds: 0, completedAt: null };
}

export interface ArcBehaviourImageryTimerStatus {
  elapsedSeconds: number;
  remainingSeconds: number;
  complete: boolean;
  paused: boolean;
}

/** Every read recomputes fully from `now` -- no counter, no accumulation of tick deltas, so backgrounding or a pause of any length never desyncs the displayed remaining time. */
export function getArcBehaviourImageryTimerStatus(run: ArcBehaviourImageryTimerRun, now: number = Date.now()): ArcBehaviourImageryTimerStatus {
  const startedMs = new Date(run.startedAt).getTime();
  const currentPauseSeconds = run.pausedAt ? Math.max(0, (now - new Date(run.pausedAt).getTime()) / 1000) : 0;
  const elapsedSeconds = Math.max(0, (now - startedMs) / 1000 - run.accumulatedPauseSeconds - currentPauseSeconds);
  const totalSeconds = run.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const paused = run.pausedAt !== null;
  return { elapsedSeconds, remainingSeconds, complete: !paused && elapsedSeconds >= totalSeconds, paused };
}

/** No-op if already paused -- never double-counts a pause gap. */
export function pauseArcBehaviourImageryTimerRun(run: ArcBehaviourImageryTimerRun, now: string): ArcBehaviourImageryTimerRun {
  if (run.pausedAt !== null) return run;
  return { ...run, pausedAt: now };
}

/** No-op if not currently paused. Folds the just-finished pause's own real duration into accumulatedPauseSeconds, never estimated. */
export function resumeArcBehaviourImageryTimerRun(run: ArcBehaviourImageryTimerRun, now: string): ArcBehaviourImageryTimerRun {
  if (run.pausedAt === null) return run;
  const pauseDurationSeconds = Math.max(0, (new Date(now).getTime() - new Date(run.pausedAt).getTime()) / 1000);
  return { ...run, pausedAt: null, accumulatedPauseSeconds: run.accumulatedPauseSeconds + pauseDurationSeconds };
}

/** Finishing the step before the timer naturally completes. Idempotent: calling it again on an already-finished run leaves completedAt at its original value. */
export function finishArcBehaviourImageryTimerRunEarly(run: ArcBehaviourImageryTimerRun, now: string): ArcBehaviourImageryTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
