/**
 * arc/bodyLanguageSecondPersonCopy.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 1: one
 * short, second-person Hebrew sentence per body-language option
 * (arc/actNowFlow.ts's own BodyLanguageOptionId) -- an outside
 * observer's description ("הכתפיים שלך רפויות"), never the trainee's
 * own internal narration (that stays BODY_MOVEMENT_SET_INSTRUCTIONS's
 * own first-person "אני..." job, arc/bodyRegionMovements.ts). Built as
 * its own, separate table (rather than reusing that existing table)
 * because it's keyed per OPTION, not per movement set -- it must also
 * cover the 3 options (relax_jaw/relax_face_muscles/light_smile) that
 * have no movement-set membership at all.
 *
 * Pure data + one resolver, no React, no storage -- same split as
 * every other arc/*.ts pure module.
 */

import type { BodyLanguageOptionId } from "./actNowFlow.ts";

export const BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS: Record<BodyLanguageOptionId, string> = {
  open_hands: "כפות הידיים שלך פתוחות.",
  open_chest: "בית החזה שלך פתוח.",
  raise_head: "הראש שלך מורם.",
  straighten_back: "הגב שלך ישר.",
  relax_shoulders: "הכתפיים שלך רפויות.",
  release_hands: "הידיים שלך משוחררות.",
  open_feet: "כפות הרגליים שלך פתוחות.",
  open_legs: "הרגליים שלך פתוחות ונינוחות.",
  straighten_neck: "הצוואר שלך ישר.",
  leg_stability: "הרגליים שלך יציבות.",
  relax_chest: "בית החזה שלך רפוי.",
  relax_abdomen: "הבטן שלך רפויה.",
  relax_jaw: "הלסת שלך רפויה.",
  relax_face_muscles: "שרירי הפנים שלך רפויים.",
  light_smile: "פניך נושאות חיוך קל.",
};

/** The instruction line for each of the given (ordered, deduplication left to the caller -- optionIds is already a deduplicated selection by construction) options, in selection order. */
export function resolveBodyLanguageInstructionLines(optionIds: readonly BodyLanguageOptionId[]): string[] {
  return optionIds.map((id) => BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS[id]).filter((line): line is string => !!line);
}
