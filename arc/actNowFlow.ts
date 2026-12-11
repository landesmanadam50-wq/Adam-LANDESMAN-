/**
 * arc/actNowFlow.ts
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: Need ARC's
 * session engine, now a genuine branching state machine rather than a
 * fixed linear walk. A presence rating (0-10) and a real-time
 * unpleasant-feeling check decide the actual path through the exercise
 * -- the SAME algorithm for both of Need ARC's two purposes (planned
 * pre-task preparation, and optional in-task support). See the step
 * graph in resolveNextStepForSession below for the full picture; every
 * one of the 5 worked examples in the project's own spec is reproduced
 * exactly by that one function.
 *
 * `goal_first_action`/`goal_desired_success` (the old "type in a first
 * action" steps) are gone -- Need ARC is now always task-scoped, so the
 * action is auto-derived from the linked task's own title by the
 * screen layer (live/ActNowFlowScreen.tsx), never typed in here.
 * `firstActionText`/`desiredSuccessText` stay on this session (and on
 * arc/savedArcExercise.ts's SavedArcExercise) for backward-compat
 * reads/writes from the legacy arc/actNowSaving.ts snapshot path, but
 * nothing in the new flow ever shows a step to set them manually.
 *
 * ARC Behaviour's own manual "pick which optional steps to include"
 * builder is retired along with this change -- the adaptive algorithm
 * has no such concept any more (every session decides its own steps in
 * real time), so `ARC_BEHAVIOUR_MANDATORY_STEPS`/`ARC_BEHAVIOUR_OPTIONAL_STEPS`/
 * `resolveArcBehaviourIncludedSteps`/`resolveArcBehaviourFirstStep` and
 * `resolveNextStep`/`advanceActNowSession`'s own `includedSteps`
 * parameter are all gone.
 *
 * No React, no AsyncStorage -- pure functions only, same split as every
 * other arc/*.ts engine module.
 */

import type { BodyScanRegion } from "./bodyScanRegions.ts";
import type { BodyScanContractionSelection, BodyScanOpeningRole, BodyScanOpeningSelection, BodyScanSide } from "./bodyScanSelection.ts";
import { setBodyScanOpeningRole, toggleBodyScanContraction } from "./bodyScanSelection.ts";
import type { BodyMovementSetId } from "./bodyRegionMovements.ts";
import { resolveBodyMovementSetForRegion, resolveMovementEligibleRegionKeys } from "./bodyRegionMovements.ts";
import type { AbilityMantraOptionId } from "./abilityMantraCatalog.ts";
import { resolveAbilityMantraText } from "./abilityMantraCatalog.ts";
import type { FeelingCatalogKey } from "./feelingCatalog.ts";
import { resolveFeelingMantra } from "./feelingCatalog.ts";

export type ActNowStepId =
  | "competing_urge_check"
  | "competing_urge_stop"
  | "competing_urge_awareness"
  | "competing_urge_outside_view"
  | "presence_rating"
  | "cut_thought"
  | "presence_dual_attention"
  | "presence_attention_transfer"
  | "widen_field"
  | "sound_awareness"
  | "unpleasant_feeling_check"
  | "unpleasant_feeling_name"
  | "dwell_in_sensation"
  | "choose_body_language"
  | "acceptance"
  | "acceptance_choice"
  | "goal_feeling"
  /**
   * ARC Method Upgrade task, Part A: the independent "positive"
   * body-language selection, reached only from `goal_feeling` (i.e.
   * only once a positive feeling to reinforce is already known) --
   * `choose_body_language` itself is now reachable ONLY via
   * `dwell_in_sensation` (the regulation-only path), never via this
   * step's own redirect the way it used to be.
   */
  | "choose_positive_body_language"
  | "regulation"
  | "encoding"
  /**
   * ARC Act Restructure task: the INITIAL ability rating -- "how able
   * do you feel to do the task right now?" (0-10), asked right after
   * the emotional-coping chain finishes (via "encoding"'s own case
   * below), never at session start any more. Every ARC Act session
   * reaches this (momentum-definition, handled entirely by the screen
   * layer before this step is ever shown, guarantees
   * requiredAbilityLevel is already non-null by the time it is).
   * Decides (via resolveAbilityGap) whether "ability_encoding" or
   * "action_imagery" comes next. Kept fully separate from
   * "ability_rating_final" below -- two independent fields
   * (currentAbilityRating/finalAbilityRating), never confused.
   */
  | "ability_rating"
  /**
   * ARC Act Restructure task: reached only when
   * resolveAbilityGap(requiredAbilityLevel, currentAbilityRating) > 0
   * -- i.e. only when the trainee's own self-rated current ability
   * falls short of the task identity's required level. 2-phase, like
   * "encoding" itself (mantra_selection is skipped -- the ability
   * mantra/body-language are pre-configured, never chosen here):
   * "spreading" shows the ability body-language/mantra (unchanged
   * content); "imagery" is the ACTION imagery merged in here (never
   * shown a second time at regular "encoding", which has none of its
   * own for mode "task" any more) -- see
   * live/components/ActNowCircleStepRenderer.tsx. Always followed by
   * "ability_rating_final".
   */
  | "ability_encoding"
  /**
   * ARC Act Restructure task: the standalone action-imagery step --
   * reached only when resolveAbilityGap(...) === 0 at "ability_rating"
   * (no ability-reinforcement needed), so the action imagery that
   * would otherwise have been merged into "ability_encoding"'s own
   * "imagery" sub-phase gets its own single-phase circle instead.
   * Same resolveEncodingImageryMantra content either way -- never
   * shown twice in a single session.
   */
  | "action_imagery"
  /**
   * ARC Act Restructure task: the FINAL ability rating -- asked after
   * ability-reinforcement (merged action imagery) or the standalone
   * action-imagery step, whichever ran. Stored on its own field
   * (finalAbilityRating), kept independent of the initial rating
   * above. Always followed by "task_completion".
   */
  | "ability_rating_final"
  /**
   * ARC Act Restructure task: the exercise's own genuine final screen
   * -- a plain circle with closing copy, terminal (resolveNextStepForSession
   * returns null), advanced ONLY by an explicit tap -- never an
   * auto-close timer (the user's own explicit requirement). The
   * screen's own tap handler, not this engine, decides afterward
   * whether to show the shorten-or-keep-the-task choice (only when
   * resolveAbilityGap(requiredAbilityLevel, finalAbilityRating) > 0)
   * before finally calling finishFlow.
   */
  | "task_completion"
  /**
   * Contextual Learning + ARC Urge task, Part C steps 2/3: ARC Urge
   * capability-track-only steps, reached from `sound_awareness` instead
   * of `unpleasant_feeling_check` (this track has no unpleasant-feeling
   * concept at all) -- marking where the urge is felt, then
   * identifying the need behind it, then (between tasks only)
   * choosing an action that answers it.
   */
  | "urge_body_mark"
  | "need_selection"
  | "need_answering_action_choice"
  /**
   * ARC Acceptance Redesign task: the self-acceptance track's own pair,
   * sitting between "acceptance" (now always reached right after
   * dwelling, with a fixed mantra + fixed body-language, no negative-
   * feeling-naming step before it at all for this mode) and
   * "regulation" -- simultaneously marking pleasant and less-pleasant
   * sensation regions on the body silhouette, then giving the
   * less-pleasant ones room without resisting them, while attention to
   * the pleasant ones is kept. `arc_urge_acceptance` mode only -- never
   * reached by any other mode.
   */
  | "dual_attention_sensations"
  | "accepting_unpleasant_sensations";

/**
 * The step ids' own fixed display/lookup order -- used wherever a step
 * needs comparing/looking up by position (e.g. a circle-stage growth
 * index table), but NO LONGER walked by a plain indexOf+1 to decide
 * "what's next" -- that's resolveNextStepForSession's job now, since
 * the real path branches on the trainee's own answers (presence
 * rating, unpleasant-feeling check, acceptance choice).
 */
export const ACT_NOW_STEP_ORDER: readonly ActNowStepId[] = [
  "competing_urge_check",
  "competing_urge_stop",
  "competing_urge_awareness",
  "competing_urge_outside_view",
  "presence_rating",
  "cut_thought",
  "presence_dual_attention",
  "presence_attention_transfer",
  "widen_field",
  "sound_awareness",
  "urge_body_mark",
  "need_selection",
  "need_answering_action_choice",
  "unpleasant_feeling_check",
  "unpleasant_feeling_name",
  "dwell_in_sensation",
  "choose_body_language",
  "acceptance",
  "dual_attention_sensations",
  "accepting_unpleasant_sensations",
  "acceptance_choice",
  "goal_feeling",
  "choose_positive_body_language",
  "regulation",
  "encoding",
  "ability_rating",
  "ability_encoding",
  "action_imagery",
  "ability_rating_final",
  "task_completion",
];

/** The 3-way answer at `unpleasant_feeling_check`. */
export type UnpleasantFeelingChoice = "has_feeling" | "strengthen_positive" | "ready_for_action";

/** The 2-way answer at `acceptance_choice`. */
export type AcceptanceChoice = "ready_for_action" | "strengthen_positive";

