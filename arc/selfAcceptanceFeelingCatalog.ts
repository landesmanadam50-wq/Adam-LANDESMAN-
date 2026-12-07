/**
 * arc/selfAcceptanceFeelingCatalog.ts
 *
 * Contextual Learning + ARC Urge task, Part D step 4: the ARC Urge
 * self-acceptance track's own "which feeling reinforces self-
 * acceptance?" catalog -- a structural clone of
 * arc/supportiveFeelingCatalog.ts's SUPPORTIVE_FEELINGS (same
 * SupportiveFeelingEntry shape, reused directly rather than duplicated
 * as a new type), a deliberate SIBLING rather than an extension of
 * that catalog, same reasoning as arc/capabilityFeelingCatalog.ts's
 * own doc -- the two tracks' own like-rankings must stay fully
 * independent (arc/arcEnjoyPreferences.ts's own
 * "urge_acceptance_positive_feeling" category, scoped by this track's
 * own negative/self-criticism feeling, never mixed with
 * "feel_positive_feeling"/"task_positive_feeling"/
 * "urge_capability_positive_feeling").
 *
 * "self_compassion"/"חמלה עצמית" and "hope"/"תקווה" deliberately reuse
 * the EXACT same key/label/mantra/secondPersonStatement as their
 * SUPPORTIVE_FEELINGS counterparts -- the identical concept, offered
 * by a second, independent catalog -- so
 * arc/supportiveFeelingCatalog.ts's own ENCODING_SPREAD_MANTRA_OVERRIDES
 * entry for "חמלה עצמית" (resolveEncodingSpreadMantra takes a plain
 * label string, never looks any catalog up itself) keeps working
 * correctly for this track too, with no new override needed.
 */

import type { SupportiveFeelingEntry } from "./supportiveFeelingCatalog.ts";

export const SELF_ACCEPTANCE_FEELINGS: SupportiveFeelingEntry[] = [
  { key: "self_compassion", label: "חמלה עצמית", mantra: "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך", secondPersonStatement: "אתה מגלה חמלה כלפי עצמך." },
  { key: "self_acceptance", label: "קבלה עצמית", mantra: "אתה מאפשר לעצמך לקבל את עצמך", secondPersonStatement: "אתה מקבל את עצמך." },
  { key: "self_love", label: "אהבה עצמית", mantra: "אתה מאפשר לעצמך להרגיש אהבה עצמית", secondPersonStatement: "אתה מרגיש אהבה עצמית." },
  { key: "self_patience", label: "סבלנות עצמית", mantra: "אתה מאפשר לעצמך להיות סבלני עם עצמך", secondPersonStatement: "אתה סבלני עם עצמך." },
  { key: "self_understanding", label: "הבנה עצמית", mantra: "אתה מאפשר לעצמך להבין את עצמך", secondPersonStatement: "אתה מבין את עצמך." },
  { key: "self_forgiveness", label: "סליחה עצמית", mantra: "אתה מאפשר לעצמך לסלוח לעצמך", secondPersonStatement: "אתה סולח לעצמך." },
  { key: "gentleness", label: "עדינות", mantra: "אתה מאפשר לעצמך להיות עדין עם עצמך", secondPersonStatement: "אתה עדין עם עצמך." },
  { key: "hope", label: "תקווה", mantra: "אתה מאפשר לעצמך להרגיש תקווה", secondPersonStatement: "אתה מרגיש תקווה." },
];

export function findSelfAcceptanceFeelingByKey(key: string | null): SupportiveFeelingEntry | null {
  if (!key) return null;
  return SELF_ACCEPTANCE_FEELINGS.find((entry) => entry.key === key) ?? null;
}

/** Mirrors resolveSupportiveFeelingMantra's/resolveCapabilityFeelingMantra's own "known key wins outright, else a generic template for custom text, else empty" discipline exactly. */
export function resolveSelfAcceptanceFeelingMantra(selectedFeeling: string | null, customText: string | null): string {
  const known = findSelfAcceptanceFeelingByKey(selectedFeeling);
  if (known) return known.mantra;
  const trimmedCustom = customText?.trim();
  if (trimmedCustom) return `אתה מאפשר לעצמך להרגיש ${trimmedCustom}`;
  return "";
}

/**
 * Contextual Learning + ARC Urge task, Part D step 23: mirrors
 * resolveCapabilityFeelingLabel's own exact shape --
 * live/components/ActNowCircleStepRenderer.tsx's own encoding-stage
 * `feelingLabel` must resolve against THIS catalog for
 * mode === "arc_urge_acceptance", never SUPPORTIVE_FEELINGS, for
 * every selectedFeeling key that isn't ALSO a SUPPORTIVE_FEELINGS
 * member (every key here except the two deliberately shared ones).
 */
export function resolveSelfAcceptanceFeelingLabel(selectedFeeling: string | null, customText: string | null): string {
  const known = findSelfAcceptanceFeelingByKey(selectedFeeling);
  if (known) return known.label;
  return customText?.trim() ?? "";
}
