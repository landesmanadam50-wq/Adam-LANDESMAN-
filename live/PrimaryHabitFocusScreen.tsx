import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import { resolveTaskIdentityLibrary } from "../arc/taskIdentityLibrary.ts";
import type { TaskIdentityLibraryEntry } from "../arc/taskIdentityLibrary.ts";
import { CAPABILITY_FEELINGS, SUPPORTIVE_FEELINGS } from "../arc/feelingCatalog.ts";
import {
  canAddNewPrimaryHabit,
  createDefaultProgressiveHabitFocusState,
  recordPrimaryHabitSuccess,
  setActivePrimaryHabit,
  type ProgressiveHabitFocusState,
  type ProgressiveHabitKind,
  type ProgressiveHabitRef,
} from "../arc/progressiveHabitFocus.ts";
import {
  PROGRESSIVE_HABIT_SUCCESS_GOAL_DEFAULT,
  decrementProgressiveHabitSuccessGoal,
  incrementProgressiveHabitSuccessGoal,
} from "../arc/progressiveHabitSuccessGoal.ts";
import { loadProgressiveHabitFocusState, loadTasks, saveProgressiveHabitFocusState } from "../data/storage.ts";

/**
 * live/PrimaryHabitFocusScreen.tsx (route /primary-habit-focus)
 *
 * MethodUnify task, Stage 16: the progressive one-habit-at-a-time
 * onboarding gate's own picker + success-criteria + unlock flow, over
 * arc/progressiveHabitFocus.ts's pure state. Deliberately NOT linked
 * from Home yet, and arc/progressiveHabitFocus.ts is not consulted by
 * any existing read path -- this screen is additive infrastructure a
 * later stage decides how to surface, so no existing user's current
 * habits are restricted by it.
 */