export interface ActNowSessionState {
  id: string;
  taskId: string | null;
  /**
   * ARC Feel task: "task" (the default) is Need ARC's own existing
   * purpose -- task preparation/persistence, ending in the ARC Manifest
   * / short-action-timer / "return to task" tail. "feel" is ARC Feel's
   * own purpose -- emotional support with no task, no scheduling, and
   * no requirement to act afterward; the screen layer (never this
   * engine) is what actually excludes that tail for this mode. Still
   * never auto-persisted for the ordinary case (finishing or
   * abandoning a session) -- the session remains plain in-memory
   * screen state there, so no backfill is ever needed for a value
   * created before this field existed. EntryUpgrade task: the one
   * deliberate exception is arc/pausedActNowSession.ts's own narrow
   * pause/resume storage, written only when the trainee crosses over
   * mid-exercise into an ARC Urge (addiction) episode via the "הדחף
   * עדיין חזק" red button -- see that module's own doc comment.
   *
   * Contextual Learning + ARC Urge task, Part C/D: "arc_urge_capability"
   * (resisting/bearing an urge, built on Need ARC's own engine --
   * competing-urge mandatory, no unpleasant-feeling concept, its own
   * need-identification/need-answering-action steps) and
   * "arc_urge_acceptance" (processing having acted on an urge, built
   * on ARC Feel's own engine -- a new pre-presence side-view-imagery
   * step, self-criticism/self-acceptance catalogs). Both reuse this
   * SAME 19(+4)-step graph, branching only where explicitly documented
   * below -- never a second, parallel engine file.
   */
  mode: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";
  currentStep: ActNowStepId;
  /** Set at `presence_rating` (0-10). null until answered; decides whether the presence steps (cut_thought/widen_field/sound_awareness) are walked (<=5) or skipped (6-10). Never persisted onto a SavedArcExercise -- fresh every session. */
  presenceRating: number | null;
  /**
   * Presence/Encoding Upgrade task, Part A: the yes/no answer to
   * `cut_thought`'s own "האם יש מחשבה שנוכחת כרגע?" question. null
   * until answered (and the screen never advances off this step until
   * it is). `true` routes through the two new intermediate steps
   * (presence_dual_attention -> presence_attention_transfer) before
   * rejoining widen_field; `false` skips straight to widen_field,
   * unchanged from before this task. Never persisted onto a
   * SavedArcExercise -- fresh every session, same as presenceRating.
   */
  presenceThoughtPresent: boolean | null;
  /** The trainee's own words, written on `cut_thought` only when presenceThoughtPresent is true -- null if skipped ("עבור") or never reached (presenceThoughtPresent is false/null). Never persisted onto a SavedArcExercise. */
  presenceThoughtText: string | null;
  /** Set at `unpleasant_feeling_check`. Never persisted onto a SavedArcExercise -- fresh every session. */
  unpleasantFeelingChoice: UnpleasantFeelingChoice | null;
  /** Set at `unpleasant_feeling_name`, always optional -- a catalog label, a trainee-added custom label, or null (either "לא יודע" or skipped). Never persisted onto a SavedArcExercise. */
  unpleasantFeelingName: string | null;
  /** Set at `acceptance_choice`. Never persisted onto a SavedArcExercise -- fresh every session. */
  acceptanceChoice: AcceptanceChoice | null;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  firstActionText: string;
  /** No longer settable by any step in this flow (see this file's own header doc) -- kept only so arc/actNowSaving.ts's legacy snapshot path and arc/savedArcExercise.ts's backward-compat reads keep compiling/working. Always null for a session created by this flow going forward. */
  desiredSuccessText: string | null;
  heardSoundText: string | null;
  contractionRegions: BodyScanContractionSelection[];
  /** Regulation-only, derived from `selectedBodyLanguageOptionIds` -- read by `acceptance`/`regulation`'s own circle steps. Never read at `encoding`/ARC Manifest (see `positiveOpeningRegions` below) since the ARC Method Upgrade task's split. */
  openingRegions: BodyScanOpeningSelection[];
  /** ARC Method Upgrade task, Part A: derived from `selectedPositiveBodyLanguageOptionIds` -- read at `encoding`'s own circle step (and ARC Manifest's pages right after it), never at `acceptance`/`regulation`. */
  positiveOpeningRegions: BodyScanOpeningSelection[];
  /** Explicit "which chip(s) are checked" state -- a plain array since `choose_body_language` is multi-select. Regulation-only, per the ARC Method Upgrade task's split -- never read/written by `choose_positive_body_language`. */
  selectedBodyLanguageOptionIds: BodyLanguageOptionId[];
  /**
   * ARC Method Upgrade task, Part A: the independent "positive" body
   * language, chosen at `choose_positive_body_language` only -- fully
   * separate from `selectedBodyLanguageOptionIds` above, even when the
   * trainee chooses to reuse the exact same option(s) (the "same body
   * language at both steps" case the plan explicitly requires to stay
   * independent). Written only by `toggleBodyLanguageOption(session, "positive", id)`.
   */
  selectedPositiveBodyLanguageOptionIds: BodyLanguageOptionId[];
  /**
   * Presence/Encoding Upgrade task, Part B: the personal mantra chosen
   * once, at the very start of `encoding`'s own "mantra_selection"
   * phase (arc/arcMantra.ts) -- null until then, set exactly once per
   * session and never touched again (no step downstream of
   * mantra_selection ever re-resolves or changes it). `personalMantraId`
   * is the stable id used for liking (arc/arcEnjoyPreferences.ts's own
   * "mantra" category) and for the feedback screen's own display;
   * `personalMantraText` is carried alongside purely so every later
   * display (encoding itself, the feedback screen) never needs a
   * second lookup against the full, possibly-since-changed mantra
   * list. Never persisted onto a SavedArcExercise -- fresh every
   * session, same as every other adaptive field above.
   */
  personalMantraId: string | null;
  personalMantraText: string | null;
  /**
   * Contextual Learning + ARC Urge task, Part C step 4: which of the 3
   * states the trainee is in when the ARC Urge capability track
   * starts -- computed entirely by the CALLER (the ARC Addiction
   * hand-off screen, Part E), never re-derived inside this engine.
   * `null` for every other mode. Decides step 6's encoding imagery
   * (resolveEncodingCapabilityImageryMantra) and step 7's "start the
   * need-answering-action timer only between tasks" gate -- set once
   * at session creation, never touched again.
   */
  taskPhase: "mid_task" | "before_task" | "between_tasks" | null;
  /** Step `urge_body_mark` (capability track only): where on the body silhouette the trainee feels the urge to act. A THIRD, independent array type from contractionRegions/openingRegions above -- different semantics (the urge's own location, not an unpleasant-feeling sensation or a chosen body-language opening), same shared BodySilhouetteMap.tsx rendering. */
  urgeBodyMarks: UrgeBodyMarkSelection[];
  /**
   * ARC Acceptance Redesign task: step `dual_attention_sensations`
   * (self-acceptance track only) -- two FULLY independent silhouette
   * markings (same UrgeBodyMarkSelection shape/semantics as
   * urgeBodyMarks above, its own 4th independent array type), one for
   * where pleasant sensations are noticed, one for less-pleasant ones.
   * Both stay readable at `accepting_unpleasant_sensations` (both
   * highlighted together) and `regulation` (pleasant regions only,
   * driving the attention-transfer instruction for this mode).
   */
  pleasantSensationRegions: UrgeBodyMarkSelection[];
  unpleasantSensationRegions: UrgeBodyMarkSelection[];
  /** Step `need_selection` (capability track only): a catalog key (arc/needCatalog.ts) or null when only custom text was typed. */
  identifiedNeedKey: string | null;
  /** The trainee's own typed need, or null if a catalog entry was chosen/neither was given. Same mutual-exclusivity convention as selectedFeeling/customFeelingText. */
  customNeedText: string | null;
  /** Step `need_answering_action_choice` (every ARC Urge track, right after need_selection): the chosen/newly-created action's own id, or null if skipped (needAnsweringActionSkipped below). Selection only -- never started/timed here; the duration (minutes + seconds) is set at the end of the ARC Urge, right before the action's own timer runs. */
  needAnsweringActionId: string | null;
  /** Carried alongside needAnsweringActionId purely so later displays (step 6's encoding imagery, the feedback screen) never need a second lookup against the full, possibly-since-changed action list. */
  needAnsweringActionText: string | null;
  /** True iff the trainee explicitly chose to skip picking a need-answering action (the ONE documented exception, between_tasks only) -- step 6's encoding then skips action imagery specifically, never the rest of encoding; step 7 never starts an action timer. */
  needAnsweringActionSkipped: boolean;
  /**
   * MethodUnify task, Phase 3: whether a competing urge was flagged for
   * THIS session -- set directly from the `competing_urge_check` yes/no
   * answer (the "עוצמת הדחף" intensity-rating step this used to also
   * depend on was removed; "yes" always sets this now). Re-gates the
   * urge-coping steps (urge_body_mark/need_selection/
   * need_answering_action_choice) by this flag instead of by mode, so a
   * competing urge inside ARC Act is handled inline, in the SAME
   * session, rather than by mutating `mode` mid-flight.
   */
  hasCompetingUrge: boolean;
  /**
   * ARC Act Restructure task: the trainee's own 0-10 self-rating at
   * `ability_rating` (the INITIAL rating, asked right after the
   * emotional-coping chain finishes), and the task identity's
   * configured required level -- pre-filled once, at session creation,
   * from arc/taskArcBehaviourSettings.ts's TaskArcBehaviourSettings
   * when already configured, or defined inline by the trainee (and
   * persisted back onto that same settings record) at the screen's own
   * momentum-definition phase when it isn't. `requiredAbilityLevel` is
   * therefore always non-null by the time `ability_rating` itself is
   * ever shown. The gap itself is deliberately NOT stored -- see
   * resolveAbilityGap below.
   */
  currentAbilityRating: number | null;
  requiredAbilityLevel: number | null;
  /**
   * ARC Act Restructure task: the trainee's own 0-10 self-rating at
   * `ability_rating_final` -- the FINAL rating, asked after
   * ability-reinforcement (merged into `ability_encoding`) or the
   * standalone `action_imagery` step, whichever ran. Kept fully
   * independent of `currentAbilityRating` above (never overwrites or
   * reads it) so the change between the two can be measured. Read
   * again, against the SAME `requiredAbilityLevel`, at `task_completion`'s
   * own tap handler to decide whether to offer the shorten-or-keep-the-
   * task choice.
   */
  finalAbilityRating: number | null;
  /**
   * MethodUnify task, Phase 1/2: the ability-encoding body language --
   * SINGLE-select (unlike the two multi-select slots above), reusing
   * the same BodyLanguageOptionId catalog. "custom" means
   * customAbilityBodyLanguageText is the real value instead (same
   * mutual-exclusivity convention as selectedFeeling/customFeelingText).
   * Pre-filled once from the task identity's own configured profile at
   * session creation, changeable mid-exercise but never forced to
   * re-pick.
   */
  selectedAbilityBodyLanguageOptionId: BodyLanguageOptionId | "custom" | null;
  customAbilityBodyLanguageText: string | null;
  /** Derived from selectedAbilityBodyLanguageOptionId exactly like openingRegions/positiveOpeningRegions above -- empty when the selection is "custom"/null (no catalog entry to resolve regions from). Read only by `ability_encoding`'s own circle step. */
  abilityOpeningRegions: BodyScanOpeningSelection[];
  /** MethodUnify task, Phase 2: the ability mantra, same shape/independence as personalMantraId/personalMantraText -- pre-filled from the task identity's profile, changeable mid-exercise. */
  abilityMantraId: string | null;
  abilityMantraText: string | null;
  startedAt: string;
  completedAt: string | null;
}

