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

export type ArcUrgeTaskPhase = "mid_task" | "before_task" | "between_tasks";

/**
 * `taskPhase` is computed entirely by the CALLER (the ARC Addiction
 * hand-off screen, Part E) -- never re-derived here. Forces the
 * competing-urge gate's "yes" branch unconditionally (`true`), so the
 * trainee never sees -- and can never answer "no" to skip -- the
 * competing-urge check at all, per Part C step 1's own "mandatory"
 * requirement.
 */
export function createArcUrgeCapabilitySession(now: string, taskPhase: ArcUrgeTaskPhase): ActNowSessionState {
  return { ...answerCompetingUrgeCheck(createActNowSession(null, now, "arc_urge_capability"), true), taskPhase };
}
