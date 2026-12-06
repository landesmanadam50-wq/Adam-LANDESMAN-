/**
 * arc/arcFeel.ts
 *
 * ARC Feel task: the small amount of glue genuinely unique to ARC
 * Feel, kept out of arc/actNowFlow.ts (the shared, mode-agnostic
 * step-sequencing engine) so that file stays purely about the step
 * graph both modes walk. No React, no AsyncStorage -- pure functions
 * only, same split as every other arc/*.ts module.
 */

import { answerCompetingUrgeCheck, createActNowSession } from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";

/**
 * The scoping key used for every per-feeling like/preference/saved-
 * exercise lookup when the trainee never named (or explicitly skipped,
 * "לא יודע") the feeling/sensation they were experiencing -- per spec:
 * "אם המשתמש לא הגדיר את שם הרגש או התחושה, ניתן לשמור את ההעדפות תחת
 * קטגוריית ARC Feel כללית."
 */
export const ARC_FEEL_GENERAL_KEY = "arc_feel_general";

/**
 * Resolves the per-feeling scoping key from whatever (optional) name
 * the trainee gave at `unpleasant_feeling_name` -- trimmed, falling
 * back to the general bucket for an empty/null name. Never throws,
 * never invents a name that wasn't actually given.
 */
export function resolveArcFeelKey(unpleasantFeelingName: string | null): string {
  const trimmed = unpleasantFeelingName?.trim();
  return trimmed ? trimmed : ARC_FEEL_GENERAL_KEY;
}

/**
 * ARC Feel's own session constructor -- always task-less (`taskId:
 * null`) and mode "feel", and skips the competing-urge gate entirely
 * (spec: "אין צורך בתרגיל הרצון המתחרה", since ARC Feel isn't
 * necessarily about acting at all) by reusing the EXACT existing
 * answerCompetingUrgeCheck(session, false) transition a plain "no"
 * answer already produces today -- landing straight on
 * `presence_rating`, the flow's own real first adaptive question.
 * Zero new engine logic.
 */
export function createArcFeelSession(now: string): ActNowSessionState {
  return answerCompetingUrgeCheck(createActNowSession(null, now, "feel"), false);
}
