/**
 * arc/supportiveFeelingCatalog.ts
 *
 * ARCHI -- Unified ARC Simplification (Stage 2): the new, small,
 * second-person supportive-feeling table the "Need ARC" (Act Now)
 * flow's goal-setting intro offers ("איזה רגש אתה רוצה לחזק כדי
 * לפעול?"), replacing the deleted arc/supportiveFeelingMapping.ts
 * (first-person, negative-emotion-derived, no custom-text mantra
 * generation, and no arousal concept at all -- this flow has none).
 *
 * Pure data + two small resolvers, no React, no storage -- same split
 * as every other arc/*.ts pure module.
 */

export interface SupportiveFeelingEntry {
  key: string;
  label: string;
  mantra: string;
  /** Need ARC / ARC Focus / ARC Behaviour Expansion task: a plain, declarative second-person statement of the feeling itself ("אתה רגוע.") -- distinct from `mantra`'s own permission-granting framing ("אתה מאפשר לעצמך..."), used by arc/supportiveExperienceContext.ts/ArcFocusLiveScreen.tsx's own "stay in this body language" banner. */
  secondPersonStatement: string;
}

export const SUPPORTIVE_FEELINGS: SupportiveFeelingEntry[] = [
  { key: "calm", label: "רוגע", mantra: "אתה מאפשר לעצמך להירגע", secondPersonStatement: "אתה רגוע." },
  { key: "motivation", label: "מוטיבציה", mantra: "אתה מאפשר לעצמך להרגיש מוטיבציה", secondPersonStatement: "אתה מרגיש מוטיבציה." },
  { key: "capability", label: "מסוגלות", mantra: "אתה מאפשר לעצמך להרגיש שאתה מסוגל", secondPersonStatement: "אתה מרגיש מסוגל." },
  { key: "confidence", label: "ביטחון", mantra: "אתה מאפשר לעצמך להרגיש בטוח", secondPersonStatement: "אתה מרגיש ביטחון." },
  { key: "acceptance", label: "קבלה", mantra: "אתה מאפשר לעצמך לקבל את מה שאתה מרגיש", secondPersonStatement: "אתה מקבל את מה שאתה מרגיש." },
  { key: "courage", label: "אומץ", mantra: "אתה מאפשר לעצמך לפעול באומץ", secondPersonStatement: "אתה פועל באומץ." },
  { key: "hope", label: "תקווה", mantra: "אתה מאפשר לעצמך להרגיש תקווה", secondPersonStatement: "אתה מרגיש תקווה." },
  { key: "determination", label: "נחישות", mantra: "אתה מאפשר לעצמך להרגיש נחישות", secondPersonStatement: "אתה מרגיש נחישות." },
  { key: "curiosity", label: "סקרנות", mantra: "אתה מאפשר לעצמך להיות סקרן", secondPersonStatement: "אתה סקרן." },
  { key: "interest", label: "עניין", mantra: "אתה מאפשר לעצמך להרגיש עניין", secondPersonStatement: "אתה מרגיש עניין." },
  { key: "enthusiasm", label: "התלהבות", mantra: "אתה מאפשר לעצמך להתלהב", secondPersonStatement: "אתה מתלהב." },
  { key: "satisfaction", label: "סיפוק", mantra: "אתה מאפשר לעצמך להרגיש סיפוק", secondPersonStatement: "אתה מרגיש סיפוק." },
  { key: "vitality", label: "חיוניות", mantra: "אתה מאפשר לעצמך להרגיש חיוניות", secondPersonStatement: "אתה מרגיש חיוניות." },
  { key: "patience", label: "סבלנות", mantra: "אתה מאפשר לעצמך להיות סבלני עם עצמך", secondPersonStatement: "אתה סבלני עם עצמך." },
  { key: "self_compassion", label: "חמלה עצמית", mantra: "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך", secondPersonStatement: "אתה מגלה חמלה כלפי עצמך." },
  { key: "freedom", label: "חופש", mantra: "אתה מאפשר לעצמך להרגיש חופשי", secondPersonStatement: "אתה מרגיש חופשי." },
  { key: "joy", label: "שמחה", mantra: "אתה מאפשר לעצמך להרגיש שמחה", secondPersonStatement: "אתה מרגיש שמחה." },
];

