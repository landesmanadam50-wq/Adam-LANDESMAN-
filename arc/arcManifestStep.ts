/**
 * arc/arcManifestStep.ts
 *
 * ARC Manifest step task: an OPTIONAL step offered at the end of the
 * Need ARC flow's own "encoding" step, before the short-action timer --
 * drawing on the trainee's existing PurposeManifest(s) (arc/purposeManifest.ts)
 * to walk them through imagining a randomly-drawn future behavior,
 * repeating their own identity statement, imagining their real upcoming
 * action sustained over time, and a future persistence mantra.
 *
 * Deliberately its own dedicated module rather than folded into
 * arc/actNowFlow.ts's own fixed, linear 11-step engine -- same "small
 * dedicated module per optional sub-mechanism" convention this project
 * already established for arc/actNowDwellTimer.ts/arc/arcBehaviourImageryTimer.ts.
 *
 * No React, no AsyncStorage -- pure functions only, same split as every
 * other arc/*.ts module.
 */

import type { FutureBehavior, PurposeManifest } from "./purposeManifest.ts";

export type ArcManifestPageId = "random_behavior" | "identity" | "future_action" | "persistence";

/** The step's own fixed, linear page order -- same "no branching" philosophy as arc/actNowFlow.ts's own ACT_NOW_STEP_ORDER. */
export const ARC_MANIFEST_PAGE_ORDER: readonly ArcManifestPageId[] = ["random_behavior", "identity", "future_action", "persistence"];

export interface ArcManifestStepState {
  manifestId: string;
  behaviorId: string;
  behaviorDescription: string;
  personalIdentity: string;
  currentPage: ArcManifestPageId;
}

/**
 * A manifest is eligible for this step only when it has something real
 * to draw from: a non-blank personalIdentity (section 7's own "repeat
 * the identity mantra he defined" requirement) AND at least one of its
 * 3 behaviors with a non-blank description. "אם לא הוגדר מניפסט אישי,
 * אפשר למשתמש לדלג על השלב" -- when nothing is eligible, the calling
 * screen never even shows the do-Manifest-or-skip choice at all.
 */
export function resolveEligiblePurposeManifests(manifests: readonly PurposeManifest[]): PurposeManifest[] {
  return manifests.filter((manifest) => manifest.personalIdentity.trim() !== "" && resolveEligibleBehaviors(manifest).length > 0);
}

/** Only the behaviors with a real, non-blank description -- never one with nothing to imagine. */
export function resolveEligibleBehaviors(manifest: Pick<PurposeManifest, "behaviors">): FutureBehavior[] {
  return manifest.behaviors.filter((behavior) => behavior.description.trim() !== "");
}

/**
 * Picks one behavior uniformly at random -- same injectable-random
 * idiom this codebase already establishes (arc/purposeManifest.ts's own
 * selectRandomManifestId, arc/arcCreativityConnection.ts's pickIndex
 * default param), so this stays deterministically testable rather than
 * reaching for a bare Math.random() call deep in logic. null for an
 * empty list -- never invented.
 */
export function pickRandomBehavior(
  behaviors: readonly FutureBehavior[],
  pickIndex: (max: number) => number = (max) => Math.floor(Math.random() * max)
): FutureBehavior | null {
  if (behaviors.length === 0) return null;
  return behaviors[pickIndex(behaviors.length)];
}

export function createArcManifestStepState(manifest: PurposeManifest, behavior: FutureBehavior): ArcManifestStepState {
  return {
    manifestId: manifest.id,
    behaviorId: behavior.id,
    behaviorDescription: behavior.description,
    personalIdentity: manifest.personalIdentity,
    currentPage: ARC_MANIFEST_PAGE_ORDER[0],
  };
}

/** Pure linear order -- null once past the final ("persistence") page, never wraps or loops. Mirrors arc/actNowFlow.ts's own resolveNextStep exactly. */
export function resolveNextManifestPage(current: ArcManifestPageId): ArcManifestPageId | null {
  const index = ARC_MANIFEST_PAGE_ORDER.indexOf(current);
  if (index === -1 || index === ARC_MANIFEST_PAGE_ORDER.length - 1) return null;
  return ARC_MANIFEST_PAGE_ORDER[index + 1];
}

/**
 * The exact persistence-mantra wording given verbatim by the user's own
 * spec -- never paraphrased.
 */
export function resolvePersistenceMantra(firstActionText: string): string {
  return `אני מדמיין את עצמי מבצע את ${firstActionText} ומתמיד בה לאורך זמן.`;
}

/**
 * Builds each page's text. "random_behavior"/"future_action" are
 * deliberately an OUTSIDE-OBSERVER, sustained-duration framing ("אתה
 * מדמיין את עצמך מהצד... לאורך זמן") -- distinct from
 * arc/actNowFlow.ts's own resolveEncodingImageryMantra, which is a
 * direct, single-moment, first-person-observer framing ("אתה מדמיין את
 * עצמך <action>") used earlier in the SAME encoding step's own imagery
 * page. "identity" is the manifest's own personalIdentity verbatim --
 * already a complete, user-written phrase, never altered.
 */
export function resolveManifestPageMantra(state: ArcManifestStepState, firstActionText: string): string {
  switch (state.currentPage) {
    case "random_behavior":
      return `אתה מדמיין את עצמך מהצד, מבצע את ההתנהגות: ${state.behaviorDescription}.`;
    case "identity":
      return state.personalIdentity;
    case "future_action":
      return `אתה מדמיין את עצמך מהצד, מבצע לאורך זמן את: ${firstActionText}.`;
    case "persistence":
      return resolvePersistenceMantra(firstActionText);
  }
}
