/**
 * arc/abilityMantraCatalog.ts
 *
 * MethodUnify task, Phase 2: the fixed-list-or-custom ability mantra
 * ARC Behaviour configures once per taskIdentityId, per the user's own
 * ability-encoding sub-spec -- a small catalog deliberately structured
 * like a body-language option list (fixed ids + one "custom" escape
 * hatch), not like the open-ended, learned arc/arcMantra.ts personal-
 * mantra history: this one is a short, curated, non-growing list the
 * user picks from (or overrides with free text) once, not something
 * accumulated session over session.
 */

export type AbilityMantraOptionId = "capable" | "will_succeed" | "believe_in_myself";

export interface AbilityMantraOption {
  id: AbilityMantraOptionId;
  text: string;
}

export const ABILITY_MANTRA_OPTIONS: AbilityMantraOption[] = [
  { id: "capable", text: "אני מסוגל" },
  { id: "will_succeed", text: "אני אצליח" },
  { id: "believe_in_myself", text: "אני מאמין בעצמי" },
];

export function findAbilityMantraOptionById(id: string | null): AbilityMantraOption | null {
  if (!id) return null;
  return ABILITY_MANTRA_OPTIONS.find((option) => option.id === id) ?? null;
}

/** A known option id wins outright; otherwise the trimmed custom text; empty string when neither is set -- never null/undefined, same convention as every other mantra/label resolver in this codebase. */
export function resolveAbilityMantraText(id: AbilityMantraOptionId | "custom" | null, customText: string | null): string {
  const known = id && id !== "custom" ? findAbilityMantraOptionById(id) : null;
  if (known) return known.text;
  return customText?.trim() ?? "";
}
