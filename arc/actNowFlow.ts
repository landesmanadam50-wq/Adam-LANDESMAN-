/**
 * arc/actNowFlow.ts
 *
 * ARCHI -- Unified ARC Simplification (Stage 2): the new "קשה לפעול"
 * (Act Now) flow's own session state + step sequencing -- a single,
 * small, purely LINEAR 11-step engine (the plan's own "biggest
 * complexity reduction vs. the old engine": no branching, no
 * arousal-mode, no per-track variation) replacing ARC Emotion/
 * Motivation/Feel/Act/Success/Behaviour/Memory/Perspective and the old
 * multi-branch NewArcLiveScreen engine.
 *
 * Deliberately reuses, rather than reimplements:
 *  - arc/bodyScanSelection.ts's own contraction/opening toggle
 *    functions for step 4 ("שהייה בתחושה") and the body-language
 *    opening regions steps 6-8 produce ("קבלה"/"ויסות"/"קידוד").
 *  - arc/bodyRegionMovements.ts's own 10-movement-set registry, to
 *    filter step 5's ("דמיון ובחירת שפת הגוף") 6 fixed body-language
 *    options down to ones that don't involve an already-contracted
 *    region.
 *  - arc/supportiveFeelingCatalog.ts for the goal-setting intro's own
 *    mantra resolution.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module. Wiring this into a real screen
 * (live/ActNowFlowScreen.tsx) and persisting a session's own saved
 * snapshot through actual AsyncStorage keys is Stage 3's job, not
 * this one -- nothing here is imported by any screen/route yet.
 */

import type { BodyScanRegion } from "./bodyScanRegions.ts";
import type { BodyScanContractionSelection, BodyScanOpeningRole, BodyScanOpeningSelection, BodyScanSide } from "./bodyScanSelection.ts";
import { setBodyScanOpeningRole, toggleBodyScanContraction } from "./bodyScanSelection.ts";
import type { BodyMovementSetId } from "./bodyRegionMovements.ts";
import { resolveBodyMovementSetForRegion, resolveMovementEligibleRegionKeys } from "./bodyRegionMovements.ts";
import { resolveSupportiveFeelingMantra } from "./supportiveFeelingCatalog.ts";

export type ActNowStepId =
  | "goal_feeling"
  | "goal_first_action"
  | "goal_desired_success"
  | "cut_thought"
  | "widen_field"
  | "sound_awareness"
  | "dwell_in_sensation"
  | "choose_body_language"
  | "acceptance"
  | "regulation"
  | "encoding";

/** The flow's one, fixed, linear order -- the whole point of this engine vs. the old branching one. Exported so a test can assert nothing silently reorders it. */
export const ACT_NOW_STEP_ORDER: readonly ActNowStepId[] = [
  "goal_feeling",
  "goal_first_action",
  "goal_desired_success",
  "cut_thought",
  "widen_field",
  "sound_awareness",
  "dwell_in_sensation",
  "choose_body_language",
  "acceptance",
  "regulation",
  "encoding",
];

export interface ActNowSessionState {
  id: string;
  taskId: string | null;
  currentStep: ActNowStepId;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  firstActionText: string;
  desiredSuccessText: string | null;
  heardSoundText: string | null;
  contractionRegions: BodyScanContractionSelection[];
  openingRegions: BodyScanOpeningSelection[];
  startedAt: string;
  completedAt: string | null;
}

