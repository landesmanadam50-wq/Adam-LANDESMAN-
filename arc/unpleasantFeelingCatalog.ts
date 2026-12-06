/**
 * arc/unpleasantFeelingCatalog.ts
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: the
 * `unpleasant_feeling_name` step's own fixed starter catalog --
 * mirrors arc/supportiveFeelingCatalog.ts's own `{key, label}` shape,
 * but deliberately has no `mantra`/`secondPersonStatement` fields: this
 * step is about ACKNOWLEDGING a feeling, never reinforcing/strengthening
 * one (that's what `goal_feeling`'s own catalog is for), so there is
 * nothing to resolve a mantra from.
 *
 * Naming is always optional ("לא לחייב אותו לדעת איזה רגש הוא חווה") --
 * this catalog is offered alongside a "לא יודע" option and a free-text
 * "add your own" input (live/ActNowFlowScreen.tsx's own
 * renderUnpleasantFeelingName), never required to continue.
 */

export interface UnpleasantFeelingEntry {
  key: string;
  label: string;
}

export const UNPLEASANT_FEELINGS: readonly UnpleasantFeelingEntry[] = [
  { key: "frustration", label: "תסכול" },
  { key: "anxiety", label: "חרדה" },
  { key: "sadness", label: "עצב" },
  { key: "anger", label: "כעס" },
  { key: "confusion", label: "בלבול" },
  { key: "tiredness", label: "עייפות" },
  { key: "loneliness", label: "בדידות" },
  { key: "guilt", label: "אשמה" },
  { key: "shame", label: "בושה" },
  { key: "impatience", label: "חוסר סבלנות" },
];
