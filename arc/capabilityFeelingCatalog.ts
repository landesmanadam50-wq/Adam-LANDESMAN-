/**
 * arc/capabilityFeelingCatalog.ts
 *
 * Contextual Learning + ARC Urge task, Part C step 5: the ARC Urge
 * capability track's own "which feeling/sensation reinforces capability
 * and self-control?" catalog -- a structural clone of
 * arc/supportiveFeelingCatalog.ts's SUPPORTIVE_FEELINGS (same
 * SupportiveFeelingEntry shape, reused directly rather than duplicated
 * as a new type), a deliberate SIBLING rather than an extension of
 * that catalog, since the two tracks' own like-rankings must stay
 * fully independent (arc/arcEnjoyPreferences.ts's own
 * "urge_capability_positive_feeling" category, flat/unscoped, never
 * mixed with "feel_positive_feeling"/"task_positive_feeling").
 *
 * arc/supportiveFeelingCatalog.ts's own resolveEncodingSpreadMantra is
 * reused AS-IS for this catalog too (it only ever takes a plain label
 * string, never looks the catalog up itself) -- no capability-specific
 * counterpart needed.
 */

import type { SupportiveFeelingEntry } from "./supportiveFeelingCatalog.ts";

export const CAPABILITY_FEELINGS: SupportiveFeelingEntry[] = [
  { key: "self_efficacy", label: "מסוגלות", mantra: "אתה מאפשר לעצמך להרגיש מסוגל", secondPersonStatement: "אתה מרגיש מסוגל." },
  { key: "self_confidence", label: "ביטחון עצמי", mantra: "אתה מאפשר לעצמך להרגיש בטוח בעצמך", secondPersonStatement: "אתה מרגיש בטוח בעצמך." },
  { key: "determination", label: "נחישות", mantra: "אתה מאפשר לעצמך להרגיש נחישות", secondPersonStatement: "אתה מרגיש נחישות." },
  { key: "self_control", label: "שליטה עצמית", mantra: "אתה מאפשר לעצמך להרגיש בשליטה", secondPersonStatement: "אתה מרגיש בשליטה." },
  { key: "patience", label: "סבלנות", mantra: "אתה מאפשר לעצמך להיות סבלני", secondPersonStatement: "אתה סבלני." },
  { key: "courage", label: "אומץ", mantra: "אתה מאפשר לעצמך לפעול באומץ", secondPersonStatement: "אתה פועל באומץ." },
  { key: "stability", label: "יציבות", mantra: "אתה מאפשר לעצמך להרגיש יציב", secondPersonStatement: "אתה מרגיש יציב." },
  { key: "freedom_of_choice", label: "חופש בחירה", mantra: "אתה מאפשר לעצמך להרגיש חופש בחירה", secondPersonStatement: "אתה מרגיש חופש בחירה." },
];

export function findCapabilityFeelingByKey(key: string | null): SupportiveFeelingEntry | null {
  if (!key) return null;
  return CAPABILITY_FEELINGS.find((entry) => entry.key === key) ?? null;
}

/** Mirrors resolveSupportiveFeelingMantra's own "known key wins outright, else a generic template for custom text, else empty" discipline exactly. */
export function resolveCapabilityFeelingMantra(selectedFeeling: string | null, customText: string | null): string {
  const known = findCapabilityFeelingByKey(selectedFeeling);
  if (known) return known.mantra;
  const trimmedCustom = customText?.trim();
  if (trimmedCustom) return `אתה מאפשר לעצמך להרגיש ${trimmedCustom}`;
  return "";
}

/**
 * Contextual Learning + ARC Urge task, Part C step 20 (end-to-end
 * regression): mirrors resolveSupportiveFeelingLabel's own exact
 * shape -- live/components/ActNowCircleStepRenderer.tsx's own
 * encoding-stage `feelingLabel` (fed into the AS-IS, catalog-agnostic
 * resolveEncodingSpreadMantra/resolveEncodingFeelingImageryMantra) must
 * resolve against THIS catalog for mode === "arc_urge_capability",
 * never arc/supportiveFeelingCatalog.ts's own SUPPORTIVE_FEELINGS --
 * a selectedFeeling key like "self_efficacy" is never a member of
 * that other catalog, so looking it up there would silently resolve
 * to "" even though a real catalog feeling was chosen.
 */
export function resolveCapabilityFeelingLabel(selectedFeeling: string | null, customText: string | null): string {
  const known = findCapabilityFeelingByKey(selectedFeeling);
  if (known) return known.label;
  return customText?.trim() ?? "";
}
