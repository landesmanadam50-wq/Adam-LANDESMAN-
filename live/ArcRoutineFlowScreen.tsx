import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  completeArcRoutineSession,
  createArcRoutineSession,
  generateArcRoutineSessionId,
  resolveArcRoutineExpectationForTask,
  resolveArcRoutineImageryMantra,
  resolveArcRoutineImageryOpeningRegions,
  resolveArcRoutineImageryStage,
  resolveArcRoutineSeededExpectations,
  resolveNextArcRoutineStep,
  setArcRoutineBodyScanDurationMinutes,
  setArcRoutineExpectation,
  setArcRoutineRestDurationMinutes,
  ARC_ROUTINE_FINALE_STAGE,
} from "../arc/arcRoutineFlow.ts";
import type { ArcRoutineSessionState, ArcRoutineTaskExpectation } from "../arc/arcRoutineFlow.ts";
import { resolveArcRoutineFinaleMantra } from "../arc/arcRoutineExpectationMantra.ts";
import { resolveArcRoutineHistoryForTasks } from "../arc/positiveMemoryHistoryForRoutine.ts";
import type { ArcRoutineTaskHistorySummary } from "../arc/positiveMemoryHistoryForRoutine.ts";
import { resolveArcRoutineBodyScanRegionAtElapsed } from "../arc/arcRoutineBodyScanCycle.ts";
import { createTaskTimerRun, generateTaskTimerRunId, getTaskTimerStatus } from "../arc/taskTimer.ts";
import { armTaskTimerEndAlarm } from "../data/taskAlarm.ts";
import { getTask, loadArcEnjoyPreferences, loadPositiveMemories, saveArcEnjoyPreferences, saveTaskTimerRun } from "../data/storage.ts";
// ARC Enjoy task, section 1/7: the generic, session-level "I liked this exercise" toggle -- category "exercise_session", fixed id "arc_routine".
import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
import ArcBodyMantraCircle from "./components/ArcBodyMantraCircle.tsx";
import TimerDurationStepper from "./components/TimerDurationStepper.tsx";
import ArcRoutineExpectationEditor from "./components/ArcRoutineExpectationEditor.tsx";

/**
 * live/ArcRoutineFlowScreen.tsx (route /arc-routine)
 *
 * ARC Routine task, Stage 3: the exercise itself -- history review ->
 * set expectations -> per-task imagery (6 micro-steps each) -> finale
 * -> body scan -> rest, exactly per arc/arcRoutineFlow.ts's own outer/
 * inner step machine. One outer `switch` on `session.currentOuterStep`,
 * same single-file convention live/ActNowFlowScreen.tsx already keeps
 * for its own many steps -- no per-step routes.
 *
 * Reuses existing shared infrastructure exactly as-is:
 *  - live/components/ArcBodyMantraCircle.tsx for every imagery/finale
 *    page (and the body-scan page, via the new "routine_body_scan"
 *    stage Stage 1 added) -- the SAME component every other ARC flow
 *    already uses, untouched.
 *  - live/components/TimerDurationStepper.tsx for the body-scan and
 *    rest durations.
 *  - arc/taskTimer.ts's `kind:"rest"` TaskTimerRun + data/taskAlarm.ts's
 *    armTaskTimerEndAlarm for the rest step -- the exact same
 *    mechanism live/ActiveTaskScreen.tsx's own handleContinuationBreak
 *    already uses, so ActiveTaskScreen's own existing rest-timer UI and
 *    floating-overlay sync (its own mount/focus effect already re-syncs
 *    from whatever persisted TaskTimerRun it finds, regardless of which
 *    screen created it) pick this up with ZERO new code there.
 */