export default function PrimaryHabitFocusScreen() {
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<ProgressiveHabitFocusState>(createDefaultProgressiveHabitFocusState());
  const [taskEntries, setTaskEntries] = useState<TaskIdentityLibraryEntry[]>([]);
  const [selectedHabit, setSelectedHabit] = useState<ProgressiveHabitRef | null>(null);
  const [successGoal, setSuccessGoal] = useState(PROGRESSIVE_HABIT_SUCCESS_GOAL_DEFAULT);
  const [justUnlockedCount, setJustUnlockedCount] = useState(0);

  const reload = useCallback(() => {
    let cancelled = false;
    (async () => {
      const [focusState, tasks] = await Promise.all([loadProgressiveHabitFocusState(), loadTasks()]);
      if (cancelled) return;
      setState(focusState);
      setTaskEntries(resolveTaskIdentityLibrary(tasks));
      setSelectedHabit(null);
      setSuccessGoal(PROGRESSIVE_HABIT_SUCCESS_GOAL_DEFAULT);
      setJustUnlockedCount(0);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useFocusEffect(reload);

  function resolveHabitLabel(habit: ProgressiveHabitRef): string {
    if (habit.kind === "task") {
      return taskEntries.find((entry) => entry.taskIdentityId === habit.id)?.representative.title ?? habit.id;
    }
    const catalog = habit.kind === "feeling" ? SUPPORTIVE_FEELINGS : CAPABILITY_FEELINGS;
    return catalog.find((entry) => entry.key === habit.id)?.label ?? habit.id;
  }

  function isSelected(habit: ProgressiveHabitRef): boolean {
    return selectedHabit !== null && selectedHabit.kind === habit.kind && selectedHabit.id === habit.id;
  }

  async function handleRecordSuccess() {
    const next = recordPrimaryHabitSuccess(state);
    if (next === state) return;
    await saveProgressiveHabitFocusState(next);
    setJustUnlockedCount(next.unlockedHabits.length > state.unlockedHabits.length ? 1 : 0);
    setState(next);
  }

  async function handleStartTracking() {
    if (!selectedHabit) return;
    const next = setActivePrimaryHabit(state, selectedHabit, successGoal);
    if (next === state) return;
    await saveProgressiveHabitFocusState(next);
    setState(next);
    setSelectedHabit(null);
  }

  function renderPickerSection(title: string, kind: ProgressiveHabitKind, entries: { id: string; label: string }[]) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {entries.map((entry) => {
          const habit: ProgressiveHabitRef = { kind, id: entry.id };
          return (
            <Pressable
              key={`${kind}:${entry.id}`}
              style={[styles.row, isSelected(habit) && styles.rowSelected]}
              onPress={() => setSelectedHabit(habit)}
            >
              <Text style={styles.rowText}>{entry.label}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={styles.loadingText}>טוען...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>בניית הרגל בהדרגה</Text>

        {justUnlockedCount > 0 && (
          <View style={styles.unlockBanner}>
            <Text style={styles.unlockBannerText}>כל הכבוד -- פתחת את ההרגל הבא! אפשר לבחור את ההרגל הראשי הבא.</Text>
          </View>
        )}

        {state.activePrimaryHabit ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ההרגל שעליו אתה מתמקד כרגע</Text>
            <Text style={styles.activeHabitLabel}>{resolveHabitLabel(state.activePrimaryHabit)}</Text>
            <Text style={styles.progressText}>{`${state.activeHabitSuccessCount} מתוך ${state.activeHabitSuccessGoal}`}</Text>
            <Pressable style={styles.primaryButton} onPress={() => void handleRecordSuccess()}>
              <Text style={styles.primaryButtonText}>סימון הצלחה</Text>
            </Pressable>
          </View>
        ) : (
          canAddNewPrimaryHabit(state) && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>בחר הרגל ראשי להתחיל לעקוב אחריו</Text>
              {renderPickerSection(
                "משימה קיימת",
                "task",
                taskEntries.map((entry) => ({ id: entry.taskIdentityId, label: entry.representative.title }))
              )}
              {renderPickerSection(
                "תחושה לחיזוק",
                "feeling",
                SUPPORTIVE_FEELINGS.map((entry) => ({ id: entry.key, label: entry.label }))
              )}
              {renderPickerSection(
                "התמודדות עם דחף",
                "urge",
                CAPABILITY_FEELINGS.map((entry) => ({ id: entry.key, label: entry.label }))
              )}

              <Text style={styles.sectionTitle}>כמה הצלחות נדרשות לפתיחת ההרגל הבא?</Text>
              <View style={styles.stepperRow}>
                <Pressable style={styles.chip} onPress={() => setSuccessGoal((current) => decrementProgressiveHabitSuccessGoal(current))}>
                  <Text style={styles.chipText}>−</Text>
                </Pressable>
                <Text style={styles.stepperValue}>{successGoal}</Text>
                <Pressable style={styles.chip} onPress={() => setSuccessGoal((current) => incrementProgressiveHabitSuccessGoal(current))}>
                  <Text style={styles.chipText}>+</Text>
                </Pressable>
              </View>

              <Pressable
                style={[styles.primaryButton, !selectedHabit && styles.primaryButtonDisabled]}
                disabled={!selectedHabit}
                onPress={() => void handleStartTracking()}
              >
                <Text style={styles.primaryButtonText}>התחל מעקב</Text>
              </Pressable>
            </View>
          )
        )}

        {state.unlockedHabits.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>הרגלים שפתחת</Text>
            {state.unlockedHabits.map((habit, index) => (
              <Text key={`${habit.kind}:${habit.id}:${index}`} style={styles.unlockedHabitText}>
                {resolveHabitLabel(habit)}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 20, gap: 18 },
  loadingText: { textAlign: "center", marginTop: 40, color: "#666" },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", color: "#111" },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "600", textAlign: "right", color: "#333" },
  row: { borderWidth: 1, borderColor: "#ddd", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  rowSelected: { borderColor: "#00B0FF", backgroundColor: "#E6F7FF" },
  rowText: { textAlign: "right", color: "#222", fontSize: 14 },
  activeHabitLabel: { textAlign: "right", fontSize: 16, fontWeight: "600", color: "#00B0FF" },
  progressText: { textAlign: "right", color: "#555" },
  stepperRow: { flexDirection: "row-reverse", alignItems: "center", gap: 14, justifyContent: "center" },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipText: { fontSize: 18, color: "#333", fontWeight: "600" },
  stepperValue: { fontSize: 17, fontWeight: "600", minWidth: 40, textAlign: "center", color: "#222" },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, alignItems: "center" },
  primaryButtonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  unlockBanner: { backgroundColor: "#FFF3CD", borderRadius: 12, padding: 14 },
  unlockBannerText: { textAlign: "right", color: "#7A5B00", fontWeight: "600" },
  unlockedHabitText: { textAlign: "right", color: "#444" },
});
