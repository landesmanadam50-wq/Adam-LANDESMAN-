import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import {
  completeArcBehaviourSession,
  createArcBehaviourSession,
  resolveArcBehaviourImageryPrompt,
  startArcBehaviourSession,
} from "../arc/arcBehaviourSession.ts";
import type { ArcBehaviourSession } from "../arc/arcBehaviourSession.ts";
import {
  createArcBehaviourImageryTimerRun,
  finishArcBehaviourImageryTimerRunEarly,
  getArcBehaviourImageryTimerStatus,
  pauseArcBehaviourImageryTimerRun,
  resumeArcBehaviourImageryTimerRun,
} from "../arc/arcBehaviourImageryTimer.ts";
import type { ArcBehaviourImageryTimerRun } from "../arc/arcBehaviourImageryTimer.ts";
import type { SupportiveExperienceContext } from "../arc/supportiveExperienceContext.ts";
import type { Task } from "../arc/tasks.ts";
import {
  clearArcBehaviourImageryTimerRun,
  clearArcBehaviourSession,
  clearActNowDwellTimerRun,
  clearSupportiveExperienceContext,
  getTask,
  loadArcBehaviourImageryTimerRun,
  loadArcBehaviourSession,
  loadArcEnjoyPreferences,
  loadSavedArcExercises,
  loadSupportiveExperienceContext,
  saveActNowDwellTimerRun,
  saveArcBehaviourImageryTimerRun,
  saveArcBehaviourSession,
  saveArcEnjoyPreferences,
  saveSavedArcExercises,
  upsertTask,
} from "../data/storage.ts";
import { syncFloatingTertiaryTimer } from "../data/floatingTimerOverlay.ts";
import { isLiked, sortByPreferenceBoost, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
// ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: the
// new 3rd "custom exercise" path (build/reuse a hand-assembled
// exercise) reuses Need ARC's OWN engine/step components verbatim --
// never a duplicated/parallel implementation. The 2 pre-existing
// choices below (Need ARC / "מעולה") are completely untouched.
import {
  advanceActNowSession,
  createActNowSession,
  resolveArcBehaviourFirstStep,
  resolveArcBehaviourIncludedSteps,
  resolveEligibleBodyLanguageOptions,
  setHeardSoundText,
  toggleBodyLanguageOption,
  toggleContractionRegion,
  ARC_BEHAVIOUR_OPTIONAL_STEPS,
} from "../arc/actNowFlow.ts";
import type { ActNowSessionState, ActNowStepId } from "../arc/actNowFlow.ts";
import { ACT_NOW_STEP_COPY } from "../arc/actNowCopy.ts";
import {
  createActNowDwellTimerRun,
  pauseActNowDwellTimerRun,
  resumeActNowDwellTimerRun,
} from "../arc/actNowDwellTimer.ts";
import type { ActNowDwellTimerRun } from "../arc/actNowDwellTimer.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES, decrementAdjustableTimerMinutes, incrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
import {
  createSavedArcExerciseFromSession,
  applySavedArcExerciseToSession,
  generateSavedArcExerciseId,
  incrementSavedArcExerciseUsage,
  removeSavedArcExerciseFromList,
  savedArcExercisesForTask,
  savedArcExercisesStandalone,
  setSavedArcExerciseLiked,
  upsertSavedArcExerciseInList,
} from "../arc/savedArcExercise.ts";
import type { SavedArcExercise } from "../arc/savedArcExercise.ts";
// ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8: the
// one existing, codebase-wide sentinel for "this screen is running
// without a real task behind it" (see e.g. live/SpontaneousArcEntryScreen.tsx,
// live/ActNowFlowScreen.tsx's own ARC Focus standalone case) -- reused
// here rather than inventing a second convention. Used ONLY for the 2
// internal bookkeeping records that still require a non-null taskId
// (ArcBehaviourSession/ArcBehaviourImageryTimerRun); every
// SavedArcExercise persisted from a standalone run still gets a
// genuinely null taskId, exactly as arc/savedArcExercise.ts already
// expects.
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx";
import ActNowCircleStepRenderer from "./components/ActNowCircleStepRenderer.tsx";
import type { EncodingPhase } from "./components/ActNowCircleStepRenderer.tsx";
import ActNowDwellStepRenderer from "./components/ActNowDwellStepRenderer.tsx";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";
import ArcBehaviourComponentPicker, { ARC_BEHAVIOUR_OPTIONAL_STEP_LABELS } from "./components/ArcBehaviourComponentPicker.tsx";

const IMAGERY_TIMER_DURATION_OPTIONS_MINUTES = [2, 5, 10];

type ScreenPhase = "loading" | "define_trigger" | "choice" | "exercise_list" | "builder_setup" | "steps" | "imagery";

/**
 * live/ArcBehaviourLiveScreen.tsx (route /tasks/[id]/arc-behaviour)
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: the
 * interactive exercise for a task with actionTriggerText/
 * actionReactionText set -- shows the trigger, then the same
 * "Need ARC"/"מעולה 😊" choice ARC Focus's own check-in uses (see
 * live/components/NeedArcOrGreatPathChoice.tsx). "מעולה" opens the
 * shared great-path feeling+body-language picker
 * (live/GreatPathFeelingAndBodyLanguageScreen.tsx); "Need ARC" opens
 * the unified Act Now flow with `returnTo: "arc_behaviour"`. Both paths
 * converge back onto THIS screen once a matching
 * arc/supportiveExperienceContext.ts record exists, at which point it
 * renders the imagery/rehearsal step instead of the choice buttons.
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: the
 * user's own FINAL decision keeps both of the above completely
 * untouched, and adds a 3rd, independent path alongside them --
 * "תרגיל מותאם אישית" ("custom exercise"): the trainee manually
 * assembles a reusable ARC exercise (which of Need ARC's own 4
 * optional steps to include, plus a custom mantra), practices it
 * through Need ARC's own real step components (never duplicated
 * logic), and the result is saved into the ONE shared
 * arc/savedArcExercise.ts store, selectable by Need ARC itself in the
 * future. Also replaces the old "missing_fields" dead end with a real
 * inline trigger/reaction-definition form, and the "+ edit/delete
 * saved exercises" management the user asked for lives in the new
 * "exercise_list" phase below.
 */
export default function ArcBehaviourLiveScreen({ taskId, standaloneBehaviourId = null }: { taskId: string | null; standaloneBehaviourId?: string | null }) {
  /** ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8: taskId === null means this screen is running standalone (no scheduled task behind it) -- the "define_trigger"/"choice" phases and the Need ARC/"מעולה" hand-offs never apply; only the 3rd ("custom exercise") path does. */
  const isStandalone = taskId === null;
  /** A real string wherever ArcBehaviourSession/ArcBehaviourImageryTimerRun (both typed taskId: string) still need one -- the SAME sentinel every other standalone ARC screen in this codebase already uses. Every persisted SavedArcExercise still gets a genuinely null taskId; this sentinel never reaches that record. */
  const sessionTaskId = taskId ?? STANDALONE_ARC_TASK_ID;
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [task, setTask] = useState<Task | null>(null);
  const [session, setSession] = useState<ArcBehaviourSession | null>(null);
  const [supportiveContext, setSupportiveContext] = useState<SupportiveExperienceContext | null>(null);
  const [imageryTimerRun, setImageryTimerRun] = useState<ArcBehaviourImageryTimerRun | null>(null);
  const [now, setNow] = useState(Date.now());
  /** ARC Enjoy task, section 1/7: loaded once on mount -- feeds the always-visible "I liked this exercise" icon on the imagery phase (this flow's only real screen state). */
  const [exerciseLikePrefs, setExerciseLikePrefs] = useState<ArcEnjoyPreference[]>([]);

  /** ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: the "define_trigger" form's own draft state -- written to Task.actionTriggerText/actionReactionText/actionReminderEnabled on submit, same fields the Task Editor itself already writes. */
  const [triggerDraftText, setTriggerDraftText] = useState("");
  const [reactionDraftText, setReactionDraftText] = useState("");
  const [reminderDraftEnabled, setReminderDraftEnabled] = useState(false);

  /** ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8: standalone mode's own trigger/reaction draft -- there is no Task to read these from, so they're entered directly in "builder_setup" and captured onto the SavedArcExercise (and a fresh ArcBehaviourSession) when the builder is submitted. Unused, and never rendered, in task-linked mode. */
  const [standaloneTriggerDraftText, setStandaloneTriggerDraftText] = useState("");
  const [standaloneReactionDraftText, setStandaloneReactionDraftText] = useState("");

  /** This task's own saved, reusable arc_behaviour-sourced exercises -- loaded fresh each time "exercise_list" is entered. */
  const [arcBehaviourExercises, setArcBehaviourExercises] = useState<SavedArcExercise[]>([]);

  /** "builder_setup"'s own draft state -- which of the 4 optional steps are included, and the custom mantra text. Pre-filled when editing an existing exercise, blank for a new one. */
  const [builderSelectedStepIds, setBuilderSelectedStepIds] = useState<ActNowStepId[]>([]);
  const [builderMantraText, setBuilderMantraText] = useState("");
  /** Non-null while editing/re-practicing an EXISTING saved exercise (so finishing updates that same record rather than creating a duplicate); null for a brand-new exercise. */
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);

  /** The active Need-ARC-engine playback session for the "steps" phase -- built fresh from the builder's own choices (or from an existing exercise being re-practiced), never persisted mid-flow (same "no mid-flow persistence" limitation Need ARC's own ActNowSessionState already has today). */
  const [builderSession, setBuilderSession] = useState<ActNowSessionState | null>(null);
  /** The exact set of optional step ids baked into the CURRENT "steps" playback -- captured once when entering "steps" so later edits to builderSelectedStepIds (there are none once "steps" starts) can never retroactively change which steps this specific run includes. */
  const [componentStepIds, setComponentStepIds] = useState<ActNowStepId[]>([]);
  const [encodingPhase, setEncodingPhase] = useState<EncodingPhase>("spreading");
  const [dwellTimerRun, setDwellTimerRun] = useState<ActNowDwellTimerRun | null>(null);
  const [dwellDurationMinutes, setDwellDurationMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  /** Loaded once the "steps" playback actually reaches choose_body_language -- same per-step-load convention live/ActNowFlowScreen.tsx already uses, feeds this step's own sortByPreferenceBoost wrap. */
  const [bodyLanguagePrefs, setBodyLanguagePrefs] = useState<ArcEnjoyPreference[]>([]);

  /**
   * Set only while the imagery phase is being reached via the NEW 3rd
   * ("תרגיל מותאם אישית") path -- lets finishImageryStep below tell
   * "this practiced a real, savable exercise" (bump its usageCount)
   * apart from the 2 PRE-EXISTING paths ("Need ARC"/"מעולה", reached
   * via supportiveContext), whose own finishImageryStep behavior must
   * stay byte-for-byte unchanged (this stays null for those paths,
   * since nothing outside finishBuilderAndStartImagery ever sets it).
   */
  const [practicedExerciseId, setPracticedExerciseId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setExerciseLikePrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Records a like only -- never navigates, never calls finishImageryStep(), never otherwise affects the session. */
  async function toggleArcBehaviourExerciseLike() {
    const nextLiked = !isLiked(exerciseLikePrefs, "exercise_session", "arc_behaviour");
    const updated = toggleLike(exerciseLikePrefs, "exercise_session", "arc_behaviour", nextLiked, new Date().toISOString());
    setExerciseLikePrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  /**
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
   * factored out of the mount effect so the new "define_trigger" form's
   * own submit handler can reuse the EXACT same "resume or create this
   * task's own session, then resolve whether a supportive context
   * already resolved (imagery) or not (choice)" logic the mount effect
   * already had -- never a second, divergent copy of it.
   */
  async function proceedWithTriggerSet(currentTask: Task) {
    if (isStandalone) return;
    const triggerText = currentTask.actionTriggerText!;
    const reactionText = currentTask.actionReactionText!;
    const existingSession = await loadArcBehaviourSession();
    const resumable = existingSession && existingSession.taskId === taskId && existingSession.completedAt === null ? existingSession : null;
    const resolvedSession = resumable ?? createArcBehaviourSession(taskId, triggerText, reactionText, new Date().toISOString());
    if (!resumable) await saveArcBehaviourSession(resolvedSession);
    setSession(resolvedSession);

    const context = await loadSupportiveExperienceContext();
    if (context && context.origin.kind === "arc_behaviour" && context.origin.taskId === taskId) {
      setSupportiveContext(context);
      const existingRun = await loadArcBehaviourImageryTimerRun();
      if (existingRun && existingRun.taskId === taskId && existingRun.completedAt === null) {
        setImageryTimerRun(existingRun);
        void syncFloatingTertiaryTimer({
          label: "דימוי: " + triggerText,
          endsAtMs: new Date(existingRun.startedAt).getTime() + existingRun.durationMinutes * 60000,
        });
      }
      setPhase("imagery");
      return;
    }
    // No match for THIS task -- a genuinely fresh start of this
    // exercise, so any unrelated stale context left over from an
    // earlier, different exercise is cleared here rather than left to
    // linger (section 8's "never leak stale data" rule).
    await clearSupportiveExperienceContext();
    setPhase("choice");
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (isStandalone) {
        // ARC Behaviour / Need ARC Shared Exercise Templates task,
        // Stage 8: no Task, no define_trigger form, no Need ARC/"מעולה"
        // hand-off -- straight to this standalone behaviour's own
        // saved-exercise list (or straight into the builder for a
        // genuinely new one), exactly per the user's own spec for this
        // screen.
        const all = await loadSavedArcExercises();
        const existing = savedArcExercisesStandalone(all);
        if (cancelled) return;
        setArcBehaviourExercises(existing);
        if (standaloneBehaviourId) {
          const target = existing.find((exercise) => exercise.id === standaloneBehaviourId);
          if (target) {
            openBuilderForEdit(target);
            return;
          }
        }
        if (existing.length > 0) setPhase("exercise_list");
        else openBuilderForNew();
        return;
      }
      const loadedTask = await getTask(taskId);
      if (cancelled) return;
      if (!loadedTask) {
        setPhase("define_trigger");
        return;
      }
      setTask(loadedTask);
      if (!loadedTask.actionTriggerText || !loadedTask.actionReactionText) {
        setTriggerDraftText(loadedTask.actionTriggerText ?? "");
        setReactionDraftText(loadedTask.actionReactionText ?? "");
        setReminderDraftEnabled(loadedTask.actionReminderEnabled ?? false);
        setPhase("define_trigger");
        return;
      }
      await proceedWithTriggerSet(loadedTask);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId/standaloneBehaviourId are stable route params.
  }, []);

  /** Mirrors live/ActNowFlowScreen.tsx's own timer-ticking convention -- only while the imagery timer is actually running (never while paused/finished). */
  useEffect(() => {
    if (!imageryTimerRun || imageryTimerRun.pausedAt !== null || imageryTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [imageryTimerRun]);

  /** Same ticking convention, for the "steps" phase's own dwell_in_sensation sub-step. */
  useEffect(() => {
    if (!dwellTimerRun || dwellTimerRun.pausedAt !== null || dwellTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [dwellTimerRun]);

  /** ARC Enjoy task, section 1/6's own per-step-load convention -- loaded only once the "steps" playback actually reaches choose_body_language. */
  useEffect(() => {
    if (!builderSession || builderSession.currentStep !== "choose_body_language") return;
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setBodyLanguagePrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [builderSession?.currentStep]);

  function chooseGreatPath() {
    if (isStandalone) return;
    router.push({ pathname: "/great-path-choice", params: { origin: "arc_behaviour", taskId } });
  }

  function chooseNeedArc() {
    if (isStandalone) return;
    router.push({ pathname: "/act-now", params: { taskId, returnTo: "arc_behaviour" } });
  }

  async function handleDefineTriggerSubmit() {
    if (!task) return;
    const trimmedTrigger = triggerDraftText.trim();
    const trimmedReaction = reactionDraftText.trim();
    if (!trimmedTrigger || !trimmedReaction) return;
    const updatedTask: Task = { ...task, actionTriggerText: trimmedTrigger, actionReactionText: trimmedReaction, actionReminderEnabled: reminderDraftEnabled };
    await upsertTask(updatedTask);
    setTask(updatedTask);
    await proceedWithTriggerSet(updatedTask);
  }

  /**
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
   * the new 3rd path's own entry point -- loads this task's already-
   * saved arc_behaviour exercises and either lets the trainee pick one
   * ("exercise_list") or, when there are none yet, goes straight to
   * the builder.
   */
  async function chooseCustomExercise() {
    if (isStandalone) return;
    const all = await loadSavedArcExercises();
    const existing = savedArcExercisesForTask(all, taskId).filter((exercise) => exercise.source === "arc_behaviour");
    setArcBehaviourExercises(existing);
    if (existing.length > 0) setPhase("exercise_list");
    else openBuilderForNew();
  }

  function openBuilderForNew() {
    setEditingExerciseId(null);
    setBuilderSelectedStepIds([]);
    setBuilderMantraText("");
    setStandaloneTriggerDraftText("");
    setStandaloneReactionDraftText("");
    setPhase("builder_setup");
  }

  function openBuilderForEdit(exercise: SavedArcExercise) {
    setEditingExerciseId(exercise.id);
    setBuilderSelectedStepIds(exercise.componentStepIds ?? []);
    setBuilderMantraText(exercise.resolvedFeelingMantra ?? "");
    setStandaloneTriggerDraftText(exercise.triggerText ?? "");
    setStandaloneReactionDraftText(exercise.reactionText ?? "");
    setPhase("builder_setup");
  }

  async function deleteExercise(id: string) {
    const all = await loadSavedArcExercises();
    const updated = removeSavedArcExerciseFromList(all, id);
    await saveSavedArcExercises(updated);
    setArcBehaviourExercises((prev) => prev.filter((exercise) => exercise.id !== id));
  }

  /**
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 9:
   * the "changing their likes" half of section 7's exercise-management
   * requirement -- toggles THIS saved exercise's own `liked` field
   * (arc/savedArcExercise.ts), completely independent of the generic
   * "task"/"exercise_session" like toggles arc/arcEnjoyPreferences.ts
   * already provides elsewhere. This is what resolvePreferredSavedArcExercise
   * actually reads to prioritize a liked exercise over others saved for
   * the same action -- the per-exercise, not per-category, signal.
   */
  async function toggleExerciseLiked(exercise: SavedArcExercise) {
    const all = await loadSavedArcExercises();
    const updated = setSavedArcExerciseLiked(exercise, !exercise.liked, new Date().toISOString());
    await saveSavedArcExercises(upsertSavedArcExerciseInList(all, updated));
    setArcBehaviourExercises((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
  }

  /** "תרגל" from exercise_list -- re-practicing an existing exercise skips builder_setup entirely and lands straight in "steps", pre-filled from that exercise. */
  function practiceExercise(exercise: SavedArcExercise) {
    const fresh = createActNowSession(taskId, new Date().toISOString());
    const applied = applySavedArcExerciseToSession(fresh, exercise);
    const stepIds = exercise.componentStepIds ?? [];
    const includedSteps = resolveArcBehaviourIncludedSteps(stepIds);
    if (isStandalone) {
      // Stage 8: re-practicing a standalone exercise never went through
      // "choice"/proceedWithTriggerSet, so there is no ArcBehaviourSession
      // yet -- built here from the exercise's own stored trigger/reaction
      // (always set for an arc_behaviour-sourced record), so the later
      // "imagery" rehearsal step has one to read, exactly as the
      // task-linked path already guarantees.
      const nowIso = new Date().toISOString();
      const newSession = createArcBehaviourSession(sessionTaskId, exercise.triggerText ?? "", exercise.reactionText ?? "", nowIso);
      setSession(newSession);
      void saveArcBehaviourSession(newSession);
    }
    setComponentStepIds(stepIds);
    setEditingExerciseId(exercise.id);
    setEncodingPhase("spreading");
    setBuilderSession({ ...applied, currentStep: resolveArcBehaviourFirstStep(includedSteps) });
    setPhase("steps");
  }

  function toggleBuilderStep(stepId: ActNowStepId) {
    setBuilderSelectedStepIds((prev) => (prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]));
  }

  /**
   * builder_setup's own submit -- seeds a fresh ActNowSessionState
   * directly from this exercise's own trigger/reaction + the chosen
   * mantra, bypassing goal_feeling/goal_first_action/goal_desired_success
   * entirely (never rendered for an ARC-Behaviour-sourced playback).
   *
   * Stage 8: in task-linked mode, `session` (and its triggerText/
   * reactionText) already exists by the time builder_setup is reached
   * -- exactly as before this stage. In standalone mode there is no
   * Task to have derived a session from yet, so this is where one is
   * created for the first time, directly from this screen's own
   * standaloneTriggerDraftText/standaloneReactionDraftText inputs.
   */
  function submitBuilderSetup() {
    const nowIso = new Date().toISOString();
    const mantra = builderMantraText.trim();
    const includedSteps = resolveArcBehaviourIncludedSteps(builderSelectedStepIds);

    let reactionText: string;
    if (isStandalone) {
      const trimmedTrigger = standaloneTriggerDraftText.trim();
      const trimmedReaction = standaloneReactionDraftText.trim();
      if (!trimmedTrigger || !trimmedReaction) return;
      const newSession = createArcBehaviourSession(sessionTaskId, trimmedTrigger, trimmedReaction, nowIso);
      setSession(newSession);
      void saveArcBehaviourSession(newSession);
      reactionText = trimmedReaction;
    } else {
      if (!session) return;
      reactionText = session.reactionText;
    }

    const seeded: ActNowSessionState = {
      ...createActNowSession(taskId, nowIso),
      firstActionText: reactionText,
      customFeelingText: mantra || null,
      resolvedFeelingMantra: mantra,
      currentStep: resolveArcBehaviourFirstStep(includedSteps),
    };
    setComponentStepIds(builderSelectedStepIds);
    setEncodingPhase("spreading");
    setBuilderSession(seeded);
    setPhase("steps");
  }

  function updateBuilderSession(mutator: (current: ActNowSessionState) => ActNowSessionState) {
    setBuilderSession((current) => (current ? mutator(current) : current));
  }

  /**
   * Parallel to live/ActNowFlowScreen.tsx's own handleEncodingAdvance,
   * but targets THIS flow's own finish (finishBuilderAndStartImagery)
   * -- never finishFlowAndStartTimer, which is Need-ARC-specific
   * (short-action timer, ARC Manifest hand-off) and doesn't apply here.
   */
  function handleBuilderEncodingAdvance() {
    if (encodingPhase === "spreading") {
      setEncodingPhase("imagery");
      setTimeout(() => void finishBuilderAndStartImagery(), 2000);
      return;
    }
    void finishBuilderAndStartImagery();
  }

  /**
   * Captures the just-finished builder playback into a SavedArcExercise
   * (reusing the id/liked/usageCount/createdAt of whichever exercise
   * this run was editing/re-practicing, if any -- same in-place-edit
   * discipline Stage 6 already established for Need ARC's own saved
   * exercises), persists it into the ONE shared store, then hands off
   * to the EXISTING, completely unmodified "imagery" phase for the
   * final timed rehearsal.
   */
  async function finishBuilderAndStartImagery() {
    if (!builderSession || !session) return;
    const nowIso = new Date().toISOString();
    const all = await loadSavedArcExercises();
    const existing = editingExerciseId ? all.find((exercise) => exercise.id === editingExerciseId) ?? null : null;
    const captured = createSavedArcExerciseFromSession(builderSession, editingExerciseId ?? generateSavedArcExerciseId(), "arc_behaviour", nowIso, {
      taskId: isStandalone ? null : taskId,
      triggerText: session.triggerText,
      reactionText: session.reactionText,
      componentStepIds,
    });
    const finalExercise = existing ? { ...captured, liked: existing.liked, usageCount: existing.usageCount, createdAt: existing.createdAt } : captured;
    await saveSavedArcExercises(upsertSavedArcExerciseInList(all, finalExercise));
    setPracticedExerciseId(finalExercise.id);
    setEncodingPhase("spreading");
    setBuilderSession(null);
    setComponentStepIds([]);
    setEditingExerciseId(null);
    setPhase("imagery");
  }

  function startImageryTimer(durationMinutes: number) {
    if (!session) return;
    const startedSession = startArcBehaviourSession(session, new Date().toISOString());
    setSession(startedSession);
    void saveArcBehaviourSession(startedSession);
    const run = createArcBehaviourImageryTimerRun(sessionTaskId, durationMinutes, new Date().toISOString());
    setImageryTimerRun(run);
    void saveArcBehaviourImageryTimerRun(run);
    // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8:
    // surfaces this run in the floating overlay's tertiary slot --
    // shared with Need ARC's own small-action timer, since the two are
    // structurally never concurrent (each flow clears its own kind
    // before starting a new one).
    void syncFloatingTertiaryTimer({
      label: "דימוי: " + session.triggerText,
      endsAtMs: new Date(run.startedAt).getTime() + run.durationMinutes * 60000,
    });
  }

  function pauseImageryTimer() {
    if (!imageryTimerRun) return;
    const paused = pauseArcBehaviourImageryTimerRun(imageryTimerRun, new Date().toISOString());
    setImageryTimerRun(paused);
    void saveArcBehaviourImageryTimerRun(paused);
  }

  function resumeImageryTimer() {
    if (!imageryTimerRun) return;
    const resumed = resumeArcBehaviourImageryTimerRun(imageryTimerRun, new Date().toISOString());
    setImageryTimerRun(resumed);
    void saveArcBehaviourImageryTimerRun(resumed);
  }

  /**
   * The ONE way out of the imagery step -- early finish and natural
   * completion both call this, same "the timer is a pacing aid, never
   * a gate" philosophy as arc/actNowDwellTimer.ts's own dwelling step.
   * Clears this session, the shared context, and the timer run
   * together -- explicit end-of-lifecycle, so a later, unrelated
   * exercise never reads stale leftover data (section 8's own "never
   * leak stale data from a previous exercise run" rule).
   *
   * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
   * when this phase was reached via the NEW 3rd path
   * (practicedExerciseId set), the just-practiced SavedArcExercise's
   * own usageCount is bumped BEFORE the rest of this function's
   * existing cleanup runs -- it must survive this call so it can be
   * edited/re-practiced later, unlike the ordinary "Need ARC"/"מעולה"
   * session this function already deletes. For those 2 pre-existing
   * paths, practicedExerciseId is always null, so every line below
   * this comment runs exactly as it always has.
   */
  async function finishImageryStep() {
    void syncFloatingTertiaryTimer(null);
    if (imageryTimerRun) {
      const finished = finishArcBehaviourImageryTimerRunEarly(imageryTimerRun, new Date().toISOString());
      setImageryTimerRun(finished);
      await clearArcBehaviourImageryTimerRun();
    }
    if (practicedExerciseId) {
      const all = await loadSavedArcExercises();
      const target = all.find((exercise) => exercise.id === practicedExerciseId);
      if (target) {
        const updated = incrementSavedArcExerciseUsage(target, new Date().toISOString());
        await saveSavedArcExercises(upsertSavedArcExerciseInList(all, updated));
      }
      setPracticedExerciseId(null);
    }
    if (session) await saveArcBehaviourSession(completeArcBehaviourSession(session, new Date().toISOString()));
    await clearArcBehaviourSession();
    await clearSupportiveExperienceContext();
    if (isStandalone) {
      router.replace("/arc-behaviour");
      return;
    }
    router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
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

  if (phase === "define_trigger") {
    const canSubmit = !!triggerDraftText.trim() && !!reactionDraftText.trim();
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>🎯 ARC Behaviour</Text>
          <Text style={styles.hint}>הגדר טריגר ופעולה רצויה בתגובה אליו כדי להתחיל.</Text>
          <TextInput
            style={styles.textInput}
            value={triggerDraftText}
            onChangeText={setTriggerDraftText}
            textAlign="right"
            placeholder="כשאני מרגיש צורך לפתוח את הטלפון בזמן הלימודים"
          />
          <TextInput
            style={styles.textInput}
            value={reactionDraftText}
            onChangeText={setReactionDraftText}
            textAlign="right"
            placeholder="אני מניח את הטלפון בצד וממשיך לקרוא"
          />
          <Text style={styles.hint}>להציג תזכורת בהתראה 5 דקות לפני תחילת המשימה</Text>
          <View style={styles.row}>
            <Pressable style={[styles.chip, reminderDraftEnabled && styles.chipSelected]} onPress={() => setReminderDraftEnabled(true)}>
              <Text style={styles.chipText}>כן</Text>
            </Pressable>
            <Pressable style={[styles.chip, !reminderDraftEnabled && styles.chipSelected]} onPress={() => setReminderDraftEnabled(false)}>
              <Text style={styles.chipText}>לא</Text>
            </Pressable>
          </View>
          <Pressable style={[styles.primaryButton, !canSubmit && styles.primaryButtonDisabled]} disabled={!canSubmit} onPress={() => void handleDefineTriggerSubmit()}>
            <Text style={styles.primaryButtonText}>שמור והמשך</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8:
  // "exercise_list"/"builder_setup"/"steps" never read `session` in
  // their own render (only the exercise list / builderSession /
  // componentStepIds state) -- moved ahead of the `!session` gate
  // below so standalone mode (which never creates a session until the
  // builder is actually submitted, see submitBuilderSetup/
  // practiceExercise) can reach them directly. In task-linked mode
  // `session` is already set by the time any of these phases is ever
  // reached (via proceedWithTriggerSet, exactly as before this stage),
  // so this reordering changes nothing about its runtime behavior.
  if (phase === "exercise_list") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>תרגילים שמורים</Text>
          {arcBehaviourExercises.map((exercise) => {
            const optionalLabels = (exercise.componentStepIds ?? [])
              .filter((id): id is ActNowStepId => (ARC_BEHAVIOUR_OPTIONAL_STEPS as readonly string[]).includes(id))
              .map((id) => ARC_BEHAVIOUR_OPTIONAL_STEP_LABELS[id])
              .join(", ");
            return (
              <View key={exercise.id} style={styles.exerciseRow}>
                <View style={styles.row}>
                  <Text style={styles.prompt}>{exercise.firstActionText}</Text>
                  {/* Stage 9: toggles THIS exercise's own liked field -- the per-exercise signal resolvePreferredSavedArcExercise actually prioritizes, independent of the generic "exercise_session" like toggle on the imagery phase. */}
                  <Pressable onPress={() => void toggleExerciseLiked(exercise)}>
                    <Text style={styles.hint}>{exercise.liked ? "♥" : "♡"}</Text>
                  </Pressable>
                </View>
                {!!optionalLabels && <Text style={styles.hint}>{optionalLabels}</Text>}
                <View style={styles.row}>
                  <Pressable style={styles.primaryButton} onPress={() => practiceExercise(exercise)}>
                    <Text style={styles.primaryButtonText}>תרגל</Text>
                  </Pressable>
                  <Pressable style={styles.secondaryButton} onPress={() => openBuilderForEdit(exercise)}>
                    <Text style={styles.secondaryButtonText}>ערוך</Text>
                  </Pressable>
                  <Pressable style={styles.secondaryButton} onPress={() => void deleteExercise(exercise.id)}>
                    <Text style={styles.secondaryButtonText}>מחק</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          <Pressable style={styles.primaryButton} onPress={openBuilderForNew}>
            <Text style={styles.primaryButtonText}>+ תרגיל חדש</Text>
          </Pressable>
          {/* Stage 8: task-linked mode returns to the existing "choice" phase; standalone mode has no such phase, so it leaves the screen entirely instead. */}
          <Pressable style={styles.linkButton} onPress={() => (isStandalone ? router.back() : setPhase("choice"))}>
            <Text style={styles.linkButtonText}>חזרה</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === "builder_setup") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>בניית תרגיל מותאם אישית</Text>
          {/* Stage 8: standalone mode has no Task to read a trigger/reaction from, so they're entered directly here instead. Never rendered in task-linked mode, which already has both from session.triggerText/reactionText. */}
          {isStandalone && (
            <>
              <Text style={styles.hint}>הגדר טריגר ופעולה רצויה בתגובה אליו.</Text>
              <TextInput
                style={styles.textInput}
                value={standaloneTriggerDraftText}
                onChangeText={setStandaloneTriggerDraftText}
                textAlign="right"
                placeholder="כשאני מרגיש צורך לפתוח את הטלפון בזמן הלימודים"
              />
              <TextInput
                style={styles.textInput}
                value={standaloneReactionDraftText}
                onChangeText={setStandaloneReactionDraftText}
                textAlign="right"
                placeholder="אני מניח את הטלפון בצד וממשיך לקרוא"
              />
            </>
          )}
          <ArcBehaviourComponentPicker
            selectedStepIds={builderSelectedStepIds}
            onToggleStep={toggleBuilderStep}
            mantraText={builderMantraText}
            onMantraTextChange={setBuilderMantraText}
            onSubmit={submitBuilderSetup}
            submitLabel="התחל תרגיל"
          />
          <Pressable style={styles.linkButton} onPress={() => setPhase(isStandalone ? "exercise_list" : "choice")}>
            <Text style={styles.linkButtonText}>ביטול</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === "steps" && builderSession) {
    const copy = ACT_NOW_STEP_COPY[builderSession.currentStep];
    const includedSteps = resolveArcBehaviourIncludedSteps(componentStepIds);

    if (builderSession.currentStep === "choose_body_language") {
      const eligible = sortByPreferenceBoost(resolveEligibleBodyLanguageOptions(builderSession.contractionRegions), bodyLanguagePrefs, "body_language");
      return (
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.prompt}>{copy.question}</Text>
            <ActNowBodyLanguagePicker
              eligibleOptions={eligible}
              selectedOptionIds={builderSession.selectedBodyLanguageOptionIds}
              onToggle={(id) => updateBuilderSession((current) => toggleBodyLanguageOption(current, id))}
            />
            <Pressable style={styles.primaryButton} onPress={() => updateBuilderSession((current) => advanceActNowSession(current, includedSteps))}>
              <Text style={styles.primaryButtonText}>המשך</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (builderSession.currentStep === "dwell_in_sensation") {
      return (
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <ActNowDwellStepRenderer
              instruction={copy.instruction}
              contractionRegions={builderSession.contractionRegions}
              onToggleContractionRegion={(region, side) => updateBuilderSession((current) => toggleContractionRegion(current, region, side))}
              dwellTimerRun={dwellTimerRun}
              now={now}
              dwellDurationMinutes={dwellDurationMinutes}
              onIncrementDwellDuration={() => setDwellDurationMinutes((minutes) => incrementAdjustableTimerMinutes(minutes))}
              onDecrementDwellDuration={() => setDwellDurationMinutes((minutes) => decrementAdjustableTimerMinutes(minutes))}
              onStartDwellTimer={() => {
                const run = createActNowDwellTimerRun(taskId, dwellDurationMinutes, new Date().toISOString());
                setDwellTimerRun(run);
                void saveActNowDwellTimerRun(run);
              }}
              onPauseDwellTimer={() => {
                if (!dwellTimerRun) return;
                const paused = pauseActNowDwellTimerRun(dwellTimerRun, new Date().toISOString());
                setDwellTimerRun(paused);
                void saveActNowDwellTimerRun(paused);
              }}
              onResumeDwellTimer={() => {
                if (!dwellTimerRun) return;
                const resumed = resumeActNowDwellTimerRun(dwellTimerRun, new Date().toISOString());
                setDwellTimerRun(resumed);
                void saveActNowDwellTimerRun(resumed);
              }}
              onAdvance={() => {
                // Clears this builder-scoped dwell run the moment the
                // trainee genuinely moves past this step -- the single
                // global dwell-timer slot is shared with Need ARC's own
                // flow, so never left lingering here once it's no
                // longer relevant to THIS playback. (An app-kill mid-
                // dwell, before this fires, is a narrow, documented
                // edge case -- the whole builder playback itself isn't
                // resumable across a restart either, same limitation
                // Need ARC's own ActNowSessionState already has today.)
                void clearActNowDwellTimerRun();
                setDwellTimerRun(null);
                updateBuilderSession((current) => advanceActNowSession(current, includedSteps));
              }}
            />
          </ScrollView>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <ActNowCircleStepRenderer
            session={builderSession}
            copy={copy}
            encodingPhase={encodingPhase}
            onAdvance={() => updateBuilderSession((current) => advanceActNowSession(current, includedSteps))}
            onEncodingAdvance={handleBuilderEncodingAdvance}
            onHeardSoundTextChange={(text) => updateBuilderSession((current) => setHeardSoundText(current, text))}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Stage 8: "choice" (and the imagery fallthrough just below) are the
  // only 2 remaining phases that read `session` directly -- standalone
  // mode never reaches either (it never sets phase to "choice", and by
  // the time it reaches "imagery" a session has already been created
  // in submitBuilderSetup/practiceExercise), so this gate's position
  // here is purely a type-narrowing device, not a behavior change.
  if (!session) return null;

  if (phase === "choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>🎯 ARC Behaviour</Text>
          <Text style={styles.prompt}>{session.triggerText}</Text>
          <NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />
          {/* ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: a 3rd, independent path -- additive alongside the 2 choices above, which stay completely untouched. */}
          <Pressable style={styles.secondaryButton} onPress={() => void chooseCustomExercise()}>
            <Text style={styles.secondaryButtonText}>תרגיל מותאם אישית</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // phase === "imagery" -- reached either via the 2 PRE-EXISTING paths (supportiveContext set, practicedExerciseId null) or the NEW 3rd path (practicedExerciseId set) -- this render itself is identical either way, exactly as before this stage.
  const status = imageryTimerRun ? getArcBehaviourImageryTimerStatus(imageryTimerRun, now) : null;
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>🎯 ARC Behaviour</Text>
        {/* ARC Enjoy task, section 1/7: always-visible, records a like only -- no navigation, never touches finishImageryStep(). */}
        <Pressable onPress={() => void toggleArcBehaviourExerciseLike()}>
          <Text style={styles.hint}>{isLiked(exerciseLikePrefs, "exercise_session", "arc_behaviour") ? "♥ אהבתי את ARC Behaviour" : "♡ אהבתי את ARC Behaviour"}</Text>
        </Pressable>
        <Text style={styles.prompt}>{session.triggerText}</Text>
        <Text style={styles.prompt}>{session.reactionText}</Text>
        <Text style={styles.hint}>{resolveArcBehaviourImageryPrompt(session.triggerText, session.reactionText)}</Text>
        {supportiveContext && (
          <View style={styles.supportiveBanner}>
            {!!supportiveContext.secondPersonFeelingStatement && <Text style={styles.supportiveBannerLine}>{supportiveContext.secondPersonFeelingStatement}</Text>}
            {supportiveContext.bodyLanguageInstructionLines.map((line) => (
              <Text key={line} style={styles.supportiveBannerLine}>
                {line}
              </Text>
            ))}
          </View>
        )}
        {!imageryTimerRun && (
          <View style={styles.chipRow}>
            {IMAGERY_TIMER_DURATION_OPTIONS_MINUTES.map((minutes) => (
              <Pressable key={minutes} style={styles.chip} onPress={() => startImageryTimer(minutes)}>
                <Text style={styles.chipText}>{`${minutes} דקות`}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {imageryTimerRun && status && (
          <View style={styles.centered}>
            <Text style={styles.hint}>{status.paused ? "הטיימר מושהה" : `נותרו ${Math.max(0, Math.ceil(status.remainingSeconds / 60))} דקות`}</Text>
            <View style={styles.row}>
              {!status.complete &&
                (status.paused ? (
                  <Pressable style={styles.secondaryButton} onPress={resumeImageryTimer}>
                    <Text style={styles.secondaryButtonText}>המשך טיימר</Text>
                  </Pressable>
                ) : (
                  <Pressable style={styles.secondaryButton} onPress={pauseImageryTimer}>
                    <Text style={styles.secondaryButtonText}>השהה</Text>
                  </Pressable>
                ))}
              <Pressable style={styles.primaryButton} onPress={() => void finishImageryStep()}>
                <Text style={styles.primaryButtonText}>{status.complete ? "חזרה למשימה" : "סיימתי"}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 24, alignItems: "center", gap: 16 },
  centered: { flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 16, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 14, color: "#666", textAlign: "center" },
  row: { flexDirection: "row-reverse", gap: 12 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  primaryButtonDisabled: { opacity: 0.4 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
  linkButton: { paddingVertical: 10 },
  linkButtonText: { color: "#666", fontSize: 13 },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  exerciseRow: { width: "100%", borderWidth: 1, borderColor: "#eee", borderRadius: 12, padding: 14, gap: 8 },
  supportiveBanner: { width: "100%", alignItems: "center", gap: 4, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: "#E1F5FE", borderRadius: 12 },
  supportiveBannerLine: { fontSize: 13, color: "#00698C" },
});
