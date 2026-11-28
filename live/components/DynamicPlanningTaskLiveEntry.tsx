/**
 * live/components/DynamicPlanningTaskLiveEntry.tsx
 *
 * ARCHI -- Rolling Dynamic Planning task, spec section 2: "at the start
 * of the fixed task, if not yet confirmed via the notification, an edit
 * panel appears." This is that entry point inside Task LIVE
 * (live/ActiveTaskScreen.tsx) -- a small, non-blocking row/panel, same
 * precedent as ArcAddictionTaskLiveEntry.tsx right above it: it never
 * pauses, stops, or resets the active task's own timer.
 *
 * Re-resolves arc/dynamicPlanning.ts's own resolveDynamicPlanningAction
 * completely fresh on every focus (never trusts anything computed
 * earlier) against THIS task's own id as the preceding fixed entry --
 * only ever rendered for a genuinely fixed (non-To-Do) task, since a
 * To-Do item has no "gap after it" of its own until it is itself
 * confirmed into one (see live/ActiveTaskScreen.tsx's own
 * effectiveIsTodoItem gate). Renders nothing at all once the gap has
 * already been planned/confirmed or no real gap exists
 * (arc/dynamicPlanning.ts's own "none" action) -- "never show a useless
 * planning panel" applies here exactly as it does to the notification.
 * Because this re-resolves fresh on every focus with no stored "already
 * shown" flag of its own, it can never render twice for the same
 * already-confirmed gap.
 *
 * Weekly-Template To-Do Tasks / Rolling Dynamic Planning upgrade: the
 * single woven candidate can now be confirmed INLINE, right here --
 * start time + duration TextInputs and Confirm/Skip buttons, the exact
 * same validation and writes live/DynamicPlanningConfirmScreen.tsx's
 * own handleConfirm/handleSkip use (data/dynamicPlanningConversion.ts's
 * shared confirmDynamicPlanningCandidate, so the two entry points can
 * never diverge). The full-screen link stays available for every case
 * (reordering a multi-item queue, moving a different To-Do into the
 * gap, or starting from scratch when nothing has been woven yet) -- it
 * is never removed, only no longer the ONLY way to confirm the common
 * single-candidate case.
 */

import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import type { DynamicPlanningDecision } from "../../arc/dynamicPlanning.ts";
import { resolveDynamicPlanningAction } from "../../arc/dynamicPlanning.ts";
import { formatMinutesToClockTime } from "../../arc/dailyRoutine.ts";
import { recordFreeTimeWindowDismissal } from "../../arc/freeTimeWindowDismissal.ts";
import { resolveTodoList } from "../../arc/todoList.ts";
import { TIME_PLANNING_DEFAULT_DURATION_MINUTES } from "../../arc/tasks.ts";
import { resolveTodaysScheduledPlan } from "../../data/dailyPlan.ts";
import { confirmDynamicPlanningCandidate } from "../../data/dynamicPlanningConversion.ts";
import { recomputeAllScheduleDependentNotifications } from "../../data/scheduleDependentNotifications.ts";
import { loadFreeTimeWindowDismissals, loadTaskOccurrenceOverrides, loadTasks, saveFreeTimeWindowDismissals } from "../../data/storage.ts";
import { todayLocalDateString } from "../../program/dateUtils.ts";

