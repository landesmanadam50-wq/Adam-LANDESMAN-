import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import {
  advanceActNowSession,
  completeActNowSession,
  createActNowSession,
  resolveBodyLanguageArousalMode,
  resolveEligibleBodyLanguageOptions,
  resolveEncodingImageryMantra,
  toggleBodyLanguageOption,
  setDesiredSuccessText,
  setFeelingSelection,
  setFirstActionFromLinkedTask,
  setFirstActionText,
  setHeardSoundText,
  toggleContractionRegion,
} from "../arc/actNowFlow.ts";
import type { ActNowSessionState, BodyLanguageOptionId } from "../arc/actNowFlow.ts";
import { ACT_NOW_STEP_COPY } from "../arc/actNowCopy.ts";
import { SUPPORTIVE_FEELINGS, resolveEncodingSpreadMantra, resolveSupportiveFeelingLabel } from "../arc/supportiveFeelingCatalog.ts";
import { applyActNowSnapshotToSession, captureActNowSnapshot, findActNowSnapshotById, generateActNowSnapshotId } from "../arc/actNowSaving.ts";
import type { ActNowSnapshot } from "../arc/actNowSaving.ts";
import { createActNowSmallActionTimerRun, finishActNowSmallActionTimerRunEarly, getActNowSmallActionTimerStatus } from "../arc/actNowSmallActionTimer.ts";
import type { ActNowSmallActionTimerRun } from "../arc/actNowSmallActionTimer.ts";
import { createActNowDwellTimerRun, getActNowDwellTimerStatus, pauseActNowDwellTimerRun, resumeActNowDwellTimerRun } from "../arc/actNowDwellTimer.ts";
import type { ActNowDwellTimerRun } from "../arc/actNowDwellTimer.ts";
import {
  captureSupportiveExperienceContextFromActNowSession,
  generateSupportiveExperienceContextId,
  retagSupportiveExperienceContextOrigin,
} from "../arc/supportiveExperienceContext.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import { syncFloatingTertiaryTimer } from "../data/floatingTimerOverlay.ts";
import { applyScheduleMode, resolveCurrentTaskState, resolveDailyPlan } from "../arc/dailyPlan.ts";
import { resolveEffectiveScheduleMode } from "../arc/weeklyScheduleMode.ts";
import { parseCalendarDate, todayLocalDateString } from "../program/dateUtils.ts";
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
import { incrementPreference, isLiked, pickWeightedBehavior, sortByPreferenceBoost, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
import { resolveBodyLanguageInstructionLines } from "../arc/bodyLanguageSecondPersonCopy.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES, decrementAdjustableTimerMinutes, incrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
import {
  getTask,
  loadActNowSnapshots,
  loadActNowSmallActionTimerRun,
  saveActNowSmallActionTimerRun,
  clearActNowSmallActionTimerRun,
  loadActNowDwellTimerRun,
  saveActNowDwellTimerRun,
  clearActNowDwellTimerRun,
  clearSupportiveExperienceContext,
  loadArcEnjoyPreferences,
  saveArcEnjoyPreferences,
  loadDailyScheduleModeOverrides,
  loadPurposeManifests,
  loadTaskOccurrenceCompletions,
  loadTaskOccurrenceOverrides,
  loadTaskStageProgress,
  loadTaskTimerRun,
  loadTasks,
  loadWeeklyScheduleModeSettings,
  saveSupportiveExperienceContext,
  upsertActNowSnapshotEntry,
  upsertTask,
} from "../data/storage.ts";
import ArcBodyMantraCircle from "./components/ArcBodyMantraCircle.tsx";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";
import BodyMapMagnifier from "./components/BodyMapMagnifier.tsx";
import TimerDurationStepper from "./components/TimerDurationStepper.tsx";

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
 *    contraction marking -- the same marking surface
 *    ArcAddictionArcRunner.tsx's own "body_mark" step already uses, as
 *    its own standalone (non-circle) step, same convention as that
 *    runner's own circle/non-circle step split.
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
  | "confirm_resume"
  | "flow"
  | "arc_manifest_choice"
  | "arc_manifest_picker"
  | "arc_manifest_pages"
  | "short_action_duration"
  | "small_action_timer";
type EncodingPhase = "spreading" | "imagery";

interface OtherTaskOption {
  id: string;
  title: string;
}

/**
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, section 2: "other
 * tasks that aren't overdue" for the goal-first-action step's own task
 * picker -- today's scheduled plan, minus whatever resolveCurrentTaskState
 * already classifies as `current`/`overdue`, minus the task this screen
 * itself is already running for. Reuses the exact same resolution
 * data/emotionalCheckInRouting.ts's own resolveAndOpenNextTask performs
 * (resolveDailyPlan + applyScheduleMode + resolveCurrentTaskState),
 * never a second, parallel "what's scheduled today" engine.
 */
async function resolveOtherNonOverdueTaskOptions(excludeTaskId: string | null): Promise<OtherTaskOption[]> {
  const tasks = await loadTasks();
  const [overrides, completions, weekdaySettings, dateModeOverrides] = await Promise.all([
    loadTaskOccurrenceOverrides(),
    loadTaskOccurrenceCompletions(),
    loadWeeklyScheduleModeSettings(),
    loadDailyScheduleModeOverrides(),
  ]);
  const dateLocal = todayLocalDateString(new Date());
  const { year, month, day } = parseCalendarDate(dateLocal);
  const dateObj = new Date(year, month - 1, day);
  const weekday = dateObj.getDay();
  const effectiveMode = resolveEffectiveScheduleMode(weekday, dateLocal, weekdaySettings, dateModeOverrides);
  const plan = resolveDailyPlan(tasks, overrides, completions, dateLocal, dateObj);
  const scheduled = applyScheduleMode(plan, effectiveMode);
  const state = resolveCurrentTaskState(scheduled, new Date(), null, excludeTaskId);

  const excludedIds = new Set<string>();
  if (state.current) excludedIds.add(state.current.task.id);
  for (const entry of state.overdue) excludedIds.add(entry.task.id);
  if (excludeTaskId) excludedIds.add(excludeTaskId);

  return scheduled.filter((entry) => !excludedIds.has(entry.task.id)).map((entry) => ({ id: entry.task.id, title: entry.task.title }));
}

/**
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: optional
 * `returnTo` lets ARC Focus's own check-in screen ("Need ARC" button)
 * hand the trainee back into ARC Focus once this flow completes, instead
 * of the ordinary small-action-timer phase -- the already-captured
 * SupportiveExperienceContext (re-tagged to the "arc_focus" origin right
 * before navigating, see finishFlowAndStartTimer below) is what carries
 * the chosen feeling/body-language forward; this is a pure navigation
 * branch, no new session state. Absent (every other existing entry
 * point into this screen), behavior is completely unchanged.
 */
export default function ActNowFlowScreen({
  taskId = null,
  returnTo = null,
  arcFocusPracticeId = null,
  enjoyActionText = null,
}: {
  taskId?: string | null;
  returnTo?: "arc_focus" | "arc_behaviour" | null;
  arcFocusPracticeId?: string | null;
  /** ARC Enjoy task, section 5: the active ARC-Enjoy enjoy-stage's own chosen action text, passed through by live/ActiveTaskScreen.tsx's "Need ARC" button -- seeds a genuinely fresh session's own firstActionText (never the resumed-snapshot/already-running-timer branches), so the encoding step imagines performing THIS action. null for every task with no active enjoy stage, which behaves exactly as before. */
  enjoyActionText?: string | null;
}) {
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [session, setSession] = useState<ActNowSessionState | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<ActNowSnapshot | null>(null);
  const [encodingPhase, setEncodingPhase] = useState<EncodingPhase>("spreading");
  const [timerRun, setTimerRun] = useState<ActNowSmallActionTimerRun | null>(null);
  const [dwellTimerRun, setDwellTimerRun] = useState<ActNowDwellTimerRun | null>(null);
  const [currentTaskOption, setCurrentTaskOption] = useState<OtherTaskOption | null>(null);
  const [otherTaskOptions, setOtherTaskOptions] = useState<OtherTaskOption[]>([]);
  const [showOtherTasksPicker, setShowOtherTasksPicker] = useState(false);
  const [eligibleManifests, setEligibleManifests] = useState<PurposeManifest[]>([]);
  const [manifestStepState, setManifestStepState] = useState<ArcManifestStepState | null>(null);
  /** ARC Enjoy task, section 5: loaded once alongside eligibleManifests -- feeds both the weighted behavior draw and the per-behavior like button's own current state. */
  const [manifestBehaviorPrefs, setManifestBehaviorPrefs] = useState<ArcEnjoyPreference[]>([]);
  /** ARC Enjoy task, section 1/6: loaded once the trainee reaches choose_body_language -- feeds the sort-with-boost wrap below (the per-chip like icon's own state/persistence is owned by ActNowBodyLanguagePicker itself). */
  const [bodyLanguagePrefs, setBodyLanguagePrefs] = useState<ArcEnjoyPreference[]>([]);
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
  const [shortActionMinutes, setShortActionMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  const [dwellDurationMinutes, setDwellDurationMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  const [now, setNow] = useState(Date.now());
  const encodingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (taskId) {
        const task = await getTask(taskId);
        if (!cancelled && task?.savedActNowExerciseId) {
          const snapshots = await loadActNowSnapshots();
          const snapshot = findActNowSnapshotById(snapshots, task.savedActNowExerciseId);
          if (snapshot) {
            setSavedSnapshot(snapshot);
            setPhase("confirm_resume");
            return;
          }
        }
      }
      if (!cancelled) {
        // Need ARC / ARC Focus / ARC Behaviour Expansion task, section 8:
        // a genuinely fresh flow start (no resumable timer/snapshot found
        // above) clears any stale SupportiveExperienceContext left over
        // from an unrelated, possibly-abandoned earlier run, before this
        // run writes its own fresh one on completion -- "never leak
        // stale data from a previous exercise run."
        void clearSupportiveExperienceContext();
        // ARC Enjoy task, section 5: pre-fills (never force-skips) the
        // first-action text from the active enjoy stage's own chosen
        // action, so the encoding step imagines performing THIS action
        // -- still shown/editable at the goal_first_action step exactly
        // like any other firstActionText, zero changes needed there.
        setSession(
          enjoyActionText
            ? setFirstActionText(createActNowSession(taskId, new Date().toISOString()), enjoyActionText)
            : createActNowSession(taskId, new Date().toISOString())
        );
        setPhase("flow");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId is a stable route param.
  }, []);

  useEffect(() => {
    if (phase !== "small_action_timer" || !timerRun || timerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [phase, timerRun]);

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

  /** Loads this step's own task-linking candidates (the current task's title + today's other, non-overdue tasks) only once the trainee actually reaches this step -- never speculatively on mount. */
  useEffect(() => {
    if (!session || session.currentStep !== "goal_first_action") return;
    let cancelled = false;
    (async () => {
      if (taskId) {
        const task = await getTask(taskId);
        if (!cancelled && task) setCurrentTaskOption({ id: task.id, title: task.title });
      }
      const others = await resolveOtherNonOverdueTaskOptions(taskId);
      if (!cancelled) setOtherTaskOptions(others);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- taskId is a stable route param.
  }, [session?.currentStep]);

  /** ARC Enjoy task, section 1/6: loaded only once the trainee actually reaches this step -- never speculatively on mount, same convention as goal_first_action's own effect above. Feeds renderChooseBodyLanguage's own sortByPreferenceBoost wrap. */
  useEffect(() => {
    if (!session || session.currentStep !== "choose_body_language") return;
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setBodyLanguagePrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [session?.currentStep]);

  useEffect(() => {
    return () => {
      if (encodingTimeoutRef.current) clearTimeout(encodingTimeoutRef.current);
    };
  }, []);

  function updateSession(mutator: (current: ActNowSessionState) => ActNowSessionState) {
    setSession((current) => (current ? mutator(current) : current));
  }

  /** Resets every per-practice duration-stepper/ARC-Manifest state fresh -- called at the start of every new flow instance, so a prior practice's chosen short-action/dwell duration or drawn-behavior/manifest-choice never carries over to this one. */
  function resetPerPracticeState() {
    setEligibleManifests([]);
    setManifestStepState(null);
    setShortActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
    setDwellDurationMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  }

  function resumeFromSnapshot() {
    if (!savedSnapshot) return;
    void clearSupportiveExperienceContext();
    resetPerPracticeState();
    const fresh = createActNowSession(taskId, new Date().toISOString());
    setSession({ ...applyActNowSnapshotToSession(fresh, savedSnapshot), currentStep: "cut_thought" });
    setPhase("flow");
  }

  function editFromSnapshot() {
    if (!savedSnapshot) return;
    void clearSupportiveExperienceContext();
    resetPerPracticeState();
    const fresh = createActNowSession(taskId, new Date().toISOString());
    setSession(applyActNowSnapshotToSession(fresh, savedSnapshot));
    setPhase("flow");
  }

  function startFreshIgnoringSnapshot() {
    void clearSupportiveExperienceContext();
    resetPerPracticeState();
    setSession(createActNowSession(taskId, new Date().toISOString()));
    setPhase("flow");
  }

  async function finishFlowAndStartTimer() {
    if (!session) return;
    const nowIso = new Date().toISOString();
    const completed = completeActNowSession(session, nowIso);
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
      router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId } });
      return;
    }

    // ARC Manifest step task: ARC Manifest is specifically a precursor
    // to the SHORT ACTION ("קידוד ← בחירה אם לבצע ARC Manifest ← מניפסט
    // ← ביצוע הפעולה הקצרה"), never a precursor to an ARC Focus/ARC
    // Behaviour hand-off -- neither of which ever performs a short
    // action at all. Both returnTo branches above already returned, so
    // this eligibility check only ever runs on the ordinary completion
    // path that's actually heading toward the short-action timer.
    const manifests = await loadPurposeManifests();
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
   * sites (finishFlowAndStartTimer's own no-eligible-manifest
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
   * The actual "create and persist the short-action timer run" tail --
   * factored out of finishFlowAndStartTimer so both the no-eligible-
   * manifest fallthrough and the new ARC Manifest choice/picker/pages
   * phases (which all eventually land on "short_action_duration") share
   * the exact same completion logic, parameterized by the trainee's own
   * chosen duration (arc/adjustableTimerDuration.ts) instead of the old
   * hardcoded 5-minute constant.
   */
  async function startSmallActionTimer(durationMinutes: number) {
    if (!session) return;
    const nowIso = new Date().toISOString();
    const existingId = taskId ? (await getTask(taskId))?.savedActNowExerciseId ?? null : null;
    const existingSnapshotList = await loadActNowSnapshots();
    const existing = existingId ? findActNowSnapshotById(existingSnapshotList, existingId) : null;
    const freshCapture = captureActNowSnapshot(session, existing?.id ?? generateActNowSnapshotId(), nowIso);
    const snapshot = existing ? { ...freshCapture, createdAt: existing.createdAt } : freshCapture;
    await upsertActNowSnapshotEntry(snapshot);
    if (taskId) {
      const task = await getTask(taskId);
      if (task) await upsertTask({ ...task, savedActNowExerciseId: snapshot.id });
    }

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

  function restartFlow() {
    void syncFloatingTertiaryTimer(null);
    void clearSupportiveExperienceContext();
    setEncodingPhase("spreading");
    resetPerPracticeState();
    setSession(createActNowSession(taskId, new Date().toISOString()));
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

  if (phase === "confirm_resume") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>Need ARC</Text>
          <Text style={styles.prompt}>זה מה שהגדרת בפעם הקודמת</Text>
          <View style={styles.row}>
            <Pressable style={styles.primaryButton} onPress={resumeFromSnapshot}>
              <Text style={styles.primaryButtonText}>המשך</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={editFromSnapshot}>
              <Text style={styles.secondaryButtonText}>ערוך</Text>
            </Pressable>
          </View>
          <Pressable style={styles.linkButton} onPress={startFreshIgnoringSnapshot}>
            <Text style={styles.linkButtonText}>התחל מההתחלה</Text>
          </Pressable>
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
              <Pressable style={styles.secondaryButton} onPress={restartFlow}>
                <Text style={styles.secondaryButtonText}>Need ARC</Text>
              </Pressable>
            </View>
          )}
          {/* ARC Enjoy task, section 1/7: a generic, session-level like for the WHOLE Need ARC exercise -- independent of any per-step signal, never gating/altering the buttons above. */}
          <Pressable style={styles.secondaryButton} onPress={() => void toggleExerciseSessionLike("need_arc")}>
            <Text style={styles.secondaryButtonText}>{isLiked(exerciseLikePrefs, "exercise_session", "need_arc") ? "♥ אהבתי את Need ARC" : "♡ אהבתי את Need ARC"}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return null;

  if (phase === "arc_manifest_choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>Need ARC</Text>
          <Text style={styles.prompt}>לבצע ARC Manifest?</Text>
          <View style={styles.row}>
            <Pressable style={styles.primaryButton} onPress={chooseArcManifest}>
              <Text style={styles.primaryButtonText}>ביצוע ARC Manifest</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={skipArcManifest}>
              <Text style={styles.secondaryButtonText}>מעבר ישיר לפעולה הקצרה</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "arc_manifest_picker") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>Need ARC</Text>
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
    const manifestBelowLines = resolveBodyLanguageInstructionLines(session.selectedBodyLanguageOptionIds);
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.title}>Need ARC</Text>
          <View style={styles.circleWrap}>
            <ArcBodyMantraCircle
              stage="encoding"
              mantra={manifestMantra}
              belowCircleLines={manifestBelowLines}
              presenceColor="#00B0FF"
              contractionRegions={[]}
              closureRegions={[]}
              openingRegions={session.openingRegions}
              arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}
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
          <Text style={styles.title}>Need ARC</Text>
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

  const copy = ACT_NOW_STEP_COPY[session.currentStep];

  function renderGoalFeeling() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.chipRow}>
          {SUPPORTIVE_FEELINGS.map((entry) => {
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

  function renderGoalFirstAction() {
    const value = session!.firstActionText;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        {currentTaskOption && (
          <Pressable
            style={[styles.chip, session!.linkedTaskId === currentTaskOption.id && styles.chipSelected]}
            onPress={() => updateSession((current) => setFirstActionFromLinkedTask(current, currentTaskOption.id, currentTaskOption.title))}
          >
            <Text style={[styles.chipText, session!.linkedTaskId === currentTaskOption.id && styles.chipTextSelected]}>{`המשימה הנוכחית: ${currentTaskOption.title}`}</Text>
          </Pressable>
        )}
        {otherTaskOptions.length > 0 && (
          <Pressable style={styles.linkButton} onPress={() => setShowOtherTasksPicker((shown) => !shown)}>
            <Text style={styles.linkButtonText}>משימה אחרת</Text>
          </Pressable>
        )}
        {showOtherTasksPicker && (
          <View style={styles.chipRow}>
            {otherTaskOptions.map((option) => {
              const selected = session!.linkedTaskId === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    updateSession((current) => setFirstActionFromLinkedTask(current, option.id, option.title));
                    setShowOtherTasksPicker(false);
                  }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.title}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <TextInput style={styles.textInput} placeholder="לדוגמה: לקום ולפתוח את הספר" value={value} onChangeText={(text) => updateSession((current) => setFirstActionText(current, text))} textAlign="right" />
        <Pressable style={[styles.primaryButton, !value.trim() && styles.primaryButtonDisabled]} disabled={!value.trim()} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderGoalDesiredSuccess() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <Text style={styles.hint}>{copy.instruction}</Text>
        <TextInput
          style={styles.textInput}
          placeholder="לדוגמה: לסיים פרק אחד"
          value={session!.desiredSuccessText ?? ""}
          onChangeText={(text) => updateSession((current) => setDesiredSuccessText(current, text))}
          textAlign="right"
        />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderDwellInSensation() {
    const dwellStatus = dwellTimerRun ? getActNowDwellTimerStatus(dwellTimerRun, now) : null;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.instruction}</Text>
        <Text style={styles.hint}>אפשר לסמן אזורים מכווצים, או להמשיך בלי לסמן.</Text>
        <BodyMapMagnifier
          selectedColor="#D32F2F"
          isSelected={(region, side) => session!.contractionRegions.some((entry) => entry.region === region && entry.side === side)}
          onToggle={(region, side) => updateSession((current) => toggleContractionRegion(current, region, side))}
        />
        {!dwellTimerRun && (
          <TimerDurationStepper
            minutes={dwellDurationMinutes}
            onIncrement={() => setDwellDurationMinutes((current) => incrementAdjustableTimerMinutes(current))}
            onDecrement={() => setDwellDurationMinutes((current) => decrementAdjustableTimerMinutes(current))}
            onStart={() => startDwellTimer(dwellDurationMinutes)}
          />
        )}
        {dwellTimerRun && dwellStatus && (
          <View style={styles.stepBlock}>
            <Text style={styles.hint}>{dwellStatus.paused ? "הטיימר מושהה" : `נותרו ${Math.max(0, Math.ceil(dwellStatus.remainingSeconds / 60))} דקות`}</Text>
            <View style={styles.row}>
              {dwellStatus.paused ? (
                <Pressable style={styles.secondaryButton} onPress={resumeDwellTimer}>
                  <Text style={styles.secondaryButtonText}>המשך טיימר</Text>
                </Pressable>
              ) : (
                <Pressable style={styles.secondaryButton} onPress={pauseDwellTimer}>
                  <Text style={styles.secondaryButtonText}>השהה</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        <View style={styles.row}>
          <Pressable style={styles.primaryButton} onPress={() => void advanceFromDwellInSensation()}>
            <Text style={styles.primaryButtonText}>המשך</Text>
          </Pressable>
          {dwellTimerRun && (
            <Pressable style={styles.secondaryButton} onPress={() => void advanceFromDwellInSensation()}>
              <Text style={styles.secondaryButtonText}>דלג לשלב הבא</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  function renderChooseBodyLanguage() {
    // ARC Enjoy task, section 1/6: a STABLE boost, never a filter --
    // resolveEligibleBodyLanguageOptions' own eligibility filtering
    // happens first and is completely unaffected; sortByPreferenceBoost
    // only ever reorders what's already eligible, never drops/adds an
    // entry, so every option (liked or not) stays available to try.
    const eligible = sortByPreferenceBoost(resolveEligibleBodyLanguageOptions(session!.contractionRegions), bodyLanguagePrefs, "body_language");
    function handleToggle(optionId: BodyLanguageOptionId) {
      updateSession((current) => toggleBodyLanguageOption(current, optionId));
    }
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <ActNowBodyLanguagePicker eligibleOptions={eligible} selectedOptionIds={session!.selectedBodyLanguageOptionIds} onToggle={handleToggle} />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderCircleStep() {
    const feelingLabel = resolveSupportiveFeelingLabel(session!.selectedFeeling, session!.customFeelingText);
    if (session!.currentStep === "encoding") {
      const mantra = encodingPhase === "spreading" ? resolveEncodingSpreadMantra(feelingLabel) : resolveEncodingImageryMantra(session!.firstActionText, session!.desiredSuccessText);
      function handleAdvance() {
        if (encodingPhase === "spreading") {
          setEncodingPhase("imagery");
          encodingTimeoutRef.current = setTimeout(() => void finishFlowAndStartTimer(), 2000);
          return;
        }
        if (encodingTimeoutRef.current) clearTimeout(encodingTimeoutRef.current);
        void finishFlowAndStartTimer();
      }
      return (
        <View style={styles.circleWrap}>
          <ArcBodyMantraCircle
            stage="encoding"
            mantra={mantra}
            presenceColor="#00B0FF"
            contractionRegions={[]}
            closureRegions={[]}
            openingRegions={session!.openingRegions}
            arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}
            onAdvance={handleAdvance}
          />
        </View>
      );
    }

    const stageMap: Record<string, { stage: Parameters<typeof ArcBodyMantraCircle>[0]["stage"]; contraction: boolean }> = {
      cut_thought: { stage: "center_attention", contraction: false },
      widen_field: { stage: "visual_field", contraction: false },
      sound_awareness: { stage: "sound_awareness", contraction: false },
      acceptance: { stage: "acceptance_part_two", contraction: true },
      regulation: { stage: "regulation", contraction: false },
    };
    const mapping = stageMap[session!.currentStep];
    if (!mapping) return null;
    const showArrows = session!.currentStep === "widen_field" || session!.currentStep === "sound_awareness";

    return (
      <View style={styles.circleWrap}>
        {showArrows && (
          <View style={styles.arrowsLayer} pointerEvents="none">
            <Text style={[styles.arrow, styles.arrowUp]}>↑</Text>
            <Text style={[styles.arrow, styles.arrowDown]}>↓</Text>
            <Text style={[styles.arrow, styles.arrowLeft]}>←</Text>
            <Text style={[styles.arrow, styles.arrowRight]}>→</Text>
          </View>
        )}
        <ArcBodyMantraCircle
          stage={mapping.stage}
          mantra={session!.resolvedFeelingMantra}
          belowCircleLines={copy.instruction ? [copy.instruction] : []}
          presenceColor="#00B0FF"
          contractionRegions={mapping.contraction ? session!.contractionRegions : []}
          closureRegions={[]}
          openingRegions={session!.openingRegions}
          arousalMode={resolveBodyLanguageArousalMode(session!.selectedBodyLanguageOptionIds)}
          onAdvance={() => updateSession((current) => advanceActNowSession(current))}
        />
        {session!.currentStep === "sound_awareness" && (
          <TextInput
            style={styles.textInput}
            placeholder={copy.question}
            value={session!.heardSoundText ?? ""}
            onChangeText={(text) => updateSession((current) => setHeardSoundText(current, text))}
            textAlign="right"
          />
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>Need ARC</Text>
        {session.currentStep === "goal_feeling" && renderGoalFeeling()}
        {session.currentStep === "goal_first_action" && renderGoalFirstAction()}
        {session.currentStep === "goal_desired_success" && renderGoalDesiredSuccess()}
        {session.currentStep === "dwell_in_sensation" && renderDwellInSensation()}
        {session.currentStep === "choose_body_language" && renderChooseBodyLanguage()}
        {["cut_thought", "widen_field", "sound_awareness", "acceptance", "regulation", "encoding"].includes(session.currentStep) && renderCircleStep()}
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
  linkButton: { paddingVertical: 10 },
  linkButtonText: { color: "#666", fontSize: 13 },
  circleWrap: { width: "100%", alignItems: "center", gap: 10 },
  arrowsLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  arrow: { position: "absolute", fontSize: 28, color: "#00B0FF", opacity: 0.6 },
  arrowUp: { top: "6%" },
  arrowDown: { bottom: "6%" },
  arrowLeft: { left: "6%" },
  arrowRight: { right: "6%" },
});
