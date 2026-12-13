/**
 * live/components/FlexibleDayFloatingView.tsx
 *
 * Floating Overlay Restructure task, Stage 3: the compact "היום הגמיש"
 * view meant to be mounted inside the floating overlay's own embedded
 * React Native surface (Stage 4 wires that native hosting; this stage
 * only builds the RN component itself, renderable standalone for
 * testing). Mounts `live/components/useFlexibleDayController.ts` for
 * TODAY only -- the same hook, same data source, same mutation
 * functions build/FlexibleDailyScreen.tsx itself uses -- so there is
 * exactly one "Flexible Day" implementation, never a second one built
 * against the same data.
 *
 * Scope is deliberately "pure day management" only, matching the plan's
 * design decision #2: reorder, resize, reschedule-into-a-gap, start/
 * pause/resume/complete/postpone, and a minimal quick-add-into-a-free-
 * window control all happen IN-PLACE here. Anything that belongs to the
 * full app (the full task editor, starting an ARC exercise) is handed
 * off via `onRequestAppScreen` instead of navigated to directly -- this
 * component has NO dependency on expo-router's navigation hooks, so it
 * can be hosted either as a normal screen (this stage's own tests) or
 * later inside Stage 4's native-embedded surface, which has no
 * expo-router navigator of its own.
 */

