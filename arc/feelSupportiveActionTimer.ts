/**
 * arc/feelSupportiveActionTimer.ts
 *
 * Automatic Preference Learning task: a pause-capable timer for ARC
 * Feel's own supportive action (a walk, music, journaling, rest...) --
 * the trainee starts it, can pause/resume it, and can finish it early
 * at any time. Unlike arc/actNowSmallActionTimer.ts (deliberately
 * pause-free by its own documented design, left completely untouched),
 * this timer needs pause/resume because the supportive action is
 * meant to be carried out away from the screen, potentially over a
 * real break in attention.
 *
 * A direct structural clone of arc/actNowDwellTimer.ts's own
 * pause/resume math (accumulatedPauseSeconds freezes elapsed time
 * during a pause; resume folds the real pause duration back in) --
 * deliberately its own module/storage slot, never reusing
 * ACT_NOW_SMALL_ACTION_TIMER_KEY (pause-free, keyed by taskId rather
 * than feelingKey) or ACT_NOW_DWELL_TIMER_KEY (a different Need ARC
 * step entirely).
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module.
 */

import type { ActNowSessionState } from "./actNowFlow.ts";

export interface FeelSupportiveActionTimerRun {
  feelingKey: string;
  /** The saved arc/feelSupportiveAction.ts record this run started from, or null for a one-off action never saved as a reusable entry. */
  actionId: string | null;
  actionText: string;
  durationMinutes: number;
  /** ISO timestamp -- the one anchor every elapsed-time read is computed from, same convention as arc/actNowDwellTimer.ts's own ActNowDwellTimerRun. */
  startedAt: string;
  /** ISO timestamp of the current pause, or null while running. */
  pausedAt: string | null;
  /** Total real seconds already spent paused across every previous pause/resume cycle -- excluded from elapsed time. */
  accumulatedPauseSeconds: number;
  /** Set once the trainee finishes early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
  /**
   * Automatic Preference Learning task: the already-`completeActNowSession`-ed
   * ArcFeelSessionState this run started from, carried on the run
   * itself (rather than only in the screen's own React session state)
   * so a real app kill+relaunch mid-timer can still correctly create/
   * update this practice's own feeling-scoped SavedArcExercise once
   * the trainee reaches the feedback screen afterward -- finishArcFeelFlow
   * reads this exact object. Frozen once, at creation; this run is
   * never re-created for the same practice, so there's nothing to
   * re-sync it against later.
   */
  completedSession: ActNowSessionState;
}

export function createFeelSupportiveActionTimerRun(
  feelingKey: string,
  actionId: string | null,
  actionText: string,
  durationMinutes: number,
  now: string,
  completedSession: ActNowSessionState
): FeelSupportiveActionTimerRun {
  return { feelingKey, actionId, actionText, durationMinutes, startedAt: now, pausedAt: null, accumulatedPauseSeconds: 0, completedAt: null, completedSession };
}

export interface FeelSupportiveActionTimerStatus {
  elapsedSeconds: number;
  remainingSeconds: number;
  complete: boolean;
  paused: boolean;
}

/** Every read recomputes fully from `now` -- no counter, no accumulation of tick deltas, so backgrounding or a pause of any length never desyncs the displayed remaining time. */
export function getFeelSupportiveActionTimerStatus(run: FeelSupportiveActionTimerRun, now: number = Date.now()): FeelSupportiveActionTimerStatus {
  const startedMs = new Date(run.startedAt).getTime();
  const currentPauseSeconds = run.pausedAt ? Math.max(0, (now - new Date(run.pausedAt).getTime()) / 1000) : 0;
  const elapsedSeconds = Math.max(0, (now - startedMs) / 1000 - run.accumulatedPauseSeconds - currentPauseSeconds);
  const totalSeconds = run.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const paused = run.pausedAt !== null;
  return { elapsedSeconds, remainingSeconds, complete: !paused && elapsedSeconds >= totalSeconds, paused };
}

/** No-op if already paused -- never double-counts a pause gap. */
export function pauseFeelSupportiveActionTimerRun(run: FeelSupportiveActionTimerRun, now: string): FeelSupportiveActionTimerRun {
  if (run.pausedAt !== null) return run;
  return { ...run, pausedAt: now };
}

/** No-op if not currently paused. Folds the just-finished pause's own real duration into accumulatedPauseSeconds, never estimated. */
export function resumeFeelSupportiveActionTimerRun(run: FeelSupportiveActionTimerRun, now: string): FeelSupportiveActionTimerRun {
  if (run.pausedAt === null) return run;
  const pauseDurationSeconds = Math.max(0, (new Date(now).getTime() - new Date(run.pausedAt).getTime()) / 1000);
  return { ...run, pausedAt: null, accumulatedPauseSeconds: run.accumulatedPauseSeconds + pauseDurationSeconds };
}

/** Finishing before the timer naturally completes. Idempotent: calling it again on an already-finished run leaves completedAt at its original value. */
export function finishFeelSupportiveActionTimerRunEarly(run: FeelSupportiveActionTimerRun, now: string): FeelSupportiveActionTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
