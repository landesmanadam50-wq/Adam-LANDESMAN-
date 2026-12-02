/**
 * arc/sharedLiveSessionFacts.ts
 *
 * Adaptive ARC architecture task (unified PD/ARC Goal), Phase 2: the
 * track-neutral, track-DISCRIMINATED shared resolved-session type the
 * approved unified architecture calls for. `track` is the discriminant;
 * a consumer that only cares about one track narrows on it exactly like
 * any other discriminated union in this codebase.
 *
 * Personal Development's own side is a pure pass-through wrapper around
 * the REAL, existing, tested arc/combinedLiveSessionFacts.ts projection --
 * never a second, parallel copy of that shape.
 *
 * (ARC Goal removal, Unified ARC Simplification: this module used to
 * also carry an ArcGoalSharedFacts variant + toArcGoalSharedFacts
 * projection -- both removed along with ARC Goal. Nothing in this
 * repository ever called either; the module's own doc already noted
 * "nothing in this repository calls anything below yet" before this
 * removal.)
 *
 * Nothing in this repository calls anything below yet -- no BUILD/LIVE
 * wiring in this phase. Nothing here persists anything (no storage
 * import, no data/ import).
 */

import type { CombinedLiveSessionCadence, CombinedLiveSessionFacts } from "./combinedLiveSessionFacts.ts";
import { toCombinedLiveSessionFacts } from "./combinedLiveSessionFacts.ts";
import type { CombinedLiveSessionState } from "./combinedLiveSession.ts";

export type LiveSessionTrack = "personal_development";

export interface PersonalDevelopmentSharedFacts {
  track: "personal_development";
  facts: CombinedLiveSessionFacts;
}

export type SharedLiveSessionFacts = PersonalDevelopmentSharedFacts;

/**
 * Pure pass-through wrapper -- delegates entirely to the real, existing,
 * tested toCombinedLiveSessionFacts and tags the result with the shared
 * discriminant. Never a second, parallel derivation of the PD facts shape.
 */
export function toPersonalDevelopmentSharedFacts(state: CombinedLiveSessionState, cadence: CombinedLiveSessionCadence = "reactive"): PersonalDevelopmentSharedFacts {
  return { track: "personal_development", facts: toCombinedLiveSessionFacts(state, cadence) };
}
