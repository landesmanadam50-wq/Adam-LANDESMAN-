/**
 * arc/arcUrgeAcceptance.ts
 *
 * Contextual Learning + ARC Urge task, Part D: thin glue for the ARC
 * Urge self-acceptance track, mirroring arc/arcFeel.ts's/
 * arc/arcUrgeCapability.ts's own one-function shape exactly -- a
 * task-less session on the SAME shared Need ARC engine
 * (arc/actNowFlow.ts). This track is built on ARC Feel's own structure
 * (never the competing-urge gate at all), so the only override needed
 * is the session's own starting step -- "side_view_imagery" (Part D
 * step 1), reached before even presence_rating, ARC Feel's own real
 * first adaptive question. No new engine logic here beyond that one
 * step id -- `mode: "arc_urge_acceptance"` is what actually changes
 * this track's path through resolveNextStepForSession's existing
 * switch (reusing the entire existing "has_feeling" path
 * structurally unchanged, per Part D step 2's own "updated ARC Feel
 * presence exercise" requirement).
 */

import { createActNowSession } from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";

export function createArcUrgeAcceptanceSession(now: string): ActNowSessionState {
  return { ...createActNowSession(null, now, "arc_urge_acceptance"), currentStep: "side_view_imagery" };
}
