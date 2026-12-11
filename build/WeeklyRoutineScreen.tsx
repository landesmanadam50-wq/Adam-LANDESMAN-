import { useCallback, useRef, useState } from "react";
import { Alert, Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { TODO_PIN_START_OF_DAY } from "../arc/todoList.ts";
import type { ArcStrategy, ArcStrategyStage } from "../arc/arcStrategy.ts";
import { resolveArcStrategyTodosForDateRange, type ArcStrategyTodoItem } from "../arc/arcStrategyTodo.ts";
import {
  listWeekOneTimeEvents,
  reorderWeeklyTask,
  resetWeekCompletions,
  resetWeekOccurrenceOverrides,
  resolveWeekDates,
  resolveWeekStartLocalDate,
  resolveWeeklyRoutineByDay,
  resolveWeeklyRoutineWovenByDay,
  WEEKDAY_LABELS_HE,
} from "../arc/weeklyRoutine.ts";
import {
  isCurrentWeek,
  resetWeekScheduleModeOverrides,
  resolveEffectiveScheduleMode,
  setWeekdayScheduleMode,
  shiftWeek,
  WEEKLY_SPACED_GAP_PRESETS,
} from "../arc/weeklyScheduleMode.ts";
import type { WeeklyScheduleMode } from "../arc/weeklyScheduleMode.ts";
import {
  deleteTask,
  loadArcStrategies,
  loadArcStrategyStages,
  loadArcStrategyTodoItems,
  loadTaskArcBehaviourSettings,
  loadDailyScheduleModeOverrides,
  loadTaskOccurrenceCompletions,
  loadTaskOccurrenceOverrides,
  loadTasks,
  loadWeeklyScheduleModeSettings,
  saveDailyScheduleModeOverrides,
  saveTaskOccurrenceCompletions,
  saveTaskOccurrenceOverrides,
  saveWeeklyScheduleModeSettings,
  upsertTask,
} from "../data/storage.ts";
import { resolveTaskMomentumButtonLabel, resolveTaskMomentumLevel } from "../arc/taskMomentum.ts";
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import { reconcileTaskAlarms } from "../data/taskAlarm.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";
import PersistentTaskControls from "../live/PersistentTaskControls.tsx";

/**
 * build/WeeklyRoutineScreen.tsx (route "/" -- ARCHI's own Home, and
 * also directly reachable at /routine-week)
 *
 * Weekly & Daily Routine Redesign task, section 2: the permanent
 * Fixed Weekly Routine (every recurring Task, grouped by
 * arc/weeklyRoutine.ts's own resolveWeeklyRoutineByDay -- a
 * vertically-stacked day-by-day list, never 7 literal side-by-side
 * columns, which would be unreadable on a phone) PLUS, for the
 * currently-VIEWED calendar week specifically: real calendar dates per
 * weekday, prev/current/next week navigation, each weekday's own
 * continuous/spaced setting, that week's own one-time events, and a
 * synchronized reset. Tapping a weekday's own date opens the Flexible
 * Daily Routine (build/FlexibleDailyScreen.tsx) for that EXACT date --
 * never a generic weekday template. Create/edit of a permanent
 * recurring task still goes through the exact same
 * build/TaskEditorScreen.tsx every other task already uses -- "one
 * unified task editor," never a competing recurring-task form.
 */
export default function WeeklyRoutineScreen() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [weekdaySettings, setWeekdaySettings] = useState<Record<number, WeeklyScheduleMode>>({});
  const [weekStartLocal, setWeekStartLocal] = useState(() => resolveWeekStartLocalDate(todayLocalDateString(new Date())));
  const [customGapDraftByWeekday, setCustomGapDraftByWeekday] = useState<Record<number, string>>({});
  // ARCHI -- Weekly-Template To-Do Tasks task: a To-Do row's own manual
  // drag-reorder, scoped per weekday-column -- copied verbatim from
  // build/FlexibleDailyScreen.tsx's own rowLayoutsRef/dragTranslateY/
  // createTodoDragResponder/handleTodoDragEnd four-piece PanResponder
  // pattern, never reinvented. Keyed by `${weekday}:${taskId}` (not
  // just taskId) since the SAME recurring task can appear in more than
  // one weekday's own woven list -- each weekday's own row needs its
  // own independently-measured layout, and a drop target is only ever
  // resolved against that SAME weekday's own rows.
  const rowLayoutsRef = useRef<Map<string, { y: number; height: number }>>(new Map());
  const [draggingTodoKey, setDraggingTodoKey] = useState<string | null>(null);
  const dragTranslateY = useRef(new Animated.Value(0)).current;

  // ARC Strategy task, Stage 10: the lightweight "what would help"
  // candidates for the currently-VIEWED week, resolved purely by
  // reading already-persisted ArcStrategy/ArcStrategyStage/
  // ArcStrategyTodoItem collections -- never a second, independently-
  // fetched/cached list, and never auto-added to this week without an
  // explicit "שיבוץ" tap below.
  const [arcStrategies, setArcStrategies] = useState<ArcStrategy[]>([]);
  const [arcStrategyStages, setArcStrategyStages] = useState<ArcStrategyStage[]>([]);
  const [arcStrategyTodoItems, setArcStrategyTodoItems] = useState<ArcStrategyTodoItem[]>([]);
  const [taskArcBehaviourSettings, setTaskArcBehaviourSettings] = useState<TaskArcBehaviourSettings[]>([]);

  const reload = useCallback(() => {
    Promise.all([
      loadTasks(),
      loadWeeklyScheduleModeSettings(),
      loadArcStrategies(),
      loadArcStrategyStages(),
      loadArcStrategyTodoItems(),
      loadTaskArcBehaviourSettings(),
    ]).then(
      ([loaded, settings, strategies, stages, todoItems, behaviourSettings]) => {
        setTaskArcBehaviourSettings(behaviourSettings);
        setTasks(loaded.filter((task) => task.status !== "archived"));
        setWeekdaySettings(settings);
        setArcStrategies(strategies);
        setArcStrategyStages(stages);
        setArcStrategyTodoItems(todoItems);
      },
    );
  }, []);

  useFocusEffect(reload);

  if (tasks === null) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const byDay = resolveWeeklyRoutineByDay(tasks);
  const wovenByDay = resolveWeeklyRoutineWovenByDay(tasks);
  const weekDates = resolveWeekDates(weekStartLocal);
  const weekOneTimeEvents = listWeekOneTimeEvents(tasks, weekStartLocal);
  // ARC Strategy task, Stage 10: relevant = any not-yet-completed todo
  // item whose own stage overlaps THIS displayed week at all -- a
  // stage spanning multiple weeks keeps surfacing its own todos for
  // every week it touches, never just the one it started in.
  const weeklyArcStrategyTodos = resolveArcStrategyTodosForDateRange(arcStrategyTodoItems, arcStrategyStages, weekDates[0], weekDates[6]);

  function handleScheduleArcStrategyTodo(item: ArcStrategyTodoItem) {
    router.push({
      pathname: "/tasks/new/edit",
      params: {
        title: item.name,
        ...(item.description ? { description: item.description } : {}),
        ...(item.estimatedDurationMinutes !== null ? { expectedDurationMinutes: String(item.estimatedDurationMinutes) } : {}),
        todoUrgency: String(item.urgency),
        todoImportance: String(item.importance),
        arcStrategyTodoItemId: item.id,
        ...(item.linkedTaskIdentityId ? { forcedTaskIdentityId: item.linkedTaskIdentityId } : {}),
        ...(item.kind === "one_time" ? { lockRecurrenceToOnce: "1" } : {}),
      },
    });
  }

  async function handleReorder(dayTasks: Task[], taskId: string, direction: "up" | "down") {
    const updated = reorderWeeklyTask(dayTasks, taskId, direction);
    if (!updated) return;
    for (const task of updated) await upsertTask(task);
    reload();
  }

  // ARCHI -- Weekly-Template To-Do Tasks task, spec sections 1-2: the
  // SAME drop-target computation build/FlexibleDailyScreen.tsx's own
  // handleTodoDragEnd uses, scoped to THIS weekday's own woven list --
  // only a To-Do row is ever draggable (a fixed row keeps its own ▲/▼
  // reorder above, unchanged), and the write is the TEMPLATE-level pin
  // (Task.weeklyTodoPinnedAfterTaskIdByDay[weekday]), never a per-date
  // override -- a weekly-screen drag is a permanent template change,
  // auto-restoring every week for exactly that reason.
  async function handleWeeklyTodoDragEnd(weekday: number, taskId: string, dy: number) {
    setDraggingTodoKey(null);
    dragTranslateY.setValue(0);
    const baseLayout = rowLayoutsRef.current.get(`${weekday}:${taskId}`);
    const woven = wovenByDay[weekday];
    const todoTask = woven.find((item) => item.kind === "todo" && item.task.id === taskId)?.task;
    if (!baseLayout || !todoTask) return;
    const droppedMidY = baseLayout.y + baseLayout.height / 2 + dy;
    let targetId: string | null = null;
    for (const item of woven) {
      if (item.task.id === taskId) continue;
      const layout = rowLayoutsRef.current.get(`${weekday}:${item.task.id}`);
      if (!layout) continue;
      if (layout.y + layout.height / 2 < droppedMidY) targetId = item.task.id;
    }
    const newPin = targetId ?? TODO_PIN_START_OF_DAY;
    if ((todoTask.weeklyTodoPinnedAfterTaskIdByDay?.[weekday] ?? null) === newPin) return;
    await upsertTask({
      ...todoTask,
      weeklyTodoPinnedAfterTaskIdByDay: { ...(todoTask.weeklyTodoPinnedAfterTaskIdByDay ?? {}), [weekday]: newPin },
      updatedAt: new Date().toISOString(),
    });
    reload();
  }

  function createWeeklyTodoDragResponder(weekday: number, taskId: string) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        setDraggingTodoKey(`${weekday}:${taskId}`);
        dragTranslateY.setValue(0);
      },
      onPanResponderMove: Animated.event([null, { dy: dragTranslateY }], { useNativeDriver: false }),
      onPanResponderRelease: (_event, gestureState) => handleWeeklyTodoDragEnd(weekday, taskId, gestureState.dy),
      onPanResponderTerminate: () => {
        setDraggingTodoKey(null);
        dragTranslateY.setValue(0);
      },
    });
  }

  async function handleSetWeekdayMode(weekday: number, mode: WeeklyScheduleMode) {
    const settings = await loadWeeklyScheduleModeSettings();
    await saveWeeklyScheduleModeSettings(setWeekdayScheduleMode(settings, weekday, mode));
    await reconcileTaskAlarms();
    reload();
  }

  function handleOpenDay(dateLocal: string) {
    router.push({ pathname: "/routine-day", params: { date: dateLocal } });
  }

  function handleRemoveOneTimeEvent(task: Task) {
    Alert.alert("הסרת אירוע", `האירוע "${task.title}" יימחק.`, [
      { text: "ביטול", style: "cancel" },
      {
        text: "הסר",
        style: "destructive",
        onPress: async () => {
          await deleteTask(task.id);
          await reconcileTaskAlarms();
          reload();
        },
      },
    ]);
  }

  // Weekly & Daily Routine Redesign task, section 6: the MAIN, always-safe
  // reset -- restores the viewed week back to the permanent template
  // (clears completions, time/duration/order overrides, and mode
  // overrides for these 7 dates only). Never touches the Task records
  // themselves (the template) and never touches a one-time event --
  // those have their own, SEPARATE, explicitly-confirmed clear action
  // below, per section 6's own "one-time events must not be silently
  // deleted" data-safety rule.
  function handleResetWeek() {
    Alert.alert(
      "איפוס השבוע",
      "השבוע הנבחר יחזור לשגרה הקבועה: סימוני ההשלמה, שינויי הזמן/משך/סדר לתאריכים האלה, וההגדרות המיוחדות לרצף/מרווח יימחקו. השגרה הקבועה עצמה והאירועים החד-פעמיים לא יישתנו.",
      [
        { text: "ביטול", style: "cancel" },
        {
          text: "איפוס",
          style: "destructive",
          onPress: async () => {
            const [completions, overrides, modeOverrides] = await Promise.all([
              loadTaskOccurrenceCompletions(),
              loadTaskOccurrenceOverrides(),
              loadDailyScheduleModeOverrides(),
            ]);
            await Promise.all([
              saveTaskOccurrenceCompletions(resetWeekCompletions(completions, weekStartLocal)),
              saveTaskOccurrenceOverrides(resetWeekOccurrenceOverrides(overrides, weekStartLocal)),
              saveDailyScheduleModeOverrides(resetWeekScheduleModeOverrides(modeOverrides, weekStartLocal)),
            ]);
            await reconcileTaskAlarms();
            reload();
          },
        },
      ]
    );
  }

  // Section 6's own SEPARATE, explicitly-confirmed action: "clearing
  // week-specific planning additions" (one-time events) -- lists every
  // affected event by name before deleting any of them, never bundled
  // into the always-safe reset above.
  function handleClearWeekOneTimeEvents() {
    if (weekOneTimeEvents.length === 0) {
      Alert.alert("אין אירועים חד-פעמיים", "לא נמצאו אירועים חד-פעמיים בשבוע זה.");
      return;
    }
    const list = weekOneTimeEvents.map((task) => `• ${task.title} (${task.scheduledDate})`).join("\n");
    Alert.alert("מחיקת אירועים חד-פעמיים לשבוע זה", `האירועים הבאים יימחקו:\n${list}`, [
      { text: "ביטול", style: "cancel" },
      {
        text: "מחק הכל",
        style: "destructive",
        onPress: async () => {
          for (const task of weekOneTimeEvents) await deleteTask(task.id);
          await reconcileTaskAlarms();
          reload();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>שבוע קבוע</Text>
        <PersistentTaskControls />

        <Pressable style={styles.secondaryButton} onPress={() => router.push("/todo-bank")}>
          <Text style={styles.secondaryButtonText}>🗂️ מאגר To-Do</Text>
        </Pressable>

        <View style={styles.weekNavRow}>
          <Pressable style={styles.weekNavButton} onPress={() => setWeekStartLocal(shiftWeek(weekStartLocal, "prev"))}>
            <Text style={styles.weekNavButtonText}>‹ שבוע קודם</Text>
          </Pressable>
          <Text style={styles.weekRangeText}>
            {weekDates[0]} - {weekDates[6]}
            {isCurrentWeek(weekStartLocal) ? " (השבוע)" : ""}
          </Text>
          <Pressable style={styles.weekNavButton} onPress={() => setWeekStartLocal(shiftWeek(weekStartLocal, "next"))}>
            <Text style={styles.weekNavButtonText}>שבוע הבא ›</Text>
          </Pressable>
        </View>
        {!isCurrentWeek(weekStartLocal) && (
          <Pressable onPress={() => setWeekStartLocal(resolveWeekStartLocalDate(todayLocalDateString(new Date())))}>
            <Text style={styles.linkText}>חזרה לשבוע הנוכחי</Text>
          </Pressable>
        )}

        <View style={styles.resetRow}>
          <Pressable style={styles.secondaryButton} onPress={handleResetWeek}>
            <Text style={styles.secondaryButtonText}>איפוס השבוע</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={handleClearWeekOneTimeEvents}>
            <Text style={styles.secondaryButtonText}>מחיקת אירועים חד-פעמיים</Text>
          </Pressable>
        </View>

        {/* ARC Strategy task, Stage 10: renders NOTHING at all (no
            header, no empty-state card) when no stage overlaps this
            week -- a user with zero ARC Strategy data sees no visual
            change whatsoever. Linking to a strategy never auto-adds
            anything here; the trainee decides what to schedule and
            when via the explicit "שיבוץ" tap below. */}
        {weeklyArcStrategyTodos.length > 0 && (
          <View style={styles.arcStrategySection}>
            <Text style={styles.arcStrategySectionTitle}>משימות אסטרטגיות השבוע</Text>
            {weeklyArcStrategyTodos.map((item) => {
              const stage = arcStrategyStages.find((candidate) => candidate.id === item.stageId);
              const strategy = arcStrategies.find((candidate) => candidate.id === item.strategyId);
              return (
                <View key={item.id} style={styles.arcStrategyTodoRow}>
                  {!!stage && <View style={[styles.arcStrategyColorDot, { backgroundColor: stage.color }]} />}
                  <View style={styles.arcStrategyTodoInfo}>
                    <Text style={styles.arcStrategyTodoName}>{item.name}</Text>
                    <Text style={styles.arcStrategyTodoMeta}>
                      {strategy?.name ?? ""} {stage ? `· ${stage.name}` : ""} · {item.kind === "recurring" ? "קבועה" : "חד-פעמית"}
                      {item.estimatedDurationMinutes !== null ? ` · ${item.estimatedDurationMinutes} דק'` : ""} · דחיפות {item.urgency} · חשיבות {item.importance}
                    </Text>
                  </View>
                  <Pressable style={styles.arcStrategyScheduleButton} onPress={() => handleScheduleArcStrategyTodo(item)}>
                    <Text style={styles.arcStrategyScheduleButtonText}>שיבוץ</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {/* react-hooks/refs: rowLayoutsRef is only ever written inside each
            row's own onLayout callback below (never read/written
            synchronously during this render pass) -- a ref, not state, is
            deliberate here so a row's layout changing never triggers a
            re-render of this whole list. */}
        {/* eslint-disable-next-line react-hooks/refs */}
        {WEEKDAY_LABELS_HE.map((label, dayIndex) => {
          const dayTasks = byDay[dayIndex];
          const woven = wovenByDay[dayIndex];
          const dateLocal = weekDates[dayIndex];
          // This screen only ever shows/edits the PERMANENT per-weekday
          // setting (an empty date-overrides list) -- a date-specific
          // override belongs to one single date, so it is only ever set
          // from that date's own Flexible Daily screen, never from here.
          const mode = resolveEffectiveScheduleMode(dayIndex, dateLocal, weekdaySettings, []);
          const dayEvents = weekOneTimeEvents.filter((task) => task.scheduledDate === dateLocal);
          return (
            <View key={dayIndex} style={styles.daySection}>
              <View style={styles.dayHeaderRow}>
                <Pressable onPress={() => handleOpenDay(dateLocal)}>
                  <Text style={styles.dayHeader}>
                    {label} · {dateLocal}
                  </Text>
                </Pressable>
                <Pressable style={styles.addDayButton} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: "new" } })}>
                  <Text style={styles.addDayButtonText}>+ משימה קבועה</Text>
                </Pressable>
                <Pressable style={styles.addDayButton} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: "new", isTodoItem: "1" } })}>
                  <Text style={styles.addDayButtonText}>+ To-Do</Text>
                </Pressable>
              </View>

              <View style={styles.modeRow}>
                <Pressable style={[styles.modeChip, mode.mode === "continuous" && styles.modeChipSelected]} onPress={() => handleSetWeekdayMode(dayIndex, { mode: "continuous" })}>
                  <Text style={[styles.modeChipText, mode.mode === "continuous" && styles.modeChipTextSelected]}>רצוף</Text>
                </Pressable>
                {WEEKLY_SPACED_GAP_PRESETS.map((gapMinutes) => {
                  const selected = mode.mode === "spaced" && mode.gapMinutes === gapMinutes;
                  return (
                    <Pressable key={gapMinutes} style={[styles.modeChip, selected && styles.modeChipSelected]} onPress={() => handleSetWeekdayMode(dayIndex, { mode: "spaced", gapMinutes })}>
                      <Text style={[styles.modeChipText, selected && styles.modeChipTextSelected]}>{gapMinutes} דק&apos;</Text>
                    </Pressable>
                  );
                })}
                <TextInput
                  style={styles.customGapInput}
                  placeholder="מותאם"
                  keyboardType="number-pad"
                  value={customGapDraftByWeekday[dayIndex] ?? ""}
                  onChangeText={(text) => setCustomGapDraftByWeekday({ ...customGapDraftByWeekday, [dayIndex]: text })}
                  onBlur={() => {
                    const value = Number(customGapDraftByWeekday[dayIndex]);
                    if (Number.isFinite(value) && value > 0) handleSetWeekdayMode(dayIndex, { mode: "spaced", gapMinutes: value });
                  }}
                />
              </View>

              {woven.length === 0 && <Text style={styles.hint}>אין משימות קבועות או To-Do ליום זה.</Text>}
              {woven.map((item) => {
                const task = item.task;
                if (item.kind === "todo") {
                  const taskId = task.id;
                  const rowKey = `${dayIndex}:${taskId}`;
                  const isDragging = draggingTodoKey === rowKey;
                  const dragResponder = createWeeklyTodoDragResponder(dayIndex, taskId);
                  return (
                    <Animated.View
                      key={`todo-${taskId}`}
                      onLayout={(event) => rowLayoutsRef.current.set(rowKey, { y: event.nativeEvent.layout.y, height: event.nativeEvent.layout.height })}
                      style={[
                        styles.taskCard,
                        styles.todoCard,
                        isDragging && { transform: [{ translateY: dragTranslateY }], zIndex: 10, opacity: 0.9, elevation: 6 },
                      ]}
                    >
                      <View {...dragResponder.panHandlers} style={styles.dragHandle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Text style={styles.dragHandleIcon}>⠿</Text>
                      </View>
                      <Pressable style={styles.taskCardMain} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: taskId } })}>
                        <View style={styles.todoTitleRow}>
                          <Text style={styles.taskTitle}>{task.title}</Text>
                          <Text style={styles.badgeTodo}>To-Do</Text>
                        </View>
                        {task.expectedDurationMinutes !== null && <Text style={styles.taskMeta}>{task.expectedDurationMinutes} דק&apos;</Text>}
                      </Pressable>
                    </Animated.View>
                  );
                }
                const position = dayTasks.findIndex((candidate) => candidate.id === task.id);
                return (
                  <View key={task.id} style={styles.taskCard}>
                    <Pressable style={styles.taskCardMain} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: task.id } })}>
                      <Text style={styles.taskTitle}>{task.title}</Text>
                      {task.scheduledTime && <Text style={styles.taskMeta}>{task.scheduledTime}</Text>}
                      {task.expectedDurationMinutes !== null && <Text style={styles.taskMeta}>{task.expectedDurationMinutes} דק&apos;</Text>}
                    </Pressable>
                    <Pressable
                      style={styles.momentumButton}
                      accessibilityLabel={`דירוג מומנטום: ${task.title}`}
                      onPress={() => router.push({ pathname: "/tasks/[id]/momentum", params: { id: task.id } })}
                    >
                      <Text style={styles.momentumButtonText}>{resolveTaskMomentumButtonLabel(resolveTaskMomentumLevel(taskArcBehaviourSettings, task.taskIdentityId))}</Text>
                    </Pressable>
                    <View style={styles.reorderColumn}>
                      <Pressable disabled={position === 0} onPress={() => handleReorder(dayTasks, task.id, "up")}>
                        <Text style={[styles.reorderArrow, position === 0 && styles.reorderArrowDisabled]}>▲</Text>
                      </Pressable>
                      <Pressable disabled={position === dayTasks.length - 1} onPress={() => handleReorder(dayTasks, task.id, "down")}>
                        <Text style={[styles.reorderArrow, position === dayTasks.length - 1 && styles.reorderArrowDisabled]}>▼</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              {dayEvents.length > 0 && (
                <View style={styles.eventsSection}>
                  <Text style={styles.eventsSectionTitle}>אירועים חד-פעמיים</Text>
                  {dayEvents.map((task) => (
                    <View key={task.id} style={styles.eventCard}>
                      <Pressable style={styles.eventCardMain} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: task.id } })}>
                        <Text style={styles.eventTitle}>{task.title}</Text>
                        {task.scheduledTime && <Text style={styles.taskMeta}>{task.scheduledTime}</Text>}
                      </Pressable>
                      <Pressable onPress={() => handleRemoveOneTimeEvent(task)}>
                        <Text style={styles.removeEventText}>הסר</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  hint: { color: "#777", textAlign: "right", marginVertical: 4 },
  linkText: { color: "#666", fontSize: 13, textAlign: "right", marginTop: 4 },
  weekNavRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  weekNavButton: { paddingVertical: 6, paddingHorizontal: 8 },
  weekNavButtonText: { color: "#0a7ea4", fontSize: 14, fontWeight: "600" },
  weekRangeText: { fontSize: 14, color: "#333", fontWeight: "600" },
  resetRow: { flexDirection: "row-reverse", gap: 8, marginVertical: 8 },
  arcStrategySection: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginBottom: 12 },
  arcStrategySectionTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  arcStrategyTodoRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: "#f0f0f0", paddingVertical: 8 },
  arcStrategyColorDot: { width: 12, height: 12, borderRadius: 6 },
  arcStrategyTodoInfo: { flex: 1 },
  arcStrategyTodoName: { fontSize: 14, fontWeight: "600", textAlign: "right" },
  arcStrategyTodoMeta: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 2 },
  arcStrategyScheduleButton: { backgroundColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  arcStrategyScheduleButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  secondaryButton: { flex: 1, borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  secondaryButtonText: { color: "#0a7ea4", fontWeight: "600", fontSize: 13 },
  daySection: { marginTop: 16, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 12 },
  dayHeaderRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  dayHeader: { fontSize: 16, fontWeight: "700", textAlign: "right", color: "#0a7ea4" },
  addDayButton: { paddingVertical: 4, paddingHorizontal: 8 },
  addDayButtonText: { color: "#0a7ea4", fontSize: 13 },
  modeRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6, marginTop: 6 },
  modeChip: { backgroundColor: "#F0F0F0", borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8 },
  modeChipSelected: { backgroundColor: "#0a7ea4" },
  modeChipText: { fontSize: 12, color: "#444" },
  modeChipTextSelected: { color: "#fff" },
  customGapInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, fontSize: 12, width: 60, textAlign: "center" },
  taskCard: { flexDirection: "row-reverse", alignItems: "center", backgroundColor: "#F5FAFD", borderRadius: 10, padding: 10, marginTop: 8 },
  taskCardMain: { flex: 1 },
  momentumButton: { borderWidth: 1, borderColor: "#F9A825", backgroundColor: "#FFF8E1", borderRadius: 12, paddingVertical: 4, paddingHorizontal: 8, marginHorizontal: 6 },
  momentumButtonText: { color: "#8D6E00", fontSize: 12, fontWeight: "700" },
  taskTitle: { fontSize: 16, fontWeight: "600", textAlign: "right" },
  taskMeta: { fontSize: 13, color: "#555", textAlign: "right" },
  taskGoalBadge: { fontSize: 11, color: "#C2410C", textAlign: "right", marginTop: 2 },
  reorderColumn: { marginRight: 8, alignItems: "center" },
  reorderArrow: { fontSize: 16, color: "#0a7ea4", paddingVertical: 2 },
  reorderArrowDisabled: { color: "#ccc" },
  todoCard: { borderWidth: 1, borderColor: "#d8c7ea", backgroundColor: "#FAF7FD" },
  todoTitleRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  badgeTodo: { fontSize: 11, color: "#6b3fa0", borderWidth: 1, borderColor: "#6b3fa0", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  dragHandle: { paddingTop: 2, paddingHorizontal: 2 },
  dragHandleIcon: { fontSize: 18, color: "#9b7fb8" },
  eventsSection: { marginTop: 8 },
  eventsSectionTitle: { fontSize: 13, color: "#888", textAlign: "right" },
  eventCard: { flexDirection: "row-reverse", alignItems: "center", backgroundColor: "#FFF7E6", borderRadius: 10, padding: 10, marginTop: 6, justifyContent: "space-between" },
  eventCardMain: { flex: 1 },
  eventTitle: { fontSize: 15, fontWeight: "600", textAlign: "right" },
  removeEventText: { color: "#b00020", fontSize: 13, marginRight: 8 },
});