function randomSuffix(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateActNowSessionId(): string {
  return randomSuffix("act-now-session");
}

/**
 * EntryUpgrade task: `skipCompetingUrgeGate` (default `false`, every
 * existing caller unaffected) is set `true` ONLY when a fresh mode-
 * "task" session is started right after the trainee just finished a
 * FULL ARC Urge (addiction) episode -- chosen "המשך ARC Act" on that
 * episode's own closing screen with no paused ARC Act session to
 * resume (a direct ARC-Urge entry, never routed through ARC Act
 * first). The addiction episode's own capability phase already walked
 * the equivalent competing-urge coping work, so this skips straight
 * past `competing_urge_check`'s own yes/no question AND the
 * stop/awareness/outside_view mini-sequence it would otherwise gate,
 * landing on `presence_rating` directly -- mirrors
 * arc/arcUrgeCapability.ts's own `createArcUrgeCapabilitySession`
 * skip parameter, same "already acknowledged, never re-asked" shape.
 */
export function createActNowSession(
  taskId: string | null,
  now: string,
  mode: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance" = "task",
  skipCompetingUrgeGate: boolean = false
): ActNowSessionState {
  return {
    id: generateActNowSessionId(),
    taskId,
    mode,
    currentStep: skipCompetingUrgeGate ? "presence_rating" : ACT_NOW_STEP_ORDER[0],
    presenceRating: null,
    presenceThoughtPresent: null,
    presenceThoughtText: null,
    unpleasantFeelingChoice: null,
    unpleasantFeelingName: null,
    acceptanceChoice: null,
    selectedFeeling: null,
    customFeelingText: null,
    resolvedFeelingMantra: "",
    firstActionText: "",
    desiredSuccessText: null,
    heardSoundText: null,
    contractionRegions: [],
    openingRegions: [],
    positiveOpeningRegions: [],
    selectedBodyLanguageOptionIds: [],
    selectedPositiveBodyLanguageOptionIds: [],
    personalMantraId: null,
    personalMantraText: null,
    taskPhase: null,
    urgeBodyMarks: [],
    pleasantSensationRegions: [],
    unpleasantSensationRegions: [],
    identifiedNeedKey: null,
    customNeedText: null,
    needAnsweringActionId: null,
    needAnsweringActionText: null,
    needAnsweringActionSkipped: false,
    hasCompetingUrge: skipCompetingUrgeGate,
    currentAbilityRating: null,
    finalAbilityRating: null,
    requiredAbilityLevel: null,
    selectedAbilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityOpeningRegions: [],
    abilityMantraId: null,
    abilityMantraText: null,
    startedAt: now,
    completedAt: null,
  };
}

/**
 * The one place that decides "what's next" -- a true branching state
 * machine, not a linear walk. Reproduces every one of the project's 5
 * original worked examples exactly (verified by hand-tracing each
 * during planning), plus the Contextual Learning + ARC Urge task's own
 * Part B mandatory-imagery fix below:
 *
 *   competing_urge_check -> (answerCompetingUrgeCheck sets currentStep
 *     AND hasCompetingUrge directly; this function's own case for it
 *     below is a defensive fallback only, never actually reached via
 *     advanceActNowSession. "Remove the urge-intensity question" fix:
 *     "yes" always sets hasCompetingUrge and lands on
 *     competing_urge_stop -- no 0-10 rating step in between any more.)
 *   competing_urge_stop -> competing_urge_awareness -> competing_urge_outside_view -> presence_rating
 *   ARC Acceptance Redesign task: mode "arc_urge_acceptance" starts
 *     straight at presence_rating (createArcUrgeAcceptanceSession), with
 *     a FIXED mantra + FIXED body-language already pre-filled (no
 *     mantra_selection/choose_body_language question ever asked for this
 *     mode). Its own path: presence_rating/cut_thought/.../sound_awareness
 *     (unchanged) -> dwell_in_sensation (skipping unpleasant_feeling_check/
 *     name entirely, same as the urge tracks skip to urge_body_mark) ->
 *     acceptance -> dual_attention_sensations -> accepting_unpleasant_sensations
 *     -> regulation -> encoding (mantra already set, so encodingPhase
 *     starts at "spreading", skipping mantra_selection) -> null.
 *   presence_rating -> (<=5) cut_thought; (6-10 or unanswered) unpleasant_feeling_check
 *   cut_thought -> (presenceThoughtPresent === true) presence_dual_attention;
 *     (false or unanswered) widen_field
 *   presence_dual_attention -> presence_attention_transfer -> widen_field
 *   widen_field -> sound_awareness -> unpleasant_feeling_check
 *   unpleasant_feeling_check -> ("has_feeling") unpleasant_feeling_name;
 *     ("strengthen_positive") goal_feeling; ("ready_for_action")
 *     regulation for mode === "task" (Part B: action imagery is now
 *     mandatory, independent of reinforcing a positive feeling); null
 *     for mode === "feel" (unchanged -- ARC Feel has no action to
 *     imagine, so the screen still calls finishFlow directly instead
 *     of advancing here, exactly like encoding's own 2-phase advance
 *     bypasses the generic onAdvance)
 *   unpleasant_feeling_name -> dwell_in_sensation -> choose_body_language
 *     (unpleasant_feeling_name's own screen also offers an OPTIONAL
 *     positive-feeling picker now, same catalog/fields goal_feeling
 *     uses -- see the "in-line positive feeling" fix below)
 *   choose_body_language -> ("has_feeling" path) acceptance; (else --
 *     capability's own "strengthen_positive" path never reaches this
 *     step any more, see goal_feeling below) regulation
 *   acceptance -> regulation (ARC Method Upgrade task, Part A: MOVED --
 *     was acceptance_choice; regulation now always happens right after
 *     body language is chosen, before the reinforce-or-not decision)
 *   regulation -> in-line positive feeling fix: the "has_feeling" path
 *     (reached from "acceptance" above) never asks acceptance_choice
 *     any more -- a positive feeling was already chosen, OR
 *     deliberately left unchosen, back on unpleasant_feeling_name's own
 *     combined screen, so that's reused directly: session.selectedFeeling
 *     or customFeelingText set -> choose_positive_body_language (every
 *     mode); neither set -> mode-gated encoding/null, same mode-gating
 *     the OLD acceptance_choice case used to apply to its own
 *     "ready_for_action" branch -- mode "task" still has mandatory
 *     action imagery to encode regardless of reinforcement, but mode
 *     "feel"/"arc_urge_acceptance" have nothing left to encode without a
 *     positive feeling, so the flow still ends here exactly as before
 *     this fix. Every path that reaches "regulation" any other way (from
 *     choose_body_language directly when NOT has_feeling, from
 *     choose_positive_body_language, or from acceptance_choice's own
 *     "ready_for_action"+capability branch) already resolved the
 *     reinforce-or-not decision before ever reaching here -> encoding,
 *     unchanged.
 *   acceptance_choice -> reached only by the capability track's own
 *     direct route (via need_selection/need_answering_action_choice,
 *     unpleasantFeelingChoice stays null throughout) and the early
 *     "strengthen_positive"/"ready_for_action" answers at
 *     unpleasant_feeling_check (via goal_feeling) -- the "has_feeling"
 *     path above no longer reaches this step at all.
 *     ("strengthen_positive") goal_feeling; ("ready_for_action")
 *     mode-gated regulation/null (regulation never happened yet on
 *     this route)
 *   goal_feeling -> choose_positive_body_language (ARC Method Upgrade
 *     task, Part A: ALWAYS now, independent of whether a regulation
 *     body language was ever chosen -- the two selections are fully
 *     independent, so this never re-skips to regulation the way it
 *     used to)
 *   choose_positive_body_language -> session.unpleasantFeelingChoice === "has_feeling"
 *     ? encoding (regulation already happened, before acceptance_choice)
 *     : regulation (every other path -- direct strengthen_positive, or
 *       capability's own reinforce path -- never visited regulation yet)
 *   regulation -> encoding (see above, folded into the one case)
 *   encoding -> mode "task": ability_rating (ARC Act Restructure task --
 *     unconditional now, every ARC Act session reaches the initial
 *     ability rating here; the screen's own momentum-definition phase,
 *     plus the ARC Manifest choice before it, both sit BETWEEN encoding
 *     finishing and this step actually being shown, entirely outside
 *     this engine); every other mode -> null unchanged (the existing
 *     ARC-Manifest-eligibility tail takes over, also unchanged for them)
 *   ability_rating -> (gap > 0) ability_encoding; (gap === 0) action_imagery
 *   ability_encoding -> ability_rating_final (its own spreading ->
 *     IMAGERY sub-phase now carries the merged action imagery -- see
 *     live/components/ActNowCircleStepRenderer.tsx)
 *   action_imagery -> ability_rating_final
 *   ability_rating_final -> task_completion (terminal, tap-only --
 *     the screen's own tap handler decides whether to show the
 *     shorten-or-keep-the-task choice before finally calling finishFlow)
 */
export function resolveNextStepForSession(session: ActNowSessionState): ActNowStepId | null {
  switch (session.currentStep) {
    case "ability_rating":
      // ARC Act Restructure task: reached at the END of the emotional-
      // coping chain now (via "encoding"'s own case below), never at
      // session start -- decides whether "ability_encoding" (gap > 0)
      // or the standalone "action_imagery" (gap === 0) comes next.
      return resolveAbilityGap(session.requiredAbilityLevel, session.currentAbilityRating) > 0 ? "ability_encoding" : "action_imagery";
    case "action_imagery":
      return "ability_rating_final";
    case "ability_rating_final":
      return "task_completion";
    case "task_completion":
      return null;
    case "competing_urge_check":
      return "presence_rating";
    case "competing_urge_stop":
      return "competing_urge_awareness";
    case "competing_urge_awareness":
      return "competing_urge_outside_view";
    case "competing_urge_outside_view":
      return "presence_rating";
    case "presence_rating":
      if (session.presenceRating !== null && session.presenceRating <= 5) return "cut_thought";
      // ARC Urge always-cope fix: with an urge (the ARC Urge capability
      // track, or a competing urge >=6 inside ARC Act), high presence
      // skips only the presence-expansion sub-sequence -- never the
      // urge's own body location / need / replacement action, and never
      // the unpleasant-feeling question that has no meaning for an urge.
      // ARC Acceptance Redesign task: the self-acceptance track has no
      // unpleasant-feeling-naming concept any more either (never did a
      // negative feeling need defining in advance for this mode) -- it
      // skips straight to dwelling, same as the urge tracks skip to
      // urge_body_mark.
      if (session.mode === "arc_urge_capability" || session.hasCompetingUrge) return "urge_body_mark";
      return session.mode === "arc_urge_acceptance" ? "dwell_in_sensation" : "unpleasant_feeling_check";
    case "cut_thought":
      // Presence/Encoding Upgrade task, Part A: "yes" walks the two new
      // intermediate steps; "no" (or, defensively, still-unanswered --
      // see this file's own "never get stuck" discipline elsewhere in
      // this switch) skips straight to widen_field, unchanged.
      return session.presenceThoughtPresent === true ? "presence_dual_attention" : "widen_field";
    case "presence_dual_attention":
      return "presence_attention_transfer";
    case "presence_attention_transfer":
      return "widen_field";
    case "widen_field":
      return "sound_awareness";
    case "sound_awareness":
      // Contextual Learning + ARC Urge task, Part C steps 2/3: the ARC
      // Urge capability track has no unpleasant-feeling concept at all
      // -- it diverts here to urge_body_mark instead, never visiting
      // unpleasant_feeling_check/name/dwell_in_sensation. MethodUnify
      // Stage 11: a competing urge detected MID-TASK (hasCompetingUrge)
      // diverts the exact same way, WITHOUT mutating mode away from
      // "task" -- the urge-coping components run inline, in the same
      // session, never a separate standalone exercise. ARC Acceptance
      // Redesign task: see presence_rating's own identical branch above.
      if (session.mode === "arc_urge_capability" || session.hasCompetingUrge) return "urge_body_mark";
      return session.mode === "arc_urge_acceptance" ? "dwell_in_sensation" : "unpleasant_feeling_check";
    case "urge_body_mark":
      return "need_selection";
    case "need_selection":
      // ARC Urge replacement-action task: the action that answers the
      // need is defined as part of defining the need itself, in EVERY
      // task phase (before/mid/between tasks, and an embedded competing
      // urge) -- never only between tasks. The action is only DEFINED
      // here; its timer is set and run at the very end of the ARC Urge
      // (live/ActNowFlowScreen.tsx's need_answering_action_duration
      // phase).
      return "need_answering_action_choice";
    case "need_answering_action_choice":
      // Unified feeling question task: every ARC track asks the same
      // yes/no "האם אתה חווה רגש לא נעים כרגע?" -- ARC Urge included,
      // right after the need and its replacement action (replacing the
      // old "מה עכשיו? מוכן לפעולה / לחזק רגש חיובי" question).
      return "unpleasant_feeling_check";
    case "unpleasant_feeling_check":
      if (session.unpleasantFeelingChoice === "has_feeling") return "unpleasant_feeling_name";
      if (session.unpleasantFeelingChoice === "strengthen_positive") return "goal_feeling";
      // Contextual Learning + ARC Urge task, Part B: Need ARC's own
      // "ready for action" early exit no longer ends the flow outright
      // -- it now continues to regulation/encoding, so action imagery
      // ALWAYS happens, independent of whether a positive feeling was
      // ever reinforced. The ARC Urge capability track shares this
      // same mandatory-imagery requirement (Part C step 6), though it
      // never actually reaches this exact case (diverted away at
      // sound_awareness above) -- included here only for defensive
      // consistency. ARC Feel/ARC Urge self-acceptance (mode === "feel"
      // / "arc_urge_acceptance") keep today's behavior unchanged --
      // neither has an action to imagine, so this remains their real
      // end-of-flow exit.
      return session.mode === "task" || session.mode === "arc_urge_capability" ? resolveRegulationOrEncoding(session) : null;
    case "unpleasant_feeling_name":
      return "dwell_in_sensation";
    case "dwell_in_sensation":
      // ARC Acceptance Redesign task: this mode never chooses a
      // regulation body language at all (acceptance's own fixed one is
      // pre-filled at session creation) -- straight to "acceptance".
      return session.mode === "arc_urge_acceptance" ? "acceptance" : "choose_body_language";
    case "choose_body_language":
      return session.unpleasantFeelingChoice === "has_feeling" ? "acceptance" : "regulation";
    case "acceptance":
      // ARC Method Upgrade task, Part A: MOVED -- was "acceptance_choice".
      // Regulation now always happens right after body language is
      // chosen, before the reinforce-or-not decision is ever asked.
      // ARC Acceptance Redesign task: the self-acceptance track's own
      // dual-attention/accepting-unpleasant pair sits here instead,
      // before regulation -- every other mode goes straight to
      // regulation, unchanged.
      return session.mode === "arc_urge_acceptance" ? "dual_attention_sensations" : "regulation";
    case "dual_attention_sensations":
      return "accepting_unpleasant_sensations";
    case "accepting_unpleasant_sensations":
      return "regulation";
    case "acceptance_choice":
      // In-line positive feeling fix: the "has_feeling" path no longer
      // ever reaches this step (see "regulation" below) -- the only
      // route left here is the ARC Urge capability track's own direct
      // route via need_selection/need_answering_action_choice, where
      // unpleasantFeelingChoice stays null throughout and regulation
      // hasn't happened yet.
      if (session.acceptanceChoice === "strengthen_positive") return "goal_feeling";
      // Contextual Learning + ARC Urge task, Part B/C: the ARC Urge
      // capability track's own "ready for action"/unanswered choice
      // here continues to regulation instead of ending the flow.
      return session.mode === "task" || session.mode === "arc_urge_capability" ? resolveRegulationOrEncoding(session) : null;
    case "goal_feeling":
      // ARC Method Upgrade task, Part A: ALWAYS choose_positive_body_language
      // now -- the regulation and positive body-language selections are
      // fully independent, so this never re-skips to regulation based on
      // selectedBodyLanguageOptionIds any more (that field means something
      // different now: purely "was a regulation body language chosen",
      // never "was ANY body language chosen").
      return "choose_positive_body_language";
    case "choose_positive_body_language":
      // "has_feeling" path: regulation already happened (acceptance ->
      // regulation -> acceptance_choice -> goal_feeling -> here), so go
      // straight to encoding. Every other path (direct strengthen_positive,
      // or capability's own reinforce path) never visited regulation yet.
      return session.unpleasantFeelingChoice === "has_feeling" ? "encoding" : "regulation";
    case "regulation":
      // In-line positive feeling fix: the "has_feeling" path (reached
      // from "acceptance" above) used to ask acceptance_choice here --
      // now it never does. A positive feeling was already chosen, or
      // deliberately left unchosen, back on unpleasant_feeling_name's
      // own combined screen (which now offers an optional positive-
      // feeling picker alongside the negative one), so that choice is
      // simply reused: straight to choose_positive_body_language when
      // one was picked, straight to encoding when it wasn't -- never
      // asking the question twice. Every other path that reaches
      // "regulation" (from choose_body_language directly when NOT
      // has_feeling, from choose_positive_body_language, or from
      // acceptance_choice's own capability-track branch) already
      // resolved that decision before ever reaching here.
      if (session.unpleasantFeelingChoice === "has_feeling") {
        // Unified feeling question task: the body language chosen right
      // after dwelling already IS the positive feeling's own body
      // language (toggleBodyLanguageOption mirrors it into the
      // positive slot on this path), so acceptance, regulation AND
      // encoding all follow it -- never a second body-language question.
      if (session.selectedFeeling !== null || session.customFeelingText !== null) return "encoding";
        // No positive feeling was chosen -- same mode-gating the OLD
        // acceptance_choice case used to apply to its own "ready_for_action"
        // branch, preserved exactly: mode "task" still has mandatory
        // action imagery to encode regardless of reinforcement, but
        // mode "feel"/"arc_urge_acceptance" have nothing left to encode
        // at all without a positive feeling (no mantra, no imagery) --
        // null ends the flow here, same as before this fix, and the
        // screen calls finishFlow directly instead of ever reaching
        // "encoding". mode === "arc_urge_capability" never reaches this
        // branch in practice (it never has unpleasantFeelingChoice ===
        // "has_feeling"), included only for defensive consistency with
        // every other mode check in this function.
        return session.mode === "task" || session.mode === "arc_urge_capability" ? "encoding" : null;
      }
      return "encoding";
    case "encoding":
      // ARC Act Restructure task: mode "task" ALWAYS continues into
      // "ability_rating" now, unconditionally -- the initial ability
      // rating (and everything after it: the gap check, merged or
      // standalone action imagery, the final rating, the tap-only
      // finish screen) is mandatory for every ARC Act session, never
      // gated on whether a profile happens to be pre-configured (the
      // screen's own momentum-definition phase fills that gap inline,
      // before this step is ever shown, so requiredAbilityLevel is
      // already guaranteed non-null by now). Every other mode is
      // unaffected -- unchanged terminal null (requiredAbilityLevel is
      // never set for them, so this was always trivially null anyway).
      return session.mode === "task" ? "ability_rating" : null;
    case "ability_encoding":
      return "ability_rating_final";
  }
}

/**
 * "Ready for action" skip-regulation fix: the regulation screen ("המשך
 * להעמיק בעדינות את הפתיחה") deepens the opening of a regulation body
 * language -- with none chosen (the trainee went straight to action
 * without working on a negative feeling: unpleasant_feeling_check's /
 * acceptance_choice's "ready_for_action", or ARC Urge's need route) it
 * has nothing to deepen, so the flow goes straight to encoding.
 */
export function resolveRegulationOrEncoding(session: ActNowSessionState): "regulation" | "encoding" {
  return session.selectedBodyLanguageOptionIds.length > 0 ? "regulation" : "encoding";
}

/**
 * "Ready for action" skip-feeling-encoding fix: true when encoding has
 * no positive feeling to reinforce (none chosen this session) in a mode
 * whose encoding still has a mandatory action imagery (ARC Act / ARC
 * Urge capability). The screen then shows ONLY that action imagery --
 * never the mantra question or the (empty) feeling-spreading screen,
 * which have no meaning once the trainee chose to go straight to action.
 */
export function shouldSkipFeelingEncoding(session: Pick<ActNowSessionState, "mode" | "selectedFeeling" | "customFeelingText">): boolean {
  const hasReinforcedFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());
  return !hasReinforcedFeeling && (session.mode === "task" || session.mode === "arc_urge_capability");
}

