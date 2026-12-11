/**
 * arc/needAnsweringActionTimer.ts
 *
 * Contextual Learning + ARC Urge task, Part C step 7: the timer for
 * actually PERFORMING the chosen need-answering action -- reached only
 * after every ARC Urge step finishes (encoding included), and only when
 * the trainee actually chose an action at need_answering_action_choice
 * (never started at selection time). Its duration is set right then,
 * in minutes AND seconds (ARC Urge replacement-action task).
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
  /** ARC Urge replacement-action task: total duration in SECONDS. A run persisted before this task stored `durationMinutes` instead -- resolveNeedAnsweringActionTimerRunTotalSeconds reads either. */
  durationSeconds: number;
  /** The chosen action's own text, carried on the run itself -- rather than only in the screen's own React session state -- so it survives a cold app restart/resume mid-run. Frozen once, at creation. */
  actionText: string;
  /** Set once the trainee finishes early, or once the timer naturally completes and that completion has been acknowledged. */
  completedAt: string | null;
}

export function createNeedAnsweringActionTimerRun(needAnsweringActionId: string | null, durationSeconds: number, now: string, actionText: string): NeedAnsweringActionTimerRun {
  return { needAnsweringActionId, startedAt: now, durationSeconds, actionText, completedAt: null };
}

/** Total seconds for a run -- reads `durationSeconds`, or a legacy run's `durationMinutes` * 60. */
export function resolveNeedAnsweringActionTimerRunTotalSeconds(run: NeedAnsweringActionTimerRun): number {
  if (typeof run.durationSeconds === "number" && Number.isFinite(run.durationSeconds)) return run.durationSeconds;
  const legacyMinutes = (run as { durationMinutes?: number }).durationMinutes;
  return typeof legacyMinutes === "number" && Number.isFinite(legacyMinutes) ? legacyMinutes * 60 : 0;
}

/** Remaining time as "M:SS" (e.g. 90.2 -> "1:31") -- rounds UP so the display never shows 0:00 while time is still left. */
export function formatNeedAnsweringActionRemaining(remainingSeconds: number): string {
  const total = Math.max(0, Math.ceil(remainingSeconds));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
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
  const totalSeconds = resolveNeedAnsweringActionTimerRunTotalSeconds(run);
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  return { elapsedSeconds, remainingSeconds, complete: run.completedAt !== null || elapsedSeconds >= totalSeconds };
}

/** Idempotent: calling it again on an already-finished run leaves completedAt at its original value -- same convention as arc/actNowSmallActionTimer.ts's own finishActNowSmallActionTimerRunEarly. */
export function finishNeedAnsweringActionTimerRunEarly(run: NeedAnsweringActionTimerRun, now: string): NeedAnsweringActionTimerRun {
  if (run.completedAt !== null) return run;
  return { ...run, completedAt: now };
}
