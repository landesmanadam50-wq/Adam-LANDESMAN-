import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { getTask, upsertPositiveMemoryEntry } from "../data/storage.ts";
import { saveNewTaskReflection } from "../data/taskReflection.ts";
// Positive Memory, Success Recall & Quick Capture task, sections
// 11-12 ("allow skipping documentation after task completion" /
// "save completed success reflections as memories"), reworked by the
// ARC Routine task, section 3/Stage 2: documenting is always optional
// and finalizes ONLY on explicit confirmation, never on its own. The
// ONE save action below saves whatever subset of moments/emotions/
// outcome the trainee actually filled in -- a true partial save, no
// up-front choice to pass through first.
import { createPositiveMemory, generatePositiveMemoryId, setPositiveMemoryFeelings, setPositiveMemoryMoments, updatePositiveMemory } from "../arc/positiveMemory.ts";
import type { PositiveMemoryFeelingEntry } from "../arc/positiveMemory.ts";
import { resolvePositiveFeelingOptions } from "../arc/positiveFeelingOptions.ts";
import PositiveFeelingMultiSelect from "./components/PositiveFeelingMultiSelect.tsx";
// ARC Enjoy task, section 2: a 4th always-visible, independently-optional
// section -- "what part did you enjoy most" -- saving a REUSABLE,
// taskId-keyed TaskEnjoyableAction (its own duration + like + usage
// counter), never folded into the PositiveMemory block above (a
// from-scratch-every-save documentation entry, not a start-of-task
// action template). Also a top-level task-level like, stored in the ONE
// shared arc/arcEnjoyPreferences.ts module (category "task") rather than
// on PositiveMemory, since saveDocumentation() below is a no-op when all
// 3 of its own fields are blank and a bare like must still persist.
import { deleteEnjoyableAction, editEnjoyableAction, listEnjoyableActionsForTask, saveNewEnjoyableAction, toggleEnjoyableActionLiked } from "../data/taskEnjoyableAction.ts";
import type { TaskEnjoyableAction } from "../arc/taskEnjoyableAction.ts";
import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
import { loadArcEnjoyPreferences, loadArcPlayGames, loadTaskStageProgress, loadTaskTimerRun, saveArcEnjoyPreferences, upsertArcPlayGameEntry } from "../data/storage.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES, decrementAdjustableTimerMinutes, incrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
// ARCPlay Stage 5: turns THIS task into a game, built from ARC Enjoy's
// own saved enjoyable parts above -- never a duplicate of that data,
// only an optional pointer back to it (sourceEnjoyableActionId).
import { addArcPlayGamePart, createArcPlayGame, generateArcPlayGameId, isAtFinalLevel, resolveArcPlayGameForTaskIdentity } from "../arc/arcPlayGame.ts";
import type { ArcPlayGame } from "../arc/arcPlayGame.ts";

/**
 * ARC Enjoy task, section 2: a small, local +/- duration row -- NOT
 * live/components/TimerDurationStepper.tsx, whose contract bakes in a
 * "start" button (used by Need ARC's own short-action/dwell timers);
 * repurposing that shared component here would be misleading and risks
 * an unrelated regression. Deliberately stateless/presentational, same
 * split as that component.
 */
function DurationStepperRow({ minutes, onIncrement, onDecrement }: { minutes: number; onIncrement: () => void; onDecrement: () => void }) {
  return (
    <View style={styles.durationRow}>
      <Pressable style={styles.durationChip} onPress={onDecrement}>
        <Text style={styles.durationChipText}>−</Text>
      </Pressable>
      <Text style={styles.durationValueText}>{`${minutes} דקות`}</Text>
      <Pressable style={styles.durationChip} onPress={onIncrement}>
        <Text style={styles.durationChipText}>+</Text>
      </Pressable>
    </View>
  );
}