/**
 * MethodUnify task, Phase 1/2: the ability gap is deliberately NEVER
 * stored on the session -- it's always re-derived from the two raw
 * numbers, exactly like resolveBodyLanguageArousalMode re-derives its
 * own flag from selected option ids rather than caching it. 0 (no gap,
 * no forced ability-encoding) whenever either number is unknown or the
 * trainee's current rating already meets/exceeds the required one.
 */
export function resolveAbilityGap(requiredAbilityLevel: number | null, currentAbilityRating: number | null): number {
  if (requiredAbilityLevel === null || currentAbilityRating === null) return 0;
  return currentAbilityRating < requiredAbilityLevel ? requiredAbilityLevel - currentAbilityRating : 0;
}

/** Advances the session to resolveNextStepForSession's result, or leaves it unchanged if there's nothing more to advance to (either genuinely at the last step, or a "ready for action" early exit -- the caller's own screen decides which, via session.currentStep/its own choice fields, and calls finishFlow accordingly). */
export function advanceActNowSession(session: ActNowSessionState): ActNowSessionState {
  const next = resolveNextStepForSession(session);
  if (!next) return session;
  return { ...session, currentStep: next };
}

/**
 * The opening yes/no gate. "Remove the urge-intensity question" fix:
 * `true` used to land on a "competing_urge_intensity" 0-10 rating step
 * (ARC Urge Choice Algorithm task, Part A), with only 6-10 actually
 * diverting the session into the inline urge-coping components
 * (urge_body_mark/need_selection/need_answering_action_choice) -- that
 * rating step is gone; "yes" now sets hasCompetingUrge directly and
 * always diverts, same mode-mutation-free mechanism (MethodUnify Stage
 * 11) just no longer gated by a number the trainee had to supply
 * first. `false` jumps straight to "presence_rating" -- the flow's own
 * real first adaptive question, unchanged.
 */
