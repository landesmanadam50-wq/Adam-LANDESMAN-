/**
 * arc/selfCriticismFeelingCatalog.ts
 *
 * Contextual Learning + ARC Urge task, Part D step 3: the ARC Urge
 * self-acceptance track's own "awareness of negative feeling" catalog
 * -- mirrors arc/unpleasantFeelingCatalog.ts's own `{key, label}`
 * shape exactly (reusing that module's own UnpleasantFeelingEntry
 * type, same precedent as arc/capabilityFeelingCatalog.ts/
 * arc/selfAcceptanceFeelingCatalog.ts reusing SupportiveFeelingEntry),
 * a deliberate SIBLING of UNPLEASANT_FEELINGS -- this track's own
 * negative-feeling context (arc/arcEnjoyPreferences.ts's own
 * "urge_acceptance_positive_feeling" category is scoped by whichever
 * one of THESE labels was chosen) must stay fully independent from
 * Need ARC/ARC Feel's own unpleasant-feeling context.
 *
 * Like UNPLEASANT_FEELINGS, naming here has no mantra/
 * secondPersonStatement fields -- this step is about ACKNOWLEDGING a
 * self-critical feeling, never reinforcing one, and (per
 * UNPLEASANT_FEELINGS's own doc) naming stays optional, offered
 * alongside a free-text "add your own" input.
 */

import type { UnpleasantFeelingEntry } from "./unpleasantFeelingCatalog.ts";

export const SELF_CRITICISM_FEELINGS: readonly UnpleasantFeelingEntry[] = [
  { key: "guilt", label: "אשמה" },
  { key: "shame", label: "בושה" },
  { key: "self_criticism", label: "ביקורת עצמית" },
  { key: "self_disappointment", label: "אכזבה מעצמי" },
  { key: "self_anger", label: "כעס על עצמי" },
  { key: "regret", label: "חרטה" },
  { key: "frustration", label: "תסכול" },
];
