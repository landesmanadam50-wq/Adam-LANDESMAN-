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
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import {
  clearArcBehaviourImageryTimerRun,
  clearArcBehaviourSession,
  clearSupportiveExperienceContext,
  getTask,
  loadArcBehaviourImageryTimerRun,
  loadArcBehaviourSession,
  loadArcEnjoyPreferences,
  loadSavedArcExercises,
  loadSupportiveExperienceContext,
  resolveOrMigrateTaskArcBehaviourSettings,
  saveArcBehaviourImageryTimerRun,
  saveArcBehaviourSession,
  saveArcEnjoyPreferences,
  saveSavedArcExercises,
  upsertTaskArcBehaviourSettingsEntry,
} from "../data/storage.ts";
import { syncFloatingTertiaryTimer } from "../data/floatingTimerOverlay.ts";
import { clearNeedArcPreTaskAlert, recomputeNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";
import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
import {
  generateSavedArcExerciseId,
  savedArcExercisesForTask,
  upsertSavedArcExerciseInList,
} from "../arc/savedArcExercise.ts";
import type { SavedArcExercise } from "../arc/savedArcExercise.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES, decrementAdjustableTimerMinutes, incrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
import { ACT_NOW_BODY_LANGUAGE_OPTIONS, resolveOpeningRegionsForBodyLanguageOptions } from "../arc/actNowFlow.ts";
import type { BodyLanguageOptionId } from "../arc/actNowFlow.ts";
import { SUPPORTIVE_FEELINGS, resolveFeelingMantra } from "../arc/feelingCatalog.ts";
import { ABILITY_MANTRA_OPTIONS, resolveAbilityMantraText } from "../arc/abilityMantraCatalog.ts";
import type { AbilityMantraOptionId } from "../arc/abilityMantraCatalog.ts";
import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";
import ArcAddictionRatingRow from "./components/ArcAddictionRatingRow.tsx";

const IMAGERY_TIMER_DURATION_OPTIONS_MINUTES = [2, 5, 10];
/** A more natural starting point for "how many minutes before the task" than the generic 1-minute adjustable-timer default -- matches the existing 5-minutes-before trigger/reaction reminder's own precedent (data/taskActionReminderNotification.ts). */
const DEFAULT_SCHEDULE_MINUTES = 5;

type ScreenPhase = "loading" | "define_trigger" | "choice" | "schedule_prompt" | "imagery" | "manual_edit";

/**
 * live/ArcBehaviourLiveScreen.tsx (route /tasks/[id]/arc-behaviour)
 *
 * The interactive exercise for a task with actionTriggerText/
 * actionReactionText set -- shows the trigger, then the same
 * "Need ARC"/"מעולה 😊" choice ARC Focus's own check-in uses (see
 * live/components/NeedArcOrGreatPathChoice.tsx). "מעולה" opens the
 * shared great-path feeling+body-language picker
 * (live/GreatPathFeelingAndBodyLanguageScreen.tsx) and clears any
 * scheduled pre-task Need ARC practice; "Need ARC" opens the unified
 * Need ARC flow with `returnTo: "arc_behaviour"` -- which, on
 * completion, auto-saves a reusable exercise for this task (confirmed
 * end to end in commit 7ab26f6/v105). Both paths converge back onto
 * THIS screen once a matching arc/supportiveExperienceContext.ts
 * record exists, at which point it renders the imagery/rehearsal step
 * instead of the choice buttons.
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: the former
 * 3rd "תרגיל מותאם אישית" (custom exercise) choice and its manual
 * step-picker builder are retired -- the new adaptive algorithm has no
 * "pre-choose which optional steps" concept (every session decides its
 * own steps in real time from the presence rating and the unpleasant-
 * feeling check), and "Need ARC" alone already fully covers build +
 * save + edit (by re-practicing) via real practice. "choice" is back
 * to exactly 2 buttons. Finishing the imagery/rehearsal step now also
 * asks (every time, not just once) how many minutes before the task to
 * schedule the next practice -- see `schedule_prompt` below -- which is
 * what makes switching away from "מעולה" and back to "Need ARC" re-
 * activate the schedule automatically, with no special case.
 *
 * The former standalone (task-less) entry point is retired too --
 * app/arc-behaviour.tsx now redirects straight to the generic `/act-now`
 * Need ARC entry (the same destination the Home screen's own "feeling"
 * button already uses), so this component is always task-linked.
 *
 * MethodUnify task, Stage 22: a new `manual_edit` phase, reachable via
 * an "✏️ ערוך הגדרות" link from both `choice` and `imagery` (whichever
 * the trainee happens to land on), lets the trainee configure this
 * task identity's full ARC Behaviour profile by hand -- trigger,
 * reaction, reminder, feeling, both body-language slots, and the
 * ability profile -- with no real practice session required. Writes
 * straight to TaskArcBehaviourSettings + the task's own
 * "arc_behaviour"-sourced SavedArcExercise; the shared engine (ARC Act)
 * still fills any gap live exactly as before for a trainee who never
 * opens this editor.
 */
export default function ArcBehaviourLiveScreen({ taskId }: { taskId: string }) {
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [task, setTask] = useState<Task | null>(null);
  /** TaskIdentity Stage 3: the task IDENTITY's own ARC Behaviour settings (arc/taskArcBehaviourSettings.ts) -- shared live across every occurrence of this task, resolved (and lazily migrated from legacy Task fields if needed) once at mount. Superseded reads/writes to Task.actionTriggerText/actionReactionText/actionReminderEnabled/needArcPreTaskMinutesBefore all go through this instead. */
  const [settings, setSettings] = useState<TaskArcBehaviourSettings | null>(null);
  const [session, setSession] = useState<ArcBehaviourSession | null>(null);
  const [supportiveContext, setSupportiveContext] = useState<SupportiveExperienceContext | null>(null);
  const [imageryTimerRun, setImageryTimerRun] = useState<ArcBehaviourImageryTimerRun | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** ARC Enjoy task, section 1/7: loaded once on mount -- feeds the always-visible "I liked this exercise" icon on the imagery phase (this flow's only real screen state). */
  const [exerciseLikePrefs, setExerciseLikePrefs] = useState<ArcEnjoyPreference[]>([]);

  /** The "define_trigger" form's own draft state -- written to this task IDENTITY's TaskArcBehaviourSettings on submit (see `settings` state above), the same identity-shared record the Task Editor itself now reads/writes too. */
  const [triggerDraftText, setTriggerDraftText] = useState("");
  const [reactionDraftText, setReactionDraftText] = useState("");
  const [reminderDraftEnabled, setReminderDraftEnabled] = useState(false);

  /** `schedule_prompt`'s own draft value -- pre-filled from the task's current needArcPreTaskMinutesBefore (or the default) each time that phase is entered. */
  const [scheduleMinutes, setScheduleMinutes] = useState(DEFAULT_SCHEDULE_MINUTES);

  /**
   * MethodUnify task, Stage 22: `manual_edit`'s own draft state -- lets
   * the trainee configure this task identity's full ARC Behaviour
   * profile by hand, with no real practice session required. Covers
   * every field that actually has a per-task-identity home today:
   * TaskArcBehaviourSettings' own trigger/reaction/reminder + ability
   * profile, and the task's own "arc_behaviour"-sourced SavedArcExercise
   * (feeling + both body-language slots). Deliberately does NOT cover
   * "needs"/"supportive actions" -- those are session-time-only
   * concepts for the embedded urge-coping sub-flow (arc/needCatalog.ts/
   * arc/needAnsweringAction.ts, scoped by needKey, never by taskId),
   * with no field on either data model this screen edits; inventing one
   * here would be a new, unasked data shape. A personal mantra is
   * likewise never a separate pick here -- SavedArcExercise has no
   * personal-mantra field of its own; only the feeling-derived
   * resolvedFeelingMantra shown below as a live preview.
   */
  const [existingExercise, setExistingExercise] = useState<SavedArcExercise | null>(null);
  const [editTriggerText, setEditTriggerText] = useState("");
  const [editReactionText, setEditReactionText] = useState("");
  const [editReminderEnabled, setEditReminderEnabled] = useState(false);
  const [editSelectedFeeling, setEditSelectedFeeling] = useState<string | null>(null);
  const [editCustomFeelingText, setEditCustomFeelingText] = useState("");
  const [editBodyLanguageOptionIds, setEditBodyLanguageOptionIds] = useState<BodyLanguageOptionId[]>([]);
  const [editPositiveBodyLanguageOptionIds, setEditPositiveBodyLanguageOptionIds] = useState<BodyLanguageOptionId[]>([]);
  const [editRequiredMomentumLevel, setEditRequiredMomentumLevel] = useState<number | null>(null);
  const [editAbilityBodyLanguageOptionId, setEditAbilityBodyLanguageOptionId] = useState<BodyLanguageOptionId | "custom" | null>(null);
  const [editCustomAbilityBodyLanguageText, setEditCustomAbilityBodyLanguageText] = useState("");
  const [editAbilityMantraId, setEditAbilityMantraId] = useState<AbilityMantraOptionId | "custom" | null>(null);
  const [editCustomAbilityMantraText, setEditCustomAbilityMantraText] = useState("");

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
   * Factored out of the mount effect so the "define_trigger" form's own
   * submit handler can reuse the EXACT same "resume or create this
   * task's own session, then resolve whether a supportive context
   * already resolved (imagery) or not (choice)" logic the mount effect
   * already had -- never a second, divergent copy of it.
   */
  async function proceedWithTriggerSet(currentSettings: TaskArcBehaviourSettings) {
    const triggerText = currentSettings.actionTriggerText!;
    const reactionText = currentSettings.actionReactionText!;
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
    // linger ("never leak stale data from a previous exercise run").
    await clearSupportiveExperienceContext();
    setPhase("choice");
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loadedTask = await getTask(taskId);
      if (cancelled) return;
      if (!loadedTask) {
        setPhase("define_trigger");
        return;
      }
      setTask(loadedTask);
      const loadedSettings = await resolveOrMigrateTaskArcBehaviourSettings(loadedTask);
      if (cancelled) return;
      setSettings(loadedSettings);
      if (!loadedSettings.actionTriggerText || !loadedSettings.actionReactionText) {
        setTriggerDraftText(loadedSettings.actionTriggerText ?? "");
        setReactionDraftText(loadedSettings.actionReactionText ?? "");
        setReminderDraftEnabled(loadedSettings.actionReminderEnabled ?? false);
        setPhase("define_trigger");
        return;
      }
      await proceedWithTriggerSet(loadedSettings);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId is a stable route param.
  }, []);

  /** Mirrors live/ActNowFlowScreen.tsx's own timer-ticking convention -- only while the imagery timer is actually running (never while paused/finished). */
  useEffect(() => {
    if (!imageryTimerRun || imageryTimerRun.pausedAt !== null || imageryTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [imageryTimerRun]);

  function chooseNeedArc() {
    router.push({ pathname: "/act-now", params: { taskId, returnTo: "arc_behaviour" } });
  }

  /**
   * "מעולה" -- the existing great-path hand-off, completely unchanged,
   * plus: clears any scheduled pre-task Need ARC practice immediately
   * (never waits for an unrelated recompute). Re-choosing "Need ARC"
   * later re-activates it automatically via `schedule_prompt` below --
   * same code path, no special case for "switching back."
   *
   * EntryUpgrade task: sets `needArcPreTaskAlertDisabled` (rather than
   * relying on `needArcPreTaskMinutesBefore` alone) -- now that every
   * scheduled task is alert-eligible by default (data/needArcPreTaskNotification.ts's
   * own global default lead time), nulling the minutes alone would no
   * longer actually turn the alert off, just revert it to that
   * default.
   */
  async function chooseGreatPath() {
    if (settings && !settings.needArcPreTaskAlertDisabled) {
      const updatedSettings: TaskArcBehaviourSettings = { ...settings, needArcPreTaskMinutesBefore: null, needArcPreTaskAlertDisabled: true, updatedAt: new Date().toISOString() };
      await upsertTaskArcBehaviourSettingsEntry(updatedSettings);
      setSettings(updatedSettings);
      await recomputeNeedArcPreTaskAlert(new Date());
    }
    await clearNeedArcPreTaskAlert();
    router.push({ pathname: "/great-path-choice", params: { origin: "arc_behaviour", taskId } });
  }

  /**
   * MethodUnify task, Stage 22: reachable from both "choice" and
   * "imagery" (whichever the trainee happens to be on once a
   * supportive context already exists for this task) -- never only
   * from the one-shot "define_trigger" phase, since that becomes
   * unreachable on every later visit once a context exists.
   */
  async function enterManualEdit() {
    const allExercises = await loadSavedArcExercises();
    const identityId = task?.taskIdentityId ?? taskId;
    const existing = savedArcExercisesForTask(allExercises, identityId).find((exercise) => exercise.source === "arc_behaviour") ?? null;
    setExistingExercise(existing);
    setEditTriggerText(settings?.actionTriggerText ?? "");
    setEditReactionText(settings?.actionReactionText ?? "");
    setEditReminderEnabled(settings?.actionReminderEnabled ?? false);
    setEditSelectedFeeling(existing?.selectedFeeling ?? null);
    setEditCustomFeelingText(existing?.customFeelingText ?? "");
    setEditBodyLanguageOptionIds(existing?.selectedBodyLanguageOptionIds ?? []);
    setEditPositiveBodyLanguageOptionIds(existing?.selectedPositiveBodyLanguageOptionIds ?? []);
    setEditRequiredMomentumLevel(settings?.requiredMomentumLevel ?? null);
    setEditAbilityBodyLanguageOptionId(settings?.abilityBodyLanguageOptionId ?? null);
    setEditCustomAbilityBodyLanguageText(settings?.customAbilityBodyLanguageText ?? "");
    setEditAbilityMantraId(settings?.abilityMantraId ?? null);
    setEditCustomAbilityMantraText(settings?.customAbilityMantraText ?? "");
    setPhase("manual_edit");
  }

  function toggleEditBodyLanguageOption(optionId: BodyLanguageOptionId) {
    setEditBodyLanguageOptionIds((current) => (current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]));
  }

  function toggleEditPositiveBodyLanguageOption(optionId: BodyLanguageOptionId) {
    setEditPositiveBodyLanguageOptionIds((current) => (current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]));
  }

  /**
   * Writes straight to TaskArcBehaviourSettings (trigger/reaction/
   * reminder/ability profile) and upserts the task's own
   * "arc_behaviour"-sourced SavedArcExercise (feeling + both
   * body-language slots) -- no session, no timer, no navigation to the
   * engine at all. `firstActionText` is left "" on a newly-created
   * record: applySavedArcExerciseToSession never reads it back (the
   * action is always auto-derived fresh from the task's own current
   * title instead), so there is nothing meaningful to seed it with
   * here.
   */
  async function handleManualEditSave() {
    if (!task || !settings) return;
    const now = new Date().toISOString();
    const updatedSettings: TaskArcBehaviourSettings = {
      ...settings,
      actionTriggerText: editTriggerText.trim() || null,
      actionReactionText: editReactionText.trim() || null,
      actionReminderEnabled: editReminderEnabled,
      requiredMomentumLevel: editRequiredMomentumLevel,
      abilityBodyLanguageOptionId: editAbilityBodyLanguageOptionId,
      customAbilityBodyLanguageText: editAbilityBodyLanguageOptionId === "custom" ? editCustomAbilityBodyLanguageText.trim() || null : null,
      abilityMantraId: editAbilityMantraId,
      customAbilityMantraText: editAbilityMantraId === "custom" ? editCustomAbilityMantraText.trim() || null : null,
      updatedAt: now,
    };
    await upsertTaskArcBehaviourSettingsEntry(updatedSettings);
    setSettings(updatedSettings);

    const resolvedMantra = resolveFeelingMantra("supportive", editSelectedFeeling, editCustomFeelingText.trim() || null);
    const positiveOpeningRegions = resolveOpeningRegionsForBodyLanguageOptions(editPositiveBodyLanguageOptionIds);
    const updatedExercise: SavedArcExercise = existingExercise
      ? {
          ...existingExercise,
          selectedFeeling: editSelectedFeeling,
          customFeelingText: editCustomFeelingText.trim() || null,
          resolvedFeelingMantra: resolvedMantra,
          selectedBodyLanguageOptionIds: editBodyLanguageOptionIds,
          selectedPositiveBodyLanguageOptionIds: editPositiveBodyLanguageOptionIds,
          openingRegions: positiveOpeningRegions,
          updatedAt: now,
        }
      : {
          id: generateSavedArcExerciseId(),
          source: "arc_behaviour",
          taskId,
          feelingKey: null,
          selectedFeeling: editSelectedFeeling,
          customFeelingText: editCustomFeelingText.trim() || null,
          resolvedFeelingMantra: resolvedMantra,
          firstActionText: "",
          desiredSuccessText: null,
          contractionRegions: [],
          openingRegions: positiveOpeningRegions,
          selectedBodyLanguageOptionIds: editBodyLanguageOptionIds,
          selectedPositiveBodyLanguageOptionIds: editPositiveBodyLanguageOptionIds,
          triggerText: editTriggerText.trim() || null,
          reactionText: editReactionText.trim() || null,
          componentStepIds: null,
          liked: false,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
    const allExercises = await loadSavedArcExercises();
    await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updatedExercise));
    setExistingExercise(updatedExercise);
    navigateAwayFromArcBehaviour();
  }

  async function handleDefineTriggerSubmit() {
    if (!task || !settings) return;
    const trimmedTrigger = triggerDraftText.trim();
    const trimmedReaction = reactionDraftText.trim();
    if (!trimmedTrigger || !trimmedReaction) return;
    const updatedSettings: TaskArcBehaviourSettings = {
      ...settings,
      actionTriggerText: trimmedTrigger,
      actionReactionText: trimmedReaction,
      actionReminderEnabled: reminderDraftEnabled,
      updatedAt: new Date().toISOString(),
    };
    await upsertTaskArcBehaviourSettingsEntry(updatedSettings);
    setSettings(updatedSettings);
    await proceedWithTriggerSet(updatedSettings);
  }

  function startImageryTimer(durationMinutes: number) {
    if (!session) return;
    const startedSession = startArcBehaviourSession(session, new Date().toISOString());
    setSession(startedSession);
    void saveArcBehaviourSession(startedSession);
    const run = createArcBehaviourImageryTimerRun(taskId, durationMinutes, new Date().toISOString());
    setImageryTimerRun(run);
    void saveArcBehaviourImageryTimerRun(run);
    // Surfaces this run in the floating overlay's tertiary slot -- shared
    // with Need ARC's own short-action timer, since the two are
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

  function navigateAwayFromArcBehaviour() {
    router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
  }

  /**
   * The ONE way out of the imagery step -- early finish and natural
   * completion both call this, same "the timer is a pacing aid, never
   * a gate" philosophy as arc/actNowDwellTimer.ts's own dwelling step.
   * Clears this session, the shared context, and the timer run
   * together -- explicit end-of-lifecycle, so a later, unrelated
   * exercise never reads stale leftover data.
   *
   * Need ARC: Adaptive Habit Preparation & Task Support task: before
   * navigating away, checks whether "Need ARC" (never "מעולה") led
   * here -- both choices tag the SAME SupportiveExperienceContext
   * origin, so the one reliable signal is whether a reusable
   * arc_behaviour-sourced SavedArcExercise now exists for this task
   * (only the "Need ARC" hand-off ever creates one). Only then does
   * `schedule_prompt` make sense.
   */
  async function finishImageryStep() {
    void syncFloatingTertiaryTimer(null);
    if (imageryTimerRun) {
      const finished = finishArcBehaviourImageryTimerRunEarly(imageryTimerRun, new Date().toISOString());
      setImageryTimerRun(finished);
      await clearArcBehaviourImageryTimerRun();
    }
    if (session) await saveArcBehaviourSession(completeArcBehaviourSession(session, new Date().toISOString()));
    await clearArcBehaviourSession();
    await clearSupportiveExperienceContext();

    const allExercises = await loadSavedArcExercises();
    const hasHandoffExercise = savedArcExercisesForTask(allExercises, task?.taskIdentityId ?? taskId).some((exercise) => exercise.source === "arc_behaviour");
    if (hasHandoffExercise) {
      setScheduleMinutes(settings?.needArcPreTaskMinutesBefore ?? DEFAULT_SCHEDULE_MINUTES);
      setPhase("schedule_prompt");
      return;
    }
    navigateAwayFromArcBehaviour();
  }

  /** `schedule_prompt`'s own "שמור והמשך" -- persists the lead time (identity-shared, arc/taskArcBehaviourSettings.ts), explicitly clears `needArcPreTaskAlertDisabled` (re-activating the alert even if "מעולה" had previously turned it off for this identity -- the whole point of re-choosing "Need ARC"), and re-arms the pre-task alert immediately, then proceeds exactly like "דלג" would. */
  async function saveScheduleAndFinish() {
    if (settings) {
      const updatedSettings: TaskArcBehaviourSettings = {
        ...settings,
        needArcPreTaskMinutesBefore: scheduleMinutes,
        needArcPreTaskAlertDisabled: false,
        updatedAt: new Date().toISOString(),
      };
      await upsertTaskArcBehaviourSettingsEntry(updatedSettings);
      setSettings(updatedSettings);
    }
    await recomputeNeedArcPreTaskAlert(new Date());
    navigateAwayFromArcBehaviour();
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

  if (!session) return null;

  if (phase === "choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>🎯 ARC Behaviour</Text>
          <Pressable onPress={() => void enterManualEdit()}>
            <Text style={styles.linkButtonText}>✏️ ערוך הגדרות</Text>
          </Pressable>
          <Text style={styles.prompt}>{session.triggerText}</Text>
          <NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={() => void chooseGreatPath()} />
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "manual_edit") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>✏️ ערוך הגדרות ARC Behaviour</Text>

          <Text style={styles.hint}>טריגר</Text>
          <TextInput style={styles.textInput} value={editTriggerText} onChangeText={setEditTriggerText} textAlign="right" />
          <Text style={styles.hint}>תגובה רצויה</Text>
          <TextInput style={styles.textInput} value={editReactionText} onChangeText={setEditReactionText} textAlign="right" />
          <Text style={styles.hint}>להציג תזכורת בהתראה לפני תחילת המשימה</Text>
          <View style={styles.row}>
            <Pressable style={[styles.chip, editReminderEnabled && styles.chipSelected]} onPress={() => setEditReminderEnabled(true)}>
              <Text style={styles.chipText}>כן</Text>
            </Pressable>
            <Pressable style={[styles.chip, !editReminderEnabled && styles.chipSelected]} onPress={() => setEditReminderEnabled(false)}>
              <Text style={styles.chipText}>לא</Text>
            </Pressable>
          </View>

          <Text style={styles.hint}>רגש לחיזוק</Text>
          <View style={styles.chipRow}>
            {SUPPORTIVE_FEELINGS.map((feeling) => (
              <Pressable
                key={feeling.key}
                style={[styles.chip, editSelectedFeeling === feeling.key && styles.chipSelected]}
                onPress={() => setEditSelectedFeeling(editSelectedFeeling === feeling.key ? null : feeling.key)}
              >
                <Text style={styles.chipText}>{feeling.label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.textInput}
            value={editCustomFeelingText}
            onChangeText={setEditCustomFeelingText}
            textAlign="right"
            placeholder="רגש אחר (טקסט חופשי)"
          />
          <Text style={styles.hint}>
            {resolveFeelingMantra("supportive", editSelectedFeeling, editCustomFeelingText.trim() || null)}
          </Text>

          <Text style={styles.hint}>שפת גוף לוויסות</Text>
          <ActNowBodyLanguagePicker
            eligibleOptions={ACT_NOW_BODY_LANGUAGE_OPTIONS}
            selectedOptionIds={editBodyLanguageOptionIds}
            onToggle={toggleEditBodyLanguageOption}
          />

          <Text style={styles.hint}>שפת גוף לחיזוק</Text>
          <ActNowBodyLanguagePicker
            eligibleOptions={ACT_NOW_BODY_LANGUAGE_OPTIONS}
            selectedOptionIds={editPositiveBodyLanguageOptionIds}
            onToggle={toggleEditPositiveBodyLanguageOption}
          />

          <Text style={styles.hint}>רמת מסוגלות נדרשת (ARC Act)</Text>
          <ArcAddictionRatingRow value={editRequiredMomentumLevel} onChange={setEditRequiredMomentumLevel} label="מסוגלות נדרשת" />

          <Text style={styles.hint}>שפת גוף למסוגלות</Text>
          <View style={styles.chipRow}>
            {ACT_NOW_BODY_LANGUAGE_OPTIONS.map((option) => (
              <Pressable
                key={option.id}
                style={[styles.chip, editAbilityBodyLanguageOptionId === option.id && styles.chipSelected]}
                onPress={() => setEditAbilityBodyLanguageOptionId(editAbilityBodyLanguageOptionId === option.id ? null : option.id)}
              >
                <Text style={styles.chipText}>{option.label}</Text>
              </Pressable>
            ))}
            <Pressable
              style={[styles.chip, editAbilityBodyLanguageOptionId === "custom" && styles.chipSelected]}
              onPress={() => setEditAbilityBodyLanguageOptionId(editAbilityBodyLanguageOptionId === "custom" ? null : "custom")}
            >
              <Text style={styles.chipText}>אחר</Text>
            </Pressable>
          </View>
          {editAbilityBodyLanguageOptionId === "custom" && (
            <TextInput style={styles.textInput} value={editCustomAbilityBodyLanguageText} onChangeText={setEditCustomAbilityBodyLanguageText} textAlign="right" />
          )}

          <Text style={styles.hint}>מנטרת מסוגלות</Text>
          <View style={styles.chipRow}>
            {ABILITY_MANTRA_OPTIONS.map((option) => (
              <Pressable
                key={option.id}
                style={[styles.chip, editAbilityMantraId === option.id && styles.chipSelected]}
                onPress={() => setEditAbilityMantraId(editAbilityMantraId === option.id ? null : option.id)}
              >
                <Text style={styles.chipText}>{resolveAbilityMantraText(option.id, null)}</Text>
              </Pressable>
            ))}
            <Pressable
              style={[styles.chip, editAbilityMantraId === "custom" && styles.chipSelected]}
              onPress={() => setEditAbilityMantraId(editAbilityMantraId === "custom" ? null : "custom")}
            >
              <Text style={styles.chipText}>אחר</Text>
            </Pressable>
          </View>
          {editAbilityMantraId === "custom" && (
            <TextInput style={styles.textInput} value={editCustomAbilityMantraText} onChangeText={setEditCustomAbilityMantraText} textAlign="right" />
          )}

          <Pressable style={styles.primaryButton} onPress={() => void handleManualEditSave()}>
            <Text style={styles.primaryButtonText}>שמור</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === "schedule_prompt") {
    // EntryUpgrade task: "already scheduled" now means "not explicitly
    // disabled" -- every task is alert-eligible by default (the global
    // lead time), so a null needArcPreTaskMinutesBefore no longer means
    // "never scheduled" the way it used to.
    const alreadyScheduled = !!settings && !settings.needArcPreTaskAlertDisabled;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>🎯 ARC Behaviour</Text>
          <Text style={styles.prompt}>
            {alreadyScheduled
              ? `מתוזמן תרגול ARC Act ${settings!.needArcPreTaskMinutesBefore ?? DEFAULT_SCHEDULE_MINUTES} דקות לפני המשימה -- לשנות?`
              : "כמה דקות לפני המשימה תרצה להתחיל לתרגל ARC Act?"}
          </Text>
          <View style={styles.row}>
            <Pressable style={styles.secondaryButton} onPress={() => setScheduleMinutes((minutes) => decrementAdjustableTimerMinutes(minutes))}>
              <Text style={styles.secondaryButtonText}>-</Text>
            </Pressable>
            <Text style={styles.prompt}>{scheduleMinutes}</Text>
            <Pressable style={styles.secondaryButton} onPress={() => setScheduleMinutes((minutes) => incrementAdjustableTimerMinutes(minutes))}>
              <Text style={styles.secondaryButtonText}>+</Text>
            </Pressable>
          </View>
          <Pressable style={styles.primaryButton} onPress={() => void saveScheduleAndFinish()}>
            <Text style={styles.primaryButtonText}>שמור והמשך</Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={navigateAwayFromArcBehaviour}>
            <Text style={styles.linkButtonText}>דלג</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // phase === "imagery" -- this render itself is identical regardless of which of the 2 choices led here.
  const status = imageryTimerRun ? getArcBehaviourImageryTimerStatus(imageryTimerRun, now) : null;
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>🎯 ARC Behaviour</Text>
        <Pressable onPress={() => void enterManualEdit()}>
          <Text style={styles.linkButtonText}>✏️ ערוך הגדרות</Text>
        </Pressable>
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
  row: { flexDirection: "row-reverse", gap: 12, alignItems: "center" },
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
  supportiveBanner: { width: "100%", alignItems: "center", gap: 4, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: "#E1F5FE", borderRadius: 12 },
  supportiveBannerLine: { fontSize: 13, color: "#00698C" },
});