export function answerCompetingUrgeCheck(session: ActNowSessionState, hasCompetingUrge: boolean): ActNowSessionState {
  return { ...session, hasCompetingUrge, currentStep: hasCompetingUrge ? "competing_urge_stop" : "presence_rating" };
}

/** Sets the 0-10 presence rating (nullable -- re-tapping the selected value clears it, same convention as live/components/ArcAddictionRatingRow.tsx's own `allowClear`). Never advances by itself -- the screen's own separate "continue" button calls advanceActNowSession once a rating is set. */
export function setPresenceRating(session: ActNowSessionState, presenceRating: number | null): ActNowSessionState {
  return { ...session, presenceRating };
}

/**
 * Presence/Encoding Upgrade task, Part A: the yes/no answer to
 * `cut_thought`'s own "האם יש מחשבה שנוכחת כרגע?" question. Only ever
 * sets the field -- it deliberately does NOT advance the session by
 * itself, since "no" still has its own "אתה שם לב לנקודה" message to
 * show (the screen's own local phase state owns that transition) and
 * "yes" still needs the thought-writing sub-phase first. Answering
 * "no" after having answered "yes" (the trainee changed their mind) is
 * always allowed and simply clears presenceThoughtText back to null --
 * a stale typed thought from a since-reversed "yes" must never survive
 * into the branching decision above.
 */
export function answerPresenceThoughtCheck(session: ActNowSessionState, thoughtPresent: boolean): ActNowSessionState {
  return { ...session, presenceThoughtPresent: thoughtPresent, presenceThoughtText: thoughtPresent ? session.presenceThoughtText : null };
}

/** The trainee's own written thought at `cut_thought`'s "yes" sub-phase, or null if skipped ("עבור") -- same trim-to-null convention as setHeardSoundText/setUnpleasantFeelingName below. Never advances by itself. */
export function setPresenceThoughtText(session: ActNowSessionState, presenceThoughtText: string | null): ActNowSessionState {
  return { ...session, presenceThoughtText: presenceThoughtText?.trim() || null };
}

/**
 * The 3-way answer at `unpleasant_feeling_check`. Sets the choice and,
 * for the two continuing answers, advances immediately (a single tap
 * is the whole decision, same convention as answerCompetingUrgeCheck).
 * "ready_for_action" only sets the field (plus the bug-fix clearing
 * below) -- the screen itself decides what happens next: for mode
 * "feel"/"arc_urge_acceptance" it calls finishFlow({ skipManifest: true })
 * directly (those modes have no action to imagine, so there is nowhere
 * further in the step graph to land); every other mode calls
 * advanceActNowSession itself, landing on resolveRegulationOrEncoding's
 * own mandatory action-imagery tail.
 *
 * Bug fix: "ready_for_action" never visits `choose_body_language` at
 * all this run (resolveNextStepForSession routes straight past it),
 * so selectedBodyLanguageOptionIds/openingRegions can only hold a
 * STALE value here -- either still empty, or pre-filled at session
 * creation from a preferred saved exercise's own past regulation
 * choice (applySavedArcExerciseToSession), never something the trainee
 * actually confirmed this run. Left as-is, resolveRegulationOrEncoding
 * would read that stale non-empty value as "a body language was
 * chosen" and route into a whole extra "regulation" screen reinforcing
 * it -- exactly the reinforcement the trainee just said they don't
 * need right now. Clearing both here is always safe: this is the one
 * point in the graph where they can ONLY ever be stale, never a
 * genuine in-session choice.
 */
