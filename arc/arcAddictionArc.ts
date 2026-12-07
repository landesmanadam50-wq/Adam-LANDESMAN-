/**
 * arc/arcAddictionArc.ts
 *
 * Part E: trimmed down to just AddictionArcState and its two surviving
 * helpers -- arc/arcAddictionFlow.ts's own reducer still types its
 * `arc`/ARC_UPDATE/ARC_COMPLETE/ARC_SKIP fields against this shape, and
 * live/ArcAddictionSessionScreen.tsx still constructs one (via
 * createAddictionArcState + setArcRating) to synthesize the completed
 * state it hands to ARC_COMPLETE, now that the real exercise runs
 * entirely on the shared Need ARC / ARC Feel engine
 * (live/ActNowFlowScreen.tsx, mode "arc_urge_capability"/
 * "arc_urge_acceptance", via the app/arc-addiction/urge-capability.tsx/
 * urge-acceptance.tsx hand-off). Only the fields
 * arc/arcAddictionFlow.ts's own recordArcRound actually reads survive
 * -- every other field/export this file used to have (the whole step
 * sequence/copy/circle-stage/body-mark/supportive-choice engine
 * live/components/ArcAddictionArcRunner.tsx alone ever read) is gone
 * along with that component.
 */

import type { AddictionArcKind, AddictionProfile } from "./arcAddiction.ts";
import { isValidAddictionRating } from "./arcAddiction.ts";

export interface AddictionArcState {
  kind: AddictionArcKind;
  startedAt: string;
  efficacyRating: number | null;
  acceptanceBefore: number | null;
  acceptanceAfter: number | null;
  reactions: string[];
}

export function createAddictionArcState(kind: AddictionArcKind, profile: AddictionProfile, now: string): AddictionArcState {
  void profile;
  return {
    kind,
    startedAt: now,
    efficacyRating: null,
    acceptanceBefore: null,
    acceptanceAfter: null,
    reactions: [],
  };
}

function ratingOrNull(value: number | null): number | null {
  return value === null || isValidAddictionRating(value) ? value : null;
}

export function setArcRating(state: AddictionArcState, field: "efficacyRating" | "acceptanceBefore" | "acceptanceAfter", value: number | null): AddictionArcState {
  return { ...state, [field]: ratingOrNull(value) };
}
