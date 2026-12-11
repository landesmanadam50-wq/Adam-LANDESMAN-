import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES, decrementAdjustableTimerMinutes, incrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
import { resolveArcRoutineSeededExpectations } from "../arc/arcRoutineFlow.ts";
import type { ArcRoutineTaskExpectation } from "../arc/arcRoutineFlow.ts";
import { resolveArcRoutineHistoryForTasks } from "../arc/positiveMemoryHistoryForRoutine.ts";
import type { ArcRoutineTaskHistorySummary } from "../arc/positiveMemoryHistoryForRoutine.ts";
import { resolveArcRoutineTaskLiveContext } from "../data/dailyPlan.ts";
import { loadPositiveMemories } from "../data/storage.ts";
import ArcRoutineExpectationEditor from "./components/ArcRoutineExpectationEditor.tsx";
import TimerDurationStepper from "./components/TimerDurationStepper.tsx";

/**
 * live/ArcRoutineHomeScreen.tsx (route /arc-routine-setup)
 *
 * ARC Routine task, section 11 (Stage 5): the dedicated management
 * screen -- view the next 1-3 tasks, view their positive-experience
 * history, define/edit positive expectations and mantras, set the
 * body-scan and rest durations, and start the exercise proactively
 * during free time. Explicitly ADDITIVE -- never replaces
 * live/ActiveTaskScreen.tsx's own post-3rd-task button, and shares
 * every piece of real logic with the in-session flow rather than
 * duplicating it:
 *  - data/dailyPlan.ts's resolveArcRoutineTaskLiveContext for the
 *    next-routine tasks (the SAME data live/ActiveTaskScreen.tsx's
 *    completion block already uses; build/FlexibleDailyScreen.tsx's
 *    own unconditional "ARC Routine" Home card, added by the
 *    MethodUnify task, reaches the same /arc-routine-setup
 *    destination without needing this context at all).
 *  - arc/arcRoutineFlow.ts's resolveArcRoutineSeededExpectations for
 *    the history-derived suggestions.
 *  - live/components/ArcRoutineExpectationEditor.tsx for the actual
 *    per-task editing surface -- IDENTICAL to what
 *    live/ArcRoutineFlowScreen.tsx's own "set_expectations" step
 *    renders.
 *  - live/components/TimerDurationStepper.tsx for both durations.
 *
 * "Start now" navigates to the SAME /arc-routine route the Task LIVE
 * completion menu and the proactive Today entry point already use,
 * carrying the trainee's own already-edited expectations through as a
 * JSON-encoded route param (arc/arcRoutineFlow.ts's own
 * ArcRoutineTaskExpectation shape) -- so none of the editing done here
 * is lost, without adding a new persistent storage key (this screen's
 * own edits are ephemeral local state, exactly like
 * live/ArcRoutineFlowScreen.tsx's own session state before it's
 * started).
 */
export default function ArcRoutineHomeScreen() {
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<ArcRoutineTaskHistorySummary[]>([]);
  const [expectations, setExpectations] = useState<ArcRoutineTaskExpectation[]>([]);
  const [bodyScanDurationMinutes, setBodyScanDurationMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  const [restDurationMinutes, setRestDurationMinutes] = useState(ADJUSTABLE_TIMER_DEFAULT_MINUTES);

  const reload = useCallback(() => {
    let cancelled = false;
    (async () => {
      const [context, memories] = await Promise.all([resolveArcRoutineTaskLiveContext(null), loadPositiveMemories()]);
      if (cancelled) return;
      const nextTasks = context.nextRoutineTasks.map((entry) => entry.task);
      setTasks(nextTasks);
      const taskIds = nextTasks.map((task) => task.id);
      const historySummaries = resolveArcRoutineHistoryForTasks(memories, taskIds);
      setHistory(historySummaries);
      setExpectations(resolveArcRoutineSeededExpectations(nextTasks, historySummaries));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useFocusEffect(reload);

  function updateExpectation(taskId: string, patch: Partial<Pick<ArcRoutineTaskExpectation, "expectationText" | "feelingText" | "bodyLanguageOptionId" | "mantraText" | "usedSuggestionFromHistory">>) {
    setExpectations((previous) => previous.map((expectation) => (expectation.taskId === taskId ? { ...expectation, ...patch } : expectation)));
  }

  function startNow() {
    if (tasks.length === 0) return;
    router.push({
      pathname: "/arc-routine",
      params: {
        taskIds: tasks.map((task) => task.id).join(","),
        preparedExpectations: JSON.stringify(expectations),
        bodyScanDurationMinutes: String(bodyScanDurationMinutes),
        restDurationMinutes: String(restDurationMinutes),
      },
    });
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (tasks.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.title}>ARC Routine</Text>
          <Text style={styles.hint}>אין כרגע משימות לתכנן עבורן.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ARC Routine -- תכנון</Text>

        {tasks.map((task) => {
          const expectation = expectations.find((entry) => entry.taskId === task.id);
          const summary = history.find((entry) => entry.taskId === task.id);
          if (!expectation) return null;
          return (
            <View key={task.id}>
              {summary?.hasHistory && (
                <View style={styles.historyPreview}>
                  {summary.recentMoments.length > 0 && <Text style={styles.historyLine}>רגעים חיוביים: {summary.recentMoments.join(", ")}</Text>}
                  {summary.recentFeelings.length > 0 && <Text style={styles.historyLine}>תחושות חיוביות: {summary.recentFeelings.join(", ")}</Text>}
                  {summary.recentOutcomes.length > 0 && <Text style={styles.historyLine}>תוצאות קודמות: {summary.recentOutcomes.join(", ")}</Text>}
                </View>
              )}
              <ArcRoutineExpectationEditor task={task} expectation={expectation} onChange={(patch) => updateExpectation(task.id, patch)} />
            </View>
          );
        })}

        <Text style={styles.sectionLabel}>משך סריקת הגוף</Text>
        <TimerDurationStepper
          minutes={bodyScanDurationMinutes}
          onIncrement={() => setBodyScanDurationMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
          onDecrement={() => setBodyScanDurationMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
          onStart={startNow}
        />

        <Text style={styles.sectionLabel}>משך המנוחה</Text>
        <TimerDurationStepper
          minutes={restDurationMinutes}
          onIncrement={() => setRestDurationMinutes((prev) => incrementAdjustableTimerMinutes(prev))}
          onDecrement={() => setRestDurationMinutes((prev) => decrementAdjustableTimerMinutes(prev))}
          onStart={startNow}
        />

        <Pressable style={styles.primaryButton} onPress={startNow}>
          <Text style={styles.primaryButtonText}>התחל עכשיו</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24, gap: 12 },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  sectionLabel: { fontSize: 15, fontWeight: "700", textAlign: "right", marginTop: 16 },
  historyPreview: { marginBottom: 8 },
  historyLine: { fontSize: 13, textAlign: "right", color: "#555", marginTop: 2 },
  primaryButton: { backgroundColor: "#00B0FF", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 24 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