export function answerUnpleasantFeelingCheck(session: ActNowSessionState, choice: UnpleasantFeelingChoice): ActNowSessionState {
  const withChoice: ActNowSessionState =
    choice === "ready_for_action"
      ? { ...session, unpleasantFeelingChoice: choice, selectedBodyLanguageOptionIds: [], openingRegions: [] }
      : { ...session, unpleasantFeelingChoice: choice };
  return choice === "ready_for_action" ? withChoice : advanceActNowSession(withChoice);
}

/** Optional naming at `unpleasant_feeling_name` -- a catalog label, a trainee-added custom label, or null ("לא יודע"/skipped). Trims, empty -> null. Never advances by itself -- the screen's own "continue" button (always enabled, since naming is optional) calls advanceActNowSession. */
export function setUnpleasantFeelingName(session: ActNowSessionState, unpleasantFeelingName: string | null): ActNowSessionState {
  return { ...session, unpleasantFeelingName: unpleasantFeelingName?.trim() || null };
}

/**
 * The 2-way answer at `acceptance_choice`. Same "set + advance, except
 * for the early exit" convention as answerUnpleasantFeelingCheck above
 * -- "ready_for_action" only sets the field, and the screen calls
 * finishFlow({ skipManifest: true }) directly.
 */
export function answerAcceptanceChoice(session: ActNowSessionState, choice: AcceptanceChoice): ActNowSessionState {
  const withChoice: ActNowSessionState = { ...session, acceptanceChoice: choice };
  return choice === "ready_for_action" ? withChoice : advanceActNowSession(withChoice);
}

/**
 * Step "בחר רגש שתרצה לחזק": resolves and freezes the mantra at
 * selection time, exactly once -- never re-resolved later even if the
 * catalog changes mid-session. Contextual Learning + ARC Urge task,
 * Part C step 5 / Part D step 4: mode-aware, since each track offers
 * (and ranks) its own distinct feeling catalog -- the ARC Urge
 * capability track's own arc/capabilityFeelingCatalog.ts for
 * mode === "arc_urge_capability", the ARC Urge self-acceptance
 * track's own arc/selfAcceptanceFeelingCatalog.ts for
 * mode === "arc_urge_acceptance"; every other mode keeps
 * resolveSupportiveFeelingMantra unchanged.
 */
export function setFeelingSelection(session: ActNowSessionState, selectedFeeling: string | null, customFeelingText: string | null): ActNowSessionState {
  const catalogKey: FeelingCatalogKey =
    session.mode === "arc_urge_capability" ? "capability" : session.mode === "arc_urge_acceptance" ? "selfAcceptance" : "supportive";
  const resolvedFeelingMantra = resolveFeelingMantra(catalogKey, selectedFeeling, customFeelingText);
  return {
    ...session,
    selectedFeeling,
    customFeelingText,
    resolvedFeelingMantra,
  };
}

/**
 * Step `need_selection` (capability track only): a catalog key clears
 * customNeedText, typed/picked-from-history custom text clears
 * identifiedNeedKey -- same mutual-exclusivity convention as
 * setFeelingSelection's selectedFeeling/customFeelingText. Never
 * advances by itself -- naming is optional (arc/needCatalog.ts's own
 * NEED_GENERAL_KEY fallback exists for exactly the no-selection case),
 * the screen's own always-enabled "continue" button calls
 * advanceActNowSession.
 */
export function setIdentifiedNeed(session: ActNowSessionState, identifiedNeedKey: string | null, customNeedText: string | null): ActNowSessionState {
  return { ...session, identifiedNeedKey, customNeedText: customNeedText?.trim() || null };
}

/**
 * Step `need_answering_action_choice` (every ARC Urge track, right after
 * need_selection): confirms an existing-or-newly-created
 * arc/needAnsweringAction.ts record for later imagery/execution.
 * SELECTION ONLY -- never starts anything, never sets a duration (the
 * timer's minutes/seconds are set at the end of the ARC Urge), never
 * bumps usageCount (that happens only once the action is actually
 * performed). Clears any prior skip.
 */
export function setNeedAnsweringActionChoice(session: ActNowSessionState, actionId: string, actionText: string): ActNowSessionState {
  return { ...session, needAnsweringActionId: actionId, needAnsweringActionText: actionText, needAnsweringActionSkipped: false };
}

/**
 * The explicit "continue without choosing" skip -- the trainee is never
 * forced to pick a need-answering action. Clears any prior selection.
 */
export function skipNeedAnsweringActionChoice(session: ActNowSessionState): ActNowSessionState {
  return { ...session, needAnsweringActionId: null, needAnsweringActionText: null, needAnsweringActionSkipped: true };
}

/** Sets the action text shown throughout the flow (mantras, imagery) -- in the new flow this is set exactly once, automatically, from the linked task's own title (live/ActNowFlowScreen.tsx's mount effect), never typed in by the trainee. Kept as a plain setter (rather than folded into createActNowSession) so it stays a pure, synchronous function while the task lookup that feeds it stays in the screen layer. */
export function setFirstActionText(session: ActNowSessionState, firstActionText: string): ActNowSessionState {
  return { ...session, firstActionText };
}

export function setDesiredSuccessText(session: ActNowSessionState, desiredSuccessText: string | null): ActNowSessionState {
  return { ...session, desiredSuccessText: desiredSuccessText?.trim() || null };
}

export function setHeardSoundText(session: ActNowSessionState, heardSoundText: string | null): ActNowSessionState {
  return { ...session, heardSoundText: heardSoundText?.trim() || null };
}

/** Encoding's own "mantra_selection" phase confirm -- sets BOTH fields together exactly once per session (the caller already resolved/created the real arc/arcMantra.ts record via resolveOrCreateArcMantra before calling this). Never called again afterward; nothing downstream of mantra_selection re-resolves or changes either field. */
export function setPersonalMantra(session: ActNowSessionState, personalMantraId: string, personalMantraText: string): ActNowSessionState {
  return { ...session, personalMantraId, personalMantraText };
}

/** MethodUnify task, Phase 1/2: the 0-10 self-rating at `ability_rating` -- same nullable/re-tap-clears convention as setPresenceRating. Never advances by itself. */
export function setCurrentAbilityRating(session: ActNowSessionState, currentAbilityRating: number | null): ActNowSessionState {
  return { ...session, currentAbilityRating };
}

/** ARC Act Restructure task: the 0-10 self-rating at `ability_rating_final` -- same shape/convention as setCurrentAbilityRating, writing the fully independent `finalAbilityRating` field instead. */
export function setFinalAbilityRating(session: ActNowSessionState, finalAbilityRating: number | null): ActNowSessionState {
  return { ...session, finalAbilityRating };
}

/**
 * MethodUnify task, Phase 1/2: copies the task identity's configured
 * required ability level onto the session -- called once, at session
 * creation, by the screen layer (arc/taskArcBehaviourSettings.ts holds
 * the actual per-identity value). null means the identity has no
 * ability profile configured at all. ARC Act Restructure task: ALSO
 * reused by the screen's own momentum-definition phase, mid-session,
 * to write the trainee's own just-chosen value onto an until-then-null
 * session the moment it's persisted back onto that same settings
 * record -- same setter, same shape, no new engine code needed for
 * that second call site.
 */
export function setRequiredAbilityLevel(session: ActNowSessionState, requiredAbilityLevel: number | null): ActNowSessionState {
  return { ...session, requiredAbilityLevel };
}

/**
 * MethodUnify task, Phase 1/2: single-select setter (not a toggle, unlike
 * toggleBodyLanguageOption below) for the ability body-language slot.
 * `optionId === "custom"` means customText is the real value; any other
 * id re-derives abilityOpeningRegions via the same shared projection
 * every other body-language slot uses; `null` (nothing chosen yet, or
 * explicitly cleared) empties both.
 */
export function setAbilityBodyLanguage(session: ActNowSessionState, optionId: BodyLanguageOptionId | "custom" | null, customText: string | null): ActNowSessionState {
  const abilityOpeningRegions = optionId && optionId !== "custom" ? resolveOpeningRegionsForBodyLanguageOptions([optionId]) : [];
  return {
    ...session,
    selectedAbilityBodyLanguageOptionId: optionId,
    customAbilityBodyLanguageText: optionId === "custom" ? customText?.trim() || null : null,
    abilityOpeningRegions,
  };
}

/** MethodUnify task, Phase 2: sets both ability-mantra fields together, same shape as setPersonalMantra above. */
export function setAbilityMantra(session: ActNowSessionState, abilityMantraId: string | null, abilityMantraText: string | null): ActNowSessionState {
  return { ...session, abilityMantraId, abilityMantraText };
}

/**
 * MethodUnify Stage 6: the one call the screen layer makes, once, right
 * after creating a fresh ARC Act session -- copies a task identity's
 * configured ability profile (arc/taskArcBehaviourSettings.ts's own
 * record) onto the session via the 3 setters above, and only then
 * decides whether ability_rating is reachable at all: when the
 * identity never configured a required ability level
 * (requiredMomentumLevel === null), the session is returned completely
 * unchanged -- ability_rating is never invented, never shown. When one
 * IS configured, "ARC Act rates ability FIRST" (the user's own spec),
 * so currentStep jumps there immediately, ahead of every other step.
 */
