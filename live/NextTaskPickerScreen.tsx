import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { applyScheduleMode, resolveCurrentTaskState } from "../arc/dailyPlan.ts";
import { resolveDailyPlan } from "../arc/dailyPlan.ts";
import { resolveEffectiveScheduleMode } from "../arc/weeklyScheduleMode.ts";
import { resolveNextTaskPickerCandidates } from "../arc/nextTaskPicker.ts";
import type { NextTaskPickerCandidate } from "../arc/nextTaskPicker.ts";
import { parseCalendarDate, todayLocalDateString } from "../program/dateUtils.ts";
import {
  loadDailyScheduleModeOverrides,
  loadTaskOccurrenceCompletions,
  loadTaskOccurrenceOverrides,
  loadTasks,
  loadWeeklyScheduleModeSettings,
} from "../data/storage.ts";

/**
 * live/NextTaskPickerScreen.tsx (route /next-task-picker)
 *
 * "Need ARC" / ARC Focus / ARC Behaviour Expansion task, section 1:
 * opened by the explicit "המשימה הבאה" button (live/ActiveTaskScreen.tsx's
 * own handleNextTask) instead of auto-navigating -- shows the task
 * currently scheduled for now (if any) plus every overdue task, each
 * with its own name + remaining time, letting the trainee pick which
 * one to do now. Tasks already worked on >= 5 cumulative minutes are
 * excluded from this list only (arc/nextTaskPicker.ts) -- the real
 * schedule itself is never touched.
 *
 * Row convention cloned from build/FlexibleDailyScreen.tsx's own
 * entryCard rows -- same styles, never a new visual language. Tapping
 * a row opens the task directly (never auto-starting its timer, same
 * "open without auto-start" precedent data/emotionalCheckInRouting.ts's
 * own resolveAndOpenNextTask already documents). Empty state falls back
 * to the exact same /tasks?noMoreTasks=1 treatment that function's own
 * "nothing current or next" branch already uses, as an explicit button
 * tap rather than an auto-redirect, since the trainee is already here.
 */
export default function NextTaskPickerScreen({ excludeTaskId }: { excludeTaskId: string | null }) {
  const [candidates, setCandidates] = useState<NextTaskPickerCandidate[] | null>(null);

  const reload = useCallback(async () => {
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
    setCandidates(resolveNextTaskPickerCandidates(state));
  }, [excludeTaskId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  function openTask(taskId: string) {
    router.push({ pathname: "/tasks/[id]", params: { id: taskId } });
  }

  function openNoMoreTasks() {
    router.push({ pathname: "/tasks", params: { noMoreTasks: "1" } });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>המשימה הבאה</Text>
        {candidates === null && <Text style={styles.hint}>טוען...</Text>}
        {candidates !== null && candidates.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.hint}>אין משימות זמינות לבחירה כרגע.</Text>
            <Pressable style={styles.emptyButton} onPress={openNoMoreTasks}>
              <Text style={styles.emptyButtonText}>לרשימת המשימות</Text>
            </Pressable>
          </View>
        )}
        {candidates?.map((candidate) => (
          <Pressable key={candidate.entry.task.id} style={styles.entryCard} onPress={() => openTask(candidate.entry.task.id)}>
            <View style={styles.entryHeaderRow}>
              <Text style={styles.entryTitle}>{candidate.entry.task.title}</Text>
              {candidate.isOverdue && <Text style={styles.badgeOverdue}>באיחור</Text>}
            </View>
            {candidate.entry.effectiveStartTime && <Text style={styles.entryMeta}>{candidate.entry.effectiveStartTime}</Text>}
            {candidate.remainingMinutes !== null && <Text style={styles.entryMeta}>{candidate.remainingMinutes} דק&apos; נותרו</Text>}
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 20, gap: 10 },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right" },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  emptyState: { alignItems: "flex-end", gap: 10, marginTop: 10 },
  emptyButton: { backgroundColor: "#0a7ea4", borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  emptyButtonText: { color: "#fff", fontWeight: "600" },
  entryCard: { backgroundColor: "#F5FAFD", borderRadius: 10, padding: 12 },
  entryHeaderRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  entryTitle: { fontSize: 16, fontWeight: "600", textAlign: "right" },
  entryMeta: { fontSize: 13, color: "#555", textAlign: "right" },
  badgeOverdue: { fontSize: 11, color: "#fff", backgroundColor: "#b00020", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
});