const SCHEDULED_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export default function DynamicPlanningTaskLiveEntry({ taskId }: { taskId: string }) {
  const [decision, setDecision] = useState<DynamicPlanningDecision | null>(null);
  const [startTimeDraft, setStartTimeDraft] = useState("");
  const [durationDraft, setDurationDraft] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [applying, setApplying] = useState(false);

  const reload = useCallback(() => {
    const now = new Date();
    Promise.all([resolveTodaysScheduledPlan(now), loadTasks(), loadTaskOccurrenceOverrides()]).then(([scheduled, tasks, overrides]) => {
      const preceding = scheduled.find((entry) => entry.task.id === taskId) ?? null;
      if (!preceding) {
        setDecision(null);
        return;
      }
      const dateLocal = todayLocalDateString(now);
      const todoEntries = resolveTodoList(tasks, overrides, dateLocal, now);
      const next = resolveDynamicPlanningAction(scheduled, todoEntries, preceding, null);
      setDecision(next);
      if (next.action === "confirm_next_todo" && next.candidate && next.window) {
        setStartTimeDraft(formatMinutesToClockTime(next.window.startMinutes));
        const suggested = next.candidate.remainingMinutes ?? Math.min(next.window.durationMinutes ?? TIME_PLANNING_DEFAULT_DURATION_MINUTES, TIME_PLANNING_DEFAULT_DURATION_MINUTES);
        setDurationDraft(String(suggested));
      }
      setErrors([]);
    });
  }, [taskId]);

  useFocusEffect(reload);

  async function handleConfirm() {
    if (!decision || decision.action !== "confirm_next_todo" || !decision.candidate || applying) return;
    const time = startTimeDraft.trim();
    const duration = Number(durationDraft.trim());
    const validationErrors: string[] = [];
    if (!SCHEDULED_TIME_PATTERN.test(time)) validationErrors.push("יש להזין שעת התחלה בפורמט HH:MM");
    if (!Number.isFinite(duration) || duration <= 0) validationErrors.push("יש להזין משך חיובי בדקות");
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;

    setApplying(true);
    const now = new Date();
    await confirmDynamicPlanningCandidate(decision.candidate.task, decision.candidate.occurrenceDateLocal, time, duration, now);
    await recomputeAllScheduleDependentNotifications(now);
    setApplying(false);
    reload();
  }

  async function handleSkip() {
    if (!decision || !decision.window || applying) return;
    setApplying(true);
    const now = new Date();
    const dateLocal = todayLocalDateString(now);
    const dismissals = await loadFreeTimeWindowDismissals();
    const updated = recordFreeTimeWindowDismissal(
      dismissals,
      dateLocal,
      { precedingTaskId: decision.precedingEntry.task.id, followingTaskId: decision.window.followingTaskId },
      now.toISOString()
    );
    await saveFreeTimeWindowDismissals(updated);
    await recomputeAllScheduleDependentNotifications(now);
    setApplying(false);
    reload();
  }

  if (!decision || decision.action === "none") return null;

  if (decision.action !== "confirm_next_todo" || !decision.candidate) {
    return (
      <Pressable accessibilityRole="button" style={styles.row} onPress={() => router.push({ pathname: "/tasks/[id]/plan-next", params: { id: taskId } })}>
        <Text style={styles.text}>📋 תכנון הזמן הבא</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>המשימה הבאה: {decision.candidate.task.title}</Text>
      <TextInput style={styles.input} value={startTimeDraft} onChangeText={setStartTimeDraft} placeholder="HH:MM" />
      <TextInput style={styles.input} value={durationDraft} onChangeText={setDurationDraft} keyboardType="number-pad" placeholder="משך בדקות" />
      {errors.map((error) => (
        <Text key={error} style={styles.error}>
          {error}
        </Text>
      ))}
      <View style={styles.buttonsRow}>
        <Pressable accessibilityRole="button" style={styles.confirmButton} onPress={handleConfirm} disabled={applying}>
          <Text style={styles.confirmButtonText}>אשר</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.secondaryButton}
          onPress={() => router.push({ pathname: "/tasks/[id]/plan-next", params: { id: taskId } })}
          disabled={applying}
        >
          <Text style={styles.secondaryButtonText}>מסך תכנון מלא</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={handleSkip} disabled={applying}>
          <Text style={styles.secondaryButtonText}>דלג</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: 1, borderColor: "#1565C0", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginTop: 10, alignItems: "center" },
  text: { color: "#1565C0", fontSize: 15, fontWeight: "600" },
  panel: { borderWidth: 1, borderColor: "#1565C0", borderRadius: 10, padding: 12, marginTop: 10, gap: 8 },
  panelTitle: { color: "#1565C0", fontSize: 14, fontWeight: "700", textAlign: "right" },
  input: { backgroundColor: "#1e293b11", borderWidth: 1, borderColor: "#1565C0", borderRadius: 8, padding: 8, textAlign: "right" },
  error: { color: "#f87171", fontSize: 12, textAlign: "right" },
  buttonsRow: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  confirmButton: { backgroundColor: "#1565C0", borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  confirmButtonText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  secondaryButton: { borderWidth: 1, borderColor: "#1565C0", borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  secondaryButtonText: { color: "#1565C0", fontSize: 13, fontWeight: "600" },
});
