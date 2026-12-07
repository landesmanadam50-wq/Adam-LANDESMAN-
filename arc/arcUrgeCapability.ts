/**
 * arc/arcUrgeCapability.ts
 *
 * Contextual Learning + ARC Urge task, Part C: thin glue for the ARC
 * Urge capability track, mirroring arc/arcFeel.ts's own one-function
 * shape exactly -- a task-less session on the SAME shared Need ARC
 * engine (arc/actNowFlow.ts), just forcing the competing-urge gate ON
 * instead of off (ARC Feel's own createArcFeelSession forces it OFF).
 * No new engine logic here -- `mode: "arc_urge_capability"` and the
 * `taskPhase` it carries are what actually change this track's path
 * through resolveNextStepForSession's existing switch.
 */

import { answerCompetingUrgeCheck, createActNowSession } from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { loadTaskTimerRun } from "../data/storage.ts";

export type ArcUrgeTaskPhase = "mid_task" | "before_task" | "between_tasks";

/**
 * `taskPhase` is computed entirely by the CALLER (the ARC Addiction
 * hand-off screen, Part E) -- never re-derived here. Forces the
 * competing-urge gate's "yes" branch unconditionally (`true`), so the
 * trainee never sees -- and can never answer "no" to skip -- the
 * competing-urge check at all, per Part C step 1's own "mandatory"
 * requirement. Pins `currentStep` to "competing_urge_stop" explicitly
 * (rather than trusting answerCompetingUrgeCheck's own "yes" landing
 * spot) -- the ARC Urge Choice Algorithm task inserted a new
 * "competing_urge_intensity" sub-step between "yes" and
 * "competing_urge_stop" for Need ARC's OWN entry point only; an
 * ARC-Addiction-initiated capability session already knows it belongs
 * on the capability track and must never be asked that question.
 */
export function createArcUrgeCapabilitySession(now: string, taskPhase: ArcUrgeTaskPhase): ActNowSessionState {
  return { ...answerCompetingUrgeCheck(createActNowSession(null, now, "arc_urge_capability"), true), currentStep: "competing_urge_stop", taskPhase };
}

/**
 * ARC Urge Choice Algorithm task, Part A: shared by ARC Addiction's own
 * hand-off screen AND Need ARC's own mid-flow high-intensity hand-off
 * (live/ActNowFlowScreen.tsx) -- moved here from being a module-local
 * function in live/ArcAddictionSessionScreen.tsx so neither caller
 * re-derives it independently. `returnToTaskId === null` means the
 * episode/session is task-less ("between_tasks"); otherwise an active
 * TaskTimerRun for THAT exact task means the trainee is mid-task
 * ("mid_task"), anything else ("before_task") -- computed by the
 * CALLER, never inside the shared engine itself.
 */
export async function resolveUrgeTaskPhase(returnToTaskId: string | null): Promise<ArcUrgeTaskPhase> {
  if (!returnToTaskId) return "between_tasks";
  const activeRun = await loadTaskTimerRun();
  return activeRun && activeRun.taskId === returnToTaskId ? "mid_task" : "before_task";
}

/**
 * ARC Urge Choice Algorithm task, Part A: hands an already-in-progress
 * Need ARC ("task" mode) session off to the ARC Urge capability track
 * once the trainee rates their competing urge's intensity 6-10, right
 * after answering "yes" to the competing-urge check. Preserves EVERY
 * already-entered field on the session (taskId, firstActionText,
 * taskIdentityId, competingUrgeIntensity, ...) -- only `mode`/
 * `taskPhase`/`currentStep` change, so nothing is re-asked and nothing
 * restarts. `currentStep` is pinned to "competing_urge_stop" for the
 * exact same reason as createArcUrgeCapabilitySession above: the
 * capability track's own 3-step competing-urge sequence still runs
 * (now under its own mode's catalogs/copy), it just never re-asks "yes/
 * no" or the intensity question again.
 */
export function handoffSessionToArcUrgeCapability(session: ActNowSessionState, taskPhase: ArcUrgeTaskPhase): ActNowSessionState {
  return { ...session, mode: "arc_urge_capability", taskPhase, currentStep: "competing_urge_stop" };
}
