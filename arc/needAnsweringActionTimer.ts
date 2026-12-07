/**
 * arc/needAnsweringActionTimer.ts
 *
 * Contextual Learning + ARC Urge task, Part C step 7: the timer for
 * actually PERFORMING the chosen need-answering action -- reached only
 * after every capability-exercise step finishes (encoding included),
 * and only when the trainee is between tasks and actually chose an
 * action at need_answering_action_choice (never started at selection
 * time, per that step's own explicit "selection only" requirement).
 *
 * A direct structural clone of arc/actNowSmallActionTimer.ts's own
 * pause-free elapsed-time math -- deliberately its own module/storage
 * slot, never reusing ACT_NOW_SMALL_ACTION_TIMER_KEY (keyed by taskId,
 * belongs to Need ARC's own first-action timer) or
 * FEEL_SUPPORTIVE_ACTION_TIMER_KEY (pause-capable, keyed by
 * feelingKey, belongs to ARC Feel/ARC Urge self-acceptance's
 * supportive action). This timer is pause-free by the same documented
 * design choice as its template: "a timer that can be paused mid-way
 * isn't part of the spec."
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module. The actual AsyncStorage key this
 * run is persisted under is added to data/storage.ts as part of this
 * same stage's wiring work, not here.
 */

export interface NeedAnsweringActionTimerRun {
  /** The arc/needAnsweringAction.ts record this run is performing -- null only for the structural edge case of a one-off action never actually saved (mirrors arc/actNowSmallActionTimer.ts's own taskId nullability; in practice every action reaching this step was already persisted at need_answering_action_choice, per that step's own "new actions save in context of the chosen need" requirement). */
  needAnsweringActionId: string | null;
  /** ISO timestamp -- the one anchor every elapsed-time read is computed from, same convention as arc/actNowSmallActionTimer.ts's own startedAt. */
  startedAt: string;
  durationMinutes: number;
  /** The chosen action's own text, carried on the run itself -- rather than only in the screen's own React session state -- so it survives a cold app restart/resume mid-run. Frozen once, at creation. */
  actionText: string;
  /** Set once the trainee finishes early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
}

export function createNeedAnsweringActionTimerRun(needAnsweringActionId: string | null, durationMinutes: number, now: string, actionText: string): NeedAnsweringActionTimerRun {
  return { needAnsweringActionId, startedAt: now, durationMinutes, actionText, completedAt: null };
}

export interface NeedAnsweringActionTimerStatus {
  elapsedSeconds: number;
  remainingSeconds: number;
  complete: boolean;
}

/** Every read recomputes fully from `now` -- no counter, no accumulation of tick deltas, so backgrounding for any length of time never desyncs the displayed remaining time (same contract as arc/actNowSmallActionTimer.ts's own getActNowSmallActionTimerStatus). */
export function getNeedAnsweringActionTimerStatus(run: NeedAnsweringActionTimerRun, now: number = Date.now()): NeedAnsweringActionTimerStatus {
  const startedMs = new Date(run.startedAt).getTime();
  const elapsedSeconds = Math.max(0, (now - startedMs) / 1000);
  const totalSeconds = run.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  return { elapsedSeconds, remainingSeconds, complete: run.completedAt !== null || elapsedSeconds >= totalSeconds };
}

/** Idempotent: calling it again on an already-finished run leaves completedAt at its original value -- same convention as arc/actNowSmallActionTimer.ts's own finishActNowSmallActionTimerRunEarly. */
export function finishNeedAnsweringActionTimerRunEarly(run: NeedAnsweringActionTimerRun, now: string): NeedAnsweringActionTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