/**
 * ARC Method Upgrade task, Part B: hand-written overrides for the
 * encoding step's own combined body-language-attention/feeling-
 * spreading sentence -- only where the plain `...לתחושת ה<label>
 * להתפשט בתוכו.` template reads grammatically wrong (a two-word label
 * needs the definite article on BOTH words, e.g. "חמלה עצמית" ->
 * "החמלה העצמית", never "החמלה עצמית"). Every other label is fine
 * under the plain template.
 */
const ENCODING_SPREAD_MANTRA_OVERRIDES: Record<string, string> = {
  "חמלה עצמית": "אתה שם לב לגוף ומאפשר לתחושת החמלה העצמית להתפשט בתוכו.",
};

export function findSupportiveFeelingByKey(key: string | null): SupportiveFeelingEntry | null {
  if (!key) return null;
  return SUPPORTIVE_FEELINGS.find((entry) => entry.key === key) ?? null;
}

export function findSupportiveFeelingByLabel(label: string | null): SupportiveFeelingEntry | null {
  if (!label) return null;
  return SUPPORTIVE_FEELINGS.find((entry) => entry.label === label) ?? null;
}

/**
 * Resolves the goal-setting intro's own chosen mantra: a known catalog
 * key wins outright; otherwise, free-typed custom text (section (b)'s
 * "custom entry" allowance) gets its own generic second-person
 * template. Returns an empty string when neither is set -- callers
 * never see `null`/`undefined`, same "always a renderable string"
 * convention as every other mantra resolver in this codebase.
 */
export function resolveSupportiveFeelingMantra(selectedFeeling: string | null, customText: string | null): string {
  const known = findSupportiveFeelingByKey(selectedFeeling);
  if (known) return known.mantra;
  const trimmedCustom = customText?.trim();
  if (trimmedCustom) return `אתה מאפשר לעצמך להרגיש ${trimmedCustom}`;
  return "";
}

/**
 * The visible Hebrew label for whichever source (catalog key or custom
 * text) is actually resolved -- used wherever the UI needs "the chosen
 * feeling" as a short word/phrase rather than the full mantra (e.g.
 * step 8's spreading mantra, below).
 */
export function resolveSupportiveFeelingLabel(selectedFeeling: string | null, customText: string | null): string {
  const known = findSupportiveFeelingByKey(selectedFeeling);
  if (known) return known.label;
  return customText?.trim() ?? "";
}

/**
 * Need ARC / ARC Focus / ARC Behaviour Expansion task: the plain
 * declarative second-person statement for whichever source (catalog
 * key or custom text) is actually resolved -- see
 * SupportiveFeelingEntry.secondPersonStatement's own doc for how this
 * differs from resolveSupportiveFeelingMantra above. Same "always a
 * renderable string, never null/undefined" convention.
 */
export function resolveSecondPersonFeelingStatement(selectedFeeling: string | null, customText: string | null): string {
  const known = findSupportiveFeelingByKey(selectedFeeling);
  if (known) return known.secondPersonStatement;
  const trimmedCustom = customText?.trim();
  return trimmedCustom ? `אתה מרגיש ${trimmedCustom}.` : "";
}

/**
 * ARC Method Upgrade task, Part B: encoding's own combined "attention
 * to the body + feeling spreading" sentence -- "...אתה שם לב לגוף
 * ומאפשר לתחושת ה<feeling> להתפשט בתוכו." by default, with the
 * handful of hand-written overrides above for a label that reads
 * wrong under the plain template. Returns an empty string for an
 * empty label, same "never throw on missing input" convention as
 * resolveSupportiveFeelingMantra. Rendered alongside
 * resolveBodyLanguageInstructionLines' own per-option state line (the
 * "הגב שלך ישר." part of the example), never standalone.
 */
export function resolveEncodingSpreadMantra(feelingLabel: string): string {
  const trimmed = feelingLabel.trim();
  if (!trimmed) return "";
  if (ENCODING_SPREAD_MANTRA_OVERRIDES[trimmed]) return ENCODING_SPREAD_MANTRA_OVERRIDES[trimmed];
  return `אתה שם לב לגוף ומאפשר לתחושת ה${trimmed} להתפשט בתוכו.`;
}