function randomSuffix(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateActNowSessionId(): string {
  return randomSuffix("act-now-session");
}

export function createActNowSession(taskId: string | null, now: string): ActNowSessionState {
  return {
    id: generateActNowSessionId(),
    taskId,
    currentStep: ACT_NOW_STEP_ORDER[0],
    selectedFeeling: null,
    customFeelingText: null,
    resolvedFeelingMantra: "",
    firstActionText: "",
    desiredSuccessText: null,
    heardSoundText: null,
    contractionRegions: [],
    openingRegions: [],
    startedAt: now,
    completedAt: null,
  };
}

/** Pure linear order -- null once past the final ("encoding") step, never wraps or loops. */
export function resolveNextStep(current: ActNowStepId): ActNowStepId | null {
  const index = ACT_NOW_STEP_ORDER.indexOf(current);
  if (index === -1 || index === ACT_NOW_STEP_ORDER.length - 1) return null;
  return ACT_NOW_STEP_ORDER[index + 1];
}

/** Advances the session to resolveNextStep's result, or leaves it unchanged if already at the last step (caller's job to call completeActNowSession instead at that point). */
export function advanceActNowSession(session: ActNowSessionState): ActNowSessionState {
  const next = resolveNextStep(session.currentStep);
  if (!next) return session;
  return { ...session, currentStep: next };
}

/** Step 1 ("איזה רגש אתה רוצה לחזק כדי לפעול?"): resolves and freezes the mantra at selection time, exactly once -- never re-resolved later even if the catalog changes mid-session. */
export function setFeelingSelection(session: ActNowSessionState, selectedFeeling: string | null, customFeelingText: string | null): ActNowSessionState {
  return {
    ...session,
    selectedFeeling,
    customFeelingText,
    resolvedFeelingMantra: resolveSupportiveFeelingMantra(selectedFeeling, customFeelingText),
  };
}

export function setFirstActionText(session: ActNowSessionState, firstActionText: string): ActNowSessionState {
  return { ...session, firstActionText };
}

export function setDesiredSuccessText(session: ActNowSessionState, desiredSuccessText: string | null): ActNowSessionState {
  return { ...session, desiredSuccessText: desiredSuccessText?.trim() || null };
}

export function setHeardSoundText(session: ActNowSessionState, heardSoundText: string | null): ActNowSessionState {
  return { ...session, heardSoundText: heardSoundText?.trim() || null };
}

/** Step 4's ("שהייה בתחושה") own contraction marking -- a thin wrapper over arc/bodyScanSelection.ts's existing toggle, never a second, parallel contraction-array implementation. */
export function toggleContractionRegion(session: ActNowSessionState, region: BodyScanRegion, side: BodyScanSide): ActNowSessionState {
  return { ...session, contractionRegions: toggleBodyScanContraction(session.contractionRegions, region, side) };
}

/**
 * Thin wrapper over arc/bodyScanSelection.ts's existing opening-role
 * setter -- "none" clears the slot, any real role upserts it. In this
 * flow role is always "opening_and_supportive" once set (see
 * ActNowSessionState's own field doc) -- there is no plain
 * "opening"-only ("green") concept here, since every opening region
 * chosen in this flow doubles as the chosen body-language's own
 * supportive anchor (see selectBodyLanguageOption below).
 */
export function setOpeningRegion(session: ActNowSessionState, region: BodyScanRegion, side: BodyScanSide, role: "none" | BodyScanOpeningRole): ActNowSessionState {
  return { ...session, openingRegions: setBodyScanOpeningRole(session.openingRegions, region, side, role) };
}

// --- Step 5 ("דמיון ובחירת שפת הגוף"): the 6 fixed body-language options ---

export type BodyLanguageOptionId = "open_hands" | "open_chest" | "raise_head" | "straighten_back" | "relax_shoulders" | "release_hands";

export interface BodyLanguageOption {
  id: BodyLanguageOptionId;
  label: string;
  movementSet: BodyMovementSetId;
}

/**
 * The flow's own fixed 6 options, each mapped to one of
 * arc/bodyRegionMovements.ts's existing 10 movement sets (the other 4
 * -- armsStraighten/legsStraighten/legsOpen/feetOpen -- aren't offered
 * here; this flow's own goal is "how do you look when you act," which
 * naturally centers on hands/chest/head/back/shoulders).
 */
export const ACT_NOW_BODY_LANGUAGE_OPTIONS: readonly BodyLanguageOption[] = [
  { id: "open_hands", label: "פתיחת ידיים", movementSet: "palmsOpen" },
  { id: "open_chest", label: "פתיחת החזה", movementSet: "chestExpand" },
  { id: "raise_head", label: "הרמת הראש", movementSet: "headNeck" },
  { id: "straighten_back", label: "יישור הגב", movementSet: "back" },
  { id: "relax_shoulders", label: "הרפיית הכתפיים", movementSet: "shoulders" },
  { id: "release_hands", label: "שחרור הידיים", movementSet: "handsOpen" },
];

/**
 * The region/side keys a given body-language option would mark as
 * supportive opening regions if chosen -- every movement-eligible key
 * belonging to the option's own movement set, per
 * arc/bodyRegionMovements.ts's own resolveMovementEligibleRegionKeys/
 * resolveBodyMovementSetForRegion (the ONE shared region<->set
 * mapping; never a second, independently-maintained one here).
 */
export function resolveBodyLanguageOptionRegionKeys(optionId: BodyLanguageOptionId): { region: BodyScanRegion; side: BodyScanSide }[] {
  const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
  if (!option) return [];
  return resolveMovementEligibleRegionKeys().filter((key) => resolveBodyMovementSetForRegion(key.region) === option.movementSet);
}

/**
 * "Filtered to exclude any option involving an already-marked-
 * contracted region" (the plan's own step-5 requirement): an option is
 * offered only when NONE of its movement set's region/side keys is
 * currently marked contracted -- partial overlap (e.g. only the left
 * shoulder contracted) still excludes the whole option, since "relax
 * shoulders" wouldn't make sense while one shoulder is still held as
 * contracted.
 */
export function resolveEligibleBodyLanguageOptions(contractionRegions: readonly BodyScanContractionSelection[]): BodyLanguageOption[] {
  return ACT_NOW_BODY_LANGUAGE_OPTIONS.filter((option) => {
    const keys = resolveBodyLanguageOptionRegionKeys(option.id);
    return !keys.some((key) => contractionRegions.some((entry) => entry.region === key.region && entry.side === key.side));
  });
}

/**
 * Applies the chosen body-language option: every one of its (non-
 * contracted, by construction once resolveEligibleBodyLanguageOptions
 * has filtered it) region/side keys becomes a supportive
 * ("opening_and_supportive") opening region. Replaces any PRIOR
 * body-language choice's own opening regions -- this flow offers
 * exactly one body-language choice per session, never an accumulating
 * set.
 */
export function selectBodyLanguageOption(session: ActNowSessionState, optionId: BodyLanguageOptionId): ActNowSessionState {
  const keys = resolveBodyLanguageOptionRegionKeys(optionId);
  const openingRegions: BodyScanOpeningSelection[] = keys.map((key) => ({ region: key.region, side: key.side, role: "opening_and_supportive" as const }));
  return { ...session, openingRegions };
}

/**
 * Step 8's ("קידוד") own closing imagery mantra, built from the
 * goal-setting intro's own free-text answers -- "אתה מדמיין את עצמך
 * <פעולה ראשונה>", folding in the desired success when the trainee set
 * one (section (c), explicitly optional). Never invents text when
 * firstActionText is empty -- callers only reach this once that field
 * is required/validated earlier in the flow.
 */
export function resolveEncodingImageryMantra(firstActionText: string, desiredSuccessText: string | null): string {
  const action = firstActionText.trim();
  if (!action) return "";
  const base = `אתה מדמיין את עצמך ${action}`;
  const success = desiredSuccessText?.trim();
  return success ? `${base}, ומגשים את ${success}` : base;
}

export function completeActNowSession(session: ActNowSessionState, now: string): ActNowSessionState {
  if (session.completedAt !== null) return session;
  return { ...session, completedAt: now };
}
