/**
 * arc/feelingCatalog.ts
 *
 * MethodUnify Stage 3: one shared table for the three near-identical
 * feeling catalogs that previously lived in three separate files --
 * arc/supportiveFeelingCatalog.ts (ARC Act/ARC Feel's own "which
 * feeling do you want to strengthen?" catalog), arc/capabilityFeelingCatalog.ts
 * (the ARC Urge capability track's own catalog), and
 * arc/selfAcceptanceFeelingCatalog.ts (the ARC Urge self-acceptance
 * track's own catalog) -- each a structural clone of the others, with
 * nine near-duplicate functions (3 catalogs x find/resolveMantra/resolveLabel)
 * across them.
 *
 * The three raw arrays keep their original exported names (several
 * call sites pass one of them directly as a generic "options" argument,
 * e.g. to arc/scopedPreferences.ts's sortScopedByPreferenceBoost) --
 * only the nine catalog-specific functions collapse into three generic
 * ones keyed by `catalogKey`: findFeelingByKey, resolveFeelingMantra,
 * resolveFeelingLabel.
 *
 * resolveEncodingSpreadMantra, resolveSecondPersonFeelingStatement and
 * findSupportiveFeelingByLabel are kept exactly as they were: every
 * real call site for these three uses the supportive catalog only (ARC
 * Focus / ARC Behaviour Expansion / the encoding step's own spreading
 * sentence, which takes a plain label string, never a catalogKey) --
 * they were never actually duplicated across the three catalogs, so
 * there is nothing to collapse here.
 *
 * Pure data + resolvers, no React, no storage -- same split as every
 * other arc/*.ts module.
 */

export interface SupportiveFeelingEntry {
  key: string;
  label: string;
  mantra: string;
  /** A plain, declarative second-person statement of the feeling itself ("אתה רגוע.") -- distinct from `mantra`'s own permission-granting framing ("אתה מאפשר לעצמך..."), used by arc/supportiveExperienceContext.ts/ArcFocusLiveScreen.tsx's own "stay in this body language" banner. */
  secondPersonStatement: string;
}

export type FeelingCatalogKey = "supportive" | "capability" | "selfAcceptance";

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

const FEELING_CATALOGS: Record<FeelingCatalogKey, SupportiveFeelingEntry[]> = {
  supportive: SUPPORTIVE_FEELINGS,
  capability: CAPABILITY_FEELINGS,
  selfAcceptance: SELF_ACCEPTANCE_FEELINGS,
};

/**
 * Hand-written overrides for the encoding step's own combined body-
 * language-attention/feeling-spreading sentence -- only where the
 * plain `...לתחושת ה<label> להתפשט בתוכו.` template reads
 * grammatically wrong (a two-word label needs the definite article on
 * BOTH words, e.g. "חמלה עצמית" -> "החמלה העצמית", never "החמלה
 * עצמית"). Every other label is fine under the plain template.
 */
const ENCODING_SPREAD_MANTRA_OVERRIDES: Record<string, string> = {
  "חמלה עצמית": "אתה שם לב לגוף ומאפשר לתחושת החמלה העצמית להתפשט בתוכו.",
};

export function findFeelingByKey(catalogKey: FeelingCatalogKey, key: string | null): SupportiveFeelingEntry | null {
  if (!key) return null;
  return FEELING_CATALOGS[catalogKey].find((entry) => entry.key === key) ?? null;
}

export function findSupportiveFeelingByLabel(label: string | null): SupportiveFeelingEntry | null {
  if (!label) return null;
  return SUPPORTIVE_FEELINGS.find((entry) => entry.label === label) ?? null;
}

/**
 * Resolves the goal-setting intro's own chosen mantra, for whichever
 * catalog this mode offers: a known catalog key wins outright;
 * otherwise, free-typed custom text gets its own generic second-person
 * template. Returns an empty string when neither is set -- callers
 * never see `null`/`undefined`, same "always a renderable string"
 * convention as every other mantra resolver in this codebase.
 */
export function resolveFeelingMantra(catalogKey: FeelingCatalogKey, selectedFeeling: string | null, customText: string | null): string {
  const known = findFeelingByKey(catalogKey, selectedFeeling);
  if (known) return known.mantra;
  const trimmedCustom = customText?.trim();
  if (trimmedCustom) return `אתה מאפשר לעצמך להרגיש ${trimmedCustom}`;
  return "";
}

/**
 * The visible Hebrew label for whichever source (catalog key or custom
 * text) is actually resolved, for whichever catalog this mode offers --
 * used wherever the UI needs "the chosen feeling" as a short
 * word/phrase rather than the full mantra (e.g. the encoding screen's
 * spreading mantra).
 */
export function resolveFeelingLabel(catalogKey: FeelingCatalogKey, selectedFeeling: string | null, customText: string | null): string {
  const known = findFeelingByKey(catalogKey, selectedFeeling);
  if (known) return known.label;
  return customText?.trim() ?? "";
}

/**
 * Need ARC / ARC Focus / ARC Behaviour Expansion task: the plain
 * declarative second-person statement for whichever source (catalog
 * key or custom text) is actually resolved, against the supportive
 * catalog only -- see SupportiveFeelingEntry.secondPersonStatement's
 * own doc for how this differs from resolveFeelingMantra above. Same
 * "always a renderable string, never null/undefined" convention.
 */
export function resolveSecondPersonFeelingStatement(selectedFeeling: string | null, customText: string | null): string {
  const known = findFeelingByKey("supportive", selectedFeeling);
  if (known) return known.secondPersonStatement;
  const trimmedCustom = customText?.trim();
  return trimmedCustom ? `אתה מרגיש ${trimmedCustom}.` : "";
}

/**
 * Encoding's own combined "attention to the body + feeling spreading"
 * sentence -- "...אתה שם לב לגוף ומאפשר לתחושת ה<feeling> להתפשט
 * בתוכו." by default, with the handful of hand-written overrides above
 * for a label that reads wrong under the plain template. Returns an
 * empty string for an empty label, same "never throw on missing input"
 * convention as resolveFeelingMantra. Takes a plain label string, never
 * a catalogKey -- rendered alongside resolveBodyLanguageInstructionLines'
 * own per-option state line, never standalone.
 */
export function resolveEncodingSpreadMantra(feelingLabel: string): string {
  const trimmed = feelingLabel.trim();
  if (!trimmed) return "";
  if (ENCODING_SPREAD_MANTRA_OVERRIDES[trimmed]) return ENCODING_SPREAD_MANTRA_OVERRIDES[trimmed];
  return `אתה שם לב לגוף ומאפשר לתחושת ה${trimmed} להתפשט בתוכו.`;
}