/**
 * live/SessionReflectionScreen.tsx (route /tasks/[id]/reflect)
 *
 * Productivity roadmap, Stage X (historical): "after a task session,
 * ask a minimal optional reflection... keep this short and skippable.
 * Do not turn every task session into a long questionnaire." Reached
 * once a task is marked completed (live/ActiveTaskScreen.tsx's
 * handleComplete/finishIdentityInsight) -- never forced to answer
 * anything, but no longer skippable as a NAVIGATION step: alarm-timer
 * integration task, requirement 6, "at completion, the appropriate
 * reflection appears, then automatic transition to the next task" --
 * both "שמירה" and "דלג" below advance to whatever's next, via
 * goToPostTaskReward below.
 *
 * Unified ARC & Productivity Update task, requirement 5 ("SIMPLIFY
 * POST-TASK REFLECTION"): this screen now asks exactly ONE optional
 * question -- "לאיזה חלק מהמשימה הכי התחברתי?" -- "to help users
 * remember the most meaningful or enjoyable part of the task without
 * adding cognitive load." The three previous questions ("חזרת למשימה
 * אחר כך?" / "מה עזר?" / "מה כדאי לחזור עליו בפעם הבאה?" -- the
 * `session_reflection` TaskJournalEntry's own
 * reflectionReturnedAfterArc/reflectionWhatHelped/reflectionWhatToReuse
 * fields) are gone from this screen entirely; appendTaskJournalEntry
 * is no longer called from here at all. Nothing is deleted or
 * migrated: TaskJournalEntry's own type/fields/storage
 * (data/taskJournal.ts) are completely untouched, and every
 * historical "session_reflection" entry a trainee already saved stays
 * exactly as it was, fully readable -- this screen simply never
 * writes a new one going forward.
 *
 * The one remaining question reuses the EXISTING single-field
 * TaskReflection model (data/taskReflection.ts) that the former "מה
 * למדת מהמשימה הזאת?" question already saved against -- "save the
 * response to the completed task occurrence" is exactly what
 * saveNewTaskReflection already does (one TaskReflection record per
 * save, taskId-scoped, fully historical/editable/deletable elsewhere
 * in the app), so only the question's own TEXT changes, never the
 * underlying field, its persistence, or its reader
 * (getLatestReflectionTextForTask, which still feeds the task's own
 * alarm notification exactly as before). Saving with the field left
 * blank is already a no-op there (saveNewTaskReflection trims and
 * returns null for empty text) -- "allow immediate completion without
 * answering" needs no extra guard here.
 *
 * ARC Routine task, section 3 / Stage 2: ABOVE that one remaining
 * question, this screen now also offers an always-visible, optional
 * "document a positive experience" block -- 3 independently-optional
 * fields (positive moments, positive emotions, the action's outcome)
 * saved as a single finalized PositiveMemory via one explicit "שמור
 * תיעוד" action, a true partial save (any subset, or none at all).
 * This REPLACES the older gated single-feeling "document a success"
 * sub-flow this screen used to have (its up-front undecided/
 * documenting/skipped choice, its single personalized-feeling
 * question seeded from the task's most recent encoding feeling, and
 * its "save as draft on exit" escape hatch are all gone) -- the new
 * design never requires passing through a choice screen first, and
 * reuses the same multi-select+custom-text chip pattern the Positive
 * Memory Wizard already established
 * (live/components/PositiveFeelingMultiSelect.tsx) rather than a
 * single personalized feeling field.
 */
