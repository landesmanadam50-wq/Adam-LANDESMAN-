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
 * requirement. `hasCompetingUrge` stays `true` either way (a real
 * competing urge is exactly why this session exists); the explicit
 * `currentStep` below is what actually decides whether its own
 * stop/awareness/outside_view mini-sequence is shown.
 *
 * EntryUpgrade task: `skipCompetingUrgeGate` (default `false`, every
 * existing caller unaffected) is set `true` ONLY when this session is
 * reached via live/ActNowFlowScreen.tsx's own mid-ARC-Act "הדחף עדיין
 * חזק" red button -- the trainee already walked this exact
 * stop/awareness/outside_view sequence inside ARC Act itself moments
 * earlier, so repeating it here would be pure duplication. Lands
 * directly on `presence_rating` instead (the mini-sequence's own next
 * step, per resolveNextStepForSession's `competing_urge_outside_view`
 * case), never on `competing_urge_stop`.
 */
export function createArcUrgeCapabilitySession(now: string, taskPhase: ArcUrgeTaskPhase, skipCompetingUrgeGate: boolean = false): ActNowSessionState {
  const withUrgeAcknowledged = answerCompetingUrgeCheck(createActNowSession(null, now, "arc_urge_capability"), true);
  return { ...withUrgeAcknowledged, currentStep: skipCompetingUrgeGate ? "presence_rating" : "competing_urge_stop", taskPhase };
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