export interface ArcRoutineFlowScreenProps {
  taskIds: string[];
  /**
   * Stage 4 correction: an explicit override for which task the rest
   * step transitions into -- normally unnecessary, since every real
   * call site scopes `taskIds` to exactly the routine about to be
   * performed, so the rest step's own default (`taskIds[0]`, the
   * routine's own first task -- "after the exercise+rest, user starts
   * the first task of the routine") is already correct. Kept only as
   * an escape hatch for a future caller with a genuinely different
   * target.
   */
  nextTaskId?: string | null;
  /**
   * ARC Routine task, Stage 5: expectations the trainee already
   * defined/edited on the dedicated live/ArcRoutineHomeScreen.tsx
   * before tapping "start now" -- when given, these REPLACE the
   * history-derived suggestion for each matching taskId (the
   * trainee's own more recent, explicit edit always wins over an
   * auto-suggestion), never layered on top of it. Entries for a
   * taskId not present here fall back to the ordinary history-seeded
   * default, exactly as when this prop is omitted entirely.
   */
  preparedExpectations?: ArcRoutineTaskExpectation[] | null;
  /** ARC Routine task, Stage 5: the duration the dedicated screen's own TimerDurationStepper was already set to before "start now" -- overrides arc/arcRoutineFlow.ts's own ADJUSTABLE_TIMER_DEFAULT_MINUTES default when given. */
  bodyScanDurationMinutes?: number | null;
  /** Same as bodyScanDurationMinutes, for the rest step's own duration. */
  restDurationMinutes?: number | null;
}

function generateNowIso(): string {
  return new Date().toISOString();
}

/** Module-scope (not component-scope) so the impure Date.now() read happens outside render analysis -- used only inside startArcRoutineRest, an event handler, never during render. */
function currentTimeMs(): number {
  return Date.now();
}