import { useEffect, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { useFlexibleDayController } from "./useFlexibleDayController.ts";
import { emitFlexibleDayChanged } from "./flexibleDayChangeEmitter.ts";
import type { WovenDayItem } from "../../arc/todoList.ts";
import { resolveFreeTimeWindows } from "../../arc/freeTimeWindow.ts";
import type { FreeTimeWindow } from "../../arc/freeTimeWindow.ts";
import { resolveCurrentTaskState } from "../../arc/dailyPlan.ts";
import type { ScheduledPlanEntry } from "../../arc/dailyPlan.ts";
import { completeTask, createEmptyTask, generateTaskId, pauseTask, postponeTask, startTask } from "../../arc/tasks.ts";
import type { Task } from "../../arc/tasks.ts";
import { upsertTask } from "../../data/storage.ts";
import { recomputeFreeTimeWindowNotification } from "../../data/freeTimeWindowNotification.ts";
import { todayLocalDateString } from "../../program/dateUtils.ts";
import { formatMinutesToClockTime } from "../../arc/dailyRoutine.ts";

type RenderRow = { kind: "item"; item: WovenDayItem } | { kind: "free"; window: FreeTimeWindow };

/** Woven items are already in the correct display order; a free window is inserted right where its own identity (precedingTaskId) says it belongs -- never re-derived from clock-time sorting, which would misplace a pinned To-Do entry that isn't anchored to a clock time at all. */
function buildRenderRows(wovenDaySections: WovenDayItem[], freeWindows: FreeTimeWindow[]): RenderRow[] {
  const rows: RenderRow[] = [];
  const leading = freeWindows.find((window) => window.precedingTaskId === null);
  if (leading) rows.push({ kind: "free", window: leading });
  for (const item of wovenDaySections) {
    rows.push({ kind: "item", item });
    if (item.kind === "scheduled") {
      const following = freeWindows.find((window) => window.precedingTaskId === item.entry.task.id);
      if (following) rows.push({ kind: "free", window: following });
    }
  }
  return rows;
}

export interface FlexibleDayFloatingViewProps {
  /** Collapses the floating surface back to the pill -- a no-op placeholder until Stage 4 gives it a real native caller. */
  onCollapse?: () => void;
  /** Anything out of this view's own scope (the full task editor, starting an ARC exercise) hands off here instead of navigating directly -- see this file's own module doc. */
  onRequestAppScreen?: (path: string, params?: Record<string, string>) => void;
}

export default function FlexibleDayFloatingView({ onCollapse = () => {}, onRequestAppScreen = () => {} }: FlexibleDayFloatingViewProps) {
  const dateLocal = todayLocalDateString();
  const controller = useFlexibleDayController(dateLocal);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ scheduledTime: string; durationMinutes: string }>({ scheduledTime: "", durationMinutes: "" });
  const [editError, setEditError] = useState<string | null>(null);
  const [addingAfterWindowKey, setAddingAfterWindowKey] = useState<string | null>(null);
  const [quickAddTitle, setQuickAddTitle] = useState("");
  const [quickAddDuration, setQuickAddDuration] = useState("");

  useEffect(() => {
    void controller.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; `controller.reload` is itself stable per dateLocal.
  }, []);

  if (controller.scheduled === null) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>טוען את היום הגמיש…</Text>
      </View>
    );
  }

  const scheduled: ScheduledPlanEntry[] = controller.scheduled;
  const freeWindows = resolveFreeTimeWindows(scheduled, null);
  const { current, next } = resolveCurrentTaskState(scheduled, new Date());
  const rows = buildRenderRows(controller.wovenDaySections, freeWindows);

  /**
   * Floating Overlay Restructure task, Stage 6: the single place these
   * 4 direct-upsertTask actions below (never routed through the shared
   * controller's own plain mutation functions, which don't cover
   * start/pause/complete/postpone at all) sync everything else the
   * spec's own section 6 requires after "מצב המשימה הנוכחית... התחלה,
   * השהיה וסיום": reload this view's own state, notify any OTHER
   * mounted Flexible Day root (e.g. build/FlexibleDailyScreen.tsx, were
   * it open at the same time) via the Stage 3 emitter, and recompute
   * the free-time-window notification/alarm (idempotent, safe to call
   * liberally -- same convention useFlexibleDayController.ts's own
   * mutation functions now use).
   */
  async function syncAfterTaskAction() {
    await controller.reload();
    emitFlexibleDayChanged();
    void recomputeFreeTimeWindowNotification();
  }

  async function handleStart(task: Task) {
    await upsertTask(startTask(task, new Date().toISOString()));
    await syncAfterTaskAction();
  }

  async function handlePause(task: Task) {
    await upsertTask(pauseTask(task, new Date().toISOString()));
    await syncAfterTaskAction();
  }

  async function handleComplete(task: Task) {
    await upsertTask(completeTask(task, new Date().toISOString()));
    await syncAfterTaskAction();
  }

  async function handlePostpone(task: Task) {
    await upsertTask(postponeTask(task, null, null, new Date().toISOString()));
    await syncAfterTaskAction();
  }

  function beginEdit(entry: ScheduledPlanEntry) {
    setEditingTaskId(entry.task.id);
    setEditError(null);
    setEditDraft({ scheduledTime: entry.effectiveStartTime ?? "", durationMinutes: entry.expectedDurationMinutes != null ? String(entry.expectedDurationMinutes) : "" });
  }

  async function saveEdit(entry: ScheduledPlanEntry) {
    const result = await controller.retimeEntry(entry, editDraft);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    setEditingTaskId(null);
    setEditError(null);
  }

  async function submitQuickAdd(window: FreeTimeWindow, startImmediately: boolean) {
    const title = quickAddTitle.trim();
    if (!title) return;
    const durationMinutes = quickAddDuration.trim() ? Number(quickAddDuration.trim()) : null;
    const now = new Date().toISOString();
    let task = createEmptyTask(generateTaskId(), title, title, now);
    task = {
      ...task,
      scheduledDate: dateLocal,
      scheduledTime: formatMinutesToClockTime(window.startMinutes),
      expectedDurationMinutes: durationMinutes !== null && Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : null,
    };
    if (startImmediately) task = startTask(task, now);
    await upsertTask(task);
    setAddingAfterWindowKey(null);
    setQuickAddTitle("");
    setQuickAddDuration("");
    await syncAfterTaskAction();
  }

  function renderScheduledRow(entry: ScheduledPlanEntry) {
    const isCurrent = current?.task.id === entry.task.id;
    const isNext = next?.task.id === entry.task.id;
    const isEditing = editingTaskId === entry.task.id;
    return (
      <View key={entry.task.id} style={[styles.row, isCurrent && styles.currentRow]}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowTitle}>{entry.task.title}</Text>
          {isCurrent ? <Text style={styles.badge}>נוכחי</Text> : null}
          {isNext ? <Text style={styles.badgeMuted}>הבא</Text> : null}
        </View>
        <Text style={styles.rowMeta}>{entry.effectiveStartTime ?? "—"}{entry.effectiveEndTime ? ` – ${entry.effectiveEndTime}` : ""}</Text>

        {isEditing ? (
          <View style={styles.editRow}>
            <TextInput
              style={styles.input}
              value={editDraft.scheduledTime}
              onChangeText={(value) => setEditDraft((draft) => ({ ...draft, scheduledTime: value }))}
              placeholder="HH:MM"
            />
            <TextInput
              style={styles.input}
              value={editDraft.durationMinutes}
              onChangeText={(value) => setEditDraft((draft) => ({ ...draft, durationMinutes: value }))}
              placeholder="דקות"
              keyboardType="number-pad"
            />
            <Pressable style={styles.smallButton} onPress={() => void saveEdit(entry)}>
              <Text style={styles.smallButtonText}>שמירה</Text>
            </Pressable>
            {editError ? <Text style={styles.errorText}>{editError}</Text> : null}
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          {entry.task.status === "active" ? (
            <Pressable style={styles.smallButton} onPress={() => void handlePause(entry.task)}>
              <Text style={styles.smallButtonText}>השהה</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.smallButton} onPress={() => void handleStart(entry.task)}>
              <Text style={styles.smallButtonText}>{entry.task.status === "paused" ? "המשך" : "התחל"}</Text>
            </Pressable>
          )}
          <Pressable style={styles.smallButton} onPress={() => void handleComplete(entry.task)}>
            <Text style={styles.smallButtonText}>סיום</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => void handlePostpone(entry.task)}>
            <Text style={styles.smallButtonText}>דחייה</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => (isEditing ? setEditingTaskId(null) : beginEdit(entry))}>
            <Text style={styles.smallButtonText}>✎</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => void controller.reorderEntry(entry.task.id, "up")}>
            <Text style={styles.smallButtonText}>▲</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => void controller.reorderEntry(entry.task.id, "down")}>
            <Text style={styles.smallButtonText}>▼</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  function renderTodoRow(entry: WovenDayItem & { kind: "todo" }) {
    const task = entry.entry.task;
    const isDragging = controller.draggingTodoId === task.id;
    const translateY = isDragging ? controller.dragTranslateYRef.current : new Animated.Value(0);
    return (
      <Animated.View
        key={task.id}
        style={[styles.row, styles.todoRow, isDragging && styles.draggingRow, { transform: [{ translateY }] }]}
        onLayout={(event) => {
          controller.rowLayoutsRef.current.set(task.id, { y: event.nativeEvent.layout.y, height: event.nativeEvent.layout.height });
        }}
        {...controller.createTodoDragResponder(task.id).panHandlers}
      >
        <Text style={styles.rowTitle}>☰ {task.title}</Text>
        <View style={styles.actionsRow}>
          <Pressable style={styles.smallButton} onPress={() => void handleStart(task)}>
            <Text style={styles.smallButtonText}>התחל</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={() => void handleComplete(task)}>
            <Text style={styles.smallButtonText}>סיום</Text>
          </Pressable>
        </View>
      </Animated.View>
    );
  }

  function renderFreeRow(window: FreeTimeWindow, index: number) {
    const key = `${window.precedingTaskId ?? "start"}-${window.followingTaskId ?? "end"}-${index}`;
    const isAdding = addingAfterWindowKey === key;
    return (
      <View key={key} style={styles.freeRow}>
        <Text style={styles.freeText}>{`זמן פנוי · ${window.durationMinutes !== null ? `${window.durationMinutes} דק'` : "ללא הגבלה"}`}</Text>
        {isAdding ? (
          <View style={styles.editRow}>
            <TextInput style={styles.input} value={quickAddTitle} onChangeText={setQuickAddTitle} placeholder="שם המשימה" />
            <TextInput style={styles.input} value={quickAddDuration} onChangeText={setQuickAddDuration} placeholder="דקות" keyboardType="number-pad" />
            <Pressable style={styles.smallButton} onPress={() => void submitQuickAdd(window, true)}>
              <Text style={styles.smallButtonText}>הוסף והתחל</Text>
            </Pressable>
            <Pressable style={styles.smallButton} onPress={() => void submitQuickAdd(window, false)}>
              <Text style={styles.smallButtonText}>הוסף</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={styles.smallButton} onPress={() => setAddingAfterWindowKey(key)}>
            <Text style={styles.smallButtonText}>+ משימה בזמן הזה</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>היום הגמיש</Text>
        <Pressable style={styles.collapseButton} onPress={onCollapse}>
          <Text style={styles.collapseButtonText}>כווץ</Text>
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {rows.map((row, index) =>
          row.kind === "free"
            ? renderFreeRow(row.window, index)
            : row.item.kind === "scheduled"
              ? renderScheduledRow(row.item.entry)
              : renderTodoRow(row.item)
        )}
        <Pressable style={styles.handoffButton} onPress={() => onRequestAppScreen("/tasks/[id]/edit", { id: "new" })}>
          <Text style={styles.handoffButtonText}>+ משימה מלאה (באפליקציה)</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: "#fff", borderRadius: 14, maxHeight: 520, overflow: "hidden" },
  loadingText: { padding: 16, textAlign: "center", color: "#666" },
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", padding: 12, borderBottomWidth: 1, borderBottomColor: "#eee" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#111" },
  collapseButton: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: "#f0f0f0" },
  collapseButtonText: { fontSize: 13, fontWeight: "600", color: "#333" },
  scroll: { flexGrow: 0 },
  scrollContent: { padding: 10, gap: 8 },
  row: { backgroundColor: "#f7f7f7", borderRadius: 12, padding: 10, gap: 6 },
  currentRow: { backgroundColor: "#E3F2FD" },
  todoRow: { backgroundColor: "#FFF8E1" },
  draggingRow: { opacity: 0.8 },
  rowHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  rowTitle: { fontSize: 14, fontWeight: "700", color: "#111" },
  rowMeta: { fontSize: 12, color: "#666" },
  badge: { fontSize: 11, fontWeight: "700", color: "#fff", backgroundColor: "#1565C0", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  badgeMuted: { fontSize: 11, fontWeight: "700", color: "#555", backgroundColor: "#e0e0e0", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  actionsRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 },
  smallButton: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: "#00B0FF" },
  smallButtonText: { fontSize: 12, fontWeight: "700", color: "#fff" },
  editRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6, alignItems: "center" },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, fontSize: 13, minWidth: 70, color: "#111" },
  errorText: { fontSize: 11, color: "#C62828", width: "100%" },
  freeRow: { borderRadius: 12, borderWidth: 1, borderColor: "#ddd", borderStyle: "dashed", padding: 10, gap: 6 },
  freeText: { fontSize: 12, color: "#777" },
  handoffButton: { padding: 10, borderRadius: 10, backgroundColor: "#eee", alignItems: "center" },
  handoffButtonText: { fontSize: 13, fontWeight: "600", color: "#444" },
});
