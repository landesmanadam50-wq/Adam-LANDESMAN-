/**
 * arc/stepPreferences.ts
 *
 * Shared, additive "which optional ARC steps run" configuration, used by
 * both arc/emotionTrack.ts (per interfering emotion) and
 * arc/motivationTrack.ts (per difficulty), and consulted by
 * arc/newArcLiveSteps.ts's isStepReachable.
 *
 * The one invariant every caller depends on: a missing/null
 * StepPreferences, or a missing individual key within one, means
 * "include this step" -- i.e. today's full, untracked ARC behavior is
 * exactly what you get when no track is involved. This is what keeps
 * every existing "פחות טוב"/"סבבה" entry point byte-for-byte unchanged.
 *
 * This module intentionally stays a flat, storage-friendly shape (no
 * functions, no classes) so a future "Guided" questionnaire or
 * "Adaptive" suggestion engine (later phases) can write into the exact
 * same slot a "Personal" manual editor already fills.
 */

/** The optional ARC steps a personal track can individually enable/disable. Keep in sync with the guard clauses added in arc/newArcLiveSteps.ts's isStepReachable. */
export type OptionalStepKey = "thoughtAcceptance" | "interpretationAcceptance" | "outsideView";

export const OPTIONAL_STEP_KEYS: readonly OptionalStepKey[] = ["thoughtAcceptance", "interpretationAcceptance", "outsideView"];

export type StepPreferences = Partial<Record<OptionalStepKey, boolean>>;

function isOptionalStepKey(value: unknown): value is OptionalStepKey {
  return typeof value === "string" && (OPTIONAL_STEP_KEYS as readonly string[]).includes(value);
}

/** `prefs` absent, or the specific key absent/not a boolean -- both resolve to "included" (true). Only an explicit `false` turns a step off. */
export function resolveStepPreference(prefs: StepPreferences | null | undefined, key: OptionalStepKey): boolean {
  if (!prefs) return true;
  const value = prefs[key];
  return typeof value === "boolean" ? value : true;
}

/** Defensive normalization for data loaded from storage: drops unknown keys and non-boolean values rather than crashing or silently keeping junk. */
export function normalizeStepPreferences(raw: unknown): StepPreferences {
  if (!raw || typeof raw !== "object") return {};
  const out: StepPreferences = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isOptionalStepKey(key) && typeof value === "boolean") out[key] = value;
  }
  return out;
}

/** Pure merge helper for the "Personal" manual editor: toggling one key never touches the others. */
export function setStepPreference(prefs: StepPreferences | null | undefined, key: OptionalStepKey, value: boolean): StepPreferences {
  return { ...(prefs ?? {}), [key]: value };
}
