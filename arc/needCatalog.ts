/**
 * arc/needCatalog.ts
 *
 * Contextual Learning + ARC Urge task, Part C step 3: the fixed
 * "which need is the urge trying to answer?" catalog
 * (arc/needCatalog.ts), plus the trainee's own custom-typed needs
 * (data/storage.ts's own flat, deduped list, mirroring
 * loadCustomUnpleasantFeelings/addCustomUnpleasantFeeling exactly).
 *
 * Pure data + one small resolver, no React, no storage -- same split
 * as every other arc/*.ts catalog module (arc/supportiveFeelingCatalog.ts,
 * arc/unpleasantFeelingCatalog.ts).
 */

export interface NeedCatalogEntry {
  key: string;
  label: string;
}

export const NEED_CATALOG: NeedCatalogEntry[] = [
  { key: "enjoyment", label: "הנאה" },
  { key: "stimulation", label: "גירוי" },
  { key: "interest", label: "עניין" },
  { key: "calm", label: "רוגע" },
  { key: "relief", label: "הקלה" },
  { key: "rest", label: "מנוחה" },
  { key: "security", label: "ביטחון" },
  { key: "tension_release", label: "שחרור מתח" },
  { key: "sense_of_control", label: "תחושת שליטה" },
];

/** The general bucket used when the trainee never chose a catalog need nor typed a custom one -- same role as arc/arcFeel.ts's own ARC_FEEL_GENERAL_KEY/arc/positiveFeelingComponentPreferences.ts's own POSITIVE_FEELING_GENERAL_KEY. */
export const NEED_GENERAL_KEY = "need_general";

export function findNeedByKey(key: string | null): NeedCatalogEntry | null {
  if (!key) return null;
  return NEED_CATALOG.find((entry) => entry.key === key) ?? null;
}

/**
 * The scoping key used by arc/needAnsweringAction.ts's own
 * `needKey`-based storage and by the need-answering-action's own
 * contextual-preference lookup -- a known catalog key's own `key`
 * field, else the trimmed custom text, else the general bucket. Same
 * trim-and-fall-back discipline as arc/arcFeel.ts's resolveArcFeelKey.
 */
export function resolveNeedKey(selectedNeedKey: string | null, customNeedText: string | null): string {
  const known = findNeedByKey(selectedNeedKey);
  if (known) return known.key;
  const custom = customNeedText?.trim();
  return custom ? custom : NEED_GENERAL_KEY;
}

/** The visible Hebrew label for whichever source (catalog key or custom text) is actually resolved -- used wherever the UI needs "the chosen need" as a short word/phrase. */
export function resolveNeedLabel(selectedNeedKey: string | null, customNeedText: string | null): string {
  const known = findNeedByKey(selectedNeedKey);
  if (known) return known.label;
  return customNeedText?.trim() ?? "";
}
