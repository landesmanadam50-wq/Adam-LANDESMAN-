import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import {
  advanceActNowSession,
  answerAcceptanceChoice,
  applyAbilityProfileToSession,
  answerCompetingUrgeCheck,
  answerPresenceThoughtCheck,
  answerUnpleasantFeelingCheck,
  completeActNowSession,
  createActNowSession,
  resolveBodyLanguageArousalMode,
  resolveEligibleBodyLanguageOptions,
  toggleBodyLanguageOption,
  setFeelingSelection,
  setFirstActionText,
  setHeardSoundText,
  setIdentifiedNeed,
  setNeedAnsweringActionChoice,
  setPersonalMantra,
  setCurrentAbilityRating,
  setFinalAbilityRating,
  setRequiredAbilityLevel,
  resolveAbilityGap,
  resolveEncodingImageryMantra,
  setPresenceRating,
  setPresenceThoughtText,
  setUnpleasantFeelingName,
  skipNeedAnsweringActionChoice,
  reuseRegulationBodyLanguageForPositive,
  toggleContractionRegion,
  toggleUrgeBodyMarkRegion,
  toggleSensationAttentionRegion,
  shouldSkipFeelingEncoding,
  resolveNextStepForSession,
} from "../arc/actNowFlow.ts";
import type { ActNowSessionState, BodyLanguageOptionId } from "../arc/actNowFlow.ts";
import BodyMapMagnifier from "./components/BodyMapMagnifier.tsx";
import { resolveOrCreateArcMantra } from "../arc/arcMantra.ts";
import type { ArcMantra } from "../arc/arcMantra.ts";
import { createArcFeelSession, resolveArcFeelKey } from "../arc/arcFeel.ts";
import { createArcUrgeCapabilitySession } from "../arc/arcUrgeCapability.ts";
import type { ArcUrgeTaskPhase } from "../arc/arcUrgeCapability.ts";
import {
  ACT_NOW_STEP_COPY,
  POSITIVE_FEELING_TO_STRENGTHEN_QUESTION,
  resolveChooseBodyLanguageQuestion,
  resolveGoalFeelingQuestion,
  resolveAcceptanceInstruction,
  resolveRegulationInstruction,
  MOMENTUM_DEFINITION_QUESTION,
  SHORTEN_TASK_QUESTION,
  SHORTEN_TASK_BUTTON_LABEL_PREFIX,
  SHORTEN_TASK_BUTTON_LABEL_SUFFIX,
  KEEP_TASK_AS_IS_BUTTON_LABEL,
} from "../arc/actNowCopy.ts";
import { buildTaskOccurrenceOverride, findTaskOccurrenceOverride, resolveEffectiveOccurrence } from "../arc/taskOccurrenceOverride.ts";
import { suggestHalvedDuration } from "../arc/taskAdaptation.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";
import type { FeelingCatalogKey } from "../arc/feelingCatalog.ts";
import { CAPABILITY_FEELINGS, SELF_ACCEPTANCE_FEELINGS, SUPPORTIVE_FEELINGS, resolveFeelingLabel } from "../arc/feelingCatalog.ts";
import { UNPLEASANT_FEELINGS } from "../arc/unpleasantFeelingCatalog.ts";
import { SELF_CRITICISM_FEELINGS } from "../arc/selfCriticismFeelingCatalog.ts";
import { NEED_CATALOG, resolveNeedKey } from "../arc/needCatalog.ts";
import {
  createNeedAnsweringAction,
  generateNeedAnsweringActionId,
  incrementNeedAnsweringActionLike,
  incrementNeedAnsweringActionUsage,
  NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS,
  needAnsweringActionsForNeed,
  resolveAutoSelectedNeedAnsweringAction,
  upsertNeedAnsweringActionInList,
} from "../arc/needAnsweringAction.ts";
import type { NeedAnsweringAction } from "../arc/needAnsweringAction.ts";
import {
  createNeedAnsweringActionTimerRun,
  finishNeedAnsweringActionTimerRunEarly,
  formatNeedAnsweringActionRemaining,
  getNeedAnsweringActionTimerStatus,
  resolveNeedAnsweringActionTimerRunTotalSeconds,
} from "../arc/needAnsweringActionTimer.ts";
import type { NeedAnsweringActionTimerRun } from "../arc/needAnsweringActionTimer.ts";
import ArcAddictionRatingRow from "./components/ArcAddictionRatingRow.tsx";
// ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
// arc/actNowSaving.ts's own ActNowSnapshot mechanism (single-value-per-
// task, never more than one) is superseded by arc/savedArcExercise.ts's
// SavedArcExercise store below -- that file's own exports stay
// available (data/storage.ts's lazy migration still reads from it), but
// this screen no longer calls any of them directly.
import {
  applySavedArcExerciseToSession,
  createSavedArcExerciseFromSession,
  generateSavedArcExerciseId,
  incrementSavedArcExerciseUsage,
  resolvePreferredSavedArcExercise,
  savedArcExercisesForFeeling,
  savedArcExercisesForTask,
  setSavedArcExerciseLiked,
  upsertSavedArcExerciseInList,
} from "../arc/savedArcExercise.ts";
import type { SavedArcExercise } from "../arc/savedArcExercise.ts";
import { createActNowSmallActionTimerRun, finishActNowSmallActionTimerRunEarly, getActNowSmallActionTimerStatus } from "../arc/actNowSmallActionTimer.ts";
import type { ActNowSmallActionTimerRun } from "../arc/actNowSmallActionTimer.ts";
import { createActNowDwellTimerRun, pauseActNowDwellTimerRun, resumeActNowDwellTimerRun } from "../arc/actNowDwellTimer.ts";
import type { ActNowDwellTimerRun } from "../arc/actNowDwellTimer.ts";
import {
  captureSupportiveExperienceContextFromActNowSession,
  generateSupportiveExperienceContextId,
  retagSupportiveExperienceContextOrigin,
} from "../arc/supportiveExperienceContext.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import { syncFloatingSupportiveActionTimer, syncFloatingTertiaryTimer } from "../data/floatingTimerOverlay.ts";
import { armFeelSupportiveActionCompleteNotification, cancelFeelSupportiveActionCompleteNotification } from "../data/feelSupportiveActionCompleteNotification.ts";
import {
  createFeelSupportiveAction,
  feelSupportiveActionsForFeeling,
  generateFeelSupportiveActionId,
  incrementFeelSupportiveActionLike,
  incrementFeelSupportiveActionUsage,
  resolveAutoSelectedSupportiveAction,
  upsertFeelSupportiveActionInList,
} from "../arc/feelSupportiveAction.ts";
import type { FeelSupportiveAction } from "../arc/feelSupportiveAction.ts";
import {
  createFeelSupportiveActionTimerRun,
  finishFeelSupportiveActionTimerRunEarly,
  getFeelSupportiveActionTimerStatus,
  pauseFeelSupportiveActionTimerRun,
  resumeFeelSupportiveActionTimerRun,
} from "../arc/feelSupportiveActionTimer.ts";
import type { FeelSupportiveActionTimerRun } from "../arc/feelSupportiveActionTimer.ts";
import {
  createArcManifestStepState,
  resolveEligibleBehaviors,
  resolveEligiblePurposeManifests,
  resolveManifestPageMantra,
  resolveNextManifestPage,
} from "../arc/arcManifestStep.ts";
import type { ArcManifestStepState } from "../arc/arcManifestStep.ts";
import type { PurposeManifest } from "../arc/purposeManifest.ts";
// ARC Enjoy task, section 5: the weighted (never exclusive) behavior
// draw + the per-behavior like signal -- the ONE shared preference
// module (arc/arcEnjoyPreferences.ts), category "manifest_behavior".
import { incrementPreference, isLiked, pickWeightedBehavior, resolveAutoSelectedByPreference, resolvePreference, sortByPreferenceBoost, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
// MethodUnify task: one generic composite-id wrapper, replacing the
// former 3 near-identical per-dimension modules (taskComponentPreferences.ts/
// feelingComponentPreferences.ts/positiveFeelingComponentPreferences.ts)
// -- a body-language option/positive feeling/mantra/whole-exercise
// like accumulates independently per scope (task identity/negative
// feeling/positive feeling/...), via an explicit `{kind, id}` scope
// object, never a second, parallel like-storage mechanism.
import {
  incrementScopedPreference,
  isScopedPreferenceLiked,
  resolveScopedAutoSelectedByPreference,
  resolveScopedPreferenceLikeCount,
  resolvePositiveFeelingKey,
  sortScopedByPreferenceBoost,
} from "../arc/scopedPreferences.ts";
import { resolveBodyLanguageInstructionLines } from "../arc/bodyLanguageSecondPersonCopy.ts";
import {
  ADJUSTABLE_TIMER_DEFAULT_MINUTES,
  decrementAdjustableTimerMinutes,
  decrementTimerTotalMinutes,
  decrementTimerTotalSeconds,
  incrementAdjustableTimerMinutes,
  incrementTimerTotalMinutes,
  incrementTimerTotalSeconds,
  splitTimerSeconds,
} from "../arc/adjustableTimerDuration.ts";
import {
  addCustomNeed,
  addCustomUnpleasantFeeling,
  getTask,
  loadActNowSmallActionTimerRun,
  saveActNowSmallActionTimerRun,
  clearActNowSmallActionTimerRun,
  loadActNowDwellTimerRun,
  saveActNowDwellTimerRun,
  clearActNowDwellTimerRun,
  clearSupportiveExperienceContext,
  loadArcEnjoyPreferences,
  saveArcEnjoyPreferences,
  loadArcMantras,
  upsertArcMantra,
  loadArcBehaviourSession,
  loadCustomNeeds,
  loadCustomUnpleasantFeelings,
  loadNeedAnsweringActions,
  saveNeedAnsweringActions,
  clearNeedAnsweringActionTimerRun,
  saveNeedAnsweringActionTimerRun,
  loadPurposeManifests,
  loadSavedArcExercises,
  saveSavedArcExercises,
  loadTaskStageProgress,
  loadTaskTimerRun,
  saveSupportiveExperienceContext,
  loadFeelSupportiveActions,
  saveFeelSupportiveActions,
  loadFeelSupportiveActionTimerRun,
  saveFeelSupportiveActionTimerRun,
  clearFeelSupportiveActionTimerRun,
  loadTaskArcBehaviourSettings,
  resolveOrMigrateTaskArcBehaviourSettings,
  upsertTaskArcBehaviourSettingsEntry,
  upsertTask,
  loadTaskOccurrenceOverrides,
  upsertTaskOccurrenceOverrideEntry,
  loadPausedActNowSession,
  savePausedActNowSession,
  clearPausedActNowSession,
} from "../data/storage.ts";
import { saveArcAddictionUrgeHandoff } from "../data/arcAddictionUrgeHandoff.ts";
import { resolveTaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import AddictionProfilePicker from "./components/AddictionProfilePicker.tsx";
import ArcBodyMantraCircle from "./components/ArcBodyMantraCircle.tsx";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";
import TimerDurationStepper from "./components/TimerDurationStepper.tsx";
// ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3: the
// pure extraction of this screen's own former renderCircleStep()/
// renderDwellInSensation() -- byte-for-byte the same JSX/logic, now
// shared so ARC Behaviour's own builder/playback screen (a later stage)
// can render the exact same step UI without duplicating it.
import ActNowCircleStepRenderer from "./components/ActNowCircleStepRenderer.tsx";
import type { CutThoughtPhase, EncodingPhase } from "./components/ActNowCircleStepRenderer.tsx";
import ActNowDwellStepRenderer from "./components/ActNowDwellStepRenderer.tsx";

/**
 * live/ActNowFlowScreen.tsx (route /act-now)
 *
 * ARCHI -- Unified ARC Simplification, Stage 3: the new "Need ARC"
 * (Act Now) flow -- ONE small, purely linear 11-step engine (Stage 2's
 * own arc/actNowFlow.ts) replacing ARC Emotion/Motivation/Feel/Act/
 * Success/Behaviour/Memory/Perspective and the old multi-branch engine,
 * for the single purpose of "help the user act despite difficulty."
 *
 * Reuses existing shared infrastructure exactly as-is, never a second,
 * parallel implementation:
 *  - live/components/ArcBodyMantraCircle.tsx for every mantra/body page
 *    (cut_thought/widen_field/sound_awareness/acceptance/regulation/
 *    encoding) -- the SAME component ARC Addiction/BeliefArc/ThoughtArc
 *    already use, completely untouched.
 *  - live/components/BodyMapMagnifier.tsx for dwell_in_sensation's own
 *    contraction marking -- the same marking surface used for
 *    body-region marking elsewhere in this app, as its own standalone
 *    (non-circle) step.
 *  - live/components/ActNowBodyLanguagePicker.tsx for choose_body_language
 *    (a genuine SELECTION screen, never a circle stage, same convention
 *    the old engine's own "focus_color" step already used).
 *
 * Simplification decision made here (Stage 3, consistent with Stage 2's
 * own already-built arc/actNowCopy.ts/arc/supportiveFeelingCatalog.ts):
 * the mantra shown INSIDE the circle is the trainee's own chosen
 * supportive-feeling mantra, prominent and CONSISTENT across every
 * mantra page (cut_thought through regulation) -- never a different,
 * step-specific mantra text per page. Each step's own distinct framing
 * ("תשומת לב לנקודה", "הרחבת שדה הראייה", etc., from ACT_NOW_STEP_COPY)
 * renders as a plain supporting line BELOW the circle instead
 * (ArcBodyMantraCircle's own `belowCircleLines` prop) -- this is the
 * plan's own "minimum choices, minimum complexity" principle applied to
 * the mantra itself, and matches exactly what Stage 2's copy table was
 * already built to provide (instruction/question only, never a mantra).
 * Region-specific "פתח קצת את X" instructions during acceptance/
 * regulation/encoding are NOT written here at all -- they're already
 * produced automatically by ArcBodyMantraCircle's own existing
 * resolveMovementInstructionsForStage call, driven purely by the
 * `openingRegions` this screen passes in.
 */

type ScreenPhase =
  | "loading"
  | "flow"
  | "feedback"
  | "arc_manifest_choice"
  | "arc_manifest_picker"
  | "arc_manifest_pages"
  | "short_action_duration"
  | "small_action_timer"
  /**
   * Automatic Preference Learning task: ARC Feel's own tail, inserted
   * between finishFlow's own completion and "feedback" -- never
   * reached for mode === "task" (Need ARC keeps its existing
   * short_action_duration/small_action_timer/ARC-Manifest tail,
   * completely unchanged). supportive_action_choice is ALWAYS shown
   * (never skipped, per the user's own explicit decision), with the
   * learned winner pre-selected; supportive_action_timer is reached
   * only after the trainee actually starts it.
   */
  | "supportive_action_choice"
  | "supportive_action_timer"
  /**
   * Contextual Learning + ARC Urge task, Part C step 7: the ARC Urge
   * capability track's own tail, inserted between finishFlow's own
   * completion and "feedback" -- same "reached before feedback, never
   * after" ordering as supportive_action_timer above (so the action's
   * own like row can appear on that same feedback screen, per step 8's
   * "the action's like is given only after it's actually performed").
   * ARC Urge replacement-action task: reached in EVERY task phase
   * (and for an embedded competing urge) whenever a real action was
   * chosen at need_answering_action_choice (never skipped). The action
   * itself was already chosen together with the need, so there is no
   * "choice" sub-phase here -- need_answering_action_duration first
   * sets the timer (minutes AND seconds), then the timer runs.
   */
  | "need_answering_action_duration"
  | "need_answering_action_timer"
  /**
   * ARC Act Restructure task: mode "task" only -- shown once, inline,
   * the first time ARC Act reaches the (now mandatory) ability-rating
   * tail for a task identity that has never had a required momentum
   * level configured. Sits between the relocated ARC Manifest choice
   * and `ability_rating` itself; skipped entirely once a value exists
   * (pre-configured via the "⚡ מומנטום" button, or defined here once).
   */
  | "momentum_definition"
  /**
   * ARC Act Restructure task: mode "task" only -- shown only when
   * `task_completion`'s own tap reveals the FINAL ability rating still
   * falls short of the required level (the ability-reinforcement
   * "didn't work"). Offers shortening today's occurrence by half
   * (arc/taskOccurrenceOverride.ts/a plain Task update) or keeping it
   * as planned; either way, finishFlow runs right after.
   */
  | "shorten_or_keep_task"
  /**
   * EntryUpgrade task: mode "task" only -- shown the moment
   * `competing_urge_outside_view`'s own circle is tapped, instead of
   * the generic advance into `presence_rating`. Two buttons: "המשך"
   * (the generic advance, exactly as before this task) and red "הדחף
   * עדיין חזק" -> pauses this exact session (arc/pausedActNowSession.ts),
   * then shows the same AddictionProfilePicker the new pre-task
   * chooser uses, with `skipCompetingUrgeGate: true` (the trainee
   * already walked this exact mini-sequence here, moments ago).
   */
  | "competing_urge_crossover_choice";

/**
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
 * the fields that decide "unedited reuse" of a prefillSource exercise
 * vs. "diverged, needs its own refreshed record" -- shared by
 * startSmallActionTimer (task mode's own save point) and ARC Feel
 * task's own finishArcFeelFlow (feel mode's save point), since both
 * compare a completed session against whatever exercise it was
 * pre-filled from the exact same way.
 */
function resolveComparableExerciseFields(
  state: Pick<ActNowSessionState, "selectedFeeling" | "customFeelingText" | "resolvedFeelingMantra" | "firstActionText" | "desiredSuccessText" | "contractionRegions" | "openingRegions" | "selectedBodyLanguageOptionIds">
) {
  return {
    selectedFeeling: state.selectedFeeling,
    customFeelingText: state.customFeelingText,
    resolvedFeelingMantra: state.resolvedFeelingMantra,
    firstActionText: state.firstActionText,
    desiredSuccessText: state.desiredSuccessText,
    contractionRegions: state.contractionRegions,
    openingRegions: state.openingRegions,
    selectedBodyLanguageOptionIds: state.selectedBodyLanguageOptionIds,
  };
}

/**
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: optional
 * `returnTo` lets ARC Focus's own check-in screen ("Need ARC" button)
 * hand the trainee back into ARC Focus once this flow completes, instead
 * of the ordinary small-action-timer phase -- the already-captured
 * SupportiveExperienceContext (re-tagged to the "arc_focus" origin right
 * before navigating, see finishFlow below) is what carries
 * the chosen feeling/body-language forward; this is a pure navigation
 * branch, no new session state. Absent (every other existing entry
 * point into this screen), behavior is completely unchanged.
 */
export default function ActNowFlowScreen({
  mode: modeProp = "task",
  taskId = null,
  returnTo = null,
  arcFocusPracticeId = null,
  enjoyActionText = null,
  supportiveActionCommand = null,
  taskPhase = null,
  skipCompetingUrgeGate = null,
  resumePausedSession = null,
}: {
  /**
   * ARC Feel task: "task" (the default) is Need ARC's own existing
   * purpose -- every existing caller omits this prop and is completely
   * unaffected. "feel" is ARC Feel's own purpose (app/arc-feel.tsx is
   * the only caller that ever passes it, and never passes taskId/
   * returnTo/arcFocusPracticeId/enjoyActionText either) -- a task-less
   * session that skips the competing-urge gate, scopes its likes/
   * preferred-exercise lookups by the chosen feeling instead of a task
   * identity, and never reaches the ARC-Manifest/short-action-timer
   * tail past the feedback phase.
   *
   * Contextual Learning + ARC Urge task, Part C/D: "arc_urge_capability"
   * and "arc_urge_acceptance" are the two new ARC Urge tracks, each its
   * own task-less session (mirroring "feel"'s own task-less
   * construction) -- the ARC Addiction routes (a later stage) are the
   * only callers that ever pass either.
   */
  mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";
  taskId?: string | null;
  /**
   * Part E: "arc_addiction" is the ARC Addiction hand-off's own value
   * -- read only by finishArcUrgeCapabilityFlow/finishArcUrgeAcceptanceFlow
   * (the only two functions that ever reach it, since
   * app/arc-addiction/urge-capability.tsx/urge-acceptance.tsx are the
   * only callers that ever pass it), never by the existing
   * arc_focus/arc_behaviour branches above.
   */
  returnTo?: "arc_focus" | "arc_behaviour" | "arc_addiction" | null;
  arcFocusPracticeId?: string | null;
  /** ARC Enjoy task, section 5: the active ARC-Enjoy enjoy-stage's own chosen action text, passed through by live/ActiveTaskScreen.tsx's "Need ARC" button -- seeds a genuinely fresh session's own firstActionText (never the resumed-snapshot/already-running-timer branches), so the encoding step imagines performing THIS action. null for every task with no active enjoy stage, which behaves exactly as before. */
  enjoyActionText?: string | null;
  /**
   * Automatic Preference Learning task: set only by a tap on the
   * floating overlay's own interactive supportive-action row
   * (archi://arc-feel?supportiveActionCommand=pause|resume|finish) --
   * applies the SAME mutation the in-app pause/resume/finish buttons
   * already do, whether this screen was already alive (warm
   * navigation, new params on the same instance) or just cold-started
   * (the mount effect's own resume branch loads the run first). null
   * for every other entry point, which is completely unaffected.
   */
  supportiveActionCommand?: "pause" | "resume" | "finish" | null;
  /**
   * Contextual Learning + ARC Urge task, Part C step 4/design decision
   * 3: computed by the CALLER (the ARC Addiction hand-off screen, a
   * later stage), never inside this screen or the engine --
   * createArcUrgeCapabilitySession's own second argument. Read only
   * when mode === "arc_urge_capability"; null for every other mode,
   * which is completely unaffected.
   */
  taskPhase?: ArcUrgeTaskPhase | null;
  /**
   * EntryUpgrade task: forwarded to createArcUrgeCapabilitySession (mode
   * "arc_urge_capability") or createActNowSession (mode "task") -- set
   * only by app/arc-addiction/urge-capability.tsx's own
   * `skipCompetingUrgeGate` query param (threaded all the way from
   * AddictionSession.skipCompetingUrgeGate, itself set only via the
   * mid-ARC-Act "הדחף עדיין חזק" red button), or by this screen's own
   * route when "המשך ARC Act" is chosen on the addiction episode's
   * closing screen with no paused session to resume (a direct ARC-Urge
   * entry, never routed through ARC Act first) -- see
   * arc/pausedActNowSession.ts's own doc comment for the full
   * bidirectional picture. null/false for every other existing entry
   * point, which is completely unaffected.
   */
  skipCompetingUrgeGate?: boolean | null;
  /**
   * EntryUpgrade task: set only when returning from the mid-ARC-Act
   * red-button crossover's own paused session -- the mount effect
   * below resumes arc/pausedActNowSession.ts's own stored session
   * verbatim (then clears it) instead of ever calling
   * createActNowSession, so the trainee truly never restarts or
   * repeats a step. Requires `taskId`; ignored otherwise.
   */
  resumePausedSession?: boolean | null;
}) {
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [session, setSession] = useState<ActNowSessionState | null>(null);
  /**
   * ARC Urge Choice Algorithm task, Part A: every render-time usage of
   * `mode` below reads from the SESSION once one exists, never the
   * fixed `modeProp` the screen was mounted with -- `modeProp` only
   * ever seeds a freshly-created session's own `mode` field (mount
   * effect below). MethodUnify Stage 11: `session.mode` is never
   * mutated after creation any more (the old mode-mutating hand-off
   * this screen used to call for a mid-task competing urge is gone --
   * answerCompetingUrgeCheck sets hasCompetingUrge instead, staying on
   * the exact same track), so `session.mode` and `modeProp` are always
   * equal in practice; this fallback stays only for the brief "loading"
   * phase before a session exists at all.
   */
  const mode = session?.mode ?? modeProp;
  /**
   * Persistent Task Identity task: the resolved `taskIdentityId` of
   * `taskId`'s own Task row -- set once in the mount effect below
   * (which already loads the task), and used everywhere this screen
   * reads/writes a taskId-scoped record (SavedArcExercise, the
   * per-task like system) instead of the raw `taskId` prop directly,
   * so every occurrence of the SAME real-world task shares one
   * learned history. Falls back to the raw `taskId` prop itself
   * whenever the task failed to load (defensive only -- `taskIdentityId`
   * always defaults to a task's own `id`, so this is never actually a
   * different value for a legacy, single-row task).
   */
  const [taskIdentityId, setTaskIdentityId] = useState<string | null>(taskId);
  /**
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
   * which SavedArcExercise (if any) the CURRENT session was seeded
   * from -- either at mount (a task with a preferred saved exercise)
   * or after switching tasks mid-flow at goal_first_action. Lets
   * startSmallActionTimer tell "unedited reuse" (increment the SAME
   * record's usageCount) apart from "diverged / never had one"
   * (create/update a record via createSavedArcExerciseFromSession).
   * null for a genuinely fresh session with no matching saved exercise.
   */
  const [prefillSource, setPrefillSource] = useState<SavedArcExercise | null>(null);
  const [encodingPhase, setEncodingPhase] = useState<EncodingPhase>("mantra_selection");
  /**
   * "Ready for action" skip-feeling-encoding fix: with no positive
   * feeling to reinforce (the trainee went straight to action), encoding
   * shows ONLY its mandatory action imagery -- the mantra question and
   * the empty feeling-spreading screen are skipped (arc/actNowFlow.ts's
   * shouldSkipFeelingEncoding). A tap on the imagery then finishes, via
   * handleEncodingAdvance's own non-"spreading" branch.
   *
   * ARC Acceptance Redesign task: this track's own mantra is FIXED
   * (createArcUrgeAcceptanceSession pre-fills personalMantraId/Text),
   * never chosen -- "mantra_selection" is skipped too, but unlike the
   * branch above this one still shows "spreading" (the compassion-
   * spreading sentence) before "imagery", never jumping straight to
   * it. Only overrides while the real state is still at its initial
   * "mantra_selection" value -- once handleEncodingAdvance's own tap
   * moves it to "imagery" for real, this stops applying and
   * effectiveEncodingPhase just reads straight through.
   */
  const effectiveEncodingPhase: EncodingPhase =
    session && session.currentStep === "encoding" && shouldSkipFeelingEncoding(session)
      ? "imagery"
      : session && session.currentStep === "encoding" && session.mode === "arc_urge_acceptance" && encodingPhase === "mantra_selection"
      ? "spreading"
      : // ARC Act Restructure task: ability_encoding never has its own
      // mantra_selection phase either (same pre-configured-mantra
      // convention as arc_urge_acceptance's own encoding skip above) --
      // whatever the raw state was left at by the PRIOR "encoding" step
      // (mantra_selection, or a leftover "spreading" -- mode "task"
      // never reaches raw "imagery" at regular encoding any more), this
      // step always starts fresh at "spreading"; only its own explicit
      // tap (handleAbilityEncodingAdvance) ever moves it to "imagery".
      session && session.currentStep === "ability_encoding" && encodingPhase !== "imagery"
      ? "spreading"
      : encodingPhase;
  /** Presence/Encoding Upgrade task, Part A: cut_thought's own local phase -- same "not a session field, not a new ActNowStepId" convention as encodingPhase above. */
  const [cutThoughtPhase, setCutThoughtPhase] = useState<CutThoughtPhase>("question");
  /** ARC Acceptance Redesign task: dual_attention_sensations's own "which set does the next tap mark" toggle -- purely local UI state, never a session field (the session only stores the RESULT of each tap, via toggleSensationAttentionRegion). Defaults to "pleasant" every time the step is (re-)entered. */
  const [dualAttentionActiveKind, setDualAttentionActiveKind] = useState<"pleasant" | "unpleasant">("pleasant");
  /** Presence/Encoding Upgrade task, Part B: encoding's own "mantra_selection" phase state -- loaded fresh every time "encoding" is (re-)entered, same per-step-load convention as bodyLanguagePrefs/feelSupportiveActions elsewhere in this screen. */
  const [arcMantras, setArcMantras] = useState<ArcMantra[]>([]);
  const [mantraPrefs, setMantraPrefs] = useState<ArcEnjoyPreference[]>([]);
  const [mantraDraftText, setMantraDraftText] = useState("");
  const [selectedMantraId, setSelectedMantraId] = useState<string | null>(null);
  const [timerRun, setTimerRun] = useState<ActNowSmallActionTimerRun | null>(null);
  const [dwellTimerRun, setDwellTimerRun] = useState<ActNowDwellTimerRun | null>(null);
  const [eligibleManifests, setEligibleManifests] = useState<PurposeManifest[]>([]);
  const [manifestStepState, setManifestStepState] = useState<ArcManifestStepState | null>(null);
  /** ARC Enjoy task, section 5: loaded once alongside eligibleManifests -- feeds both the weighted behavior draw and the per-behavior like button's own current state. */
  const [manifestBehaviorPrefs, setManifestBehaviorPrefs] = useState<ArcEnjoyPreference[]>([]);
  /** ARC Enjoy task, section 1/6: loaded once the trainee reaches choose_body_language -- feeds the sort-with-boost wrap below (the per-chip like icon's own state/persistence is owned by ActNowBodyLanguagePicker itself). */
  const [bodyLanguagePrefs, setBodyLanguagePrefs] = useState<ArcEnjoyPreference[]>([]);
  /** The trainee's own previously-added unpleasant-feeling labels (arc/unpleasantFeelingCatalog.ts's fixed starter list is static, never loaded) -- loaded once the trainee reaches unpleasant_feeling_name, same per-step-load convention as bodyLanguagePrefs above. */
  const [customUnpleasantFeelings, setCustomUnpleasantFeelings] = useState<string[]>([]);
  const [unpleasantFeelingDraftText, setUnpleasantFeelingDraftText] = useState("");
  /** Contextual Learning + ARC Urge task, Part C step 3: the trainee's own previously-added custom need labels (arc/needCatalog.ts's own NEED_CATALOG is static, never loaded) -- same per-step-load convention as customUnpleasantFeelings above. */
  const [customNeeds, setCustomNeeds] = useState<string[]>([]);
  const [needDraftText, setNeedDraftText] = useState("");
  /** Contextual Learning + ARC Urge task, Part C step 4 (every ARC Urge track, right after the need is defined): this identified need's own saved need-answering actions -- SELECTION ONLY here; the duration is set at the end of the ARC Urge (needAnsweringActionDurationSeconds below), right before the action's own timer runs. */
  const [needAnsweringActions, setNeedAnsweringActions] = useState<NeedAnsweringAction[]>([]);
  const [selectedNeedAnsweringActionId, setSelectedNeedAnsweringActionId] = useState<string | null>(null);
  const [needAnsweringActionDraftText, setNeedAnsweringActionDraftText] = useState("");
  /** ARC Urge replacement-action task: the end-of-ARC-Urge timer duration, in seconds (minutes + seconds steppers) -- pre-filled from the chosen action's own last-used duration when need_answering_action_duration opens. */
  const [needAnsweringActionDurationSeconds, setNeedAnsweringActionDurationSeconds] = useState(NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS);
  /** Contextual Learning + ARC Urge task, Part C step 7: set only by startNeedAnsweringActionTimer, once the ARC Urge finished with a real (non-skipped) chosen action and its duration was set -- never set any other way. Its presence (rather than a separate boolean, unlike supportiveActionPerformed) is itself the "was the action actually performed this practice?" signal the feedback screen's own like row reads. */
  const [needAnsweringActionTimerRun, setNeedAnsweringActionTimerRun] = useState<NeedAnsweringActionTimerRun | null>(null);
  /**
   * ARC Enjoy task, section 1/7: the generic, session-level "I liked
   * this exercise" signal -- category "exercise_session", a fixed
   * per-flow id ("need_arc"/"arc_manifest"), a plain boolean toggle
   * (toggleLike/isLiked), never the accumulating-weight pattern used
   * for body-language/manifest-behavior above. Loaded once on mount
   * (unconditionally, since either anchor -- the small-action-timer's
   * own finished state, or the manifest pages -- can be reached right
   * after mount, e.g. when resuming an existing small-action timer run).
   */
  const [exerciseLikePrefs, setExerciseLikePrefs] = useState<ArcEnjoyPreference[]>([]);
  /**
   * Likes Stage 4: the "feedback" phase's own state. `skipManifestAfterFeedback`
   * remembers finishFlow's own `skipManifest` argument across the
   * feedback phase, since the ARC-Manifest-eligibility check/tail is
   * now reached only once the trainee presses "continue" there, never
   * immediately inside finishFlow itself any more.
   * `feedbackLikedComponentKeys` is PURELY local, per-mount session
   * state ("body_language:<id>"/"positive_feeling:<key>"/"exercise_session"),
   * never persisted itself -- it only gates each like button to at
   * most one real increment per practice (spec requirement: "one like
   * per component per practice; repeated taps must not double count").
   * `pendingWholeExerciseLikePromotion` is consumed once, by
   * startSmallActionTimer below, the moment this run's own
   * SavedArcExercise is actually created/updated.
   */
  const [skipManifestAfterFeedback, setSkipManifestAfterFeedback] = useState(false);
  const [feedbackLikedComponentKeys, setFeedbackLikedComponentKeys] = useState<Set<string>>(new Set());
  const [pendingWholeExerciseLikePromotion, setPendingWholeExerciseLikePromotion] = useState(false);
  /**
   * ARC Method Upgrade task, Part A/B: the dedup guard for every "in-
   * context, mid-exercise" like added by this task -- the regulation
   * body-language like (this stage) and, in a later stage, encoding's
   * own positive-body-language/mantra likes. Deliberately a SEPARATE
   * Set from feedbackLikedComponentKeys above (which the feedback
   * phase itself resets at several of its own entry points) -- a
   * mid-exercise like must stay deduped for the rest of THIS practice
   * regardless of what the feedback phase does later. Reset once per
   * practice, in resetPerPracticeState() below.
   */
  const [midExerciseLikedComponentKeys, setMidExerciseLikedComponentKeys] = useState<Set<string>>(new Set());
  /** Likes Stage 4: loaded once the trainee actually reaches the feedback phase -- feeds isScopedPreferenceLiked/incrementScopedPreference (scope kind "task") for every row on that screen. */
  const [taskComponentPrefs, setTaskComponentPrefs] = useState<ArcEnjoyPreference[]>([]);
  /**
   * ARC Feel task: the per-feeling scoping key (arc/arcFeel.ts's own
   * resolveArcFeelKey) -- resolved reactively, once the trainee either
   * names (or explicitly skips) the feeling at `unpleasant_feeling_name`,
   * or chooses "strengthen a positive feeling" directly from
   * `unpleasant_feeling_check` (which never visits the naming step at
   * all). null until then, and for every mode === "task" session
   * (which is never scoped by feeling at all). Unlike taskIdentityId,
   * this can't be known at mount -- ARC Feel has no task to look up.
   */
  const [feelingKey, setFeelingKey] = useState<string | null>(null);
  const [shortActionMinutes, setShortActionMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  /** ARC Act Restructure task: the momentum-definition phase's own 0-10 draft value, reset to 5 right before that phase is shown. */
  const [momentumDraftLevel, setMomentumDraftLevel] = useState(5);
  /** ARC Act Restructure task: today's effective duration (minutes), snapshotted right before showing "shorten_or_keep_task" so that phase's own "קיצור ל-X דקות" button label can show the real halved value without an async fetch mid-render. null when the task has no duration configured at all (hides the shorten option -- nothing to halve). */
  const [shortenTaskEffectiveMinutes, setShortenTaskEffectiveMinutes] = useState<number | null>(null);
  /** EntryUpgrade task: "competing_urge_crossover_choice" phase's own sub-state -- false shows the "המשך"/red-button pair, true reveals AddictionProfilePicker in its place (after the red button has already paused this session). Reset implicitly every time this phase is freshly entered, since it is only ever entered once per session. */
  const [crossoverPickerVisible, setCrossoverPickerVisible] = useState(false);
  const [dwellDurationMinutes, setDwellDurationMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  /**
   * Automatic Preference Learning task: ARC Feel's own supportive-
   * action phase pair state. `feelSupportiveActions` is this feeling's
   * own saved action list (loaded once on entering supportive_action_choice).
   * `selectedSupportiveActionId` null means "defining a new one" (via
   * supportiveActionDraftText) rather than reusing an existing entry --
   * mutually exclusive, same chip-vs-freetext convention as
   * selectedFeeling/customFeelingText above. `supportiveActionPerformed`
   * is set true the moment a timer run is actually created (never on a
   * mere selection), regardless of a later early finish -- it alone
   * gates the feedback screen's 4th like row.
   */
  const [feelSupportiveActions, setFeelSupportiveActions] = useState<FeelSupportiveAction[]>([]);
  /**
   * Contextual Learning + ARC Urge task, Part A item 3: the scope key
   * actually in effect for THIS visit to supportive_action_choice --
   * resolved once by the loading effect below (positive-feeling key,
   * when that key already has at least one saved action; else the
   * existing negative-feeling feelingKey, unchanged). Every downstream
   * supportive-action call (confirming a new/edited action, the
   * post-timer reload) reads this instead of the raw feelingKey
   * directly, so a session that re-scoped to the positive-feeling key
   * stays consistently scoped there for its own new saves too -- never
   * a mix of the two keys within one practice.
   */
  const [supportiveActionScopeKey, setSupportiveActionScopeKey] = useState<string | null>(null);
  const [selectedSupportiveActionId, setSelectedSupportiveActionId] = useState<string | null>(null);
  const [supportiveActionDraftText, setSupportiveActionDraftText] = useState("");
  const [supportiveActionMinutes, setSupportiveActionMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  const [supportiveActionPerformed, setSupportiveActionPerformed] = useState(false);
  const [supportiveActionTimerRun, setSupportiveActionTimerRun] = useState<FeelSupportiveActionTimerRun | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const encodingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Automatic Preference Learning task: guards goal_feeling's/
   * choose_body_language's own by-likes pre-selection so it only ever
   * runs ONCE per practice, the moment bodyLanguagePrefs has actually
   * finished (re)loading for this step visit -- never re-asserting the
   * winner over a selection the trainee then picked manually
   * themselves while still on the same screen. Reset in
   * resetPerPracticeState() (both restartFlow's own mid-mount restart
   * and finishArcFeelFlow's own cleanup before navigating away), same
   * "per practice, not per component mount" lifetime as every other
   * per-practice flag on this screen.
   */
  const autoSelectedFeelingAppliedRef = useRef(false);
  const autoSelectedBodyLanguageAppliedRef = useRef(false);
  /**
   * ARC Method Upgrade task, Part A: the independent positive sibling
   * of autoSelectedBodyLanguageAppliedRef above, guarding
   * choose_positive_body_language's own single-tier auto-select.
   */
  const autoSelectedPositiveBodyLanguageAppliedRef = useRef(false);
  /**
   * Contextual Learning + ARC Urge task, Part A item 2: same per-
   * practice guard as the two refs above, for encoding's own mantra
   * auto-select (previously missing entirely -- mantra only had a
   * sort, never an auto-select). Reset in resetPerPracticeState()
   * alongside the other two.
   */
  const autoSelectedMantraAppliedRef = useRef(false);
  /**
   * Automatic Preference Learning task: remembers the last
   * supportiveActionCommand value already applied, so a command-
   * watching effect keyed on [supportiveActionCommand, supportiveActionTimerRun]
   * (needed so a cold-start resume, which sets supportiveActionTimerRun
   * asynchronously after this component's first render, still gets a
   * chance to apply it once the run actually loads) never re-applies
   * the SAME command on every subsequent re-render the mutation itself
   * causes (pauseFeelSupportiveActionTimerRun/etc. are pure-function
   * no-ops once already in the target state, but re-calling them on
   * every render would still mean an unbounded AsyncStorage-write loop).
   */
  const appliedSupportiveActionCommandRef = useRef<string | null>(null);

  /** ARC Enjoy task, section 1/7: loaded once on mount, unconditionally -- feeds the "I liked this exercise" toggle on whichever of the two anchors (small-action-timer finished state, manifest pages) this session instance ends up reaching. */
  useEffect(() => {
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setExerciseLikePrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** ARC Enjoy task, section 1/7: the one shared toggle handler for both the Need ARC and ARC Manifest session-level likes -- id is the fixed per-flow string ("need_arc"/"arc_manifest"), category always "exercise_session". */
  async function toggleExerciseSessionLike(id: string) {
    const nextLiked = !isLiked(exerciseLikePrefs, "exercise_session", id);
    const updated = toggleLike(exerciseLikePrefs, "exercise_session", id, nextLiked, new Date().toISOString());
    setExerciseLikePrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Contextual Learning + ARC Urge task, Part C: always a
      // genuinely fresh, task-less session, same "no resumable run,
      // no task lookup, no SavedArcExercise" discipline as ARC Feel's
      // own branch below -- this track's one resumable mechanism is
      // ARC Addiction's own existing waiting-timer shell (a later
      // stage), never this screen's small-action-timer run. The
      // competing-urge gate is forced on by construction
      // (createArcUrgeCapabilitySession itself), never skippable here.
      if (mode === "arc_urge_capability") {
        void clearSupportiveExperienceContext();
        // Contextual Learning + ARC Urge task, Part C step 20 (end-to-
        // end regression): mid_task/before_task's own encoding imagery
        // ("...ממשיך/מתחיל <action>", resolveEncodingCapabilityImageryMantra)
        // needs a real action/task text to reference -- same
        // enjoyActionText-wins-over-task-title derivation Need ARC's
        // own mount effect already uses below, since the ARC Addiction
        // hand-off (a later stage) is fundamentally task-bound (the
        // trainee was mid-task or about to start one when the urge
        // arose) and will pass a real taskId whenever one applies.
        // between_tasks's own imagery never reads firstActionText at
        // all (it reads needAnsweringActionText instead), so this is
        // harmless even when taskId is null for that phase.
        const capabilityTask = taskId ? await getTask(taskId) : null;
        const capabilityActionText = enjoyActionText ?? capabilityTask?.title ?? "";
        let capabilitySession = createArcUrgeCapabilitySession(new Date().toISOString(), taskPhase ?? "between_tasks", skipCompetingUrgeGate ?? false);
        if (capabilityActionText) capabilitySession = setFirstActionText(capabilitySession, capabilityActionText);
        if (!cancelled) {
          setSession(capabilitySession);
          setPhase("flow");
        }
        return;
      }
      // ARC Feel task: always a genuinely fresh, task-less session --
      // never resumes an existing short-action-timer run (ARC Feel
      // never creates one at all: the manifest/short-action tail is
      // excluded entirely for this mode, by construction) and never
      // looks up a task or a task-scoped SavedArcExercise. The one
      // piece of generic mount-time cleanup every OTHER entry point
      // also does (clearing a stale SupportiveExperienceContext) still
      // runs for this mode too.
      if (mode === "feel") {
        void clearSupportiveExperienceContext();
        // Automatic Preference Learning task: a real app kill+relaunch
        // mid-supportive-action-timer must resume into that exact
        // timer, never silently restart the whole adaptive walk --
        // `completedSession` (frozen on the run itself at creation) is
        // what lets this resumed path still correctly save/promote the
        // practice's own SavedArcExercise once the trainee later
        // reaches feedback, exactly as if the app had never closed.
        const existingSupportiveActionRun = await loadFeelSupportiveActionTimerRun();
        if (!cancelled && existingSupportiveActionRun && existingSupportiveActionRun.completedAt === null) {
          setSession(existingSupportiveActionRun.completedSession);
          setFeelingKey(existingSupportiveActionRun.feelingKey);
          setSupportiveActionTimerRun(existingSupportiveActionRun);
          setSupportiveActionPerformed(true);
          setFeedbackLikedComponentKeys(new Set());
          setPendingWholeExerciseLikePromotion(false);
          setTaskComponentPrefs(await loadArcEnjoyPreferences());
          setPhase("supportive_action_timer");
          const status = getFeelSupportiveActionTimerStatus(existingSupportiveActionRun, Date.now());
          void syncFloatingSupportiveActionTimer({
            label: existingSupportiveActionRun.actionText,
            endsAtMs: Date.now() + status.remainingSeconds * 1000,
            paused: status.paused,
          });
          return;
        }
        if (!cancelled) {
          setSession(createArcFeelSession(new Date().toISOString()));
          setPhase("flow");
        }
        return;
      }
      // EntryUpgrade task: a red-button-originated crossover's own
      // resume -- the EXACT paused session, verbatim, never re-derived
      // or restarted; consumed (cleared) the moment it's read, so a
      // later remount of this same screen never re-resumes it a second
      // time. Checked before the existingRun/fresh-session branches
      // below, which this short-circuits entirely when it applies.
      if (resumePausedSession && taskId) {
        const paused = await loadPausedActNowSession(taskId);
        if (!cancelled && paused) {
          await clearPausedActNowSession(taskId);
          setTaskIdentityId((await getTask(taskId))?.taskIdentityId ?? taskId);
          setSession(paused);
          setPhase("flow");
          return;
        }
      }
      const existingRun = await loadActNowSmallActionTimerRun();
      if (!cancelled && existingRun && existingRun.taskId === taskId && existingRun.completedAt === null) {
        setTimerRun(existingRun);
        setPhase("small_action_timer");
        void syncFloatingTertiaryTimer({
          label: "הפעולה הראשונה: " + existingRun.firstActionText,
          endsAtMs: new Date(existingRun.startedAt).getTime() + existingRun.durationMinutes * 60000,
        });
        return;
      }

      // Need ARC: Adaptive Habit Preparation & Task Support task: a
      // genuinely fresh flow start (no resumable short-action-timer run
      // found above) clears any stale SupportiveExperienceContext left
      // over from an unrelated, possibly-abandoned earlier run -- "never
      // leak stale data from a previous exercise run."
      void clearSupportiveExperienceContext();

      // Need ARC is now always task-scoped action-wise: the action is
      // auto-derived from the linked task's own title, never typed in.
      // enjoyActionText (ARC Enjoy's own active "enjoy stage" action,
      // when one is in flight) is more specific than the task's own
      // title, so it wins when both are present; the standalone
      // (task-less) Home-screen entry point simply has no action text
      // at all (resolveEncodingImageryMantra already degrades to "" for
      // a blank firstActionText).
      const task = taskId ? await getTask(taskId) : null;
      if (cancelled) return;
      // Persistent Task Identity task: resolved once here (the mount
      // effect already loads the task) and reused everywhere below,
      // rather than re-resolving per call site.
      const resolvedTaskIdentityId = task?.taskIdentityId ?? taskId;
      setTaskIdentityId(resolvedTaskIdentityId);
      const actionText = enjoyActionText ?? task?.title ?? "";
      let fresh = createActNowSession(taskId, new Date().toISOString(), "task", skipCompetingUrgeGate ?? false);
      if (actionText) fresh = setFirstActionText(fresh, actionText);
      // MethodUnify Stage 6: ARC Act rates ability FIRST, but only when
      // this identity actually configured a required ability level --
      // resolveTaskArcBehaviourSettings/applyAbilityProfileToSession
      // never invent one for an identity that has no ability profile.
      if (resolvedTaskIdentityId) {
        const allBehaviourSettings = await loadTaskArcBehaviourSettings();
        const behaviourSettings = resolveTaskArcBehaviourSettings(allBehaviourSettings, resolvedTaskIdentityId);
        if (behaviourSettings) fresh = applyAbilityProfileToSession(fresh, behaviourSettings);
      }
      if (cancelled) return;

      if (resolvedTaskIdentityId) {
        // Both sources considered (not just need_arc) -- an
        // arc_behaviour-sourced exercise saved for this task is just as
        // reusable here as one saved from Need ARC itself (confirmed
        // working end to end for the "Need ARC" quick hand-off in
        // commit 7ab26f6/v105). The exercise's own fixed settings
        // (feeling/body-language) pre-fill; the adaptive fields
        // (presence/unpleasant-feeling/acceptance) always start blank
        // and are decided fresh this session, per this task's own
        // "separate settings from live emotional state" principle.
        const allExercises = await loadSavedArcExercises();
        const forTask = savedArcExercisesForTask(allExercises, resolvedTaskIdentityId);
        const preferred = resolvePreferredSavedArcExercise(forTask);
        if (!cancelled && preferred) {
          setSession(applySavedArcExerciseToSession(fresh, preferred));
          setPrefillSource(preferred);
          setPhase("flow");
          return;
        }
      }
      if (!cancelled) {
        setSession(fresh);
        setPhase("flow");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId/enjoyActionText are stable route params.
  }, []);

  useEffect(() => {
    if (phase !== "small_action_timer" || !timerRun || timerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [phase, timerRun]);

  /** ARC Urge replacement-action task: the need-answering action's own timer screen ticks live, same as the small-action timer above. */
  useEffect(() => {
    if (phase !== "need_answering_action_timer" || !needAnsweringActionTimerRun || needAnsweringActionTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [phase, needAnsweringActionTimerRun]);

  /** Mirrors the small-action timer's own ticking effect above -- only while a dwell timer is actually running (never while paused/finished), so remaining time stays live without a wasted interval the rest of the time. */
  useEffect(() => {
    if (!dwellTimerRun || dwellTimerRun.pausedAt !== null || dwellTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [dwellTimerRun]);

  /** Resumes an in-flight dwell timer across a cold app restart/background, same "the real timer is the one in storage" discipline as the mount effect's own small-action-timer resume above. */
  useEffect(() => {
    if (!session || session.currentStep !== "dwell_in_sensation") return;
    let cancelled = false;
    (async () => {
      const existing = await loadActNowDwellTimerRun();
      if (!cancelled && existing && existing.taskId === taskId && existing.completedAt === null) {
        setDwellTimerRun(existing);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- taskId is a stable route param.
  }, [session?.currentStep]);

  /** The trainee's own previously-added unpleasant-feeling labels -- loaded only once the trainee actually reaches this step, never speculatively on mount. */
  useEffect(() => {
    if (!session || session.currentStep !== "unpleasant_feeling_name") return;
    let cancelled = false;
    void loadCustomUnpleasantFeelings().then((loaded) => {
      if (!cancelled) setCustomUnpleasantFeelings(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  /** Contextual Learning + ARC Urge task, Part C step 3: the trainee's own previously-added custom need labels -- same "loaded only once this step is actually reached" convention as the unpleasant-feeling effect above. */
  useEffect(() => {
    if (!session || session.currentStep !== "need_selection") return;
    let cancelled = false;
    void loadCustomNeeds().then((loaded) => {
      if (!cancelled) setCustomNeeds(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  /**
   * Contextual Learning + ARC Urge task, Part C step 4: loaded once
   * reaching need_answering_action_choice -- this identified need's own
   * saved actions, with the learned winner (if any) pre-selected (never
   * pre-performed). Its duration is NOT set here -- that happens at the
   * end of the ARC Urge (need_answering_action_duration). Same
   * resolveAutoSelectedNeedAnsweringAction-pre-select convention as the
   * supportive-action effect above, keyed by resolveNeedKey instead of
   * feelingKey.
   */
  useEffect(() => {
    if (!session || session.currentStep !== "need_answering_action_choice") return;
    let cancelled = false;
    const needKey = resolveNeedKey(session.identifiedNeedKey, session.customNeedText);
    void loadNeedAnsweringActions().then((all) => {
      if (cancelled) return;
      const forNeed = needAnsweringActionsForNeed(all, needKey);
      setNeedAnsweringActions(forNeed);
      const winner = resolveAutoSelectedNeedAnsweringAction(forNeed);
      if (winner) setSelectedNeedAnsweringActionId(winner.id);
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  /** Picking an existing saved need-answering action deselects any in-progress "define a new one" draft -- same mutual-exclusivity convention as selectExistingSupportiveAction above. */
  function selectExistingNeedAnsweringAction(action: NeedAnsweringAction) {
    setSelectedNeedAnsweringActionId(action.id);
    setNeedAnsweringActionDraftText("");
  }

  function updateNeedAnsweringActionDraftText(text: string) {
    setNeedAnsweringActionDraftText(text);
    if (text.trim()) setSelectedNeedAnsweringActionId(null);
  }

  /**
   * Contextual Learning + ARC Urge task, Part C step 4: "אישור"
   * (confirm) -- resolves whichever action is currently selected (an
   * existing saved one, or a brand-new one typed into the draft field),
   * PERSISTS it ("new
   * actions save in context of the chosen need," per spec) with its
   * own usage left untouched, then only sets the session's selection
   * fields and advances -- never incrementNeedAnsweringActionUsage,
   * never a timer, never syncFloatingTertiaryTimer. Mirrors
   * startFeelSupportiveActionTimer's own "resolve existing-or-new,
   * persist" half exactly, deliberately stopping there.
   */
  async function confirmNeedAnsweringActionChoice() {
    if (!session) return;
    const existing = selectedNeedAnsweringActionId ? needAnsweringActions.find((action) => action.id === selectedNeedAnsweringActionId) ?? null : null;
    const trimmedDraft = needAnsweringActionDraftText.trim();
    if (!existing && !trimmedDraft) return;
    const nowIso = new Date().toISOString();
    const needKey = resolveNeedKey(session.identifiedNeedKey, session.customNeedText);
    const action = existing ?? createNeedAnsweringAction(generateNeedAnsweringActionId(), needKey, trimmedDraft, NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS, nowIso);

    const allActions = await loadNeedAnsweringActions();
    const updatedAll = upsertNeedAnsweringActionInList(allActions, action);
    await saveNeedAnsweringActions(updatedAll);
    setNeedAnsweringActions(needAnsweringActionsForNeed(updatedAll, needKey));

    updateSession((current) => advanceActNowSession(setNeedAnsweringActionChoice(current, action.id, action.text)));
  }

  /**
   * ARC Enjoy task, section 1/6: loaded only once the trainee actually
   * reaches one of these two steps -- never speculatively on mount,
   * same convention as unpleasant_feeling_name's own effect above.
   * Feeds renderChooseBodyLanguage's own sortByPreferenceBoost wrap
   * AND (Likes Stage 4) renderGoalFeeling's own task-scoped
   * sortScopedByPreferenceBoost call -- the same one flat preference
   * list backs both the plain, global "body_language" category and
   * the new per-identity "task_body_language"/"task_positive_feeling"
   * categories, so one load covers every consumer; reloaded fresh
   * every time either step is (re-)entered, so a like recorded on the
   * feedback phase of an EARLIER practice this session is already
   * reflected next time.
   */
  useEffect(() => {
    if (
      !session ||
      (session.currentStep !== "choose_body_language" && session.currentStep !== "goal_feeling" && session.currentStep !== "choose_positive_body_language")
    )
      return;
    let cancelled = false;
    const enteringStep = session.currentStep;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (cancelled) return;
      setBodyLanguagePrefs(loaded);
      // Automatic Preference Learning task: PRE-SELECTS the single
      // strongest learned option the moment this step's own
      // preferences have actually finished loading -- the selection
      // screen itself is NEVER skipped (per the user's own explicit
      // decision): this only changes what starts out checked when the
      // screen renders, same as resolveArcFeelKeyAndPrefill's own
      // mount-time SavedArcExercise prefill already does. Guarded to
      // run at most once per practice (the refs below), so a trainee
      // who taps a different chip before this resolves, or afterward,
      // is never overridden back to the auto-pick.
      if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {
        autoSelectedFeelingAppliedRef.current = true;
        if (mode === "arc_urge_capability") {
          // Contextual Learning + ARC Urge task, Part C step 5: the
          // capability track's own flat/unscoped tier, against its own
          // CAPABILITY_FEELINGS catalog -- this track has no
          // unpleasant-feeling concept at all, so neither the negative-
          // feeling nor the task-identity tier below is ever reachable
          // for it (session.unpleasantFeelingName/taskIdentityId stay
          // null throughout), same as renderGoalFeeling's own mode
          // split.
          const winner = resolveAutoSelectedByPreference(CAPABILITY_FEELINGS, loaded, "urge_capability_positive_feeling", (entry) => entry.key);
          if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));
        } else if (mode === "arc_urge_acceptance") {
          // Contextual Learning + ARC Urge task, Part D step 5: the
          // acceptance track's own single scoped tier --
          // urge_acceptance_positive_feeling, scoped by this session's
          // own self-criticism feelingKey (always resolved by the time
          // goal_feeling is reachable -- both paths that reach it pass
          // through resolveArcFeelKeyAndPrefill first, same as ARC
          // Feel's own feelingKey). No further fallback tier (spec: "if
          // there's no ranking either, leave it to the user").
          const winner = feelingKey
            ? resolveScopedAutoSelectedByPreference(SELF_ACCEPTANCE_FEELINGS, loaded, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)
            : null;
          if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));
        } else {
          // Likes > ARC Behaviour's own saved initial preference (an
          // existing SavedArcExercise mount-time prefill may already have
          // set selectedFeeling) > nothing -- likes are stronger, more
          // specific evidence, so a winner here always overrides whatever
          // the prefill left, exactly per spec's own fallback order.
          //
          // Contextual Learning + ARC Urge task, Part A item 1: the
          // negative-feeling -> positive-feeling tier is now the FIRST
          // tier tried for Need ARC too, not just ARC Feel -- Need ARC
          // already sets session.unpleasantFeelingName on the
          // "has_feeling" path (via unpleasant_feeling_name), it was just
          // never read for this purpose before. feelingKey (feel mode) is
          // resolved once ahead of time by resolveArcFeelKeyAndPrefill;
          // for task mode there is no such state, so the key is derived
          // directly from the session's own field, falling back to the
          // general bucket exactly like ARC Feel's own "strengthen
          // positive, no name ever given" path already does.
          const negativeFeelingKey = mode === "feel" ? feelingKey : resolveArcFeelKey(session.unpleasantFeelingName);
          const negativeFeelingWinner = negativeFeelingKey
            ? resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "feel_positive_feeling", { kind: "feeling", id: negativeFeelingKey }, (entry) => entry.key)
            : null;
          const winner =
            negativeFeelingWinner ?? (taskIdentityId ? resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key) : null);
          if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));
        }
      }
      if (enteringStep === "choose_body_language" && !autoSelectedBodyLanguageAppliedRef.current) {
        autoSelectedBodyLanguageAppliedRef.current = true;
        updateSession((current) => {
          // "Only if not already chosen" (the ARC Feel algorithm's own
          // step 9 wording) -- body language is multi-select, so unlike
          // positive feeling above, a winner here never overrides an
          // existing selection (e.g. one already made during dwelling).
          if (current.selectedBodyLanguageOptionIds.length > 0) return current;
          const eligibleOptions = resolveEligibleBodyLanguageOptions(current.contractionRegions);
          // ARC Method Upgrade task, Part A: this step is now reached
          // ONLY on the regulation (dwelling) branch, where a positive
          // feeling is never yet known -- the posfeel_body_language
          // tier that used to be tried here moved wholesale to
          // choose_positive_body_language below. The negative-feeling
          // tier now applies for mode "task" too (previously
          // feel-mode-only), matching renderGoalFeeling's own
          // negativeFeelingKey resolution one step later.
          const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(current.unpleasantFeelingName);
          const winner =
            (negativeFeelingKey ? resolveScopedAutoSelectedByPreference(eligibleOptions, loaded, "feel_body_language", { kind: "feeling", id: negativeFeelingKey }, (option) => option.id) : null) ??
            (taskIdentityId ? resolveScopedAutoSelectedByPreference(eligibleOptions, loaded, "task_body_language", { kind: "task", id: taskIdentityId }, (option) => option.id) : null) ??
            resolveAutoSelectedByPreference(eligibleOptions, loaded, "body_language", (option) => option.id);
          return winner ? toggleBodyLanguageOption(current, "regulation", winner.id) : current;
        });
      }
      if (enteringStep === "choose_positive_body_language" && !autoSelectedPositiveBodyLanguageAppliedRef.current) {
        autoSelectedPositiveBodyLanguageAppliedRef.current = true;
        updateSession((current) => {
          if (current.selectedPositiveBodyLanguageOptionIds.length > 0) return current;
          const eligibleOptions = resolveEligibleBodyLanguageOptions(current.contractionRegions);
          // ARC Method Upgrade task, Part A: a single tier only --
          // posfeel_body_language, scoped by the positive feeling just
          // chosen at goal_feeling (always known by the time this step
          // is reached). No further fallback tier, matching the
          // approved plan's own single-tier spec.
          const winner = resolveScopedAutoSelectedByPreference(
            eligibleOptions,
            loaded,
            "posfeel_body_language", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(current.selectedFeeling, current.customFeelingText) },
            (option) => option.id
          );
          return winner ? toggleBodyLanguageOption(current, "positive", winner.id) : current;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  /**
   * ARC Act Restructure task: mode "task" has no "imagery" content of
   * its own left at "encoding" any more (it moved into the new
   * ability-rating tail) -- with no positive feeling reinforced either
   * (shouldSkipFeelingEncoding), there is now genuinely NOTHING left
   * to show at this step for this mode (no mantra question, no
   * spreading, no imagery). Rather than render an empty circle, skip
   * straight into the new tail the moment this step is reached, same
   * "never freeze/never show a blank screen" discipline as
   * handleCircleAdvance's own stuck-flow fix.
   */
  useEffect(() => {
    if (!session || session.currentStep !== "encoding" || session.mode !== "task" || !shouldSkipFeelingEncoding(session)) return;
    void advanceTaskPastEncoding();
  }, [session?.currentStep, session?.mode]);

  /**
   * Presence/Encoding Upgrade task, Part B: loaded once reaching
   * `encoding` -- the shared, UNSCOPED mantra history (arc/arcMantra.ts)
   * plus the full preference list, same per-step-load convention as
   * bodyLanguagePrefs above (reloaded fresh every time, so a like
   * recorded on an earlier practice this session is already reflected
   * in this encoding's own ranking). "mantra_selection" is always the
   * FIRST sub-phase of "encoding" (see encodingPhase's own default and
   * restartFlow's reset), so loading on currentStep alone is enough --
   * no separate encodingPhase dependency needed.
   */
  useEffect(() => {
    if (!session || session.currentStep !== "encoding") return;
    let cancelled = false;
    Promise.all([loadArcMantras(), loadArcEnjoyPreferences()]).then(([mantras, prefs]) => {
      if (cancelled) return;
      setArcMantras(mantras);
      setMantraPrefs(prefs);
      // Contextual Learning + ARC Urge task, Part A item 2: mantra
      // previously only had a SORT (sortByPreferenceBoost below), never
      // an auto-select -- this fixes that asymmetry with
      // feeling/body-language, which both already pre-select. Tier 1
      // (posfeel_mantra, keyed by the positive feeling actually chosen
      // this session) is tried ONLY when that feeling is already known
      // -- naturally absent on Need ARC's "has_feeling" path reached
      // without ever choosing to strengthen a positive feeling, which
      // simply falls through to tier 2 (the existing plain, unscoped
      // "mantra" category) with no special-casing needed.
      if (!autoSelectedMantraAppliedRef.current) {
        autoSelectedMantraAppliedRef.current = true;
        const hasPositiveFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());
        const positiveFeelingWinner = hasPositiveFeeling
          ? resolveScopedAutoSelectedByPreference(
              mantras,
              prefs,
              "posfeel_mantra", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText) },
              (mantra) => mantra.id
            )
          : null;
        // ARC Method Upgrade task, Part B: the SAME task_mantra tier
        // the mantraOptions sort below also uses -- tried only when no
        // positive feeling is known AND a real taskIdentityId exists
        // (mode "task" only; never an artificial link to an unchosen
        // feeling).
        const taskMantraWinner =
          !hasPositiveFeeling && mode === "task" && taskIdentityId
            ? resolveScopedAutoSelectedByPreference(mantras, prefs, "task_mantra", { kind: "task", id: taskIdentityId }, (mantra) => mantra.id)
            : null;
        const winner = positiveFeelingWinner ?? taskMantraWinner ?? resolveAutoSelectedByPreference(mantras, prefs, "mantra", (mantra) => mantra.id);
        if (winner) setSelectedMantraId(winner.id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  /**
   * Automatic Preference Learning task: loaded once reaching
   * supportive_action_choice -- this feeling's own saved supportive
   * actions, with the learned winner (if any) pre-selected (never
   * pre-STARTED) and its own saved duration pre-filled, editable. The
   * selection screen itself is never skipped, per the user's own
   * explicit decision.
   */
  useEffect(() => {
    if (phase !== "supportive_action_choice" || !feelingKey) return;
    let cancelled = false;
    void loadFeelSupportiveActions().then((all) => {
      if (cancelled) return;
      // Contextual Learning + ARC Urge task, Part A item 3: try the
      // positive-feeling key first -- only when that key already has
      // at least one saved action, so a trainee's existing,
      // negative-feeling-scoped history is never hidden the very first
      // time a given positive feeling is chosen. Falls back to the
      // existing negative-feeling feelingKey otherwise, unchanged.
      const positiveFeelingKey =
        session && (session.selectedFeeling || session.customFeelingText?.trim())
          ? resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText)
          : null;
      const positiveFeelingActions = positiveFeelingKey ? feelSupportiveActionsForFeeling(all, positiveFeelingKey) : [];
      const effectiveKey = positiveFeelingActions.length > 0 ? positiveFeelingKey! : feelingKey;
      setSupportiveActionScopeKey(effectiveKey);
      const forFeeling = effectiveKey === positiveFeelingKey ? positiveFeelingActions : feelSupportiveActionsForFeeling(all, effectiveKey);
      setFeelSupportiveActions(forFeeling);
      const winner = resolveAutoSelectedSupportiveAction(forFeeling);
      if (winner) {
        setSelectedSupportiveActionId(winner.id);
        setSupportiveActionMinutes(winner.durationMinutes);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [phase, feelingKey]);

  /**
   * Automatic Preference Learning task: applies a floating-overlay tap
   * (archi://arc-feel?supportiveActionCommand=pause|resume|finish),
   * whether this screen was already alive (warm navigation -- new
   * params land on the SAME mounted instance, never a remount) or just
   * cold-started (supportiveActionTimerRun is set asynchronously by the
   * mount effect's own resume branch, so this effect's dependency on it
   * -- not just on supportiveActionCommand -- is what lets it still
   * fire once that run actually loads).
   */
  useEffect(() => {
    if (!supportiveActionCommand || !supportiveActionTimerRun) return;
    if (appliedSupportiveActionCommandRef.current === supportiveActionCommand) return;
    appliedSupportiveActionCommandRef.current = supportiveActionCommand;
    if (supportiveActionCommand === "pause") pauseFeelSupportiveAction();
    else if (supportiveActionCommand === "resume") resumeFeelSupportiveAction();
    else if (supportiveActionCommand === "finish") void finishFeelSupportiveActionEarly();
  }, [supportiveActionCommand, supportiveActionTimerRun]);

  useEffect(() => {
    return () => {
      if (encodingTimeoutRef.current) clearTimeout(encodingTimeoutRef.current);
    };
  }, []);

  function updateSession(mutator: (current: ActNowSessionState) => ActNowSessionState) {
    setSession((current) => (current ? mutator(current) : current));
  }

  /**
   * ARC Feel task: the one place feelingKey is ever resolved and a
   * matching preferred feeling-scoped SavedArcExercise (if any) is
   * applied -- called from BOTH of the two points a feel-mode session
   * can first learn its scoping key: `unpleasant_feeling_check`'s own
   * "strengthen a positive feeling" answer (which skips naming
   * entirely, landing on the general bucket) and `unpleasant_feeling_name`'s
   * own "continue" (which may carry a real name, or still land on the
   * general bucket via "לא יודע"/skip). Mirrors the mount effect's own
   * task-mode prefill exactly, just triggered reactively instead of at
   * mount, since ARC Feel has no task to resolve a scoping key from
   * up front. The trainee can always change the prefill afterward --
   * this never locks the session to the saved exercise's own settings.
   */
  async function resolveArcFeelKeyAndPrefill(advanced: ActNowSessionState) {
    const key = resolveArcFeelKey(advanced.unpleasantFeelingName);
    setFeelingKey(key);
    // Contextual Learning + ARC Urge task, Part D step 5: the
    // self-acceptance track shares this exact same feelingKey
    // resolution (its own self-criticism feeling label, via the
    // identical resolveArcFeelKey) -- needed so supportive_action_choice's
    // own loading effect and the goal_feeling auto-select/sort tiers
    // below have a key to scope by. The whole-exercise SavedArcExercise
    // prefill below stays ARC-Feel-only -- never mentioned for this
    // track, and reusing it would create "arc_feel"-sourced saved
    // exercises under a track that never offers one.
    if (mode !== "feel") {
      setSession(advanced);
      return;
    }
    const allExercises = await loadSavedArcExercises();
    const preferred = resolvePreferredSavedArcExercise(savedArcExercisesForFeeling(allExercises, key));
    if (preferred) {
      setSession(applySavedArcExerciseToSession(advanced, preferred));
      setPrefillSource(preferred);
    } else {
      setSession(advanced);
    }
  }

  /** Resets every per-practice duration-stepper/ARC-Manifest state fresh -- called at the start of every new flow instance, so a prior practice's chosen short-action/dwell duration or drawn-behavior/manifest-choice never carries over to this one. */
  function resetPerPracticeState() {
    setEligibleManifests([]);
    setManifestStepState(null);
    setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
    setDwellDurationMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
    autoSelectedFeelingAppliedRef.current = false;
    autoSelectedBodyLanguageAppliedRef.current = false;
    autoSelectedPositiveBodyLanguageAppliedRef.current = false;
    autoSelectedMantraAppliedRef.current = false;
    setMidExerciseLikedComponentKeys(new Set());
    setSupportiveActionScopeKey(null);
    setSelectedSupportiveActionId(null);
    setSupportiveActionDraftText("");
    setSupportiveActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
    setSupportiveActionPerformed(false);
    appliedSupportiveActionCommandRef.current = null;
    setSelectedNeedAnsweringActionId(null);
    setNeedAnsweringActionDraftText("");
    setNeedAnsweringActionDurationSeconds(NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS);
  }

  /**
   * The one way out of the adaptive step graph -- called both at the
   * natural end of `encoding` (skipManifest: false, so ARC Manifest is
   * still offered when eligible) and from the two "ready for action"
   * early exits (unpleasant_feeling_check's 3rd option,
   * acceptance_choice's 1st option -- skipManifest: true, since
   * ARC Manifest is only ever offered after encoding, which an early
   * exit by definition never reaches). `sessionOverride` lets an early
   * exit's own button handler pass the just-computed session directly
   * (it already called setSession itself) rather than relying on the
   * `session` state variable's own React-batched update to have landed
   * by the time this runs.
   */
  async function finishFlow({ skipManifest, sessionOverride }: { skipManifest: boolean; sessionOverride?: ActNowSessionState }) {
    const current = sessionOverride ?? session;
    if (!current) return;
    const nowIso = new Date().toISOString();
    const completed = completeActNowSession(current, nowIso);
    setSession(completed);

    // Need ARC / ARC Focus / ARC Behaviour Expansion task, section 8:
    // every completed Need ARC run captures the ONE shared feeling/
    // body-language context, so ARC Focus/ARC Behaviour's own
    // Need-ARC hand-off (Stages 5/6) can carry it forward instead of
    // re-asking.
    const capturedContext = captureSupportiveExperienceContextFromActNowSession(completed, { kind: "need_arc", taskId }, generateSupportiveExperienceContextId(), nowIso);
    await saveSupportiveExperienceContext(capturedContext);

    if (returnTo === "arc_focus" && arcFocusPracticeId) {
      // Re-tag to the "arc_focus" origin right before navigating, so
      // ArcFocusLiveScreen's own strict origin-match lookup (never a
      // blind reuse of whatever happens to be in the single shared
      // slot) finds exactly this run, never a stale/unrelated one.
      await saveSupportiveExperienceContext(
        retagSupportiveExperienceContextOrigin(capturedContext, { kind: "arc_focus", practiceId: arcFocusPracticeId, taskId }, nowIso)
      );
      router.replace({ pathname: "/tasks/[id]/arc-focus", params: { id: taskId ?? STANDALONE_ARC_TASK_ID, arcFocusPracticeId } });
      return;
    }

    if (returnTo === "arc_behaviour" && taskId) {
      // Same re-tag-before-navigating discipline as the "arc_focus"
      // branch above, so ArcBehaviourLiveScreen's own strict
      // origin-match lookup finds exactly this run. ARC Behaviour is
      // always task-scoped (never standalone), so no sentinel fallback
      // is needed here.
      await saveSupportiveExperienceContext(retagSupportiveExperienceContextOrigin(capturedContext, { kind: "arc_behaviour", taskId }, nowIso));

      // Bug fix: the "Need ARC" quick hand-off button on ARC Behaviour's
      // own "choice" phase only ever captured the lightweight
      // SupportiveExperienceContext above (feeling + body-language
      // only) -- the trainee's actual filled-in action/mantra/body-scan
      // content from THIS completed Need ARC run was discarded,
      // leaving nothing for ArcBehaviourLiveScreen's own saved-exercise
      // store (and therefore nothing for this task's Need ARC entry to
      // ever auto-offer later). This is the quick-hand-off counterpart
      // to ArcBehaviourLiveScreen.tsx's own finishBuilderAndStartImagery
      // (the "תרגיל מותאם אישית" manual-builder path) -- same capture,
      // same store, reusing/updating the ONE record this hand-off
      // itself produces for this task (identified by componentStepIds
      // === null, distinct from any manually-built record, which
      // always carries a real, even if empty, array) rather than
      // accumulating a near-duplicate every time "Need ARC" is tapped
      // again from ARC Behaviour.
      const behaviourSession = await loadArcBehaviourSession();
      if (behaviourSession && behaviourSession.taskId === taskId) {
        const allExercises = await loadSavedArcExercises();
        const existingHandoffExercise = savedArcExercisesForTask(allExercises, taskIdentityId ?? taskId).find(
          (exercise) => exercise.source === "arc_behaviour" && exercise.componentStepIds === null
        );
        const capturedExercise = createSavedArcExerciseFromSession(completed, existingHandoffExercise?.id ?? generateSavedArcExerciseId(), "arc_behaviour", nowIso, {
          taskId: taskIdentityId ?? taskId,
          triggerText: behaviourSession.triggerText,
          reactionText: behaviourSession.reactionText,
          componentStepIds: null,
        });
        const finalExercise = existingHandoffExercise
          ? { ...capturedExercise, liked: existingHandoffExercise.liked, usageCount: existingHandoffExercise.usageCount + 1, createdAt: existingHandoffExercise.createdAt }
          : capturedExercise;
        await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, finalExercise));
      }

      router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId } });
      return;
    }

    // Contextual Learning + ARC Urge task, Part C step 7 / ARC Urge
    // replacement-action task: this track's own post-encoding tail -- no
    // ARC Manifest, no Need ARC's own first-action timer. In EVERY task
    // phase, when the trainee chose (never skipped) a need-answering
    // action together with the need, the end of the ARC Urge is where
    // its timer is set (minutes + seconds) and then run -- BEFORE
    // feedback, so the action's own like row can appear on the SAME
    // feedback screen once it's actually been performed. A skip has
    // nothing left to perform -- straight to feedback.
    if (mode === "arc_urge_capability") {
      if (await openNeedAnsweringActionDurationPhase(completed)) return;
      setFeedbackLikedComponentKeys(new Set());
      setPendingWholeExerciseLikePromotion(false);
      setTaskComponentPrefs(await loadArcEnjoyPreferences());
      setPhase("feedback");
      return;
    }

    // Likes Stage 4 (Persistent Task Identity task, spec section 8):
    // a short, always-shown "מה עזר לך בתרגיל?" feedback phase, reached
    // on every ordinary completion path (both the natural end of
    // encoding, and the two "ready for action" early exits above --
    // neither of which set `returnTo`) but NEVER on the two `returnTo`
    // hand-off branches above, which both already returned before this
    // point. `skipManifest` is remembered so continuePastFeedback below
    // (reached once the trainee presses "continue" there) still skips
    // ARC Manifest for an early exit, exactly as this function itself
    // used to decide immediately.
    setSkipManifestAfterFeedback(skipManifest);
    setFeedbackLikedComponentKeys(new Set());
    setPendingWholeExerciseLikePromotion(false);
    setTaskComponentPrefs(await loadArcEnjoyPreferences());
    // Automatic Preference Learning task: ARC Feel's own tail inserts
    // the supportive-action offer here, before feedback -- never for
    // mode === "task" (Need ARC's own short_action_duration/
    // small_action_timer/ARC-Manifest tail is completely unaffected by
    // this branch and is reached from a different button entirely, on
    // the feedback screen itself). Contextual Learning + ARC Urge task,
    // Part D step 5: the self-acceptance track shares this exact same
    // tail -- "standard ARC Feel structure" per spec -- reusing
    // feelSupportiveAction.ts's own mechanism unchanged.
    // ARC Urge replacement-action task: a competing urge handled inline
    // inside a Need ARC task session (hasCompetingUrge) gets the same
    // end-of-ARC-Urge replacement-action timer, before the task's own
    // unchanged feedback/ARC-Manifest/short-action tail.
    if (mode === "task" && completed.hasCompetingUrge && (await openNeedAnsweringActionDurationPhase(completed))) return;
    setPhase(mode === "feel" || mode === "arc_urge_acceptance" ? "supportive_action_choice" : "feedback");
  }

  /**
   * ARC Urge replacement-action task: if a need-answering action was
   * chosen (never skipped) together with the need, opens the end-of-ARC-
   * Urge duration screen, pre-filled with that action's own last-used
   * duration, and returns true. Returns false (nothing to perform) when
   * no action was chosen.
   */
  async function openNeedAnsweringActionDurationPhase(completed: ActNowSessionState): Promise<boolean> {
    if (!completed.needAnsweringActionId || completed.needAnsweringActionSkipped) return false;
    const allActions = await loadNeedAnsweringActions();
    const target = allActions.find((action) => action.id === completed.needAnsweringActionId);
    setNeedAnsweringActionDurationSeconds(target?.durationSeconds ?? NEED_ANSWERING_ACTION_DEFAULT_DURATION_SECONDS);
    setPhase("need_answering_action_duration");
    return true;
  }

  /**
   * "התחל" on need_answering_action_duration: remembers the chosen
   * duration on the action itself (pre-filled next time), bumps its
   * usage (it's actually being performed now), and starts the timer.
   */
  async function startNeedAnsweringActionTimer() {
    if (!session || !session.needAnsweringActionId) return;
    const nowIso = new Date().toISOString();
    const durationSeconds = needAnsweringActionDurationSeconds;
    const allActions = await loadNeedAnsweringActions();
    const target = allActions.find((action) => action.id === session.needAnsweringActionId);
    if (target) {
      const used = { ...incrementNeedAnsweringActionUsage(target, nowIso), durationSeconds };
      await saveNeedAnsweringActions(upsertNeedAnsweringActionInList(allActions, used));
    }
    const run = createNeedAnsweringActionTimerRun(session.needAnsweringActionId, durationSeconds, nowIso, session.needAnsweringActionText ?? "");
    await saveNeedAnsweringActionTimerRun(run);
    setNeedAnsweringActionTimerRun(run);
    setNow(Date.now());
    setPhase("need_answering_action_timer");
    void syncFloatingTertiaryTimer({
      label: run.actionText,
      endsAtMs: new Date(run.startedAt).getTime() + resolveNeedAnsweringActionTimerRunTotalSeconds(run) * 1000,
    });
  }

  /**
   * Likes Stage 4 / ARC Feel task: the one shared handler for every
   * "like" row remaining on the feedback phase -- the positive feeling
   * used, and the whole-exercise like (componentId "need_arc", same
   * fixed id the now-removed small_action_timer toggle used to use, so
   * a pre-Stage-4 preference entry under the OLD, non-task-scoped
   * "exercise_session"/"need_arc" pair is simply never read again,
   * never migrated -- a fresh per-identity/per-feeling count starts at
   * 0, which is the correct, harmless "no preference signal yet"
   * state). ARC Method Upgrade task, Part A/B: the body-language and
   * mantra rows that used to also go through this handler are gone --
   * those likes are now given in context, mid-exercise, never re-asked
   * here (see handleLikeRegulationBodyLanguage/handleLikePositiveBodyLanguage/
   * handleLikePersonalMantra above). Gated by `feedbackLikedComponentKeys`
   * so a repeated tap on the SAME component, within this one practice,
   * never double-increments -- "one like per component per practice."
   * Branches on whether the category is one of the task-scoped ones
   * or one of the feel-scoped ones, to pick the matching wrapper +
   * scoping key (taskIdentityId/feelingKey) -- both
   * read/write the exact same underlying ArcEnjoyPreference[] list,
   * never a second storage mechanism.
   */
  async function handleFeedbackLike(
    category: "task_positive_feeling" | "task_exercise_session" | "feel_positive_feeling" | "feel_exercise_session" | "urge_capability_positive_feeling" | "urge_acceptance_positive_feeling",
    componentId: string
  ) {
    const key = `${category}:${componentId}`;
    if (feedbackLikedComponentKeys.has(key)) return;
    const nowIso = new Date().toISOString();
    let updated: ArcEnjoyPreference[];
    let likeCount: number;
    if (category === "urge_capability_positive_feeling") {
      // Contextual Learning + ARC Urge task, Part A: the capability
      // track's own emotional-context like is deliberately UNSCOPED
      // (never task/feeling-scoped like the categories below) -- the
      // plain, unscoped incrementPreference directly (taskComponentPrefs
      // already holds the full, unscoped ArcEnjoyPreference[] list at
      // the React-state level; only the WRAPPER functions below add a
      // scoping prefix).
      updated = incrementPreference(taskComponentPrefs, category, componentId, nowIso);
      likeCount = resolvePreference(updated, category, componentId)?.likeCount ?? 0;
    } else if (category === "feel_positive_feeling" || category === "feel_exercise_session" || category === "urge_acceptance_positive_feeling") {
      // ARC Urge self-acceptance's own positive-feeling like reuses
      // this exact wrapper too, scoped by that track's own
      // negative/self-criticism feeling key -- same resolveArcFeelKey
      // convention as ARC Feel's feelingKey, just a separate category
      // so the two tracks' rankings never mix.
      if (!feelingKey) return;
      updated = incrementScopedPreference(taskComponentPrefs, category, { kind: "feeling", id: feelingKey }, componentId, nowIso);
      likeCount = resolveScopedPreferenceLikeCount(updated, category, { kind: "feeling", id: feelingKey }, componentId);
    } else {
      if (!taskIdentityId) return;
      updated = incrementScopedPreference(taskComponentPrefs, category, { kind: "task", id: taskIdentityId }, componentId, nowIso);
      likeCount = resolveScopedPreferenceLikeCount(updated, category, { kind: "task", id: taskIdentityId }, componentId);
    }
    setTaskComponentPrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));
    if ((category === "task_exercise_session" || category === "feel_exercise_session") && likeCount === 2) {
      // "a SECOND like (on a repeat of the same exercise) = promote to
      // 'preferred exercise'" -- no SavedArcExercise exists yet for
      // THIS run at feedback time (startSmallActionTimer/finishArcFeelFlow
      // below are the only two places that create/update it), so this
      // only sets a flag; whichever of those two this mode actually
      // reaches consumes it the moment that record actually exists.
      setPendingWholeExerciseLikePromotion(true);
    }
  }

  function continuePastFeedback() {
    void continuePastFeedbackAsync();
  }

  /**
   * ARC Feel task: feel-mode's own counterpart of continuePastFeedback
   * -- never offers ARC Manifest or the short-action timer (ARC Feel
   * has no action to perform), so this is simply the end of the
   * exercise. Creates/updates this run's own feeling-scoped
   * SavedArcExercise (mirroring startSmallActionTimer's exact
   * "unedited reuse vs. diverged vs. fresh" logic, source "arc_feel",
   * scoped by feelingKey instead of a task) and consumes
   * pendingWholeExerciseLikePromotion the same way, then simply
   * navigates back -- no new screen, no forced next step.
   */
  async function finishArcFeelFlow() {
    if (session && feelingKey) {
      const nowIso = new Date().toISOString();
      const unedited = prefillSource !== null && JSON.stringify(resolveComparableExerciseFields(session)) === JSON.stringify(resolveComparableExerciseFields(prefillSource));
      const allExercises = await loadSavedArcExercises();
      let updated: SavedArcExercise;
      if (unedited && prefillSource) {
        updated = incrementSavedArcExerciseUsage(prefillSource, nowIso);
      } else if (prefillSource) {
        const refreshed = createSavedArcExerciseFromSession(session, prefillSource.id, "arc_feel", nowIso, { feelingKey });
        updated = { ...refreshed, liked: prefillSource.liked, usageCount: prefillSource.usageCount, createdAt: prefillSource.createdAt };
      } else {
        updated = createSavedArcExerciseFromSession(session, generateSavedArcExerciseId(), "arc_feel", nowIso, { feelingKey });
      }
      if (pendingWholeExerciseLikePromotion) {
        updated = setSavedArcExerciseLiked(updated, true, nowIso);
        setPendingWholeExerciseLikePromotion(false);
      }
      await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updated));
    }
    resetPerPracticeState();
    router.back();
  }

  /**
   * Part E: writes the single-slot AddictionUrgeHandoff record
   * live/ArcAddictionSessionScreen.tsx reads once it regains focus,
   * then replaces (never pushes back onto) this route with
   * "/arc-addiction/session" -- the one exit point both
   * finishArcUrgeCapabilityFlow/finishArcUrgeAcceptanceFlow (a normal
   * completion) AND the "exit anytime" affordance below (an early
   * abandon, skipped: true) funnel into whenever returnTo ===
   * "arc_addiction". `reaction` carries the acceptance track's own
   * self-criticism naming forward (null for the capability track,
   * which has no equivalent concept) -- the closest bridge to the old
   * mini-ARC's own "name_reaction" step this structurally different
   * engine can offer.
   */
  async function exitToArcAddiction(skipped: boolean) {
    await saveArcAddictionUrgeHandoff({
      kind: mode === "arc_urge_capability" ? "capability" : "acceptance",
      skipped,
      reaction: mode === "arc_urge_acceptance" ? session?.unpleasantFeelingName ?? null : null,
      completedAt: new Date().toISOString(),
    });
    void syncFloatingTertiaryTimer(null);
    resetPerPracticeState();
    router.replace("/arc-addiction/session");
  }

  /**
   * Contextual Learning + ARC Urge task, Part C step 7: the capability
   * track's own counterpart of finishArcFeelFlow -- reached from the
   * feedback screen's own continue button. No ARC Manifest, no
   * SavedArcExercise (this track's own reusable-template mechanism is
   * ARC Addiction's existing episode log, this stage's own wiring,
   * never this screen's own store). Part E: returnTo === "arc_addiction"
   * is the ONLY caller that ever sets it for this mode -- exits via the
   * hand-off above instead of a plain router.back().
   */
  function finishArcUrgeCapabilityFlow() {
    if (returnTo === "arc_addiction") {
      void exitToArcAddiction(false);
      return;
    }
    void syncFloatingTertiaryTimer(null);
    resetPerPracticeState();
    router.back();
  }

  /**
   * Contextual Learning + ARC Urge task, Part D step 5: the
   * self-acceptance track's own counterpart of finishArcFeelFlow --
   * reached from the feedback screen's own continue button. No ARC
   * Manifest, no SavedArcExercise save/prefill (that whole-exercise
   * mechanism is ARC-Feel-only, never mentioned for this track) --
   * otherwise the exact same tail shape, since this track shares
   * finishArcFeelFlow's own supportive_action_choice/_timer mechanism
   * unchanged, and that tail already clears its own floating sync
   * before ever reaching feedback. Part E: same returnTo === "arc_addiction"
   * exit as finishArcUrgeCapabilityFlow above.
   */
  function finishArcUrgeAcceptanceFlow() {
    if (returnTo === "arc_addiction") {
      void exitToArcAddiction(false);
      return;
    }
    resetPerPracticeState();
    router.back();
  }

  /** "סיימתי" on the need-answering-action timer phase -- pause-free, same convention as finishSmallActionTimerEarly. */
  async function finishNeedAnsweringActionTimerEarly() {
    if (!needAnsweringActionTimerRun) return;
    const finished = finishNeedAnsweringActionTimerRunEarly(needAnsweringActionTimerRun, new Date().toISOString());
    setNeedAnsweringActionTimerRun(finished);
    await clearNeedAnsweringActionTimerRun();
    void syncFloatingTertiaryTimer(null);
  }

  /**
   * "המשך למשוב" once the need-answering-action timer finishes --
   * reached BEFORE feedback, same ordering as
   * continueFromSupportiveActionTimerToFeedback above, so the action's
   * own like row (gated on needAnsweringActionTimerRun !== null) can
   * appear on that same feedback screen.
   */
  async function continueFromNeedAnsweringActionTimerToFeedback() {
    void syncFloatingTertiaryTimer(null);
    setFeedbackLikedComponentKeys(new Set());
    setPendingWholeExerciseLikePromotion(false);
    setTaskComponentPrefs(await loadArcEnjoyPreferences());
    setPhase("feedback");
  }

  /**
   * The feedback screen's own 4th-ish like row, ARC-Urge-capability-
   * only: liking the need-answering action increments
   * arc/needAnsweringAction.ts's own likeCount/lastLikedAt directly
   * (never the generic ArcEnjoyPreference system -- same reasoning as
   * handleSupportiveActionLike above), gated by the SAME
   * feedbackLikedComponentKeys guard every other like row already
   * uses, and granted only once the action has actually been
   * performed this practice (needAnsweringActionTimerRun !== null),
   * per Part C step 8's own explicit requirement.
   */
  async function handleNeedAnsweringActionLike() {
    if (!needAnsweringActionTimerRun || !needAnsweringActionTimerRun.needAnsweringActionId) return;
    const key = `need_answering_action:${needAnsweringActionTimerRun.needAnsweringActionId}`;
    if (feedbackLikedComponentKeys.has(key)) return;
    const allActions = await loadNeedAnsweringActions();
    const target = allActions.find((action) => action.id === needAnsweringActionTimerRun.needAnsweringActionId);
    if (!target) return;
    const liked = incrementNeedAnsweringActionLike(target, new Date().toISOString());
    await saveNeedAnsweringActions(upsertNeedAnsweringActionInList(allActions, liked));
    setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));
  }

  /**
   * Automatic Preference Learning task: picking an existing saved
   * supportive action deselects any in-progress "define a new one"
   * draft -- same mutual-exclusivity convention as the positive-
   * feeling chip vs. the "אחר" free-text field above.
   */
  function selectExistingSupportiveAction(action: FeelSupportiveAction) {
    setSelectedSupportiveActionId(action.id);
    setSupportiveActionDraftText("");
    setSupportiveActionMinutes(action.durationMinutes);
  }

  function updateSupportiveActionDraftText(text: string) {
    setSupportiveActionDraftText(text);
    if (text.trim()) setSelectedSupportiveActionId(null);
  }

  /**
   * "התחל פעולה תומכת" (TimerDurationStepper's own onStart): resolves
   * whichever action is currently selected -- an existing saved one
   * (its duration possibly just edited) or a brand-new one typed into
   * the draft field -- persists it (so it's immediately available to
   * auto-select next time, even before any like) with its own usage
   * bumped, then starts the pause-capable timer and syncs the floating
   * overlay's own interactive row. A no-op when nothing is selected
   * and the draft is empty -- the selection screen is never skipped,
   * so there's always another chance to pick something or finish
   * without one.
   */
  async function startFeelSupportiveActionTimer() {
    if (!session || !feelingKey) return;
    const existing = selectedSupportiveActionId ? feelSupportiveActions.find((action) => action.id === selectedSupportiveActionId) ?? null : null;
    const trimmedDraft = supportiveActionDraftText.trim();
    if (!existing && !trimmedDraft) return;
    const nowIso = new Date().toISOString();
    // Contextual Learning + ARC Urge task, Part A item 3: a brand-new
    // action is saved under whichever scope key supportive_action_choice's
    // own loading effect actually resolved for this visit (positive-
    // feeling, when in effect; the original negative feelingKey
    // otherwise) -- never the raw feelingKey directly, so a new save
    // lands in the same scope the trainee was just shown.
    const effectiveFeelingKey = supportiveActionScopeKey ?? feelingKey;
    const base = existing ?? createFeelSupportiveAction(generateFeelSupportiveActionId(), effectiveFeelingKey, trimmedDraft, supportiveActionMinutes, nowIso);
    const action = incrementFeelSupportiveActionUsage({ ...base, durationMinutes: supportiveActionMinutes }, nowIso);

    const allActions = await loadFeelSupportiveActions();
    const updatedAll = upsertFeelSupportiveActionInList(allActions, action);
    await saveFeelSupportiveActions(updatedAll);
    setFeelSupportiveActions(feelSupportiveActionsForFeeling(updatedAll, effectiveFeelingKey));

    // The timer run's OWN feelingKey field is deliberately the TRUE,
    // original (negative) feelingKey, unchanged -- it's read back on a
    // real app-kill resume (this file's own mount effect) to restore
    // the MAIN session feelingKey state, which feeds several OTHER
    // feeling-scoped systems (feel_body_language/feel_positive_feeling,
    // SavedArcExercise). Conflating it with the action's own,
    // possibly-different storage scope would corrupt that resume path.
    const run = createFeelSupportiveActionTimerRun(feelingKey, action.id, action.text, action.durationMinutes, nowIso, session);
    await saveFeelSupportiveActionTimerRun(run);
    setSupportiveActionTimerRun(run);
    setSupportiveActionPerformed(true);
    setPhase("supportive_action_timer");
    void syncFloatingSupportiveActionTimer({
      label: action.text,
      endsAtMs: new Date(run.startedAt).getTime() + run.durationMinutes * 60000,
      paused: false,
    });
    void armFeelSupportiveActionCompleteNotification(run);
  }

  /** "סיים ללא פעולה תומכת" -- skips straight to feedback; supportiveActionPerformed stays false, so the feedback screen's own 4th like row never appears for this practice. */
  function finishWithoutSupportiveAction() {
    setPhase("feedback");
  }

  function pauseFeelSupportiveAction() {
    if (!supportiveActionTimerRun) return;
    const paused = pauseFeelSupportiveActionTimerRun(supportiveActionTimerRun, new Date().toISOString());
    setSupportiveActionTimerRun(paused);
    void saveFeelSupportiveActionTimerRun(paused);
    const status = getFeelSupportiveActionTimerStatus(paused, Date.now());
    void syncFloatingSupportiveActionTimer({ label: paused.actionText, endsAtMs: Date.now() + status.remainingSeconds * 1000, paused: true });
    void cancelFeelSupportiveActionCompleteNotification();
  }

  function resumeFeelSupportiveAction() {
    if (!supportiveActionTimerRun) return;
    const resumed = resumeFeelSupportiveActionTimerRun(supportiveActionTimerRun, new Date().toISOString());
    setSupportiveActionTimerRun(resumed);
    void saveFeelSupportiveActionTimerRun(resumed);
    const status = getFeelSupportiveActionTimerStatus(resumed, Date.now());
    void syncFloatingSupportiveActionTimer({ label: resumed.actionText, endsAtMs: Date.now() + status.remainingSeconds * 1000, paused: false });
    void armFeelSupportiveActionCompleteNotification(resumed);
  }

  async function finishFeelSupportiveActionEarly() {
    if (!supportiveActionTimerRun) return;
    const finished = finishFeelSupportiveActionTimerRunEarly(supportiveActionTimerRun, new Date().toISOString());
    setSupportiveActionTimerRun(finished);
    await clearFeelSupportiveActionTimerRun();
    void syncFloatingSupportiveActionTimer(null);
    void cancelFeelSupportiveActionCompleteNotification();
  }

  async function continueFromSupportiveActionTimerToFeedback() {
    void syncFloatingSupportiveActionTimer(null);
    void cancelFeelSupportiveActionCompleteNotification();
    // Reloads this feeling's own supportive actions fresh -- covers the
    // real-app-kill resume path, where feelSupportiveActions was never
    // populated (supportive_action_choice's own loading effect is
    // skipped entirely when resuming straight into supportive_action_timer).
    // Uses the SAME effective scope key startFeelSupportiveActionTimer
    // just saved the action under (falls back to the plain feelingKey
    // on a real resume, where supportiveActionScopeKey was never set).
    if (supportiveActionTimerRun && feelingKey) {
      const allActions = await loadFeelSupportiveActions();
      setFeelSupportiveActions(feelSupportiveActionsForFeeling(allActions, supportiveActionScopeKey ?? feelingKey));
    }
    setPhase("feedback");
  }

  /**
   * The feedback screen's own 4th like row, ARC-Feel-only: liking the
   * supportive action increments arc/feelSupportiveAction.ts's own
   * likeCount/lastLikedAt directly (never the generic ArcEnjoyPreference
   * system -- see that module's own doc for why), gated by the SAME
   * feedbackLikedComponentKeys guard every other like row already uses
   * ("one like per component per practice").
   */
  async function handleSupportiveActionLike() {
    if (!supportiveActionTimerRun || !supportiveActionTimerRun.actionId || !feelingKey) return;
    const key = `feel_supportive_action:${supportiveActionTimerRun.actionId}`;
    if (feedbackLikedComponentKeys.has(key)) return;
    const allActions = await loadFeelSupportiveActions();
    const target = allActions.find((action) => action.id === supportiveActionTimerRun.actionId);
    if (!target) return;
    const liked = incrementFeelSupportiveActionLike(target, new Date().toISOString());
    const updatedAll = upsertFeelSupportiveActionInList(allActions, liked);
    await saveFeelSupportiveActions(updatedAll);
    setFeelSupportiveActions(feelSupportiveActionsForFeeling(updatedAll, supportiveActionScopeKey ?? feelingKey));
    setFeedbackLikedComponentKeys((prev) => new Set(prev).add(key));
  }

  /**
   * The ARC-Manifest-eligibility check/tail finishFlow itself used to
   * run immediately -- now reached only once the trainee presses
   * "continue" on the feedback phase, per `skipManifestAfterFeedback`.
   */
  async function continuePastFeedbackAsync() {
    // ARC Manifest step task: ARC Manifest is specifically a precursor
    // to the SHORT ACTION ("קידוד ← בחירה אם לבצע ARC Manifest ← מניפסט
    // ← ביצוע הפעולה הקצרה"), never a precursor to an ARC Focus/ARC
    // Behaviour hand-off -- neither of which ever reaches the feedback
    // phase at all (both already returned inside finishFlow above).
    // Need ARC: Adaptive Habit Preparation & Task Support task: never
    // offered on a "ready for action" early exit either (skipManifest)
    // -- Manifest is only ever a post-encoding precursor, which an
    // early exit by definition never reaches.
    const manifests = skipManifestAfterFeedback ? [] : await loadPurposeManifests();
    const eligible = resolveEligiblePurposeManifests(manifests);
    if (eligible.length > 0) {
      // ARC Enjoy task, section 5: loaded once here, right alongside
      // eligibleManifests itself -- feeds selectManifestForArcManifest's
      // own weighted draw below and the per-behavior like button's
      // current state once a manifest's pages are actually shown.
      setManifestBehaviorPrefs(await loadArcEnjoyPreferences());
      setEligibleManifests(eligible);
      setPhase("arc_manifest_choice");
      return;
    }

    await proceedPastArcManifest();
  }

  /**
   * ARC Enjoy task, section 5: the ONE shared "proceed past ARC
   * Manifest" tail -- replaces the identical two-liner that used to sit
   * inline at all 3 of this screen's own "manifest is done/skipped" call
   * sites (finishFlow's own no-eligible-manifest
   * fallthrough above, skipArcManifest, and advanceArcManifestPage's
   * terminal branch below). When this session was seeded from an
   * active ARC-Enjoy enjoy stage (overrideStages present, its own
   * "small" stage still the active one, and its TaskTimerRun still
   * genuinely in flight -- never a stale/already-ended run), "Timer 1
   * will start" happens by simply resuming that EXACT existing run via
   * live/ActiveTaskScreen.tsx's own handleResume() (re-arms its alarm +
   * updates the overlay, never duplicated here) -- this screen itself
   * never creates/mutates any TaskTimerRun/TaskStageProgress, only
   * signals back via the resumeEnjoyStage deep link, the same
   * convention needArc/completeStage/nextTask already use. Every other
   * task (no active enjoy stage, or none at all) falls through to the
   * ordinary short-action-duration stepper exactly as before this
   * feature existed -- arc/actNowSmallActionTimer.ts's own mechanism is
   * never touched.
   */
  async function proceedPastArcManifest() {
    // ARC Act Restructure task: ARC Manifest is now relocated to right
    // after the emotional-coping chain finishes (before the mandatory
    // ability-rating tail), for mode "task" only -- discriminated here
    // by `session.currentStep` still being "encoding" (the ONLY point
    // this function is ever reached from for that mode now;
    // finishFlow's own skipManifest: true, set unconditionally for
    // "task" at task_completion's own tap, means this function's LATE,
    // post-feedback call site -- continuePastFeedbackAsync, unchanged
    // below -- never re-reaches this branch for "task"). Every other
    // mode keeps the exact pre-existing tail.
    if (mode === "task" && session?.currentStep === "encoding") {
      proceedPastArcManifestChoiceForTask();
      return;
    }
    if (taskId) {
      const [currentProgress, currentRun] = await Promise.all([loadTaskStageProgress(), loadTaskTimerRun()]);
      const activeStage = currentProgress?.overrideStages?.find((stage) => stage.id === currentProgress.activeStageId) ?? null;
      const isActiveEnjoyStage =
        currentProgress?.taskId === taskId && activeStage?.kind === "small" && currentRun?.taskId === taskId && currentRun.completedAt === null;
      if (isActiveEnjoyStage) {
        router.replace({ pathname: "/tasks/[id]", params: { id: taskId, resumeEnjoyStage: "1" } });
        return;
      }
    }
    setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
    setPhase("short_action_duration");
  }

  /**
   * ARC Act Restructure task: mode "task"'s own relocated ARC-Manifest
   * trigger -- reached the moment `encoding` finishes (via
   * handleEncodingAdvance's own "spreading" tap, or the auto-skip
   * effect below when there was nothing to encode at all). Same
   * "only ask when eligible manifests exist" gate ARC Manifest already
   * had; its own choice/picker/pages screens are the exact same ones,
   * unchanged -- only reached from here now instead of from
   * continuePastFeedbackAsync.
   */
  async function advanceTaskPastEncoding() {
    if (!session) return;
    const manifests = await loadPurposeManifests();
    const eligible = resolveEligiblePurposeManifests(manifests);
    if (eligible.length > 0) {
      setManifestBehaviorPrefs(await loadArcEnjoyPreferences());
      setEligibleManifests(eligible);
      setPhase("arc_manifest_choice");
      return;
    }
    proceedPastArcManifestChoiceForTask();
  }

  /**
   * ARC Act Restructure task: once ARC Manifest has resolved (done or
   * skipped) for mode "task", either shows the one-time momentum-
   * definition phase (never configured before for this task identity)
   * or advances the real session step straight into `ability_rating`
   * (already configured, or just defined). Either way, `phase` returns
   * to "flow" so the normal session.currentStep dispatch takes over.
   */
  function proceedPastArcManifestChoiceForTask() {
    if (!session) return;
    if (session.requiredAbilityLevel === null) {
      setMomentumDraftLevel(5);
      setPhase("momentum_definition");
      return;
    }
    updateSession((current) => advanceActNowSession(current));
    setPhase("flow");
  }

  /**
   * ARC Act Restructure task: persists the trainee's own just-chosen
   * required momentum level onto this task identity's
   * TaskArcBehaviourSettings record -- the EXACT same write path
   * live/TaskMomentumScreen.tsx's manual "⚡ מומנטום" editor uses
   * (resolveOrMigrateTaskArcBehaviourSettings + a direct field patch +
   * upsertTaskArcBehaviourSettingsEntry), so every later ARC Act
   * session for this task, and the "⚡ מומנטום" button itself, both see
   * exactly this value from now on. Also writes it onto THIS session
   * directly (setRequiredAbilityLevel) so the rest of this exact run
   * already reflects it, then advances into `ability_rating`.
   */
  async function confirmMomentumDefinition() {
    if (!session || !taskId) return;
    const task = await getTask(taskId);
    if (!task) return;
    const settings = await resolveOrMigrateTaskArcBehaviourSettings(task);
    await upsertTaskArcBehaviourSettingsEntry({ ...settings, requiredMomentumLevel: momentumDraftLevel, updatedAt: new Date().toISOString() });
    updateSession((current) => advanceActNowSession(setRequiredAbilityLevel(current, momentumDraftLevel)));
    setPhase("flow");
  }

  /**
   * EntryUpgrade task: the moment `competing_urge_outside_view`'s own
   * circle is tapped (mode "task" only -- every other mode's identical
   * step keeps advancing generically, exactly as before this task),
   * shows the new crossover-choice phase instead of advancing straight
   * into `presence_rating`.
   */
  function handleCompetingUrgeStepAdvance() {
    if (!session) return;
    if (session.currentStep === "competing_urge_outside_view" && mode === "task") {
      setCrossoverPickerVisible(false);
      setPhase("competing_urge_crossover_choice");
      return;
    }
    updateSession((current) => advanceActNowSession(current));
  }

  /** EntryUpgrade task: "המשך" on the crossover choice -- proceeds exactly as if the red button had never been shown. */
  function continuePastCompetingUrgeCrossover() {
    updateSession((current) => advanceActNowSession(current));
    setPhase("flow");
  }

  /**
   * EntryUpgrade task: the red "הדחף עדיין חזק" button -- pauses this
   * exact session (arc/pausedActNowSession.ts, via
   * data/storage.ts's savePausedActNowSession) so it can be resumed
   * verbatim once the urge episode closes, then reveals
   * AddictionProfilePicker in this same phase with
   * skipCompetingUrgeGate so the picked track's own capability phase
   * skips the mini-sequence this session already just walked.
   */
  async function pauseForCompetingUrgeCrossover() {
    if (!session || !taskId) return;
    await savePausedActNowSession(taskId, session);
    setCrossoverPickerVisible(true);
  }

  /**
   * The actual "create and persist the short-action timer run" tail --
   * factored out of finishFlow so both the no-eligible-
   * manifest fallthrough and the new ARC Manifest choice/picker/pages
   * phases (which all eventually land on "short_action_duration") share
   * the exact same completion logic, parameterized by the trainee's own
   * chosen duration (arc/adjustableTimerDuration.ts) instead of the old
   * hardcoded 5-minute constant.
   */
  async function startSmallActionTimer(durationMinutes: number) {
    if (!session) return;
    const nowIso = new Date().toISOString();
    // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 6:
    // "unedited reuse" of exactly the exercise this session was
    // pre-filled from just bumps that SAME record's usageCount (never a
    // new id); anything else -- no prefillSource at all, or the
    // trainee changed something -- upserts a record (reusing
    // prefillSource's own id when one exists, so a small in-place edit
    // updates that template rather than minting a fresh duplicate;
    // starting from a genuinely blank session always mints a new id).
    // Supports "several exercises per task" for Need-ARC-sourced
    // records too, same multi-entry store ARC Behaviour's own manual
    // builder (a later stage) also writes into.
    const unedited = prefillSource !== null && JSON.stringify(resolveComparableExerciseFields(session)) === JSON.stringify(resolveComparableExerciseFields(prefillSource));
    const allExercises = await loadSavedArcExercises();
    let updated: SavedArcExercise;
    if (unedited && prefillSource) {
      updated = incrementSavedArcExerciseUsage(prefillSource, nowIso);
    } else if (prefillSource) {
      // Edited, but still reusing the exercise it was pre-filled from --
      // an in-place edit of that same template (same id), never a fresh
      // duplicate. Its own liked/usageCount/createdAt survive the edit;
      // only the actual content fields + updatedAt refresh. Preserves
      // the exercise's own original source/triggerText/reactionText/
      // componentStepIds -- now that prefillSource can be
      // arc_behaviour-sourced too (the mount effect/handlePickTask no
      // longer filter to need_arc only), hardcoding "need_arc" here
      // would have silently reclassified it and wiped its trigger/
      // reaction/step-subset, breaking ARC Behaviour's own later
      // re-practice of that same record.
      const refreshed = createSavedArcExerciseFromSession(session, prefillSource.id, prefillSource.source, nowIso, {
        taskId: taskIdentityId ?? taskId,
        triggerText: prefillSource.triggerText,
        reactionText: prefillSource.reactionText,
        componentStepIds: prefillSource.componentStepIds,
      });
      updated = { ...refreshed, liked: prefillSource.liked, usageCount: prefillSource.usageCount, createdAt: prefillSource.createdAt };
    } else {
      updated = createSavedArcExerciseFromSession(session, generateSavedArcExerciseId(), "need_arc", nowIso, { taskId: taskIdentityId ?? taskId });
    }
    // Likes Stage 4: the feedback phase's own whole-exercise like,
    // reaching exactly 2 for this task identity, promotes THIS run's
    // own resulting SavedArcExercise (the `updated` record just
    // computed above, the earliest point one actually exists) to
    // "preferred" -- the "2nd like -> saved as preferred exercise"
    // requirement. Never re-reads taskComponentPrefs itself; the flag
    // alone is the trigger, set once at feedback time.
    if (pendingWholeExerciseLikePromotion) {
      updated = setSavedArcExerciseLiked(updated, true, nowIso);
      setPendingWholeExerciseLikePromotion(false);
    }
    await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updated));

    const run = createActNowSmallActionTimerRun(taskId, durationMinutes, nowIso, session.firstActionText);
    await saveActNowSmallActionTimerRun(run);
    setTimerRun(run);
    setPhase("small_action_timer");
    void syncFloatingTertiaryTimer({
      label: "הפעולה הראשונה: " + run.firstActionText,
      endsAtMs: new Date(run.startedAt).getTime() + run.durationMinutes * 60000,
    });
  }

  function chooseArcManifest() {
    if (eligibleManifests.length === 1) {
      selectManifestForArcManifest(eligibleManifests[0]);
      return;
    }
    setPhase("arc_manifest_picker");
  }

  async function skipArcManifest() {
    await proceedPastArcManifest();
  }

  function selectManifestForArcManifest(manifest: PurposeManifest) {
    // ARC Enjoy task, section 5: weighted toward previously-liked
    // behaviors, but NEVER exclusively -- every eligible behavior keeps
    // a real, nonzero share of the draw (arc/arcEnjoyPreferences.ts's
    // own pickWeightedBehavior). Replaces the old uniform
    // pickRandomBehavior (arc/arcManifestStep.ts's own export stays
    // untouched -- it's simply no longer called from this screen).
    const behavior = pickWeightedBehavior(resolveEligibleBehaviors(manifest), manifestBehaviorPrefs);
    if (!behavior) {
      // Shouldn't happen -- resolveEligiblePurposeManifests already
      // guarantees every eligible manifest has >=1 eligible behavior --
      // but never crash on an unexpected shape, just skip to the
      // duration stepper same as an ordinary skip.
      void skipArcManifest();
      return;
    }
    setManifestStepState(createArcManifestStepState(manifest, behavior));
    setPhase("arc_manifest_pages");
  }

  async function advanceArcManifestPage() {
    if (!manifestStepState) return;
    const next = resolveNextManifestPage(manifestStepState.currentPage);
    if (next) {
      setManifestStepState({ ...manifestStepState, currentPage: next });
      return;
    }
    await proceedPastArcManifest();
  }

  async function finishSmallActionTimerEarly() {
    if (!timerRun) return;
    const finished = finishActNowSmallActionTimerRunEarly(timerRun, new Date().toISOString());
    setTimerRun(finished);
    await clearActNowSmallActionTimerRun();
    void syncFloatingTertiaryTimer(null);
  }

  function startDwellTimer(durationMinutes: number) {
    const run = createActNowDwellTimerRun(taskId, durationMinutes, new Date().toISOString());
    setDwellTimerRun(run);
    void saveActNowDwellTimerRun(run);
  }

  function pauseDwellTimer() {
    if (!dwellTimerRun) return;
    const paused = pauseActNowDwellTimerRun(dwellTimerRun, new Date().toISOString());
    setDwellTimerRun(paused);
    void saveActNowDwellTimerRun(paused);
  }

  function resumeDwellTimer() {
    if (!dwellTimerRun) return;
    const resumed = resumeActNowDwellTimerRun(dwellTimerRun, new Date().toISOString());
    setDwellTimerRun(resumed);
    void saveActNowDwellTimerRun(resumed);
  }

  /**
   * The ONE way out of the dwelling step -- the ordinary "המשך" button
   * and an explicit "דלג לשלב הבא" skip both call this directly (they
   * are the same action; the timer is purely a pacing aid, never a
   * gate). Clears any in-flight dwell timer run before advancing, so a
   * finished/skipped dwelling step never leaves a stale run behind for
   * a later, unrelated session to accidentally resume.
   */
  async function advanceFromDwellInSensation() {
    if (dwellTimerRun) {
      await clearActNowDwellTimerRun();
      setDwellTimerRun(null);
    }
    updateSession((current) => advanceActNowSession(current));
  }

  function returnToTaskOrBack() {
    void syncFloatingTertiaryTimer(null);
    if (taskId) router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
    else router.back();
  }

  /**
   * ARC Enjoy task, section 5: per-behavior like -- uses the
   * ACCUMULATING-WEIGHT pattern (incrementPreference), matching
   * arc/arcEnjoyPreferences.ts's own documented design for the
   * "manifest_behavior" category ("never removes/zeroes an entry --
   * there is no 'unlike' for this usage pattern, only ever-growing
   * preference signal"), deliberately NOT the simple toggleLike 0/1
   * pattern used for "task"/"exercise_session". A second tap on an
   * already-liked behavior legitimately means "I REALLY like this
   * one" -- it keeps incrementing (and so keeps growing
   * pickWeightedBehavior's own draw weight for it); it's just never
   * un-likeable. isLiked's own `likeCount > 0` definition already
   * makes the ♡/♥ icon state correct either way, with zero extra
   * bookkeeping needed here.
   */
  async function toggleManifestBehaviorLike() {
    if (!manifestStepState) return;
    const updated = incrementPreference(manifestBehaviorPrefs, "manifest_behavior", manifestStepState.behaviorId, new Date().toISOString());
    setManifestBehaviorPrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  async function restartFlow() {
    void syncFloatingTertiaryTimer(null);
    void clearSupportiveExperienceContext();
    setEncodingPhase("mantra_selection");
    setCutThoughtPhase("question");
    resetPerPracticeState();
    setPrefillSource(null);
    setUnpleasantFeelingDraftText("");
    setMantraDraftText("");
    setSelectedMantraId(null);
    // Re-derives the action text from the task, same as the mount
    // effect -- a restart (the small-action-timer's own finished
    // "Need ARC" button) creates a brand-new session directly, so it
    // never goes through the mount effect's own auto-derivation.
    const task = taskId ? await getTask(taskId) : null;
    let fresh = createActNowSession(taskId, new Date().toISOString());
    if (task) fresh = setFirstActionText(fresh, task.title);
    setSession(fresh);
    setPhase("flow");
  }

  if (phase === "loading") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "small_action_timer" && timerRun) {
    const status = getActNowSmallActionTimerStatus(timerRun, now);
    const finished = timerRun.completedAt !== null || status.complete;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>הפעולה הראשונה</Text>
          {!!timerRun.firstActionText && <Text style={styles.prompt}>{timerRun.firstActionText}</Text>}
          {!finished && <Text style={styles.hint}>{`נותרו ${Math.max(0, Math.ceil(status.remainingSeconds / 60))} דקות`}</Text>}
          {!finished && (
            <Pressable style={styles.primaryButton} onPress={() => void finishSmallActionTimerEarly()}>
              <Text style={styles.primaryButtonText}>סיימתי</Text>
            </Pressable>
          )}
          {finished && (
            <View style={styles.row}>
              <Pressable style={styles.primaryButton} onPress={returnToTaskOrBack}>
                <Text style={styles.primaryButtonText}>המשך למשימה</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => void restartFlow()}>
                <Text style={styles.secondaryButtonText}>ARC Act</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "supportive_action_choice") {
    const canStartSupportiveAction = !!selectedSupportiveActionId || supportiveActionDraftText.trim().length > 0;
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.title}>פעולה תומכת</Text>
          <Text style={styles.prompt}>האם תרצה לבצע פעולה תומכת?</Text>
          {feelSupportiveActions.length > 0 && (
            <View style={styles.chipRow}>
              {feelSupportiveActions.map((action) => {
                const selected = selectedSupportiveActionId === action.id;
                return (
                  <Pressable key={action.id} style={[styles.chip, selected && styles.chipSelected]} onPress={() => selectExistingSupportiveAction(action)}>
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{action.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <TextInput
            style={styles.textInput}
            placeholder="פעולה חדשה (רשות)"
            value={selectedSupportiveActionId ? "" : supportiveActionDraftText}
            onChangeText={updateSupportiveActionDraftText}
            textAlign="right"
          />
          <TimerDurationStepper
            minutes={supportiveActionMinutes}
            onIncrement={() => setSupportiveActionMinutes((current) => incrementAdjustableTimerMinutes(current))}
            onDecrement={() => setSupportiveActionMinutes((current) => decrementAdjustableTimerMinutes(current))}
            onStart={() => void startFeelSupportiveActionTimer()}
          />
          {!canStartSupportiveAction && <Text style={styles.hint}>בחר פעולה קיימת או הגדר פעולה חדשה כדי להתחיל</Text>}
          <Pressable style={styles.secondaryButton} onPress={finishWithoutSupportiveAction}>
            <Text style={styles.secondaryButtonText}>סיים ללא פעולה תומכת</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === "supportive_action_timer" && supportiveActionTimerRun) {
    const status = getFeelSupportiveActionTimerStatus(supportiveActionTimerRun, now);
    const finished = supportiveActionTimerRun.completedAt !== null || status.complete;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>פעולה תומכת</Text>
          {!!supportiveActionTimerRun.actionText && <Text style={styles.prompt}>{supportiveActionTimerRun.actionText}</Text>}
          {!finished && (
            <Text style={styles.hint}>{status.paused ? "הטיימר מושהה" : `נותרו ${Math.max(0, Math.ceil(status.remainingSeconds / 60))} דקות`}</Text>
          )}
          {!finished && (
            <View style={styles.row}>
              {status.paused ? (
                <Pressable style={styles.secondaryButton} onPress={resumeFeelSupportiveAction}>
                  <Text style={styles.secondaryButtonText}>המשך טיימר</Text>
                </Pressable>
              ) : (
                <Pressable style={styles.secondaryButton} onPress={pauseFeelSupportiveAction}>
                  <Text style={styles.secondaryButtonText}>השהה</Text>
                </Pressable>
              )}
              <Pressable style={styles.primaryButton} onPress={() => void finishFeelSupportiveActionEarly()}>
                <Text style={styles.primaryButtonText}>סיימתי</Text>
              </Pressable>
            </View>
          )}
          {finished && (
            <Pressable style={styles.primaryButton} onPress={() => void continueFromSupportiveActionTimerToFeedback()}>
              <Text style={styles.primaryButtonText}>המשך למשוב</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  /**
   * Contextual Learning + ARC Urge task, Part C step 7: pause-free,
   * exact mirror of the small_action_timer phase's own layout (never
   * supportive_action_timer's pause/resume one -- this track's own
   * timer is deliberately pause-free, same design choice as
   * arc/actNowSmallActionTimer.ts/arc/needAnsweringActionTimer.ts's own
   * doc). Reached only from finishFlow's own capability-track branch,
   * BEFORE feedback.
   */
  if (phase === "need_answering_action_duration") {
    const { minutes, seconds } = splitTimerSeconds(needAnsweringActionDurationSeconds);
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>פעולה מחליפה</Text>
          {!!session?.needAnsweringActionText && <Text style={styles.prompt}>{session.needAnsweringActionText}</Text>}
          <Text style={styles.hint}>כמה זמן תבצע את הפעולה?</Text>
          <View style={styles.row}>
            <Pressable style={styles.chip} onPress={() => setNeedAnsweringActionDurationSeconds((current) => decrementTimerTotalMinutes(current))}>
              <Text style={styles.chipText}>−</Text>
            </Pressable>
            <Text style={styles.hint}>{`${minutes} דקות`}</Text>
            <Pressable style={styles.chip} onPress={() => setNeedAnsweringActionDurationSeconds((current) => incrementTimerTotalMinutes(current))}>
              <Text style={styles.chipText}>+</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <Pressable style={styles.chip} onPress={() => setNeedAnsweringActionDurationSeconds((current) => decrementTimerTotalSeconds(current))}>
              <Text style={styles.chipText}>−</Text>
            </Pressable>
            <Text style={styles.hint}>{`${seconds} שניות`}</Text>
            <Pressable style={styles.chip} onPress={() => setNeedAnsweringActionDurationSeconds((current) => incrementTimerTotalSeconds(current))}>
              <Text style={styles.chipText}>+</Text>
            </Pressable>
          </View>
          <Pressable style={styles.primaryButton} onPress={() => void startNeedAnsweringActionTimer()}>
            <Text style={styles.primaryButtonText}>התחל</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "need_answering_action_timer" && needAnsweringActionTimerRun) {
    const status = getNeedAnsweringActionTimerStatus(needAnsweringActionTimerRun, now);
    const finished = needAnsweringActionTimerRun.completedAt !== null || status.complete;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>פעולה מענה לצורך</Text>
          {!!needAnsweringActionTimerRun.actionText && <Text style={styles.prompt}>{needAnsweringActionTimerRun.actionText}</Text>}
          {!finished && <Text style={styles.hint}>{`נותרו ${formatNeedAnsweringActionRemaining(status.remainingSeconds)}`}</Text>}
          {!finished && (
            <Pressable style={styles.primaryButton} onPress={() => void finishNeedAnsweringActionTimerEarly()}>
              <Text style={styles.primaryButtonText}>סיימתי</Text>
            </Pressable>
          )}
          {finished && (
            <Pressable style={styles.primaryButton} onPress={() => void continueFromNeedAnsweringActionTimerToFeedback()}>
              <Text style={styles.primaryButtonText}>המשך למשוב</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // Likes Stage 4: the short "מה עזר לך בתרגיל?" feedback phase --
  // reached once per ordinary completion (see finishFlow's own doc),
  // before the (unchanged) ARC-Manifest/short-action-timer tail.
  // Renders ONLY the rows for components actually used this practice
  // (never a like button for one that wasn't), and the whole-exercise
  // like unconditionally -- "short," and the action is always
  // reachable without giving any likes at all (continuePastFeedback
  // never checks any like state).
  if (phase === "feedback" && session) {
    // Contextual Learning + ARC Urge task, Part C step 8 / Part D step
    // 5: mode-aware, same 3-way catalog split renderGoalFeeling/
    // ActNowCircleStepRenderer's own feelingLabel already use -- fixes
    // a latent gap (this previously always looked up SUPPORTIVE_FEELINGS,
    // so a capability/acceptance-track key silently fell back to the
    // raw internal key instead of its real label).
    const usedFeelingCatalogKey: FeelingCatalogKey =
      mode === "arc_urge_capability" ? "capability" : mode === "arc_urge_acceptance" ? "selfAcceptance" : "supportive";
    const usedFeelingLabel = resolveFeelingLabel(usedFeelingCatalogKey, session.selectedFeeling, session.customFeelingText);
    const usedFeelingComponentId = session.selectedFeeling ?? session.customFeelingText;
    // ARC Feel task: the exact same feedback screen, every row/rule
    // unchanged -- only the underlying preference category/scoping key
    // (feelingKey instead of taskIdentityId) and the final button
    // (finishArcFeelFlow, never continuePastFeedback, since this mode
    // never offers ARC Manifest/the short-action timer) differ.
    const positiveFeelingCategory = mode === "feel" ? "feel_positive_feeling" : "task_positive_feeling";
    const exerciseSessionCategory = mode === "feel" ? "feel_exercise_session" : "task_exercise_session";
    const scopeKey = mode === "feel" ? feelingKey : taskIdentityId;
    const isLikedForScope = (category: "task_positive_feeling" | "task_exercise_session" | "feel_positive_feeling" | "feel_exercise_session", componentId: string) =>
      !!scopeKey &&
      (mode === "feel"
        ? isScopedPreferenceLiked(taskComponentPrefs, category as "feel_positive_feeling" | "feel_exercise_session", { kind: "feeling", id: scopeKey }, componentId)
        : isScopedPreferenceLiked(taskComponentPrefs, category as "task_positive_feeling" | "task_exercise_session", { kind: "task", id: scopeKey }, componentId));
    // Automatic Preference Learning task: the 4th like row, ARC-Feel-only --
    // shown only when the supportive action was actually started this
    // practice (never for a skip/cancel-without-performing). Reads its
    // own current likeCount from feelSupportiveActions directly, never
    // through isLikedForScope/taskComponentPrefs -- this like is NOT a
    // generic ArcEnjoyPreference entry, per arc/feelSupportiveAction.ts's
    // own doc.
    const supportiveAction =
      (mode === "feel" || mode === "arc_urge_acceptance") && supportiveActionTimerRun
        ? feelSupportiveActions.find((action) => action.id === supportiveActionTimerRun.actionId) ?? null
        : null;
    // Contextual Learning + ARC Urge task, Part C step 8: this track's
    // own positive-feeling like is scoped differently from task/feel
    // mode's own task_*/feel_* categories -- a flat, unscoped
    // urge_capability_positive_feeling. No whole-exercise like for this
    // track -- not one of the links spec step 8 actually enumerates.
    const isCapabilityPositiveFeelingLiked = (componentId: string) => isLiked(taskComponentPrefs, "urge_capability_positive_feeling", componentId);
    // Contextual Learning + ARC Urge task, Part D step 5: the
    // acceptance track's own positive-feeling like uses its own
    // urge_acceptance_positive_feeling category, scoped by this
    // session's own feelingKey (the self-criticism feeling named at
    // unpleasant_feeling_name) -- never positiveFeelingCategory above,
    // which would otherwise silently fall to the task_* branch with a
    // null taskIdentityId scope key.
    const isAcceptancePositiveFeelingLiked = (componentId: string) => !!feelingKey && isScopedPreferenceLiked(taskComponentPrefs, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, componentId);
    // The need-answering action's own like row -- shown only once it's
    // actually been performed this practice (needAnsweringActionTimerRun
    // !== null), per step 8's own "the action's like is given only
    // after it's actually performed." Reads its current likeCount from
    // needAnsweringActions directly, never through the generic
    // ArcEnjoyPreference system, same reasoning as supportiveAction above.
    const needAnsweringAction =
      (mode === "arc_urge_capability" || session?.hasCompetingUrge) && needAnsweringActionTimerRun
        ? needAnsweringActions.find((action) => action.id === needAnsweringActionTimerRun.needAnsweringActionId) ?? null
        : null;
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.title}>מה עזר לך בתרגיל?</Text>
          {/* ARC Method Upgrade task, Part A/B: the body-language and personal-mantra like rows that used to live here are gone -- both likes are now given IN CONTEXT, mid-exercise (the regulation step's own like row, and encoding's own positive-body-language/mantra likes), never re-asked here. */}
          {!!usedFeelingComponentId && (
            <View style={styles.stepBlock}>
              <Text style={styles.hint}>רגש חיובי</Text>
              <Pressable
                style={styles.secondaryButton}
                onPress={() =>
                  void handleFeedbackLike(
                    mode === "arc_urge_capability"
                      ? "urge_capability_positive_feeling"
                      : mode === "arc_urge_acceptance"
                      ? "urge_acceptance_positive_feeling"
                      : positiveFeelingCategory,
                    usedFeelingComponentId
                  )
                }
              >
                <Text style={styles.secondaryButtonText}>
                  {(mode === "arc_urge_capability"
                    ? isCapabilityPositiveFeelingLiked(usedFeelingComponentId)
                    : mode === "arc_urge_acceptance"
                    ? isAcceptancePositiveFeelingLiked(usedFeelingComponentId)
                    : isLikedForScope(positiveFeelingCategory, usedFeelingComponentId))
                    ? "♥ "
                    : "♡ "}
                  {usedFeelingLabel}
                </Text>
              </Pressable>
            </View>
          )}
          {/* Contextual Learning + ARC Urge task, Part D step 5: no whole-exercise like for the acceptance track either -- same reasoning as the capability track's own exclusion above (arc/arcEnjoyPreferences.ts has no urge_acceptance_exercise_session category, and reusing feel_exercise_session/task_exercise_session here would silently mix this track's own exercise-session ranking into Need ARC's or ARC Feel's). */}
          {mode !== "arc_urge_capability" && mode !== "arc_urge_acceptance" && (
            <View style={styles.stepBlock}>
              <Pressable style={styles.secondaryButton} onPress={() => void handleFeedbackLike(exerciseSessionCategory, mode === "feel" ? "arc_feel" : "need_arc")}>
                <Text style={styles.secondaryButtonText}>
                  {isLikedForScope(exerciseSessionCategory, mode === "feel" ? "arc_feel" : "need_arc") ? "♥ אהבתי את התרגיל כולו" : "♡ אהבתי את התרגיל כולו"}
                </Text>
              </Pressable>
            </View>
          )}
          {(mode === "feel" || mode === "arc_urge_acceptance") && supportiveActionPerformed && supportiveActionTimerRun && (
            <View style={styles.stepBlock}>
              <Text style={styles.hint}>פעולה תומכת</Text>
              <Pressable style={styles.secondaryButton} onPress={() => void handleSupportiveActionLike()}>
                <Text style={styles.secondaryButtonText}>
                  {(supportiveAction?.likeCount ?? 0) > 0 ? "♥ " : "♡ "}
                  {supportiveActionTimerRun.actionText}
                </Text>
              </Pressable>
            </View>
          )}
          {(mode === "arc_urge_capability" || session?.hasCompetingUrge) && needAnsweringActionTimerRun && (
            <View style={styles.stepBlock}>
              <Text style={styles.hint}>פעולה מענה לצורך</Text>
              <Pressable style={styles.secondaryButton} onPress={() => void handleNeedAnsweringActionLike()}>
                <Text style={styles.secondaryButtonText}>
                  {(needAnsweringAction?.likeCount ?? 0) > 0 ? "♥ " : "♡ "}
                  {needAnsweringActionTimerRun.actionText}
                </Text>
              </Pressable>
            </View>
          )}
          <Pressable
            style={styles.primaryButton}
            onPress={
              mode === "feel"
                ? () => void finishArcFeelFlow()
                : mode === "arc_urge_capability"
                ? finishArcUrgeCapabilityFlow
                : mode === "arc_urge_acceptance"
                ? finishArcUrgeAcceptanceFlow
                : continuePastFeedback
            }
          >
            <Text style={styles.primaryButtonText}>{mode === "feel" || mode === "arc_urge_capability" || mode === "arc_urge_acceptance" ? "סיום" : "המשך"}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!session) return null;

  if (phase === "arc_manifest_choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          <Text style={styles.prompt}>לבצע ARC Manifest?</Text>
          <View style={styles.row}>
            <Pressable style={styles.primaryButton} onPress={chooseArcManifest}>
              <Text style={styles.primaryButtonText}>ביצוע ARC Manifest</Text>
            </Pressable>
            {/* ARC Act Restructure task: ARC Manifest now sits before the mandatory ability-rating tail for mode "task" -- the skip button's own label is mode-aware so it never promises "the short action" when the ability tail comes first instead. */}
            <Pressable style={styles.secondaryButton} onPress={skipArcManifest}>
              <Text style={styles.secondaryButtonText}>{mode === "task" ? "דילוג על ARC Manifest" : "מעבר ישיר לפעולה הקצרה"}</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "momentum_definition") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          <Text style={styles.prompt}>{MOMENTUM_DEFINITION_QUESTION}</Text>
          <ArcAddictionRatingRow value={momentumDraftLevel} onChange={(value) => setMomentumDraftLevel(value ?? momentumDraftLevel)} label="מסוגלות נדרשת" allowClear={false} />
          <Pressable style={styles.primaryButton} onPress={() => void confirmMomentumDefinition()}>
            <Text style={styles.primaryButtonText}>אישור</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "shorten_or_keep_task") {
    const halvedMinutes = shortenTaskEffectiveMinutes !== null ? suggestHalvedDuration(shortenTaskEffectiveMinutes) : null;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          <Text style={styles.prompt}>{SHORTEN_TASK_QUESTION}</Text>
          {halvedMinutes !== null && (
            <Pressable style={styles.primaryButton} onPress={() => void handleShortenTask()}>
              <Text style={styles.primaryButtonText}>
                {SHORTEN_TASK_BUTTON_LABEL_PREFIX}
                {halvedMinutes}
                {SHORTEN_TASK_BUTTON_LABEL_SUFFIX}
              </Text>
            </Pressable>
          )}
          <Pressable style={styles.secondaryButton} onPress={() => void handleKeepTaskAsIs()}>
            <Text style={styles.secondaryButtonText}>{KEEP_TASK_AS_IS_BUTTON_LABEL}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "competing_urge_crossover_choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          {crossoverPickerVisible ? (
            <AddictionProfilePicker returnToTaskId={taskId} skipCompetingUrgeGate />
          ) : (
            <>
              <Text style={styles.prompt}>איך הדחף המתחרה מרגיש כרגע?</Text>
              <Pressable style={styles.primaryButton} onPress={continuePastCompetingUrgeCrossover}>
                <Text style={styles.primaryButtonText}>המשך</Text>
              </Pressable>
              <Pressable style={styles.dangerButton} onPress={() => void pauseForCompetingUrgeCrossover()}>
                <Text style={styles.dangerButtonText}>הדחף עדיין חזק</Text>
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "arc_manifest_picker") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          <Text style={styles.prompt}>בחר מניפסט</Text>
          <View style={styles.chipRow}>
            {eligibleManifests.map((manifest) => (
              <Pressable key={manifest.id} style={styles.chip} onPress={() => selectManifestForArcManifest(manifest)}>
                <Text style={styles.chipText}>{manifest.longTermGoal}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "arc_manifest_pages" && manifestStepState) {
    const manifestMantra = resolveManifestPageMantra(manifestStepState, session.firstActionText);
    // ARC Method Upgrade task, Part A: ARC Manifest is reached right
    // after encoding, reinforcing the POSITIVE body language -- never
    // the regulation one, same split as encoding's own circle.
    const manifestBelowLines = resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds);
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.title}>ARC Act</Text>
          <View style={styles.circleWrap}>
            <ArcBodyMantraCircle
              stage="encoding"
              // Bug fix: stage stays "encoding" across all 4 manifest
              // pages, so without this the tap that advances past page 1
              // never re-arms the guard, silently swallowing every
              // further page-advance tap.
              stepId={`arc_manifest_page_${manifestStepState.currentPage}`}
              mantra={manifestMantra}
              belowCircleLines={manifestBelowLines}
              presenceColor="#00B0FF"
              contractionRegions={[]}
              closureRegions={[]}
              openingRegions={session.positiveOpeningRegions}
              arousalMode={resolveBodyLanguageArousalMode(session.selectedPositiveBodyLanguageOptionIds)}
              onAdvance={advanceArcManifestPage}
            />
          </View>
          {/* ARC Enjoy task, section 6/5: "חזור למשימה" -- a pure,
              parallel navigation action (returnToTaskOrBack, reused
              unmodified) that coexists with, never replaces, the
              circle's own tap-anywhere-to-advance surface above.
              Renders on ALL 4 manifest pages, not just the last, so a
              trainee who needs to bail mid-imagery never has to tap
              through the rest first. Never touches
              TaskTimerRun/TaskStageProgress. */}
          {taskId && (
            <Pressable style={styles.secondaryButton} onPress={returnToTaskOrBack}>
              <Text style={styles.secondaryButtonText}>חזור למשימה</Text>
            </Pressable>
          )}
          {/* ARC Enjoy task, section 5: per-behavior like, alongside
              the return button -- see toggleManifestBehaviorLike's own
              doc for why this increments rather than toggles. */}
          <Pressable style={styles.secondaryButton} onPress={() => void toggleManifestBehaviorLike()}>
            <Text style={styles.secondaryButtonText}>
              {isLiked(manifestBehaviorPrefs, "manifest_behavior", manifestStepState.behaviorId) ? "♥ אהבתי את ההתנהגות הזאת" : "♡ אהבתי את ההתנהגות הזאת"}
            </Text>
          </Pressable>
          {/* ARC Enjoy task, section 1/7: a THIRD, distinct signal from
              the per-behavior like above -- liking the ARC Manifest
              EXERCISE as a whole (category "exercise_session", fixed id
              "arc_manifest") is independent of liking the specific
              behavior that happened to be drawn this time (category
              "manifest_behavior", keyed by behaviorId). Label kept
              clearly distinguishable from the per-behavior button. */}
          <Pressable style={styles.secondaryButton} onPress={() => void toggleExerciseSessionLike("arc_manifest")}>
            <Text style={styles.secondaryButtonText}>
              {isLiked(exerciseLikePrefs, "exercise_session", "arc_manifest") ? "♥ אהבתי את ARC Manifest" : "♡ אהבתי את ARC Manifest"}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === "short_action_duration") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>ARC Act</Text>
          <Text style={styles.prompt}>הפעולה הראשונה</Text>
          <TimerDurationStepper
            minutes={shortActionMinutes}
            onIncrement={() => setShortActionMinutes((current) => incrementAdjustableTimerMinutes(current))}
            onDecrement={() => setShortActionMinutes((current) => decrementAdjustableTimerMinutes(current))}
            onStart={() => void startSmallActionTimer(shortActionMinutes)}
          />
        </View>
      </SafeAreaView>
    );
  }

  // ARC Acceptance Redesign task: "acceptance"/"regulation" get mode-
  // aware instruction text for arc_urge_acceptance only (resolve*Instruction
  // falls back to the plain ACT_NOW_STEP_COPY entry for every other
  // mode) -- every other step's copy is read exactly as before.
  const copy =
    session.currentStep === "acceptance"
      ? { ...ACT_NOW_STEP_COPY.acceptance, instruction: resolveAcceptanceInstruction(mode) }
      : session.currentStep === "regulation"
      ? { ...ACT_NOW_STEP_COPY.regulation, instruction: resolveRegulationInstruction(mode) }
      : ACT_NOW_STEP_COPY[session.currentStep];

  /**
   * Contextual Learning + ARC Urge task, Part C step 3 (ARC Urge
   * capability track only): "mark where you feel the urge to act" --
   * reuses BodyMapMagnifier (the one shared, preferred interactive
   * body map, same component dwell_in_sensation's own renderer uses),
   * against the session's own, independent urgeBodyMarks array
   * (toggleUrgeBodyMarkRegion, never contractionRegions/openingRegions).
   * Marking is optional, same "can continue without marking" discipline
   * as dwell_in_sensation's own hint.
   */
  function renderUrgeBodyMark() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <Text style={styles.hint}>אפשר לסמן אזור, או להמשיך בלי לסמן.</Text>
        <BodyMapMagnifier
          selectedColor="#D32F2F"
          isSelected={(region, side) => session!.urgeBodyMarks.some((mark) => mark.region === region && mark.side === side)}
          onToggle={(region, side) => updateSession((current) => toggleUrgeBodyMarkRegion(current, region, side))}
        />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * Contextual Learning + ARC Urge task, Part C step 3 (ARC Urge
   * capability track only): "what need is your urge trying to answer?"
   * -- a fixed catalog (arc/needCatalog.ts's own NEED_CATALOG) + the
   * trainee's own previously-added custom need labels + a free-text
   * "add your own" input that both selects AND persists the new label
   * for future sessions, same structure as renderUnpleasantFeelingName
   * above. Identification is optional (NEED_GENERAL_KEY's own fallback
   * exists for exactly the no-selection case), so "continue" is always
   * enabled -- never gated the way goal_feeling's own button is on a
   * resolved mantra, since needs have no mantra concept.
   */
  function renderNeedSelection() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.chipRow}>
          {NEED_CATALOG.map((entry) => {
            const selected = session!.identifiedNeedKey === entry.key;
            return (
              <Pressable key={entry.key} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setIdentifiedNeed(current, entry.key, null))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.label}</Text>
              </Pressable>
            );
          })}
          {customNeeds.map((label) => {
            const selected = session!.identifiedNeedKey === null && session!.customNeedText === label;
            return (
              <Pressable key={label} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setIdentifiedNeed(current, null, label))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.row}>
          <TextInput style={styles.textInput} placeholder="צורך אחר..." value={needDraftText} onChangeText={setNeedDraftText} textAlign="right" />
          <Pressable
            style={[styles.secondaryButton, !needDraftText.trim() && styles.primaryButtonDisabled]}
            disabled={!needDraftText.trim()}
            onPress={() => {
              const label = needDraftText.trim();
              void addCustomNeed(label).then((updatedList) => setCustomNeeds(updatedList));
              updateSession((current) => setIdentifiedNeed(current, null, label));
              setNeedDraftText("");
            }}
          >
            <Text style={styles.secondaryButtonText}>הוסף</Text>
          </Pressable>
        </View>
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * Contextual Learning + ARC Urge task, Part C step 4 / ARC Urge
   * replacement-action task: "what other action could answer your
   * need?" -- asked right after the need itself, in EVERY ARC Urge
   * track and task phase. Write new/pick from history/confirm
   * auto-selection/skip. SELECTION ONLY: no duration here -- the timer
   * (minutes + seconds) is set at the end of the ARC Urge
   * (need_answering_action_duration), right before it runs.
   */
  function renderNeedAnsweringActionChoice() {
    const canConfirm = !!selectedNeedAnsweringActionId || needAnsweringActionDraftText.trim().length > 0;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        {needAnsweringActions.length > 0 && (
          <View style={styles.chipRow}>
            {needAnsweringActions.map((action) => {
              const selected = selectedNeedAnsweringActionId === action.id;
              return (
                <Pressable key={action.id} style={[styles.chip, selected && styles.chipSelected]} onPress={() => selectExistingNeedAnsweringAction(action)}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{action.text}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <TextInput
          style={styles.textInput}
          placeholder="פעולה חדשה (רשות)"
          value={selectedNeedAnsweringActionId ? "" : needAnsweringActionDraftText}
          onChangeText={updateNeedAnsweringActionDraftText}
          textAlign="right"
        />
        {!canConfirm && <Text style={styles.hint}>בחר פעולה קיימת או הגדר פעולה חדשה, או המשך בלי לבחור</Text>}
        <Pressable style={[styles.primaryButton, !canConfirm && styles.primaryButtonDisabled]} disabled={!canConfirm} onPress={() => void confirmNeedAnsweringActionChoice()}>
          <Text style={styles.primaryButtonText}>אישור</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => updateSession((current) => advanceActNowSession(skipNeedAnsweringActionChoice(current)))}>
          <Text style={styles.secondaryButtonText}>המשך בלי לבחור (לא יופיע טיימר השהייה בסוף התרגיל)</Text>
        </Pressable>
      </View>
    );
  }

  function renderGoalFeeling() {
    // Contextual Learning + ARC Urge task, Part C step 5 / Part D step
    // 4: each track offers (and ranks) its own distinct feeling
    // catalog -- the capability track's own
    // arc/capabilityFeelingCatalog.ts, the self-acceptance track's own
    // arc/selfAcceptanceFeelingCatalog.ts; every other mode keeps
    // SUPPORTIVE_FEELINGS unchanged. setFeelingSelection
    // (arc/actNowFlow.ts) already resolves mantras against this same
    // mode split.
    const feelingCatalog = mode === "arc_urge_capability" ? CAPABILITY_FEELINGS : mode === "arc_urge_acceptance" ? SELF_ACCEPTANCE_FEELINGS : SUPPORTIVE_FEELINGS;
    // Likes Stage 4: net new -- feelings were never boosted before
    // this stage. Task-scoped (per this task identity's own
    // "task_positive_feeling" likes) whenever a real taskIdentityId is
    // known; the plain, unboosted catalog order otherwise (the task-
    // less standalone entry point). ARC Feel task: feeling-scoped (per
    // feelingKey's own "feel_positive_feeling" likes) instead, once
    // resolved -- always resolved by the time this step is reachable
    // in feel mode (both paths that reach goal_feeling pass through
    // resolveArcFeelKeyAndPrefill first). Contextual Learning + ARC
    // Urge task, Part C step 5: the capability track's own flat/
    // unscoped "urge_capability_positive_feeling" tier takes priority
    // over both -- the two are mutually exclusive by mode anyway,
    // same reasoning as feelingKey/taskIdentityId never coexisting.
    const orderedFeelings =
      mode === "arc_urge_capability"
        ? sortByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "urge_capability_positive_feeling", (entry) => entry.key)
        : mode === "arc_urge_acceptance" && feelingKey
        ? sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)
        : mode === "feel" && feelingKey
        ? sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "feel_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)
        : taskIdentityId
        ? sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key)
        : feelingCatalog;
    return (
      <View style={styles.stepBlock}>
        {/* ARC Method Upgrade task, Part A: mode-aware question (resolveGoalFeelingQuestion), replacing the single fixed copy.question -- the edit-link back to choose_body_language that used to live here is gone too: that step is regulation-only now, and choose_positive_body_language's own "reuse regulation's body language" button supersedes it. */}
        <Text style={styles.prompt}>{resolveGoalFeelingQuestion(mode)}</Text>
        <View style={styles.chipRow}>
          {orderedFeelings.map((entry) => {
            const selected = session!.selectedFeeling === entry.key;
            return (
              <Pressable key={entry.key} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setFeelingSelection(current, entry.key, null))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="רגש אחר (רשות)"
          value={session!.selectedFeeling ? "" : session!.customFeelingText ?? ""}
          onChangeText={(text) => updateSession((current) => setFeelingSelection(current, null, text))}
          textAlign="right"
        />
        <Pressable
          style={[styles.primaryButton, !session!.resolvedFeelingMantra && styles.primaryButtonDisabled]}
          disabled={!session!.resolvedFeelingMantra}
          onPress={() => updateSession((current) => advanceActNowSession(current))}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderPresenceRating() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <ArcAddictionRatingRow value={session!.presenceRating} onChange={(value) => updateSession((current) => setPresenceRating(current, value))} label="נוכחות" />
        <Pressable
          style={[styles.primaryButton, session!.presenceRating === null && styles.primaryButtonDisabled]}
          disabled={session!.presenceRating === null}
          onPress={() => updateSession((current) => advanceActNowSession(current))}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * Unified feeling question task: the SAME yes/no question in every
   * ARC track (ARC Act, ARC Feel, both ARC Urge tracks) -- the old third
   * option "אני רוצה לחזק רגש חיובי" is gone: a positive feeling is
   * chosen on the very next screen, together with the negative one.
   * "כן" -> the combined negative + positive feelings screen.
   * "לא" -> no feeling work: ARC Act / ARC Urge go on to the action
   * imagery; ARC Feel / ARC Urge self-acceptance (no action to imagine)
   * finish here.
   */
  function renderUnpleasantFeelingCheck() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.row}>
          <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => answerUnpleasantFeelingCheck(current, "has_feeling"))}>
            <Text style={styles.primaryButtonText}>כן</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryButton}
            onPress={() => {
              const updated = answerUnpleasantFeelingCheck(session!, "ready_for_action");
              if (mode === "feel" || mode === "arc_urge_acceptance") {
                setSession(updated);
                void finishFlow({ skipManifest: true, sessionOverride: updated });
              } else {
                setSession(advanceActNowSession(updated));
              }
            }}
          >
            <Text style={styles.secondaryButtonText}>לא</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  /** Naming is always optional -- a fixed starter catalog + the trainee's own previously-added labels + "לא יודע" (explicitly moves on with no name) + a free-text "add your own" input that both selects AND persists the new label for future sessions. */
  function renderUnpleasantFeelingName() {
    // Contextual Learning + ARC Urge task, Part D step 3: the
    // acceptance track's own SELF_CRITICISM_FEELINGS catalog replaces
    // UNPLEASANT_FEELINGS -- and, per that catalog's own "must stay
    // fully independent from Need ARC/ARC Feel's own unpleasant-
    // feeling context" doc, a custom addition here is session-local
    // only, never persisted into the shared customUnpleasantFeelings
    // list below.
    const isSelfAcceptance = mode === "arc_urge_acceptance";
    const allLabels = isSelfAcceptance
      ? SELF_CRITICISM_FEELINGS.map((entry) => entry.label)
      : [...UNPLEASANT_FEELINGS.map((entry) => entry.label), ...customUnpleasantFeelings];
    // Positive-feeling-right-after-regulation fix: this screen now also
    // offers the "which positive feeling would you like to strengthen?"
    // choice -- previously a separate question asked much later, right
    // after regulation (acceptance_choice). Picking one (or leaving it
    // blank) here is what arc/actNowFlow.ts's "regulation" case now
    // reads directly, instead of asking again. Unified feeling question
    // task: ARC Urge (capability) reaches this screen too now, with its
    // own CAPABILITY_FEELINGS catalog/ranking. feelingKey isn't resolved into state yet at this point for
    // feel/arc_urge_acceptance modes (that only happens once this
    // screen's own "continue" is pressed) -- resolveArcFeelKey
    // recomputes the exact same value fresh from whatever negative
    // feeling is currently selected, reactive to every change here.
    const positiveFeelingCatalog = isSelfAcceptance ? SELF_ACCEPTANCE_FEELINGS : mode === "arc_urge_capability" ? CAPABILITY_FEELINGS : SUPPORTIVE_FEELINGS;
    const effectiveFeelingKey = resolveArcFeelKey(session!.unpleasantFeelingName);
    const orderedPositiveFeelings = mode === "arc_urge_capability"
      ? sortByPreferenceBoost(positiveFeelingCatalog, bodyLanguagePrefs, "urge_capability_positive_feeling", (entry) => entry.key)
      : isSelfAcceptance
      ? sortScopedByPreferenceBoost(positiveFeelingCatalog, bodyLanguagePrefs, "urge_acceptance_positive_feeling", { kind: "feeling", id: effectiveFeelingKey }, (entry) => entry.key)
      : mode === "feel"
      ? sortScopedByPreferenceBoost(positiveFeelingCatalog, bodyLanguagePrefs, "feel_positive_feeling", { kind: "feeling", id: effectiveFeelingKey }, (entry) => entry.key)
      : taskIdentityId
      ? sortScopedByPreferenceBoost(positiveFeelingCatalog, bodyLanguagePrefs, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key)
      : positiveFeelingCatalog;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <Text style={styles.hint}>{copy.instruction}</Text>
        <View style={styles.chipRow}>
          {allLabels.map((label) => {
            const selected = session!.unpleasantFeelingName === label;
            return (
              <Pressable key={label} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setUnpleasantFeelingName(current, label))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
          <Pressable style={[styles.chip, session!.unpleasantFeelingName === null && styles.chipSelected]} onPress={() => updateSession((current) => setUnpleasantFeelingName(current, null))}>
            <Text style={[styles.chipText, session!.unpleasantFeelingName === null && styles.chipTextSelected]}>לא יודע</Text>
          </Pressable>
        </View>
        <View style={styles.row}>
          <TextInput style={styles.textInput} placeholder="רגש אחר..." value={unpleasantFeelingDraftText} onChangeText={setUnpleasantFeelingDraftText} textAlign="right" />
          <Pressable
            style={[styles.secondaryButton, !unpleasantFeelingDraftText.trim() && styles.primaryButtonDisabled]}
            disabled={!unpleasantFeelingDraftText.trim()}
            onPress={() => {
              const label = unpleasantFeelingDraftText.trim();
              if (!isSelfAcceptance) void addCustomUnpleasantFeeling(label).then((updatedList) => setCustomUnpleasantFeelings(updatedList));
              updateSession((current) => setUnpleasantFeelingName(current, label));
              setUnpleasantFeelingDraftText("");
            }}
          >
            <Text style={styles.secondaryButtonText}>הוסף</Text>
          </Pressable>
        </View>
        <Text style={styles.prompt}>{POSITIVE_FEELING_TO_STRENGTHEN_QUESTION}</Text>
        <View style={styles.chipRow}>
          {orderedPositiveFeelings.map((entry) => {
            const selected = session!.selectedFeeling === entry.key;
            return (
              <Pressable key={entry.key} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setFeelingSelection(current, entry.key, null))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="רגש חיובי אחר (רשות)"
          value={session!.selectedFeeling ? "" : session!.customFeelingText ?? ""}
          onChangeText={(text) => updateSession((current) => setFeelingSelection(current, null, text))}
          textAlign="right"
        />
        <Pressable
          style={styles.primaryButton}
          onPress={() => {
            const advanced = advanceActNowSession(session!);
            // ARC Feel/ARC Urge self-acceptance tasks: the other point
            // either track's session can first learn its scoping key
            // (whatever name was just chosen, or the general bucket via
            // "לא יודע"/skip).
            if (mode === "feel" || mode === "arc_urge_acceptance") void resolveArcFeelKeyAndPrefill(advanced);
            else setSession(advanced);
          }}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderAcceptanceChoice() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.row}>
          <Pressable
            style={styles.primaryButton}
            onPress={() => {
              const updated = answerAcceptanceChoice(session!, "ready_for_action");
              // Contextual Learning + ARC Urge task, Part B/D: same
              // mandatory-imagery mode split as renderUnpleasantFeelingCheck's
              // own early-exit button above.
              if (mode === "feel" || mode === "arc_urge_acceptance") {
                setSession(updated);
                void finishFlow({ skipManifest: true, sessionOverride: updated });
              } else {
                setSession(advanceActNowSession(updated));
              }
            }}
          >
            {/* ARC Feel/ARC Urge self-acceptance tasks: same label-only distinction as renderUnpleasantFeelingCheck's own early-exit button. */}
            <Text style={styles.primaryButtonText}>{mode === "feel" || mode === "arc_urge_acceptance" ? "אני רוצה לסיים" : "אני מוכן לפעולה"}</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => updateSession((current) => answerAcceptanceChoice(current, "strengthen_positive"))}>
            <Text style={styles.secondaryButtonText}>אני רוצה לחזק רגש חיובי</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  /**
   * MethodUnify Stage 4: the one generic picker both body-language
   * steps render through -- "regulation" is reached ONLY on the
   * dwelling branch (a positive feeling is never yet known there, so
   * it sorts/auto-selects by the negative-feeling tier, falling back
   * to task-scoped then the plain global boost); "positive" is the
   * independent sibling reached from goal_feeling, sorting/auto-
   * selecting by the single posfeel_body_language tier only, and
   * offering the one extra affordance regulation doesn't need: a
   * button to reuse whatever body language was already chosen for
   * regulation, shown only when there is one to reuse. Both write
   * through the one generic toggleBodyLanguageOption(current, slot, id).
   */
  function renderBodyLanguagePicker(slot: "regulation" | "positive") {
    const eligibleOptions = resolveEligibleBodyLanguageOptions(session!.contractionRegions);
    const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(session!.unpleasantFeelingName);
    const eligible =
      slot === "positive"
        ? sortScopedByPreferenceBoost(
            eligibleOptions,
            bodyLanguagePrefs,
            "posfeel_body_language", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session!.selectedFeeling, session!.customFeelingText) },
            (option) => option.id
          )
        : negativeFeelingKey
        ? sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "feel_body_language", { kind: "feeling", id: negativeFeelingKey }, (option) => option.id)
        : taskIdentityId
        ? sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "task_body_language", { kind: "task", id: taskIdentityId }, (option) => option.id)
        : sortByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "body_language");
    const selectedOptionIds = slot === "positive" ? session!.selectedPositiveBodyLanguageOptionIds : session!.selectedBodyLanguageOptionIds;
    function handleToggle(optionId: BodyLanguageOptionId) {
      updateSession((current) => toggleBodyLanguageOption(current, slot, optionId));
    }
    // Unified feeling question task: after dwelling, the one body-
    // language question is about the POSITIVE feeling chosen on the
    // feelings screen -- acceptance, regulation and encoding follow it.
    const positiveFeelingCatalogKey: FeelingCatalogKey = mode === "arc_urge_capability" ? "capability" : mode === "arc_urge_acceptance" ? "selfAcceptance" : "supportive";
    const bodyLanguageQuestion =
      slot === "regulation" && session!.unpleasantFeelingChoice === "has_feeling"
        ? resolveChooseBodyLanguageQuestion(resolveFeelingLabel(positiveFeelingCatalogKey, session!.selectedFeeling, session!.customFeelingText) || null)
        : copy.question;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{bodyLanguageQuestion}</Text>
        <ActNowBodyLanguagePicker eligibleOptions={eligible} selectedOptionIds={selectedOptionIds} onToggle={handleToggle} />
        {slot === "positive" && session!.selectedBodyLanguageOptionIds.length > 0 && (
          <Pressable style={styles.linkButton} onPress={() => updateSession((current) => reuseRegulationBodyLanguageForPositive(current))}>
            <Text style={styles.linkButtonText}>השתמש באותה שפת גוף שבחרתי לוויסות</Text>
          </Pressable>
        )}
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * MethodUnify Stage 4: ARC Act's own "rate your current ability"
   * step -- reached first, before competing_urge_check, whenever the
   * task identity has a configured ability profile (wired at session
   * creation in a later stage); structurally identical to
   * renderPresenceRating's own 0-10 ArcAddictionRatingRow pattern.
   */
  function renderAbilityRating() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <ArcAddictionRatingRow value={session!.currentAbilityRating} onChange={(value) => updateSession((current) => setCurrentAbilityRating(current, value))} label="מסוגלות" />
        <Pressable
          style={[styles.primaryButton, session!.currentAbilityRating === null && styles.primaryButtonDisabled]}
          disabled={session!.currentAbilityRating === null}
          onPress={() => updateSession((current) => advanceActNowSession(current))}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * ARC Act Restructure task: the standalone action-imagery step --
   * reached only when "ability_rating" found NO real ability gap
   * (ability_encoding never ran this session), so this is the
   * exercise's own closing imagery content, reusing the EXACT SAME
   * resolveEncodingImageryMantra sentence ability_encoding's own
   * merged "imagery" sub-phase uses -- never shown twice, since
   * resolveNextStepForSession never routes through both in the same
   * session. hasReinforcedFeeling is false here (no ability sensation
   * was spread through the body on this route -- only the earlier
   * personal mantra from regular "encoding", still shown as the main
   * mantra here for visual continuity).
   */
  function renderActionImagery() {
    const imageryText = resolveEncodingImageryMantra(session!.firstActionText, session!.desiredSuccessText, false);
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="encoding"
          mantra={session!.personalMantraText ?? ""}
          belowCircleLines={imageryText ? [imageryText] : []}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session!.positiveOpeningRegions}
          arousalMode={resolveBodyLanguageArousalMode(session!.selectedPositiveBodyLanguageOptionIds)}
          onAdvance={() => updateSession((current) => advanceActNowSession(current))}
        />
      </View>
    );
  }

  /**
   * ARC Act Restructure task: the FINAL ability rating -- asked after
   * ability-reinforcement/action-imagery, whichever ran, writing the
   * fully independent finalAbilityRating field (never confused with
   * currentAbilityRating, the INITIAL rating taken before the gap
   * check), per the user's own explicit "store both separately"
   * requirement. Same ArcAddictionRatingRow pattern as renderAbilityRating.
   */
  function renderAbilityRatingFinal() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <ArcAddictionRatingRow value={session!.finalAbilityRating} onChange={(value) => updateSession((current) => setFinalAbilityRating(current, value))} label="מסוגלות" />
        <Pressable
          style={[styles.primaryButton, session!.finalAbilityRating === null && styles.primaryButtonDisabled]}
          disabled={session!.finalAbilityRating === null}
          onPress={() => updateSession((current) => advanceActNowSession(current))}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * ARC Act Restructure task: the exercise's own terminal screen --
   * the user's own explicit requirement is that this stays open
   * indefinitely until an explicit tap INSIDE the circle (no
   * auto-close timer anywhere in this function tree any more -- see
   * finishEncodingOrAdvanceToAbility's own doc comment). The tap is
   * handled by handleTaskCompletionAdvance below, which gates on the
   * FINAL ability rating (never the initial one) to decide whether to
   * offer the shorten-or-keep choice (Stage 6) before finishing.
   */
  function renderTaskCompletion() {
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="encoding"
          mantra={copy.instruction}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session!.positiveOpeningRegions}
          arousalMode={resolveBodyLanguageArousalMode(session!.selectedPositiveBodyLanguageOptionIds)}
          onAdvance={() => void handleTaskCompletionAdvance()}
        />
      </View>
    );
  }

  /**
   * ARC Act Restructure task: task_completion's own tap handler --
   * if the final ability rating still shows a real gap against the
   * task's required momentum level (the ability-reinforcement "didn't
   * work"), offers the shorten-or-keep choice (Stage 6's own screen
   * phase, written next) instead of finishing immediately; otherwise
   * finishes the flow directly. skipManifest is always true here --
   * ARC Manifest was already resolved earlier in THIS session (its
   * new, relocated trigger point, right after the emotional-coping
   * chain), never shown a second time via continuePastFeedbackAsync's
   * own old post-feedback trigger.
   */
  async function handleTaskCompletionAdvance() {
    if (!session) return;
    if (resolveAbilityGap(session.requiredAbilityLevel, session.finalAbilityRating) > 0) {
      const task = taskId ? await getTask(taskId) : null;
      if (task) {
        const effectiveMinutes =
          task.recurrence.kind === "recurring"
            ? resolveEffectiveOccurrence(task, todayLocalDateString(new Date()), await loadTaskOccurrenceOverrides()).expectedDurationMinutes
            : task.expectedDurationMinutes;
        setShortenTaskEffectiveMinutes(effectiveMinutes);
      } else {
        setShortenTaskEffectiveMinutes(null);
      }
      setPhase("shorten_or_keep_task");
      return;
    }
    await finishFlow({ skipManifest: true });
  }

  /**
   * ARC Act Restructure task: the "קיצור ל-X דקות" choice -- halves
   * ONLY today's occurrence (never the task's own template), via the
   * EXACT write path live/ActiveTaskScreen.tsx's own
   * handleAdjustNextTaskDuration uses: buildTaskOccurrenceOverride +
   * upsertTaskOccurrenceOverrideEntry for a recurring task (preserving
   * any other override already set for today, e.g. a manually moved
   * scheduledTime), a plain upsertTask duration patch for a one-time
   * one. ActiveTaskScreen's own reload()/resolveEffectiveOccurrence
   * merge (already tested, unchanged) picks this up automatically on
   * remount -- no further wiring needed there.
   */
  async function handleShortenTask() {
    if (taskId && shortenTaskEffectiveMinutes !== null) {
      const task = await getTask(taskId);
      if (task) {
        const halvedMinutes = suggestHalvedDuration(shortenTaskEffectiveMinutes);
        if (task.recurrence.kind === "recurring") {
          const todayLocal = todayLocalDateString(new Date());
          const overrides = await loadTaskOccurrenceOverrides();
          const existing = findTaskOccurrenceOverride(task.id, todayLocal, overrides);
          const override = buildTaskOccurrenceOverride(task, todayLocal, existing, { expectedDurationMinutes: halvedMinutes }, new Date().toISOString());
          await upsertTaskOccurrenceOverrideEntry(override);
        } else {
          await upsertTask({ ...task, expectedDurationMinutes: halvedMinutes });
        }
      }
    }
    await finishFlow({ skipManifest: true });
  }

  /** ARC Act Restructure task: the "השארה כפי שהיא" choice -- no write at all, same finishFlow tail as handleShortenTask. */
  async function handleKeepTaskAsIs() {
    await finishFlow({ skipManifest: true });
  }

  /**
   * ARC Method Upgrade task, Part A: the EXACT same 3-tier scope
   * renderChooseBodyLanguage's own sort/auto-select already resolves
   * (feeling-scoped > task-scoped > plain global) -- shared here so the
   * regulation-body-language like button below scores under the same
   * category/key its auto-select reads, independent of (and never
   * mixed with) the positive body-language/mantra likes at encoding.
   */
  function resolveRegulationBodyLanguageScope(
    currentSession: ActNowSessionState
  ): { category: "feel_body_language"; key: string } | { category: "task_body_language"; key: string } | { category: "body_language" } {
    const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(currentSession.unpleasantFeelingName);
    if (negativeFeelingKey) return { category: "feel_body_language", key: negativeFeelingKey };
    if (taskIdentityId) return { category: "task_body_language", key: taskIdentityId };
    return { category: "body_language" };
  }

  /** ARC Method Upgrade task, Part A: reads bodyLanguagePrefs (already loaded by the time regulation is reached -- every path to it passes through choose_body_language or choose_positive_body_language first) for the regulation like button's own ♡/♥ state. */
  function isRegulationBodyLanguageLiked(optionId: BodyLanguageOptionId): boolean {
    if (!session) return false;
    const scope = resolveRegulationBodyLanguageScope(session);
    return scope.category === "feel_body_language"
      ? isScopedPreferenceLiked(bodyLanguagePrefs, "feel_body_language", { kind: "feeling", id: scope.key }, optionId)
      : scope.category === "task_body_language"
      ? isScopedPreferenceLiked(bodyLanguagePrefs, "task_body_language", { kind: "task", id: scope.key }, optionId)
      : isLiked(bodyLanguagePrefs, "body_language", optionId);
  }

  /**
   * ARC Method Upgrade task, Part A: the regulation step's own
   * independent learning signal (negative feeling -> regulating body
   * language) -- separate from the picker's own generic, unscoped
   * per-chip like (arc/arcEnjoyPreferences.ts's plain "body_language"
   * category, shared across both body-language pickers) and from
   * encoding's own positive-body-language like (a later stage).
   * Deduped via midExerciseLikedComponentKeys so a repeated tap never
   * double-counts; persists immediately, same as every other like on
   * this screen, so it survives even if the trainee never reaches the
   * end of the exercise.
   */
  async function handleLikeRegulationBodyLanguage(optionId: BodyLanguageOptionId) {
    if (!session) return;
    const scope = resolveRegulationBodyLanguageScope(session);
    const key = `regulation_body_language:${scope.category}:${"key" in scope ? scope.key : "_"}:${optionId}`;
    if (midExerciseLikedComponentKeys.has(key)) return;
    const nowIso = new Date().toISOString();
    const updated =
      scope.category === "feel_body_language"
        ? incrementScopedPreference(bodyLanguagePrefs, "feel_body_language", { kind: "feeling", id: scope.key }, optionId, nowIso)
        : scope.category === "task_body_language"
        ? incrementScopedPreference(bodyLanguagePrefs, "task_body_language", { kind: "task", id: scope.key }, optionId, nowIso)
        : incrementPreference(bodyLanguagePrefs, "body_language", optionId, nowIso);
    setBodyLanguagePrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(key));
  }

  /**
   * ARC Method Upgrade task, Part B: encoding's own positive-body-
   * language like -- a single tier (posfeel_body_language, keyed by
   * the chosen positive feeling), exactly mirroring
   * choose_positive_body_language's own single-tier auto-select.
   * Independent of the regulation-body-language like above even when
   * the trainee chose the same option at both steps (structurally
   * separate (category, key) pairs). Uses mantraPrefs (loaded fresh
   * on entering encoding), not bodyLanguagePrefs (loaded at an earlier
   * step), so this always reads/writes the freshest list.
   */
  function isPositiveBodyLanguageLiked(optionId: BodyLanguageOptionId): boolean {
    if (!session) return false;
    const key = resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText);
    return isScopedPreferenceLiked(mantraPrefs, "posfeel_body_language", { kind: "positiveFeeling", id: key }, optionId);
  }

  async function handleLikePositiveBodyLanguage(optionId: BodyLanguageOptionId) {
    if (!session) return;
    const key = resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText);
    const dedupKey = `positive_body_language:${key}:${optionId}`;
    if (midExerciseLikedComponentKeys.has(dedupKey)) return;
    const nowIso = new Date().toISOString();
    const updated = incrementScopedPreference(mantraPrefs, "posfeel_body_language", { kind: "positiveFeeling", id: key }, optionId, nowIso);
    setMantraPrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(dedupKey));
  }

  /**
   * ARC Method Upgrade task, Part B: the personal-mantra category for
   * both this in-context like and the feedback screen's own (now
   * removed) row used to share -- posfeel_mantra when a positive
   * feeling is known, task_mantra for ARC Act's own no-reinforcement
   * path (never an artificial link to an unchosen feeling), the
   * plain, unscoped "mantra" category otherwise.
   */
  function resolvePersonalMantraLikeCategory(): "posfeel_mantra" | "task_mantra" | "mantra" {
    const hasPositiveFeeling = !!(session?.selectedFeeling || session?.customFeelingText?.trim());
    if (hasPositiveFeeling) return "posfeel_mantra";
    if (mode === "task" && taskIdentityId) return "task_mantra";
    return "mantra";
  }

  /**
   * ARC Method Upgrade task, Part B: encoding's own personal-mantra
   * like -- ALWAYS shown (the mantra is always chosen regardless of
   * reinforcement), satisfying "still show a like button for the
   * action-mantra" on ARC Act's own no-reinforcement path. Independent
   * of both the regulation-body-language like and the positive-body-
   * language like above, even when the same option/mantra is involved.
   */
  function isPersonalMantraLiked(): boolean {
    if (!session || !session.personalMantraId) return false;
    const category = resolvePersonalMantraLikeCategory();
    if (category === "posfeel_mantra") {
      const key = resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText);
      return isScopedPreferenceLiked(mantraPrefs, "posfeel_mantra", { kind: "positiveFeeling", id: key }, session.personalMantraId);
    }
    if (category === "task_mantra" && taskIdentityId) {
      return isScopedPreferenceLiked(mantraPrefs, "task_mantra", { kind: "task", id: taskIdentityId }, session.personalMantraId);
    }
    return isLiked(mantraPrefs, "mantra", session.personalMantraId);
  }

  async function handleLikePersonalMantra() {
    if (!session || !session.personalMantraId) return;
    const mantraId = session.personalMantraId;
    const category = resolvePersonalMantraLikeCategory();
    const dedupKey = `personal_mantra:${category}:${mantraId}`;
    if (midExerciseLikedComponentKeys.has(dedupKey)) return;
    const nowIso = new Date().toISOString();
    let updated: ArcEnjoyPreference[];
    if (category === "posfeel_mantra") {
      const key = resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText);
      updated = incrementScopedPreference(mantraPrefs, "posfeel_mantra", { kind: "positiveFeeling", id: key }, mantraId, nowIso);
    } else if (category === "task_mantra" && taskIdentityId) {
      updated = incrementScopedPreference(mantraPrefs, "task_mantra", { kind: "task", id: taskIdentityId }, mantraId, nowIso);
    } else {
      updated = incrementPreference(mantraPrefs, "mantra", mantraId, nowIso);
    }
    setMantraPrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(dedupKey));
  }

  /**
   * MethodUnify Stage 9: ability_encoding's own body-language like --
   * task-identity-scoped (never feeling-scoped: the ability profile is
   * configured once per taskIdentityId, not per feeling), via the one
   * shared scopedPreferences module (no parallel learning mechanism).
   * Only ever shown for a real catalog option -- a freely-typed custom
   * body-language choice has no catalog id to attach a like to, same
   * discipline the regulation/positive body-language likes already
   * follow for their own catalog-only options. Reuses mantraPrefs
   * (loaded fresh on entering "encoding", strictly before
   * ability_encoding is ever reached), same as the positive-body-
   * language/personal-mantra likes right above.
   */
  function isAbilityBodyLanguageLiked(optionId: BodyLanguageOptionId): boolean {
    if (!taskIdentityId) return false;
    return isScopedPreferenceLiked(mantraPrefs, "ability_body_language", { kind: "task", id: taskIdentityId }, optionId);
  }

  async function handleLikeAbilityBodyLanguage(optionId: BodyLanguageOptionId) {
    if (!taskIdentityId) return;
    const dedupKey = `ability_body_language:${taskIdentityId}:${optionId}`;
    if (midExerciseLikedComponentKeys.has(dedupKey)) return;
    const nowIso = new Date().toISOString();
    const updated = incrementScopedPreference(mantraPrefs, "ability_body_language", { kind: "task", id: taskIdentityId }, optionId, nowIso);
    setMantraPrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(dedupKey));
  }

  /** MethodUnify Stage 9: ability_encoding's own mantra like -- mirrors isAbilityBodyLanguageLiked's own discipline exactly: task-identity-scoped, catalog-only (a custom ability mantra has no catalog id to like). */
  function isAbilityMantraLiked(): boolean {
    if (!session || !taskIdentityId || !session.abilityMantraId || session.abilityMantraId === "custom") return false;
    return isScopedPreferenceLiked(mantraPrefs, "ability_mantra", { kind: "task", id: taskIdentityId }, session.abilityMantraId);
  }

  async function handleLikeAbilityMantra() {
    if (!session || !taskIdentityId || !session.abilityMantraId || session.abilityMantraId === "custom") return;
    const mantraId = session.abilityMantraId;
    const dedupKey = `ability_mantra:${taskIdentityId}:${mantraId}`;
    if (midExerciseLikedComponentKeys.has(dedupKey)) return;
    const nowIso = new Date().toISOString();
    const updated = incrementScopedPreference(mantraPrefs, "ability_mantra", { kind: "task", id: taskIdentityId }, mantraId, nowIso);
    setMantraPrefs(updated);
    await saveArcEnjoyPreferences(updated);
    setMidExerciseLikedComponentKeys((prev) => new Set(prev).add(dedupKey));
  }

  /**
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3:
   * the encoding step's own 2-phase (spreading -> imagery -> finish)
   * advance -- stays here, never inside the extracted
   * ActNowCircleStepRenderer, since it needs this screen's own
   * encodingTimeoutRef + finishFlow (previously a local
   * closure inside the old renderCircleStep's own encoding branch,
   * now a named function passed down as that component's own
   * onEncodingAdvance prop).
   */
  /**
   * ARC Acceptance Redesign task: dual_attention_sensations -- two
   * independent body-silhouette markings (pleasant/unpleasant,
   * toggleSensationAttentionRegion's own "kind" param), reusing the
   * SAME shared BodyMapMagnifier urge_body_mark's own renderer uses,
   * with a per-region color override so both sets show simultaneously
   * (green for pleasant, red for unpleasant) -- a small segmented
   * control above the map picks which set the NEXT tap edits. Both
   * sets are optional, same "continue with nothing marked" convention
   * as every other region-marking step in this engine.
   */
  function renderDualAttentionSensations() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.instruction}</Text>
        <Text style={styles.hint}>{copy.question}</Text>
        <View style={styles.row}>
          <Pressable
            style={[styles.secondaryButton, dualAttentionActiveKind === "pleasant" && styles.chipSelected]}
            onPress={() => setDualAttentionActiveKind("pleasant")}
          >
            <Text style={styles.secondaryButtonText}>תחושות נעימות</Text>
          </Pressable>
          <Pressable
            style={[styles.secondaryButton, dualAttentionActiveKind === "unpleasant" && styles.chipSelected]}
            onPress={() => setDualAttentionActiveKind("unpleasant")}
          >
            <Text style={styles.secondaryButtonText}>תחושות פחות נעימות</Text>
          </Pressable>
        </View>
        <BodyMapMagnifier
          selectedColor="#43A047"
          resolveSelectedColorForRegion={(region, side) =>
            session!.unpleasantSensationRegions.some((mark) => mark.region === region && mark.side === side) ? "#D32F2F" : null
          }
          isSelected={(region, side) =>
            session!.pleasantSensationRegions.some((mark) => mark.region === region && mark.side === side) ||
            session!.unpleasantSensationRegions.some((mark) => mark.region === region && mark.side === side)
          }
          onToggle={(region, side) => updateSession((current) => toggleSensationAttentionRegion(current, dualAttentionActiveKind, region, side))}
        />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  /**
   * ARC Acceptance Redesign task: accepting_unpleasant_sensations -- a
   * plain instructional circle step (no new selection), same
   * "fixed instruction text passed as the mantra prop" pattern every
   * other instruction-only circle step in this flow already uses
   * (competing_urge_awareness/competing_urge_outside_view).
   */
  function renderAcceptingUnpleasantSensations() {
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="acceptance_part_two"
          mantra={copy.instruction}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session!.openingRegions}
          arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}
          onAdvance={() => updateSession((current) => advanceActNowSession(current))}
        />
      </View>
    );
  }

  /**
   * Need ARC Competing-Urge Opening Sequence task: the opening yes/no
   * gate -- "כן" advances ordinarily (lands on the first of the 3 new
   * steps); "לא" skips straight to goal_feeling. A plain prompt+2-button
   * screen, same visual convention as the arc_manifest_choice phase
   * above, rendered inline in the main flow's own render chain (via
   * session.currentStep, not a separate ScreenPhase) since it's reached
   * for every fresh session, not a one-off side branch.
   */
  function renderCompetingUrgeCheck() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.row}>
          <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => answerCompetingUrgeCheck(current, true))}>
            <Text style={styles.primaryButtonText}>כן</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => updateSession((current) => answerCompetingUrgeCheck(current, false))}>
            <Text style={styles.secondaryButtonText}>לא</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  /**
   * Need ARC Competing-Urge Opening Sequence task: the 3 new steps
   * ("עצירה"/"מודעות לרצון"/"התבוננות מהצד באמצעות דמיון") -- a NEW
   * sibling render function rather than an extension of the shared
   * ActNowCircleStepRenderer, since that component's generic branch
   * passes mantra={session.resolvedFeelingMantra}, which is still blank
   * at this point in the flow (resolved only at goal_feeling, far below
   * these opening steps). This function instead passes the step's own
   * exact instruction text as the mantra prop directly, reusing
   * ArcBodyMantraCircle unmodified -- same center point, same
   * animations, same presenceColor as every other step.
   */
  function renderCompetingUrgeStep() {
    const stageByStep = {
      competing_urge_stop: "urge_acceptance",
      competing_urge_awareness: "thought_acceptance",
      competing_urge_outside_view: "acceptance_part_two",
    } as const;
    const stage = stageByStep[session!.currentStep as keyof typeof stageByStep];
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage={stage}
          mantra={copy.instruction}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session!.openingRegions}
          arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}
          onAdvance={handleCompetingUrgeStepAdvance}
        />
      </View>
    );
  }

  /**
   * MethodUnify Stage 8: the mandatory action imagery's own finish
   * point. ARC Act Restructure task: this function's own old job --
   * checking the ability gap and routing into "ability_encoding"
   * instead of finishing -- is now owned entirely by the engine
   * (arc/actNowFlow.ts's resolveNextStepForSession, via the generic
   * advanceActNowSession) and by advanceTaskPastEncoding below (ARC
   * Manifest + momentum-definition, both screen-only concerns, sit
   * BETWEEN encoding finishing and "ability_rating" actually being
   * shown). Mode "task" never reaches this function at all any more --
   * its own "spreading"->"imagery" tap goes straight to
   * advanceTaskPastEncoding instead (see handleEncodingAdvance below).
   * Kept, trimmed, for "feel"/"arc_urge_capability"/"arc_urge_acceptance"'s
   * own unchanged ending.
   *
   * No auto-close timer here, or anywhere else in this whole function
   * tree any more -- fixes the "the last screen disappears by itself"
   * bug (the user's own explicit requirement): every step's own final
   * screen now advances ONLY on an explicit tap.
   */
  function finishEncodingOrAdvanceToAbility() {
    void finishFlow({ skipManifest: false });
  }

  /**
   * Stuck-flow fix: the generic circle tap. When the current step has no
   * next step (e.g. ARC Feel / ARC Urge self-acceptance regulation with
   * no positive feeling chosen -- nothing left to encode), advancing was
   * a silent no-op and the flow froze. It now finishes the flow instead.
   */
  function handleCircleAdvance() {
    if (session && resolveNextStepForSession(session) === null) {
      void finishFlow({ skipManifest: false });
      return;
    }
    updateSession((current) => advanceActNowSession(current));
  }

  function handleEncodingAdvance() {
    if (effectiveEncodingPhase === "spreading") {
      // ARC Act Restructure task: mode "task" has no "imagery" sub-
      // phase of its own any more (action imagery moved into the new
      // ability-rating tail) -- this tap goes straight into that tail
      // instead of ever showing one.
      if (mode === "task") {
        void advanceTaskPastEncoding();
        return;
      }
      setEncodingPhase("imagery");
      return;
    }
    // "imagery" phase -- every mode except "task" (which never reaches
    // this phase any more). No auto-close timer; finishes only on this
    // explicit tap.
    finishEncodingOrAdvanceToAbility();
  }

  /** ARC Act Restructure task: ability_encoding's own 2-phase advance (spreading -> imagery -> the real step advance), same tap-only discipline as every other step -- no auto-close timer. See Stage 5 for its own render content. */
  function handleAbilityEncodingAdvance() {
    if (effectiveEncodingPhase === "spreading") {
      setEncodingPhase("imagery");
      return;
    }
    updateSession((current) => advanceActNowSession(current));
  }

  /** Picking an existing mantra from the chip row clears the draft text -- mutual exclusivity with typing a new one, same pattern as selectExistingSupportiveAction/updateSupportiveActionDraftText below. */
  function selectExistingMantra(mantra: ArcMantra) {
    setSelectedMantraId(mantra.id);
    setMantraDraftText("");
  }

  function updateMantraDraftText(text: string) {
    setMantraDraftText(text);
    setSelectedMantraId(null);
  }

  /**
   * Presence/Encoding Upgrade task, Part B: confirms the mantra
   * (write-new or picked-from-history), persists it via
   * resolveOrCreateArcMantra + upsertArcMantra (never creating a true
   * duplicate), stores both personalMantraId/personalMantraText onto
   * the session exactly once, then transitions to "spreading" --
   * resuming the EXISTING, untouched auto-advance timer from there
   * (handleEncodingAdvance above, completely unaware this new phase
   * ever existed).
   */
  async function handleConfirmMantra() {
    const existing = selectedMantraId ? arcMantras.find((candidate) => candidate.id === selectedMantraId) ?? null : null;
    const trimmedDraft = mantraDraftText.trim();
    if (!existing && !trimmedDraft) return;
    let mantra: ArcMantra;
    if (existing) {
      mantra = existing;
    } else {
      const result = resolveOrCreateArcMantra(arcMantras, trimmedDraft, new Date().toISOString());
      mantra = result.mantra;
      setArcMantras(result.mantras);
      await upsertArcMantra(mantra);
    }
    updateSession((current) => setPersonalMantra(current, mantra.id, mantra.text));
    setMantraDraftText("");
    setSelectedMantraId(null);
    setEncodingPhase("spreading");
  }

  /**
   * Presence/Encoding Upgrade task, Part A: answering cut_thought's own
   * yes/no question only ever sets the field (answerPresenceThoughtCheck
   * never advances by itself, same convention as answerUnpleasantFeelingCheck's
   * own early-exit branch) and moves the LOCAL phase to whichever
   * sub-UI comes next -- "no" shows CUT_THOUGHT_NO_THOUGHT_MESSAGE,
   * "yes" reveals the thought-writing field. Neither answer advances
   * the session itself yet; that's handleCutThoughtAdvance/
   * handleSkipThoughtWrite's own job, fired by a later tap.
   */
  function handleAnswerThoughtPresent(thoughtPresent: boolean) {
    updateSession((current) => answerPresenceThoughtCheck(current, thoughtPresent));
    setCutThoughtPhase(thoughtPresent ? "write_thought" : "no_message");
  }

  /** cut_thought's own tap-to-advance, reached only from the "no_message"/"write_thought" sub-phases (never "question", which neuters the circle's own onAdvance -- see ActNowCircleStepRenderer.tsx's own doc). Resets cutThoughtPhase back to "question" so a LATER session (a fresh restartFlow, or -- defensively -- revisiting this step at all) never opens on a stale sub-phase. */
  function handleCutThoughtAdvance() {
    setCutThoughtPhase("question");
    updateSession((current) => advanceActNowSession(current));
  }

  /** The explicit "עבור" skip button on the "write_thought" sub-phase -- clears any typed text AND advances in one action (merely tapping the still-visible circle with an empty field also works, via handleCutThoughtAdvance, but this is the zero-friction, no-keyboard-interaction path the spec calls for). */
  function handleSkipThoughtWrite() {
    updateSession((current) => setPresenceThoughtText(current, null));
    handleCutThoughtAdvance();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/*
         * Bug fix: this title used to be a hardcoded "ARC Act" left over
         * from the MethodUnify terminology sweep (which only fixed
         * user-facing BUTTON/destination strings, never checked this
         * main-flow title for mode-awareness) -- so ARC Feel and both
         * ARC Urge tracks' own main-flow steps (unpleasant_feeling_name,
         * acceptance_choice, goal_feeling, dwell_in_sensation, etc.)
         * displayed "ARC Act" even though mode !== "task". Mirrors the
         * same mode ternary already used throughout this file (e.g. the
         * feedback phase's own primary-button handler above).
         */}
        <Text style={styles.title}>{mode === "feel" ? "ARC Feel" : mode === "arc_urge_capability" || mode === "arc_urge_acceptance" ? "ARC Urge" : "ARC Act"}</Text>
        {session.currentStep === "ability_rating" && renderAbilityRating()}
        {session.currentStep === "action_imagery" && renderActionImagery()}
        {session.currentStep === "ability_rating_final" && renderAbilityRatingFinal()}
        {session.currentStep === "task_completion" && renderTaskCompletion()}
        {session.currentStep === "competing_urge_check" && renderCompetingUrgeCheck()}
        {["competing_urge_stop", "competing_urge_awareness", "competing_urge_outside_view"].includes(session.currentStep) && renderCompetingUrgeStep()}
        {session.currentStep === "dual_attention_sensations" && renderDualAttentionSensations()}
        {session.currentStep === "accepting_unpleasant_sensations" && renderAcceptingUnpleasantSensations()}
        {session.currentStep === "presence_rating" && renderPresenceRating()}
        {session.currentStep === "unpleasant_feeling_check" && renderUnpleasantFeelingCheck()}
        {session.currentStep === "unpleasant_feeling_name" && renderUnpleasantFeelingName()}
        {session.currentStep === "acceptance_choice" && renderAcceptanceChoice()}
        {session.currentStep === "urge_body_mark" && renderUrgeBodyMark()}
        {session.currentStep === "need_selection" && renderNeedSelection()}
        {session.currentStep === "need_answering_action_choice" && renderNeedAnsweringActionChoice()}
        {session.currentStep === "goal_feeling" && renderGoalFeeling()}
        {session.currentStep === "dwell_in_sensation" && (
          <ActNowDwellStepRenderer
            instruction={copy.instruction}
            contractionRegions={session.contractionRegions}
            onToggleContractionRegion={(region, side) => updateSession((current) => toggleContractionRegion(current, region, side))}
            dwellTimerRun={dwellTimerRun}
            now={now}
            dwellDurationMinutes={dwellDurationMinutes}
            onIncrementDwellDuration={() => setDwellDurationMinutes((current) => incrementAdjustableTimerMinutes(current))}
            onDecrementDwellDuration={() => setDwellDurationMinutes((current) => decrementAdjustableTimerMinutes(current))}
            onStartDwellTimer={() => startDwellTimer(dwellDurationMinutes)}
            onPauseDwellTimer={pauseDwellTimer}
            onResumeDwellTimer={resumeDwellTimer}
            onAdvance={() => void advanceFromDwellInSensation()}
          />
        )}
        {session.currentStep === "choose_body_language" && renderBodyLanguagePicker("regulation")}
        {session.currentStep === "choose_positive_body_language" && renderBodyLanguagePicker("positive")}
        {[
          "cut_thought",
          "presence_dual_attention",
          "presence_attention_transfer",
          "widen_field",
          "sound_awareness",
          "acceptance",
          "regulation",
          "encoding",
          "ability_encoding",
        ].includes(session.currentStep) && (
          <ActNowCircleStepRenderer
            session={session}
            copy={copy}
            encodingPhase={effectiveEncodingPhase}
            mode={mode}
            onAdvance={handleCircleAdvance}
            onEncodingAdvance={handleEncodingAdvance}
            onAbilityEncodingAdvance={handleAbilityEncodingAdvance}
            onHeardSoundTextChange={(text) => updateSession((current) => setHeardSoundText(current, text))}
            cutThoughtPhase={cutThoughtPhase}
            onAnswerThoughtPresent={handleAnswerThoughtPresent}
            onCutThoughtAdvance={handleCutThoughtAdvance}
            onThoughtTextChange={(text) => updateSession((current) => setPresenceThoughtText(current, text))}
            onSkipThoughtWrite={handleSkipThoughtWrite}
            mantraOptions={
              session.selectedFeeling || session.customFeelingText?.trim()
                ? sortScopedByPreferenceBoost(
                    arcMantras,
                    mantraPrefs,
                    "posfeel_mantra", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText) },
                    (mantra) => mantra.id
                  )
                : mode === "task" && taskIdentityId
                ? sortScopedByPreferenceBoost(arcMantras, mantraPrefs, "task_mantra", { kind: "task", id: taskIdentityId }, (mantra) => mantra.id)
                : sortByPreferenceBoost(arcMantras, mantraPrefs, "mantra")
            }
            mantraDraftText={mantraDraftText}
            selectedMantraId={selectedMantraId}
            onMantraDraftTextChange={updateMantraDraftText}
            onSelectExistingMantra={selectExistingMantra}
            onConfirmMantra={() => void handleConfirmMantra()}
            isRegulationBodyLanguageLiked={isRegulationBodyLanguageLiked}
            onLikeRegulationBodyLanguage={(optionId) => void handleLikeRegulationBodyLanguage(optionId)}
            isPositiveBodyLanguageLiked={isPositiveBodyLanguageLiked}
            onLikePositiveBodyLanguage={(optionId) => void handleLikePositiveBodyLanguage(optionId)}
            isPersonalMantraLiked={isPersonalMantraLiked()}
            onLikePersonalMantra={() => void handleLikePersonalMantra()}
            isAbilityBodyLanguageLiked={isAbilityBodyLanguageLiked}
            onLikeAbilityBodyLanguage={(optionId) => void handleLikeAbilityBodyLanguage(optionId)}
            isAbilityMantraLiked={isAbilityMantraLiked()}
            onLikeAbilityMantra={() => void handleLikeAbilityMantra()}
          />
        )}
        {/* Part E: "exit anytime" -- available throughout the capability/acceptance step graph above, never just at feedback, mirroring ArcAddictionSessionScreen's own existing ARC_SKIP/END_SESSION affordances staying reachable throughout its own stages. Writes skipped: true so ArcAddictionSessionScreen dispatches ARC_SKIP rather than ARC_COMPLETE for this run. */}
        {(mode === "arc_urge_capability" || mode === "arc_urge_acceptance") && returnTo === "arc_addiction" && (
          <Pressable style={styles.linkButton} onPress={() => void exitToArcAddiction(true)}>
            <Text style={styles.linkButtonText}>יציאה מהתרגיל (חזרה ל־ARC Addiction)</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  scrollContent: { flexGrow: 1, padding: 20, alignItems: "center", gap: 16 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 17, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 13, color: "#666", textAlign: "center" },
  stepBlock: { width: "100%", alignItems: "center", gap: 14 },
  row: { flexDirection: "row-reverse", gap: 14 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  chipTextSelected: { color: "#00698C" },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
  /** EntryUpgrade task: the "הדחף עדיין חזק" crossover button -- same shape as secondaryButton, solid red instead of outlined blue, matching this file's existing #D32F2F unpleasant-sensation accent color. */
  dangerButton: { backgroundColor: "#D32F2F", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  dangerButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  linkButton: { paddingVertical: 10 },
  linkButtonText: { color: "#666", fontSize: 13 },
  circleWrap: { width: "100%", alignItems: "center", gap: 10 },
});
