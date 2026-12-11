/**
 * arc/arcUrgeAcceptance.ts
 *
 * Thin glue for the ARC Urge self-acceptance track, mirroring
 * arc/arcFeel.ts's/arc/arcUrgeCapability.ts's own one-function shape
 * exactly -- a task-less session on the SAME shared ARC Act engine
 * (arc/actNowFlow.ts). `mode: "arc_urge_acceptance"` is what actually
 * changes this track's path through resolveNextStepForSession's
 * existing switch.
 *
 * ARC Acceptance Redesign task: this track is centered on self-
 * acceptance/compassion/sensory flexibility, with no negative-feeling-
 * naming step and no mantra choice -- both the mantra and the
 * "acceptance" step's own body-language are FIXED, never chosen by the
 * trainee, so both are pre-filled right here, at session creation
 * (confirmed with the user: reusing an existing body-language catalog
 * entry -- "open_chest", the closest one to a hand-on-the-chest/heart
 * gesture -- rather than a new bespoke gesture). The session starts
 * straight at `presence_rating` (ARC Feel's own real first adaptive
 * question) -- the old pre-presence "side_view_imagery" step this used
 * to start on is gone; its own self-observation-from-outside framing
 * now lives in `encoding`'s "imagery" sub-phase instead, right where
 * the redesigned 7-stage spec places it (compassion spreading through
 * the body, combined with observing oneself from the side).
 */

import { createActNowSession, resolveOpeningRegionsForBodyLanguageOptions } from "./actNowFlow.ts";
import type { ActNowSessionState, BodyLanguageOptionId } from "./actNowFlow.ts";

export const ARC_ACCEPTANCE_FIXED_MANTRA_ID = "arc_acceptance_fixed_mantra";
export const ARC_ACCEPTANCE_FIXED_MANTRA_TEXT = "אני מקבל את העבר, סולח לעצמי.";
export const ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID: BodyLanguageOptionId = "open_chest";

export function createArcUrgeAcceptanceSession(now: string): ActNowSessionState {
  return {
    ...createActNowSession(null, now, "arc_urge_acceptance"),
    currentStep: "presence_rating",
    personalMantraId: ARC_ACCEPTANCE_FIXED_MANTRA_ID,
    personalMantraText: ARC_ACCEPTANCE_FIXED_MANTRA_TEXT,
    selectedBodyLanguageOptionIds: [ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID],
    openingRegions: resolveOpeningRegionsForBodyLanguageOptions([ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID]),
  };
}
