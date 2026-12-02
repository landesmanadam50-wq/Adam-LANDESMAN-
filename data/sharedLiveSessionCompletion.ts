/**
 * data/sharedLiveSessionCompletion.ts
 *
 * Adaptive ARC architecture task (unified PD/ARC Goal), Phase 5: the
 * single, track-neutral entry point a future shared LIVE controller
 * calls to record a session's completion, dispatching on
 * arc/sharedLiveSessionFacts.ts's own `track` discriminant to each
 * track's real, separately-owned completion path.
 *
 * (ARC Goal removal, Unified ARC Simplification: this module used to
 * also dispatch an "arc_goal" branch to Phase 4's
 * commitArcGoalProgressIfReady -- removed along with ARC Goal.
 * "personal_development" is now the only track, so this module is a
 * pure, direct delegation rather than a real dispatch.)
 *
 * The Personal Development branch is a pure COMPATIBILITY WRAPPER: it
 * calls data/personalDevelopmentRouteProgressPersistence.ts's own,
 * already-real, already-wired recordCombinedSessionCompletion completely
 * unmodified -- same function, same validation, same idempotency ledger,
 * same storage key. Nothing about PD's existing, live-in-production
 * completion path changes by this module existing.
 *
 * Nothing in this repository calls this module yet -- no BUILD/LIVE
 * wiring in this phase. No change to arc/combinedLiveSession.ts or
 * the live screen.
 */

import { recordCombinedSessionCompletion } from "./personalDevelopmentRouteProgressPersistence.ts";
import type { PersonalDevelopmentRouteProgressStorageDependencies } from "./personalDevelopmentRouteProgressPersistence.ts";
import type { RecordCombinedSessionOutcome } from "../arc/personalDevelopmentRouteProgress.ts";
import type { SharedLiveSessionFacts } from "../arc/sharedLiveSessionFacts.ts";

export interface SharedLiveSessionCompletionDependencies {
  personalDevelopment?: PersonalDevelopmentRouteProgressStorageDependencies;
}

export type RecordSharedLiveSessionCompletionOutcome = { track: "personal_development"; outcome: RecordCombinedSessionOutcome };

/**
 * Dispatches on `facts.track` alone -- never inspects any other field to
 * decide which track's path to call.
 */
export async function recordSharedLiveSessionCompletion(
  facts: SharedLiveSessionFacts,
  now: string,
  deps: SharedLiveSessionCompletionDependencies = {}
): Promise<RecordSharedLiveSessionCompletionOutcome> {
  const outcome = await recordCombinedSessionCompletion(facts.facts, now, deps.personalDevelopment);
  return { track: "personal_development", outcome };
}