/**
 * ARC Act Restructure task: pre-fills the task identity's configured
 * ability profile onto a freshly-created session -- called once, at
 * session creation, by the screen layer. No longer touches
 * `currentStep` at all (it used to force the session to start at
 * "ability_rating," skipping straight past the entire emotional-coping
 * chain) -- `ability_rating` is now reached naturally, at the END of
 * that chain, via `resolveNextStepForSession`'s own "encoding" case,
 * for every ARC Act session, whether or not a profile was configured
 * here (the screen's own momentum-definition phase fills the gap
 * inline, mid-session, when it wasn't).
 */
export function applyAbilityProfileToSession(
  session: ActNowSessionState,
  profile: {
    requiredMomentumLevel: number | null;
    abilityBodyLanguageOptionId: BodyLanguageOptionId | "custom" | null;
    customAbilityBodyLanguageText: string | null;
    abilityMantraId: AbilityMantraOptionId | "custom" | null;
    customAbilityMantraText: string | null;
  }
): ActNowSessionState {
  if (profile.requiredMomentumLevel === null) return session;
  let next = setRequiredAbilityLevel(session, profile.requiredMomentumLevel);
  next = setAbilityBodyLanguage(next, profile.abilityBodyLanguageOptionId, profile.customAbilityBodyLanguageText);
  next = setAbilityMantra(next, profile.abilityMantraId, resolveAbilityMantraText(profile.abilityMantraId, profile.customAbilityMantraText));
  return next;
}

/** Step "שהייה בתחושה"'s own contraction marking -- a thin wrapper over arc/bodyScanSelection.ts's existing toggle, never a second, parallel contraction-array implementation. */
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
 * supportive anchor (see toggleBodyLanguageOption below).
 */
export function setOpeningRegion(session: ActNowSessionState, region: BodyScanRegion, side: BodyScanSide, role: "none" | BodyScanOpeningRole): ActNowSessionState {
  return { ...session, openingRegions: setBodyScanOpeningRole(session.openingRegions, region, side, role) };
}

// --- Step `urge_body_mark` (ARC Urge capability track only): where on the body the trainee feels the urge to act ---

/**
 * Contextual Learning + ARC Urge task, Part C step 3: a THIRD,
 * independent body-marking array type -- deliberately not a reuse of
 * BodyScanContractionSelection (unpleasant-feeling sensation) or
 * BodyScanOpeningSelection (a chosen body-language's own opening
 * region), since this one's semantics are different again (the urge's
 * own felt location). Same "its own array, shared BodySilhouetteMap.tsx
 * rendering" precedent already established between Need ARC's own
 * contraction regions and ARC Addiction's AddictionBodyArea.
 */
export interface UrgeBodyMarkSelection {
  region: BodyScanRegion;
  side: BodyScanSide;
}

/** Plain toggle: present -> removed, absent -> added. Same idiom as arc/arcAddiction.ts's own toggleAddictionBodyArea. */
export function toggleUrgeBodyMark(marks: readonly UrgeBodyMarkSelection[], region: BodyScanRegion, side: BodyScanSide): UrgeBodyMarkSelection[] {
  const exists = marks.some((mark) => mark.region === region && mark.side === side);
  if (exists) return marks.filter((mark) => !(mark.region === region && mark.side === side));
  return [...marks, { region, side }];
}

/** Thin session-level wrapper over toggleUrgeBodyMark above, mirroring toggleContractionRegion's own exact shape. */
export function toggleUrgeBodyMarkRegion(session: ActNowSessionState, region: BodyScanRegion, side: BodyScanSide): ActNowSessionState {
  return { ...session, urgeBodyMarks: toggleUrgeBodyMark(session.urgeBodyMarks, region, side) };
}

/**
 * ARC Acceptance Redesign task: step `dual_attention_sensations`'s own
 * toggle, parameterized by which of the two independent sets ("kind")
 * the tap edits -- same generic-by-slot style as toggleBodyLanguageOption
 * above, reusing toggleUrgeBodyMark's own plain present/absent logic
 * (these two fields share its exact UrgeBodyMarkSelection shape).
 */
export function toggleSensationAttentionRegion(
  session: ActNowSessionState,
  kind: "pleasant" | "unpleasant",
  region: BodyScanRegion,
  side: BodyScanSide
): ActNowSessionState {
  const field = kind === "pleasant" ? "pleasantSensationRegions" : "unpleasantSensationRegions";
  return { ...session, [field]: toggleUrgeBodyMark(session[field], region, side) };
}

// --- Step "דמיון ובחירת שפת הגוף": the body-language options ---

export type BodyLanguageOptionId =
  | "open_hands"
  | "open_chest"
  | "raise_head"
  | "straighten_back"
  | "relax_shoulders"
  | "release_hands"
  | "open_feet"
  | "open_legs"
  | "straighten_neck"
  | "leg_stability"
  | "relax_chest"
  | "relax_abdomen"
  | "relax_jaw"
  | "relax_face_muscles"
  | "light_smile";

export interface BodyLanguageOption {
  id: BodyLanguageOptionId;
  label: string;
  /** Most options resolve their region keys from this existing arc/bodyRegionMovements.ts movement set. Omitted for an option with no movement-eligible region (light_smile) or one reached only via `directRegions` below. */
  movementSet?: BodyMovementSetId;
  /** Escape hatch for a region that has no entry in arc/bodyRegionMovements.ts's BODY_REGION_MOVEMENTS table at all (scanJaw/forehead/cheeks -- deliberately excluded from animated movement, but still real, drawable silhouette regions) -- resolveBodyLanguageOptionRegionKeys returns these verbatim rather than trying (and failing) to resolve them through a movement set. */
  directRegions?: { region: BodyScanRegion; side: BodyScanSide }[];
  /** Set only for an option that should read from BODY_MOVEMENT_SET_RELAXATION_INSTRUCTIONS (a calming "relax X" framing) instead of the default opening/stabilization table -- see resolveBodyLanguageArousalMode below. */
  arousalVariant?: "calming";
}

/**
 * The flow's own fixed body-language options. The first 6 are the
 * original set, each mapped to one of arc/bodyRegionMovements.ts's 10
 * movement sets; the rest were added by an earlier expansion:
 * open_feet/open_legs/straighten_neck/leg_stability reuse
 * existing-but-previously-unexposed movement sets (feetOpen/legsOpen/
 * headNeck/legsStraighten -- pure data additions, no new region/
 * animation work); relax_chest/relax_abdomen reuse chestExpand under
 * the calming instruction framing; relax_jaw/relax_face_muscles reach
 * scanJaw/forehead/cheeks directly (none of the three has a
 * movement-set membership at all -- they render as color-only
 * highlights, the same fallback behavior every other movement-
 * ineligible region already has); light_smile has no region mapping
 * whatsoever -- it contributes only to the chosen-options list and the
 * mantra/instruction text (arc/bodyLanguageSecondPersonCopy.ts).
 */
export const ACT_NOW_BODY_LANGUAGE_OPTIONS: readonly BodyLanguageOption[] = [
  { id: "open_hands", label: "פתיחת כפות הידיים", movementSet: "palmsOpen" },
  { id: "open_chest", label: "פתיחת החזה", movementSet: "chestExpand" },
  { id: "raise_head", label: "הרמת הראש", movementSet: "headNeck" },
  { id: "straighten_back", label: "יישור הגב", movementSet: "back" },
  { id: "relax_shoulders", label: "הרפיית הכתפיים", movementSet: "shoulders" },
  { id: "release_hands", label: "שחרור הידיים", movementSet: "handsOpen" },
  { id: "open_feet", label: "פתיחת כפות הרגליים", movementSet: "feetOpen" },
  { id: "open_legs", label: "פתיחת הרגליים", movementSet: "legsOpen" },
  { id: "straighten_neck", label: "יישור הצוואר", movementSet: "headNeck" },
  { id: "leg_stability", label: "יציבות ברגליים", movementSet: "legsStraighten" },
  { id: "relax_chest", label: "הרפיית בית החזה", movementSet: "chestExpand", arousalVariant: "calming" },
  { id: "relax_abdomen", label: "הרפיית הבטן", movementSet: "chestExpand", arousalVariant: "calming" },
  { id: "relax_jaw", label: "הרפיית הלסת", directRegions: [{ region: "scanJaw", side: null }] },
  {
    id: "relax_face_muscles",
    label: "הרפיית שרירי הפנים",
    directRegions: [
      { region: "forehead", side: null },
      { region: "cheeks", side: "left" },
      { region: "cheeks", side: "right" },
    ],
  },
  { id: "light_smile", label: "חיוך קל" },
];

/**
 * The region/side keys a given body-language option would mark as
 * supportive opening regions if chosen. `directRegions` (when present)
 * wins outright -- those regions can never be resolved through a
 * movement set at all. Otherwise, every movement-eligible key
 * belonging to the option's own movement set, per
 * arc/bodyRegionMovements.ts's own resolveMovementEligibleRegionKeys/
 * resolveBodyMovementSetForRegion (the ONE shared region<->set
 * mapping; never a second, independently-maintained one here). An
 * option with neither (light_smile) resolves to no regions at all.
 */