export default function ArcRoutineFlowScreen({
  taskIds,
  nextTaskId = null,
  preparedExpectations = null,
  bodyScanDurationMinutes = null,
  restDurationMinutes = null,
}: ArcRoutineFlowScreenProps) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<ArcRoutineSessionState | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<ArcRoutineTaskHistorySummary[]>([]);
  const [bodyScanElapsedSeconds, setBodyScanElapsedSeconds] = useState(0);
  const [restStarting, setRestStarting] = useState(false);
  /** ARC Enjoy task, section 1/7: loaded alongside this session's own task/history load below -- feeds the "I liked this exercise" toggle on the rest/embedding screen. */
  const [exerciseLikePrefs, setExerciseLikePrefs] = useState<ArcEnjoyPreference[]>([]);
  const bodyScanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function toggleArcRoutineExerciseLike() {
    const nextLiked = !isLiked(exerciseLikePrefs, "exercise_session", "arc_routine");
    const updated = toggleLike(exerciseLikePrefs, "exercise_session", "arc_routine", nextLiked, generateNowIso());
    setExerciseLikePrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loadedTasks, memories, prefs] = await Promise.all([Promise.all(taskIds.map((id) => getTask(id))), loadPositiveMemories(), loadArcEnjoyPreferences()]);
      if (cancelled) return;
      setExerciseLikePrefs(prefs);
      const realTasks = loadedTasks.filter((task): task is Task => task !== null);
      setTasks(realTasks);
      const historySummaries = resolveArcRoutineHistoryForTasks(memories, taskIds);
      setHistory(historySummaries);

      let initialSession = createArcRoutineSession(generateArcRoutineSessionId(), taskIds, generateNowIso());
      const seeded = resolveArcRoutineSeededExpectations(realTasks, historySummaries);
      for (const expectation of seeded) {
        const prepared = preparedExpectations?.find((entry) => entry.taskId === expectation.taskId);
        const effective = prepared ?? expectation;
        initialSession = setArcRoutineExpectation(initialSession, expectation.taskId, {
          expectationText: effective.expectationText,
          feelingText: effective.feelingText,
          bodyLanguageOptionId: effective.bodyLanguageOptionId,
          mantraText: effective.mantraText,
          usedSuggestionFromHistory: effective.usedSuggestionFromHistory,
        });
      }
      if (bodyScanDurationMinutes !== null) initialSession = setArcRoutineBodyScanDurationMinutes(initialSession, bodyScanDurationMinutes);
      if (restDurationMinutes !== null) initialSession = setArcRoutineRestDurationMinutes(initialSession, restDurationMinutes);
      setSession(initialSession);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (session?.currentOuterStep !== "body_scan") {
      if (bodyScanIntervalRef.current) {
        clearInterval(bodyScanIntervalRef.current);
        bodyScanIntervalRef.current = null;
      }
      return;
    }
    // Deferred one microtask so it never runs synchronously inside this
    // effect's own commit pass -- the interval setup/cleanup right
    // below stays fully synchronous, unaffected.
    queueMicrotask(() => setBodyScanElapsedSeconds(0));
    bodyScanIntervalRef.current = setInterval(() => setBodyScanElapsedSeconds((prev) => prev + 1), 1000);
    return () => {
      if (bodyScanIntervalRef.current) clearInterval(bodyScanIntervalRef.current);
      bodyScanIntervalRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.currentOuterStep]);

  function updateSession(updater: (current: ArcRoutineSessionState) => ArcRoutineSessionState) {
    setSession((current) => (current ? updater(current) : current));
  }

  function resolveTaskById(taskId: string): Task | null {
    return tasks.find((task) => task.id === taskId) ?? null;
  }

  function resolveActionText(task: Task | null): string {
    if (!task) return "";
    return task.currentAction || task.firstAction || task.title;
  }

  /**
   * The exact same call sequence live/ActiveTaskScreen.tsx's own
   * handleContinuationBreak already uses for its own "I need rest"
   * sub-timer -- creates+saves a kind:"rest" TaskTimerRun and arms its
   * own end-of-rest notification, then navigates to that task's own
   * Task LIVE screen, which already renders the existing rest-timer UI
   * for any persisted rest run regardless of which screen created it.
   */
  async function startArcRoutineRest(forTaskId: string, restMinutes: number) {
    if (restStarting) return;
    setRestStarting(true);
    const nowIso = generateNowIso();
    const run = createTaskTimerRun(forTaskId, generateTaskTimerRunId(), restMinutes, nowIso, "rest");
    const status = getTaskTimerStatus(run, currentTimeMs());
    const forTask = resolveTaskById(forTaskId);
    const notificationId =
      status.remainingSeconds > 0 && forTask ? await armTaskTimerEndAlarm(forTaskId, forTask.title, new Date(currentTimeMs() + status.remainingSeconds * 1000), "זמן המנוחה הסתיים") : null;
    await saveTaskTimerRun({ ...run, notificationId });
    if (session) updateSession((current) => completeArcRoutineSession(current, generateNowIso()));
    router.replace({ pathname: "/tasks/[id]", params: { id: forTaskId } });
  }

  if (loading || !session) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Stage 4 correction: "after the exercise+rest, user starts the
  // FIRST task of the [just-prepared-for] routine" -- the rest step
  // always transitions into taskIds[0], the routine's own first task,
  // never a task after it (there is no well-defined "task after this
  // routine" at prep time, since none of the 3 tasks have been
  // performed yet). `nextTaskId` stays available as an explicit
  // override for a caller that genuinely needs a different target,
  // but no real call site needs one -- every entry point (the
  // proactive "before today's first routine" start, and Task LIVE's
  // post-3rd-task "prepare for the next 3" button) scopes `taskIds`
  // to exactly the routine about to be performed.
  const restTargetTaskId = nextTaskId ?? taskIds[0] ?? null;

  function renderHistoryReview() {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ARC Routine -- היסטוריה חיובית</Text>
        {tasks.map((task) => {
          const summary = history.find((entry) => entry.taskId === task.id);
          return (
            <View key={task.id} style={styles.historyBlock}>
              <Text style={styles.taskTitle}>{task.title}</Text>
              {summary?.hasHistory ? (
                <>
                  {summary.recentMoments.length > 0 && <Text style={styles.historyLine}>רגעים חיוביים: {summary.recentMoments.join(", ")}</Text>}
                  {summary.recentFeelings.length > 0 && <Text style={styles.historyLine}>תחושות חיוביות: {summary.recentFeelings.join(", ")}</Text>}
                  {summary.recentOutcomes.length > 0 && <Text style={styles.historyLine}>תוצאות קודמות: {summary.recentOutcomes.join(", ")}</Text>}
                </>
              ) : (
                <Text style={styles.hint}>אין היסטוריה קודמת למשימה זו.</Text>
              )}
            </View>
          );
        })}
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => resolveNextArcRoutineStep(current))}>
          <Text style={styles.primaryButtonText}>המשך להגדרת ציפיות</Text>
        </Pressable>
      </ScrollView>
    );
  }

  function renderSetExpectations() {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ARC Routine -- ציפיות חיוביות</Text>
        {tasks.map((task) => {
          const expectation = resolveArcRoutineExpectationForTask(session!, task.id);
          if (!expectation) return null;
          return (
            <ArcRoutineExpectationEditor
              key={task.id}
              task={task}
              expectation={expectation}
              onChange={(patch) => updateSession((current) => setArcRoutineExpectation(current, task.id, patch))}
            />
          );
        })}
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => resolveNextArcRoutineStep(current))}>
          <Text style={styles.primaryButtonText}>התחל הדמיה</Text>
        </Pressable>
      </ScrollView>
    );
  }

  function renderImagery() {
    const currentTaskId = session!.taskIds[session!.currentTaskIndex];
    const task = resolveTaskById(currentTaskId);
    const expectation = resolveArcRoutineExpectationForTask(session!, currentTaskId);
    if (!task || !expectation) return null;
    const actionText = resolveActionText(task);
    const bodyLanguageLabel = expectation.bodyLanguageOptionId ? ACT_NOW_BODY_LANGUAGE_OPTIONS.find((option) => option.id === expectation.bodyLanguageOptionId)?.label ?? null : null;
    const mantra = resolveArcRoutineImageryMantra(session!.currentImageryMicroStep, expectation, actionText, bodyLanguageLabel);
    const stage = resolveArcRoutineImageryStage(session!.currentImageryMicroStep);
    const openingRegions = resolveArcRoutineImageryOpeningRegions(session!.currentImageryMicroStep, expectation.bodyLanguageOptionId);

    return (
      <View style={styles.circleWrap}>
        <Text style={styles.taskTitleAboveCircle}>{task.title}</Text>
        <ArcBodyMantraCircle
          stage={stage}
          mantra={mantra}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={openingRegions}
          onAdvance={() => updateSession((current) => resolveNextArcRoutineStep(current))}
        />
      </View>
    );
  }

  function renderFinale() {
    const finaleTasks = tasks.map((task) => ({ actionText: resolveActionText(task) }));
    const lastExpectation = resolveArcRoutineExpectationForTask(session!, session!.taskIds[session!.taskIds.length - 1]);
    const mantra = resolveArcRoutineFinaleMantra(finaleTasks, lastExpectation?.feelingText || "");
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage={ARC_ROUTINE_FINALE_STAGE}
          mantra={mantra}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={[]}
          onAdvance={() => updateSession((current) => resolveNextArcRoutineStep(current))}
        />
      </View>
    );
  }

  function renderBodyScan() {
    const currentRegions = resolveArcRoutineBodyScanRegionAtElapsed(bodyScanElapsedSeconds, session!.bodyScanDurationMinutes);
    const totalSeconds = session!.bodyScanDurationMinutes * 60;
    const isDone = bodyScanElapsedSeconds >= totalSeconds;
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="routine_body_scan"
          mantra="שים לב לתחושות באזור זה, בלי לנסות לשנות אותן."
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={currentRegions}
          openingRegions={[]}
          onAdvance={() => {
            /* self-paced region cycling -- tapping never skips ahead early */
          }}
        />
        <View style={styles.bodyScanControls}>
          <TimerDurationStepper
            minutes={session!.bodyScanDurationMinutes}
            onIncrement={() => updateSession((current) => setArcRoutineBodyScanDurationMinutes(current, Math.min(60, current.bodyScanDurationMinutes + 1)))}
            onDecrement={() => updateSession((current) => setArcRoutineBodyScanDurationMinutes(current, Math.max(1, current.bodyScanDurationMinutes - 1)))}
            onStart={() => updateSession((current) => resolveNextArcRoutineStep(current))}
          />
          {isDone && (
            <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => resolveNextArcRoutineStep(current))}>
              <Text style={styles.primaryButtonText}>המשך למנוחה</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  function renderRest() {
    return (
      <View style={styles.content}>
        <Text style={styles.title}>מנוחה והטמעה</Text>
        <Text style={styles.hint}>המאמץ המחשבתי מסתיים כאן -- בלי עוד דימויים או מנטרות. אפשר לכבות את המסך.</Text>
        <TimerDurationStepper
          minutes={session!.restDurationMinutes}
          onIncrement={() => updateSession((current) => setArcRoutineRestDurationMinutes(current, Math.min(60, current.restDurationMinutes + 1)))}
          onDecrement={() => updateSession((current) => setArcRoutineRestDurationMinutes(current, Math.max(1, current.restDurationMinutes - 1)))}
          onStart={() => restTargetTaskId && void startArcRoutineRest(restTargetTaskId, session!.restDurationMinutes)}
        />
        <Pressable
          style={styles.skipLink}
          onPress={() => restTargetTaskId && router.replace({ pathname: "/tasks/[id]", params: { id: restTargetTaskId } })}
        >
          <Text style={styles.skipLinkText}>סיום מוקדם של המנוחה ומעבר לפעולה</Text>
        </Pressable>
        {/* ARC Enjoy task, section 1/7: a generic, session-level like for the WHOLE ARC Routine exercise -- never gating/altering the rest timer or early-finish link above. */}
        <Pressable style={styles.skipLink} onPress={() => void toggleArcRoutineExerciseLike()}>
          <Text style={styles.skipLinkText}>{isLiked(exerciseLikePrefs, "exercise_session", "arc_routine") ? "♥ אהבתי את ARC Routine" : "♡ אהבתי את ARC Routine"}</Text>
        </Pressable>
      </View>
    );
  }

  switch (session.currentOuterStep) {
    case "history_review":
      return <SafeAreaView style={styles.safeArea}>{renderHistoryReview()}</SafeAreaView>;
    case "set_expectations":
      return <SafeAreaView style={styles.safeArea}>{renderSetExpectations()}</SafeAreaView>;
    case "imagery":
      return <SafeAreaView style={styles.safeArea}>{renderImagery()}</SafeAreaView>;
    case "finale":
      return <SafeAreaView style={styles.safeArea}>{renderFinale()}</SafeAreaView>;
    case "body_scan":
      return <SafeAreaView style={styles.safeArea}>{renderBodyScan()}</SafeAreaView>;
    case "rest":
      return <SafeAreaView style={styles.safeArea}>{renderRest()}</SafeAreaView>;
  }
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24, gap: 12 },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  primaryButton: { backgroundColor: "#00B0FF", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 20 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  skipLink: { marginTop: 20, alignItems: "center" },
  skipLinkText: { color: "#666", fontSize: 14 },
  historyBlock: { marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: "#eee" },
  taskTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginBottom: 6 },
  taskTitleAboveCircle: { fontSize: 15, fontWeight: "600", textAlign: "center", marginBottom: 8 },
  historyLine: { fontSize: 13, textAlign: "right", color: "#555", marginTop: 2 },
  circleWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  bodyScanControls: { marginTop: 20, alignItems: "center", gap: 14 },
});