export default function SessionReflectionScreen({
  taskId,
  continuousRoutineSummary = false,
  combinedSmiles = null,
}: {
  taskId: string;
  continuousRoutineSummary?: boolean;
  /** Unified ARC & Productivity Update task, requirement 9: only meaningful when continuousRoutineSummary is true -- the combined smile total earned across the WHOLE continuous routine (never just this last task), to display on the one shared reward screen instead of going straight home. */
  combinedSmiles?: number | null;
}) {
  const [task, setTask] = useState<Task | null>(null);
  const [favoritePartText, setFavoritePartText] = useState("");
  /**
   * Task Completion Navigation fix (follow-up hardening): a plain
   * `useState` guard wouldn't actually stop a rapid double-tap on
   * "שמירה" either, since its setter's new value is only visible
   * starting the NEXT render -- a second tap that fires before that
   * render lands would still read the old value. A ref is checked and
   * set synchronously, before anything else in finish() runs, so it
   * really is the first call that wins, never a second write.
   */
  const finishingRef = useRef(false);

  /**
   * ARC Routine task, section 3 / Stage 2: 3 always-visible,
   * independently-optional fields -- no up-front choice to pass
   * through first, and no single "undecided"/"skipped" gate. `moments`
   * supports several distinct highlights (plural, per the spec);
   * `feelings` is the multi-select + custom-text emotions list
   * (PositiveFeelingMultiSelect, reused verbatim from the Positive
   * Memory Wizard); `outcomeText` maps directly onto the existing
   * `PositiveMemory.successDescription` field -- never a second,
   * duplicate field for "what happened."
   */
  const [moments, setMoments] = useState<string[]>([]);
  const [momentDraft, setMomentDraft] = useState("");
  const [feelings, setFeelings] = useState<PositiveMemoryFeelingEntry[]>([]);
  const [outcomeText, setOutcomeText] = useState("");
  const [documentationSaved, setDocumentationSaved] = useState(false);
  const savingDocumentationRef = useRef(false);
  const feelingOptions = resolvePositiveFeelingOptions();

  /**
   * ARC Enjoy task, section 2: this task's own saved, reusable
   * enjoyable actions (not just this session's) -- loaded fresh on
   * every focus alongside `task`, same convention as every other
   * per-task side-table this screen already reads.
   */
  const [enjoyableActions, setEnjoyableActions] = useState<TaskEnjoyableAction[]>([]);
  const [newActionText, setNewActionText] = useState("");
  const [newActionMinutes, setNewActionMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editActionText, setEditActionText] = useState("");
  const [editActionMinutes, setEditActionMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  /** ARC Enjoy task: the one shared preference list -- read here only for the top-level task-like toggle's own current state. */
  const [arcEnjoyPrefs, setArcEnjoyPrefs] = useState<ArcEnjoyPreference[]>([]);

  /**
   * ARCPlay Stage 5: this task IDENTITY's own game, if one already
   * exists -- null for every recurring task that hasn't turned itself
   * into a game yet, and always null for a one-time task (ARC Play's
   * own "levels" concept only makes sense for a task that repeats).
   */
  const [arcPlayGame, setArcPlayGame] = useState<ArcPlayGame | null>(null);
  /** Which enjoyable action's own "🎮 הפוך למשחק" setup form is open, if any -- at most one at a time. */
  const [gameSetupForActionId, setGameSetupForActionId] = useState<string | null>(null);
  const [gameNameDraft, setGameNameDraft] = useState("");
  const [gameInitialMinutes, setGameInitialMinutes] = useState(1);
  const [gameTargetMinutes, setGameTargetMinutes] = useState(5);
  const [gameIncrementMinutes, setGameIncrementMinutes] = useState(1);
  /** Whether the "add a new part" form (offered once the game is at its final currently-defined level) is open, and for which enjoyable action. */
  const [addPartForActionId, setAddPartForActionId] = useState<string | null>(null);
  const [partTargetMinutes, setPartTargetMinutes] = useState(5);

  useFocusEffect(
    useCallback(() => {
      // Persistent Task Identity task: every enjoyable action is keyed
      // by the task's own taskIdentityId, not this screen's raw taskId
      // prop, so it's shared across every occurrence of the same
      // real-world task -- resolved here (never from `task` state,
      // whose own setter may not have landed yet by the time this
      // runs) before loading the list.
      getTask(taskId).then((loadedTask) => {
        setTask(loadedTask);
        const resolvedTaskIdentityId = loadedTask?.taskIdentityId ?? taskId;
        listEnjoyableActionsForTask(resolvedTaskIdentityId).then(setEnjoyableActions);
        loadArcPlayGames().then((games) => setArcPlayGame(resolveArcPlayGameForTaskIdentity(games, resolvedTaskIdentityId)));
      });
      loadArcEnjoyPreferences().then(setArcEnjoyPrefs);
    }, [taskId])
  );

  /** ARCPlay Stage 5: opens the "turn into a game" setup form, seeded from this one enjoyable action's own text (never duplicating its storage -- sourceEnjoyableActionId is the only link kept). */
  function openGameSetupFor(action: TaskEnjoyableAction) {
    setGameSetupForActionId(action.id);
    setGameNameDraft(task?.title ?? "");
    setGameInitialMinutes(1);
    setGameTargetMinutes(Math.max(action.durationMinutes, 2));
    setGameIncrementMinutes(1);
  }

  async function handleCreateArcPlayGame() {
    if (!gameSetupForActionId || !task) return;
    const action = enjoyableActions.find((entry) => entry.id === gameSetupForActionId);
    if (!action) return;
    const trimmedName = gameNameDraft.trim();
    if (!trimmedName || gameTargetMinutes <= gameInitialMinutes) return;
    const game = createArcPlayGame(
      generateArcPlayGameId(),
      task.taskIdentityId,
      trimmedName,
      {
        label: action.text,
        sourceEnjoyableActionId: action.id,
        isEssential: false,
        initialMinutes: gameInitialMinutes,
        targetMinutes: gameTargetMinutes,
        incrementMinutes: gameIncrementMinutes,
      },
      new Date().toISOString()
    );
    await upsertArcPlayGameEntry(game);
    setArcPlayGame(game);
    setGameSetupForActionId(null);
  }

  /** ARCPlay Stage 5: opens the "add a new part" form once the game has reached its final currently-defined level -- seeded from a previously-saved enjoyable action not already used as a game part, per the spec's own priority rule. */
  function openAddPartFor(action: TaskEnjoyableAction) {
    setAddPartForActionId(action.id);
    setPartTargetMinutes(Math.max(action.durationMinutes, 2));
  }

  async function handleAddArcPlayGamePart() {
    if (!addPartForActionId || !arcPlayGame) return;
    const action = enjoyableActions.find((entry) => entry.id === addPartForActionId);
    if (!action || partTargetMinutes <= 1) return;
    // ARCPlay Stage 7: "editing is blocked entirely while a run with
    // overrideSource === 'arc_play' is currently active" -- checked
    // against the single-slot TaskTimerRun/TaskStageProgress, so a
    // level still in flight (e.g. for a different occurrence of this
    // same recurring task, reached before this reflection screen's own
    // task finished completing) can never have its own level math
    // invalidated mid-run by an append happening elsewhere.
    const [activeRun, activeProgress] = await Promise.all([loadTaskTimerRun(), loadTaskStageProgress()]);
    if (activeProgress?.overrideSource === "arc_play" && activeRun && activeRun.completedAt === null) return;
    const updated = addArcPlayGamePart(
      arcPlayGame,
      { label: action.text, sourceEnjoyableActionId: action.id, isEssential: false, initialMinutes: 1, targetMinutes: partTargetMinutes, incrementMinutes: 1 },
      new Date().toISOString()
    );
    await upsertArcPlayGameEntry(updated);
    setArcPlayGame(updated);
    setAddPartForActionId(null);
  }

  /** Saves a brand-new enjoyable action and appends it to the already-loaded list -- no full screen reload needed. A blank text is a no-op (saveNewEnjoyableAction's own convention). */
  async function handleSaveNewEnjoyableAction() {
    const created = await saveNewEnjoyableAction(task?.taskIdentityId ?? taskId, newActionText, newActionMinutes);
    if (!created) return;
    setEnjoyableActions((prev) => [...prev, created]);
    setNewActionText("");
    setNewActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  }

  function startEditingEnjoyableAction(action: TaskEnjoyableAction) {
    setEditingActionId(action.id);
    setEditActionText(action.text);
    setEditActionMinutes(action.durationMinutes);
  }

  async function handleSaveEditedEnjoyableAction() {
    if (!editingActionId) return;
    const trimmed = editActionText.trim();
    if (!trimmed) return;
    await editEnjoyableAction(editingActionId, editActionText, editActionMinutes);
    setEnjoyableActions((prev) => prev.map((action) => (action.id === editingActionId ? { ...action, text: trimmed, durationMinutes: editActionMinutes } : action)));
    setEditingActionId(null);
  }

  async function handleToggleEnjoyableActionLiked(action: TaskEnjoyableAction) {
    const nextLiked = !action.liked;
    await toggleEnjoyableActionLiked(action.id, nextLiked);
    setEnjoyableActions((prev) => prev.map((entry) => (entry.id === action.id ? { ...entry, liked: nextLiked } : entry)));
  }

  async function handleDeleteEnjoyableAction(id: string) {
    await deleteEnjoyableAction(id);
    setEnjoyableActions((prev) => prev.filter((action) => action.id !== id));
    if (editingActionId === id) setEditingActionId(null);
  }

  /**
   * The top-level "like the task itself" toggle -- independent of
   * saveDocumentation()'s own "no-op if all 3 fields are blank" rule,
   * since a bare like must persist even with nothing else filled in.
   * Goes through the ONE shared arc/arcEnjoyPreferences.ts module
   * (category "task"), never PositiveMemory.
   */
  async function handleToggleTaskLiked() {
    const nextLiked = !isLiked(arcEnjoyPrefs, "task", taskId);
    const updated = toggleLike(arcEnjoyPrefs, "task", taskId, nextLiked, new Date().toISOString());
    setArcEnjoyPrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  /** Appends the typed moment text (trimmed, never a blank entry) and clears the input -- mirrors PositiveFeelingMultiSelect's own addCustom convention. */
  function addMoment() {
    const trimmed = momentDraft.trim();
    if (!trimmed) return;
    setMoments((prev) => [...prev, trimmed]);
    setMomentDraft("");
  }

  function removeMoment(index: number) {
    setMoments((prev) => prev.filter((_, i) => i !== index));
  }

  /**
   * ARC Routine task, section 3: "support partial saves" -- saves
   * whatever subset of the 3 fields actually has content; when all
   * three are empty, this is a deliberate no-op (never creates an
   * empty PositiveMemory record). Guarded against a double-tap/
   * re-entry the same way finish() below is guarded.
   */
  async function saveDocumentation() {
    if (savingDocumentationRef.current || documentationSaved) return;
    const trimmedOutcome = outcomeText.trim();
    if (moments.length === 0 && feelings.length === 0 && !trimmedOutcome) return;
    savingDocumentationRef.current = true;
    const now = new Date().toISOString();
    let memory = createPositiveMemory(generatePositiveMemoryId(), "success", task?.title || "הצלחה", now);
    memory = updatePositiveMemory(memory, { successDescription: trimmedOutcome || null, taskId }, now);
    memory = setPositiveMemoryFeelings(memory, feelings, now);
    memory = setPositiveMemoryMoments(memory, moments, now);
    await upsertPositiveMemoryEntry(memory);
    setDocumentationSaved(true);
  }

  // Unified ARC & Productivity Update task, requirement 9: "one
  // combined smile-reward experience at the end" -- a continuous
  // routine's own one summary reflection now also opens the SAME
  // shared post-task-reward screen every other completion path uses
  // (never a second, duplicated reward screen), passing the
  // routine's own combined smile total through combinedSmiles so it
  // displays the WHOLE routine's earnings, never just this last
  // task's own (possibly already-recorded-elsewhere, now idempotent)
  // share. source="today" there returns straight home once finished,
  // matching what this branch used to do unconditionally.
  function goToPostTaskReward() {
    if (continuousRoutineSummary) {
      router.replace({
        pathname: "/tasks/[id]/post-task-reward",
        params: { id: taskId, source: "today", combinedSmiles: combinedSmiles !== null ? String(combinedSmiles) : undefined },
      });
      return;
    }
    router.replace({ pathname: "/tasks/[id]/post-task-reward", params: { id: taskId } });
  }

  async function finish() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    await saveNewTaskReflection(taskId, favoritePartText, new Date());
    goToPostTaskReward();
  }

  if (!task) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{continuousRoutineSummary ? "רפלקציה מסכמת לשגרה (רשות)" : "רפלקציה קצרה (רשות)"}</Text>

        {/* ARC Enjoy task, section 2: a bare task-level like, independent of every field below. */}
        <Pressable style={styles.taskLikeButton} onPress={handleToggleTaskLiked}>
          <Text style={styles.taskLikeButtonText}>{isLiked(arcEnjoyPrefs, "task", taskId) ? "💙 אהבתי את המשימה" : "🤍 אהבתי את המשימה"}</Text>
        </Pressable>

        <View style={styles.successDocBlock}>
          <Text style={styles.sectionTitle}>תיעוד חוויה חיובית (רשות)</Text>

          <Text style={styles.question}>רגעים חיוביים</Text>
          <View style={styles.momentRow}>
            <TextInput style={[styles.textInput, styles.momentInput]} value={momentDraft} onChangeText={setMomentDraft} textAlign="right" placeholder="רגע חיובי..." />
            <Pressable style={styles.smallButton} onPress={addMoment}>
              <Text style={styles.smallButtonText}>הוסף</Text>
            </Pressable>
          </View>
          {moments.map((moment, index) => (
            <View key={`${index}-${moment}`} style={styles.momentListRow}>
              <Text style={styles.momentListText}>{moment}</Text>
              <Pressable onPress={() => removeMoment(index)}>
                <Text style={styles.removeMomentText}>✕</Text>
              </Pressable>
            </View>
          ))}

          <Text style={styles.question}>תחושות חיוביות</Text>
          <PositiveFeelingMultiSelect selectedFeelings={feelings} onChange={setFeelings} options={feelingOptions} />

          <Text style={styles.question}>תוצאות הפעולה</Text>
          <TextInput style={styles.textInput} value={outcomeText} onChangeText={setOutcomeText} textAlign="right" multiline />

          {documentationSaved ? (
            <Text style={styles.hint}>התיעוד נשמר בהצלחה.</Text>
          ) : (
            <Pressable style={styles.primaryButton} onPress={saveDocumentation}>
              <Text style={styles.primaryButtonText}>שמור תיעוד</Text>
            </Pressable>
          )}
        </View>

        {/* ARC Enjoy task, section 2: a 4th always-visible, independently-optional section -- a reusable TaskEnjoyableAction, distinct from the PositiveMemory block above and from the single reflection question below. */}
        <View style={styles.enjoyableActionBlock}>
          <Text style={styles.sectionTitle}>מה היה החלק שהכי נהנית ממנו במשימה?</Text>
          <TextInput style={styles.textInput} value={newActionText} onChangeText={setNewActionText} textAlign="right" placeholder="תיאור הפעולה המהנה..." multiline />
          <DurationStepperRow
            minutes={newActionMinutes}
            onIncrement={() => setNewActionMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
            onDecrement={() => setNewActionMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
          />
          <Pressable style={styles.primaryButton} onPress={handleSaveNewEnjoyableAction}>
            <Text style={styles.primaryButtonText}>שמור פעולה מהנה</Text>
          </Pressable>

          {enjoyableActions.map((action) =>
            editingActionId === action.id ? (
              <View key={action.id} style={styles.enjoyableActionRow}>
                <TextInput style={styles.textInput} value={editActionText} onChangeText={setEditActionText} textAlign="right" multiline />
                <DurationStepperRow
                  minutes={editActionMinutes}
                  onIncrement={() => setEditActionMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
                  onDecrement={() => setEditActionMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
                />
                <Pressable style={styles.smallButton} onPress={handleSaveEditedEnjoyableAction}>
                  <Text style={styles.smallButtonText}>שמור</Text>
                </Pressable>
              </View>
            ) : (
              <View key={action.id} style={styles.enjoyableActionRow}>
                <Text style={styles.enjoyableActionText}>{`${action.text} · ${action.durationMinutes} דק'`}</Text>
                <View style={styles.enjoyableActionButtonsRow}>
                  <Pressable onPress={() => handleToggleEnjoyableActionLiked(action)}>
                    <Text style={styles.likeIcon}>{action.liked ? "♥" : "♡"}</Text>
                  </Pressable>
                  <Pressable onPress={() => startEditingEnjoyableAction(action)}>
                    <Text style={styles.smallButtonText}>ערוך</Text>
                  </Pressable>
                  <Pressable onPress={() => handleDeleteEnjoyableAction(action.id)}>
                    <Text style={styles.smallButtonText}>מחק</Text>
                  </Pressable>
                </View>

                {/* ARCPlay Stage 5: only for a recurring task with no game yet -- ARC Play's own "levels" concept only makes sense for a task that repeats. */}
                {task?.recurrence.kind === "recurring" && !arcPlayGame && gameSetupForActionId !== action.id && (
                  <Pressable style={styles.smallButton} onPress={() => openGameSetupFor(action)}>
                    <Text style={styles.smallButtonText}>🎮 הפוך את המשימה למשחק</Text>
                  </Pressable>
                )}
                {gameSetupForActionId === action.id && (
                  <View style={styles.arcPlaySetupBlock}>
                    <Text style={styles.question}>שם המשחק</Text>
                    <TextInput style={styles.textInput} value={gameNameDraft} onChangeText={setGameNameDraft} textAlign="right" />
                    <Text style={styles.question}>משך התחלתי</Text>
                    <DurationStepperRow
                      minutes={gameInitialMinutes}
                      onIncrement={() => setGameInitialMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
                      onDecrement={() => setGameInitialMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
                    />
                    <Text style={styles.question}>משך מטרה</Text>
                    <DurationStepperRow
                      minutes={gameTargetMinutes}
                      onIncrement={() => setGameTargetMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
                      onDecrement={() => setGameTargetMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
                    />
                    <Text style={styles.question}>תוספת בכל שלב</Text>
                    <DurationStepperRow
                      minutes={gameIncrementMinutes}
                      onIncrement={() => setGameIncrementMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
                      onDecrement={() => setGameIncrementMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
                    />
                    <Pressable style={styles.primaryButton} onPress={() => void handleCreateArcPlayGame()}>
                      <Text style={styles.primaryButtonText}>יצירת המשחק</Text>
                    </Pressable>
                    <Pressable style={styles.arcPlayCancelLink} onPress={() => setGameSetupForActionId(null)}>
                      <Text style={styles.skipLinkText}>ביטול</Text>
                    </Pressable>
                  </View>
                )}

                {/* ARCPlay Stage 5: "when a part reaches its final target, prompt for a new part" -- offered once the game is at its own final currently-defined level, for an action not already used as a part. */}
                {arcPlayGame && isAtFinalLevel(arcPlayGame) && !arcPlayGame.parts.some((part) => part.sourceEnjoyableActionId === action.id) && addPartForActionId !== action.id && (
                  <Pressable style={styles.smallButton} onPress={() => openAddPartFor(action)}>
                    <Text style={styles.smallButtonText}>➕ הוסף כחלק הבא במשחק</Text>
                  </Pressable>
                )}
                {addPartForActionId === action.id && (
                  <View style={styles.arcPlaySetupBlock}>
                    <Text style={styles.question}>משך מטרה לחלק החדש</Text>
                    <DurationStepperRow
                      minutes={partTargetMinutes}
                      onIncrement={() => setPartTargetMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
                      onDecrement={() => setPartTargetMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
                    />
                    <Pressable style={styles.primaryButton} onPress={() => void handleAddArcPlayGamePart()}>
                      <Text style={styles.primaryButtonText}>הוספת החלק</Text>
                    </Pressable>
                    <Pressable style={styles.arcPlayCancelLink} onPress={() => setAddPartForActionId(null)}>
                      <Text style={styles.skipLinkText}>ביטול</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            )
          )}
        </View>

        <Text style={styles.question}>לאיזה חלק מהמשימה הכי התחברתי?</Text>
        <TextInput style={styles.textInput} value={favoritePartText} onChangeText={setFavoritePartText} textAlign="right" multiline />

        <Pressable style={styles.primaryButton} onPress={finish}>
          <Text style={styles.primaryButtonText}>שמירה</Text>
        </Pressable>
        <Pressable style={styles.skipLink} onPress={goToPostTaskReward}>
          <Text style={styles.skipLinkText}>דלג</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", marginBottom: 16 },
  question: { fontSize: 15, fontWeight: "600", textAlign: "right", marginTop: 14, marginBottom: 8 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 16, minHeight: 50 },
  primaryButton: { backgroundColor: "#0a7ea4", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 20 },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  skipLink: { marginTop: 14, alignItems: "center" },
  skipLinkText: { color: "#666", fontSize: 14 },
  successDocBlock: { marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: "#eee" },
  sectionTitle: { fontSize: 17, fontWeight: "700", textAlign: "right" },
  momentRow: { flexDirection: "row-reverse", gap: 8, marginTop: 4 },
  momentInput: { flex: 1, minHeight: 44 },
  smallButton: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 8, paddingHorizontal: 14, justifyContent: "center" },
  smallButtonText: { color: "#0a7ea4", fontSize: 14 },
  momentListRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  momentListText: { flex: 1, textAlign: "right", fontSize: 14, color: "#333" },
  removeMomentText: { color: "#999", fontSize: 16, paddingHorizontal: 8 },
  taskLikeButton: { alignSelf: "flex-end", borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 12 },
  taskLikeButtonText: { color: "#0a7ea4", fontSize: 14, fontWeight: "600" },
  enjoyableActionBlock: { marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: "#eee" },
  enjoyableActionRow: { borderTopWidth: 1, borderTopColor: "#f0f0f0", paddingTop: 10, marginTop: 10, gap: 8 },
  enjoyableActionText: { flex: 1, textAlign: "right", fontSize: 14, color: "#333" },
  enjoyableActionButtonsRow: { flexDirection: "row-reverse", gap: 16, alignItems: "center", marginTop: 4 },
  likeIcon: { fontSize: 18, color: "#e0527a" },
  durationRow: { flexDirection: "row-reverse", alignItems: "center", gap: 14, marginTop: 10, justifyContent: "center" },
  durationChip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14 },
  durationChipText: { fontSize: 16, color: "#333", fontWeight: "600" },
  durationValueText: { fontSize: 15, fontWeight: "600", color: "#222", minWidth: 70, textAlign: "center" },
  arcPlaySetupBlock: { borderTopWidth: 1, borderTopColor: "#f0f0f0", paddingTop: 10, marginTop: 10, gap: 4 },
  arcPlayCancelLink: { marginTop: 14, alignItems: "center" },
});