export function resolveBodyLanguageOptionRegionKeys(optionId: BodyLanguageOptionId): { region: BodyScanRegion; side: BodyScanSide }[] {
  const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
  if (!option) return [];
  if (option.directRegions) return option.directRegions;
  if (!option.movementSet) return [];
  return resolveMovementEligibleRegionKeys().filter((key) => resolveBodyMovementSetForRegion(key.region) === option.movementSet);
}

/**
 * "Filtered to exclude any option involving an already-marked-
 * contracted region": an option is offered only when NONE of its
 * movement set's region/side keys is currently marked contracted --
 * partial overlap (e.g. only the left shoulder contracted) still
 * excludes the whole option, since "relax shoulders" wouldn't make
 * sense while one shoulder is still held as contracted. A session that
 * never reached `dwell_in_sensation` (the only step that marks
 * contraction regions) simply has an empty contractionRegions, so
 * every option is eligible -- the right behavior when body language is
 * reached straight from the "strengthen positive feeling" branch.
 */
export function resolveEligibleBodyLanguageOptions(contractionRegions: readonly BodyScanContractionSelection[]): BodyLanguageOption[] {
  return ACT_NOW_BODY_LANGUAGE_OPTIONS.filter((option) => {
    const keys = resolveBodyLanguageOptionRegionKeys(option.id);
    return !keys.some((key) => contractionRegions.some((entry) => entry.region === key.region && entry.side === key.side));
  });
}

/**
 * Every currently-selected option's own region/side keys, unioned and
 * deduplicated (by "region-side"), each marked "opening_and_supportive"
 * -- the one shared projection both toggleBodyLanguageOption below and
 * live/components/ActNowBodyLanguagePicker.tsx's own preview use, so
 * neither re-derives this union independently.
 */
export function resolveOpeningRegionsForBodyLanguageOptions(optionIds: readonly BodyLanguageOptionId[]): BodyScanOpeningSelection[] {
  const seen = new Set<string>();
  const result: BodyScanOpeningSelection[] = [];
  for (const id of optionIds) {
    for (const key of resolveBodyLanguageOptionRegionKeys(id)) {
      const dedupeKey = `${key.region}-${key.side ?? "mid"}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      result.push({ region: key.region, side: key.side, role: "opening_and_supportive" });
    }
  }
  return result;
}

/**
 * Multi-select toggle: toggles optionId in/out of the session's
 * selection and re-derives openingRegions from the FULL resulting
 * selection (never an accumulate-without-dedup union) via
 * resolveOpeningRegionsForBodyLanguageOptions above.
 *
 * A selection must stay purely one arousal framing or the other --
 * ArcBodyMantraCircle's own `arousalMode` prop is a single session-wide
 * value, so it has no way to render a mixed "opening" + "calming"
 * selection correctly. Selecting an option whose own arousalVariant
 * differs from what's already selected first drops every
 * currently-selected option of the OTHER framing, then adds the new
 * one -- never a mixed-framing selection.
 */
/**
 * MethodUnify task, Phase 1: generic multi-select toggle, parameterized
 * by which independent slot it operates on -- replaces the former
 * separate toggleBodyLanguageOption/togglePositiveBodyLanguageOption
 * pair (byte-identical logic over two field pairs), per the project's
 * own removal mandate against copy-pasted near-duplicates. Toggles
 * optionId in/out of the chosen slot's selection and re-derives that
 * slot's own opening-regions field from the FULL resulting selection
 * (never an accumulate-without-dedup union) via
 * resolveOpeningRegionsForBodyLanguageOptions above.
 *
 * A selection must stay purely one arousal framing or the other --
 * ArcBodyMantraCircle's own `arousalMode` prop is a single session-wide
 * value, so it has no way to render a mixed "opening" + "calming"
 * selection correctly. Selecting an option whose own arousalVariant
 * differs from what's already selected first drops every
 * currently-selected option of the OTHER framing, then adds the new
 * one -- never a mixed-framing selection.
 */
export function toggleBodyLanguageOption(session: ActNowSessionState, slot: "regulation" | "positive", optionId: BodyLanguageOptionId): ActNowSessionState {
  const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
  if (!option) return session;

  const idsField = slot === "regulation" ? "selectedBodyLanguageOptionIds" : "selectedPositiveBodyLanguageOptionIds";
  const regionsField = slot === "regulation" ? "openingRegions" : "positiveOpeningRegions";
  const currentIds = session[idsField];

  const alreadySelected = currentIds.includes(optionId);
  let nextIds: BodyLanguageOptionId[];
  if (alreadySelected) {
    nextIds = currentIds.filter((id) => id !== optionId);
  } else {
    const isCalming = option.arousalVariant === "calming";
    const survivors = currentIds.filter((id) => {
      const other = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === id);
      return (other?.arousalVariant === "calming") === isCalming;
    });
    nextIds = [...survivors, optionId];
  }

  const nextRegions = resolveOpeningRegionsForBodyLanguageOptions(nextIds);
  // Unified feeling question task: on the "has_feeling" path the one
  // body-language question after dwelling is "which body language
  // strengthens the positive feeling?" -- so the same choice drives
  // acceptance/regulation (regulation slot) AND encoding (positive slot).
  if (slot === "regulation" && session.unpleasantFeelingChoice === "has_feeling") {
    return { ...session, selectedBodyLanguageOptionIds: nextIds, openingRegions: nextRegions, selectedPositiveBodyLanguageOptionIds: nextIds, positiveOpeningRegions: nextRegions };
  }
  return { ...session, [idsField]: nextIds, [regionsField]: nextRegions };
}

/**
 * ARC Method Upgrade task, Part A: `choose_positive_body_language`'s own
 * explicit "use the same body language I chose for regulation" button
 * -- REPLACES (never merges with) whatever positive selection already
 * exists, with an exact copy of the regulation one. A no-op when
 * nothing was chosen for regulation (the button is hidden in that case
 * by the screen layer, but this stays safe to call regardless).
 */
export function reuseRegulationBodyLanguageForPositive(session: ActNowSessionState): ActNowSessionState {
  return {
    ...session,
    selectedPositiveBodyLanguageOptionIds: [...session.selectedBodyLanguageOptionIds],
    positiveOpeningRegions: resolveOpeningRegionsForBodyLanguageOptions(session.selectedBodyLanguageOptionIds),
  };
}

/** Whether the session's current body-language selection is the calming ("relax X") framing -- the one flag ArcBodyMantraCircle's own `arousalMode` prop needs, threaded in at every circle-driven step. null (the default) keeps the existing opening/stabilization instruction table, byte-for-byte unaffected for a session that never selects a calming-variant option. */
export function resolveBodyLanguageArousalMode(optionIds: readonly BodyLanguageOptionId[]): "calming" | null {
  return optionIds.some((id) => ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === id)?.arousalVariant === "calming") ? "calming" : null;
}

/**
 * ARC Method Upgrade task, Part B: the closing imagery mantra for ARC
 * Act, built from the action text -- "עכשיו אתה מדמיין את עצמך
 * <פעולה>", with " מתוך התחושה הזאת" folded in whenever a positive
 * feeling was actually reinforced this practice (the mental-
 * preparation-for-action mechanism stays mandatory either way -- only
 * this one clause depends on hasReinforcedFeeling), and a desired
 * success folded in after that when one happens to be set (always
 * null for a session created by the current flow -- kept only for a
 * legacy ActNowSnapshot-derived SavedArcExercise that still carries
 * one). Never invents text when firstActionText is empty.
 */
export function resolveEncodingImageryMantra(firstActionText: string, desiredSuccessText: string | null, hasReinforcedFeeling: boolean): string {
  const action = firstActionText.trim();
  if (!action) return "";
  const reinforcedSuffix = hasReinforcedFeeling ? " מתוך התחושה הזאת" : "";
  const success = desiredSuccessText?.trim();
  const successSuffix = success ? `, ומגשים את ${success}` : "";
  return `עכשיו אתה מדמיין את עצמך ${action}${reinforcedSuffix}${successSuffix}.`;
}

/**
 * Contextual Learning + ARC Urge task, Part C steps 4/6: the ARC Urge
 * capability track's own encoding imagery, adapted to the trainee's
 * taskPhase -- "mid_task" imagines CONTINUING the current task,
 * "before_task" imagines STARTING it, "between_tasks" imagines
 * PERFORMING the chosen need-answering action (or, the one documented
 * exception, returns "" when none was chosen -- this skips ONLY the
 * action-imagery line, never the rest of encoding, exactly like every
 * other resolver here already degrades gracefully for empty input).
 * null taskPhase (defensive -- should never happen for a real
 * capability-track session) falls through to the same "" result.
 */
export function resolveEncodingCapabilityImageryMantra(
  taskPhase: "mid_task" | "before_task" | "between_tasks" | null,
  firstActionText: string,
  needAnsweringActionText: string | null
): string {
  if (taskPhase === "mid_task") {
    const action = firstActionText.trim();
    return action ? `אתה מדמיין את עצמך ממשיך ${action}` : "";
  }
  if (taskPhase === "before_task") {
    const action = firstActionText.trim();
    return action ? `אתה מדמיין את עצמך מתחיל ${action}` : "";
  }
  const action = needAnsweringActionText?.trim();
  return action ? `אתה מדמיין את עצמך ${action}` : "";
}

export function completeActNowSession(session: ActNowSessionState, now: string): ActNowSessionState {
  if (session.completedAt !== null) return session;
  return { ...session, completedAt: now };
}
