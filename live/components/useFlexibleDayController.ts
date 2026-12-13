import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, PanResponder } from "react-native";

import { emitFlexibleDayChanged, subscribeFlexibleDayChanged } from "./flexibleDayChangeEmitter.ts";

import { archiveTask } from "../../arc/tasks.ts";
import type { Task } from "../../arc/tasks.ts";
import { applyScheduleMode, reorderDailyPlanEntry, resolveAutoScheduleWriteBacks, resolveDailyPlan } from "../../arc/dailyPlan.ts";
import type { ScheduledPlanEntry } from "../../arc/dailyPlan.ts";
import { resolveTodoList, resolveWovenDaySections, TODO_PIN_START_OF_DAY } from "../../arc/todoList.ts";
import type { TodoPlanEntry, WovenDayItem } from "../../arc/todoList.ts";
import { buildTaskOccurrenceOverride, findTaskOccurrenceOverride, markTaskOccurrenceRemoved } from "../../arc/taskOccurrenceOverride.ts";
import { resolveEffectiveScheduleMode } from "../../arc/weeklyScheduleMode.ts";
import type { WeeklyScheduleMode } from "../../arc/weeklyScheduleMode.ts";
import {
  getTask,
  loadDailyScheduleModeOverrides,
  loadTaskOccurrenceCompletions,
  loadTaskOccurrenceOverrides,
  loadTasks,
  loadWeeklyScheduleModeSettings,
  upsertDailyScheduleModeOverrideEntry,
  upsertTask,
  upsertTaskOccurrenceOverrideEntry,
} from "../../data/storage.ts";
import { reconcileTaskAlarms } from "../../data/taskAlarm.ts";
import { recomputeFreeTimeWindowNotification } from "../../data/freeTimeWindowNotification.ts";
import { parseCalendarDate } from "../../program/dateUtils.ts";

/**
 * live/components/useFlexibleDayController.ts
 *
 * Floating Overlay Restructure task, Stage 2: the shared "Flexible
 * Day" (היום הגמיש) data + mutation logic, extracted out of
 * build/FlexibleDailyScreen.tsx so that a later stage's floating-
 * overlay wrapper can mount the SAME logic (same data source --
 * arc/dailyPlan.ts/arc/todoList.ts/arc/taskOccurrenceOverride.ts --
 * same mutation code) instead of a second, parallel implementation.
 * Deliberately host-agnostic: parameterized by `dateLocal` (never
 * assumes "today"), owns no navigation/header/chrome state, and does
 * nothing a full-screen-only host would need (no AppState listener, no
 * useFocusEffect -- the host decides when to call `reload`).
 *
 * Scope is "pure day-management" only (resolving the woven day list,
 * starting/reordering/retiming/removing an entry, dragging a To-Do's
 * pin) -- NOT included here, and deliberately left to each host
 * screen: anything that only makes sense inside a full app screen
 * (opening the full task editor, the Time-Planning modal's deeper
 * settings, any other screen's own chrome-specific reload bundle like
 * resyncing the floating overlay or recomputing every schedule-
 * dependent notification). build/FlexibleDailyScreen.tsx's own
 * `reload()` still does all of that itself, on top of this hook's
 * `reload()` for the core data.
 *
 * Every mutation exported here (`reorderScheduledEntry`,
 * `removeScheduledEntryForToday`, `setDailyScheduleMode`,
 * `retimeScheduledEntry`, `pinTodoEntryAfter`) is a PLAIN async
 * function, not bound to this hook's own state -- build/TimePlanningModal.tsx
 * (a separate component, given `scheduled`/`todoEntries` as props
 * rather than owning its own controller instance) calls these same
 * functions directly for its own inline duration/time edit, so there
 * is exactly one implementation of each mutation, never two. The hook
 * below is a convenience wrapper around them for any host that wants
 * to own its own `scheduled`/`todoEntries`/`mode` state (today:
 * FlexibleDailyScreen; later: the floating wrapper).
 */

/** Mirrors the Flexible Daily Routine's own date-derived fields (weekday + a real Date), computed once per `dateLocal` rather than re-parsed at every call site. */
function resolveDateParts(dateLocal: string): { dateObj: Date; weekday: number } {
  const { year, month, day } = parseCalendarDate(dateLocal);
  const dateObj = new Date(year, month - 1, day);
  return { dateObj, weekday: dateObj.getDay() };
}

export interface FlexibleDayCore {
  scheduled: ScheduledPlanEntry[];
  todoEntries: TodoPlanEntry[];
  mode: WeeklyScheduleMode;
}

/**
 * The core data-loading half of build/FlexibleDailyScreen.tsx's own
 * `reload()` -- tasks/overrides/completions/weekday-mode settings,
 * resolveDailyPlan + applyScheduleMode + the auto-schedule write-backs
 * (persisted immediately, same as before: "the ONE place that makes
 * the auto-scheduler's own computed time alarm-visible"), plus
 * resolveTodoList for the same date. Never the Home-chrome-specific
 * loads (continuous groups, ARC Strategy todos, overlay preferences,
 * etc.) -- those stay host-specific.
 */
export async function loadFlexibleDayCore(dateLocal: string): Promise<FlexibleDayCore> {
  const { dateObj, weekday } = resolveDateParts(dateLocal);
  const [tasks, overrides, completions, weekdaySettings, dateModeOverrides] = await Promise.all([
    loadTasks(),
    loadTaskOccurrenceOverrides(),
    loadTaskOccurrenceCompletions(),
    loadWeeklyScheduleModeSettings(),
    loadDailyScheduleModeOverrides(),
  ]);

  const mode = resolveEffectiveScheduleMode(weekday, dateLocal, weekdaySettings, dateModeOverrides);
  const todoEntries = resolveTodoList(tasks, overrides, dateLocal, dateObj);

  const plan = resolveDailyPlan(tasks, overrides, completions, dateLocal, dateObj);
  const computed = applyScheduleMode(plan, mode);

  const writeBacks = resolveAutoScheduleWriteBacks(computed);
  if (writeBacks.length > 0) {
    const now = new Date().toISOString();
    for (const writeBack of writeBacks) {
      const task = tasks.find((candidate) => candidate.id === writeBack.taskId);
      if (!task) continue;
      const existingOverride = findTaskOccurrenceOverride(writeBack.taskId, writeBack.occurrenceDateLocal, overrides);
      await upsertTaskOccurrenceOverrideEntry(
        buildTaskOccurrenceOverride(task, writeBack.occurrenceDateLocal, existingOverride, { scheduledTime: writeBack.scheduledTime, timeIsManual: false }, now)
      );
    }
    await reconcileTaskAlarms();
  }

  return { scheduled: computed, todoEntries, mode };
}

// Floating Overlay Restructure task, Stage 6: every mutation below also
// recomputes the free-time-window notification/alarm (never just the
// emit above, which only keeps OTHER MOUNTED roots' own displayed state
// current -- recomputeFreeTimeWindowNotification is what keeps the
// separate, always-running OS notification/alarm system for free
// windows from acting on a now-stale schedule after a change made from
// EITHER host). build/FlexibleDailyScreen.tsx's own reload() already
// called this itself on every focus -- calling it here too is strictly
// additive (the function is idempotent, safe to call more than once in
// a row) and is what closes the gap for live/components/FlexibleDayFloatingView.tsx,
// which never went through that screen-level reload() at all.

/** Mirrors build/FlexibleDailyScreen.tsx's own former `handleReorder` body exactly -- a ▲▼ swap with an adjacent entry, persisted as a per-date override for a weekly-origin entry or a direct task edit for a oneoff one. */
export async function reorderScheduledEntry(scheduled: ScheduledPlanEntry[], taskId: string, direction: "up" | "down"): Promise<void> {
  const results = reorderDailyPlanEntry(scheduled, taskId, direction);
  if (!results) return;
  const now = new Date().toISOString();
  const overrides = await loadTaskOccurrenceOverrides();
  for (const result of results) {
    if (result.origin === "weekly") {
      const entry = scheduled.find((candidate) => candidate.task.id === result.taskId)!;
      const existingOverride = findTaskOccurrenceOverride(result.taskId, entry.occurrenceDateLocal, overrides);
      await upsertTaskOccurrenceOverrideEntry(buildTaskOccurrenceOverride(entry.task, entry.occurrenceDateLocal, existingOverride, { order: result.order }, now));
    } else {
      const task = await getTask(result.taskId);
      if (task) await upsertTask({ ...task, order: result.order });
    }
  }
  void recomputeFreeTimeWindowNotification();
  emitFlexibleDayChanged();
}

/** Mirrors build/FlexibleDailyScreen.tsx's own former `handleRemoveForToday` body exactly -- a weekly-origin entry is marked removed for this date only (never touching the Fixed Weekly Routine template); a oneoff entry is archived (never hard-deleted, so its whole learned history stays reachable from the task library). */
export async function removeScheduledEntryForToday(entry: ScheduledPlanEntry): Promise<void> {
  if (entry.origin === "weekly") {
    const overrides = await loadTaskOccurrenceOverrides();
    await upsertTaskOccurrenceOverrideEntry(markTaskOccurrenceRemoved(entry.task, entry.occurrenceDateLocal, overrides, new Date().toISOString()));
  } else {
    await upsertTask(archiveTask(entry.task, new Date().toISOString()));
  }
  await reconcileTaskAlarms();
  void recomputeFreeTimeWindowNotification();
  emitFlexibleDayChanged();
}

/** Mirrors build/FlexibleDailyScreen.tsx's own former `handleSetDateMode` body exactly -- a per-date continuous/spaced override, never the weekday's own permanent setting. */
export async function setDailyScheduleMode(dateLocal: string, nextMode: WeeklyScheduleMode): Promise<void> {
  await upsertDailyScheduleModeOverrideEntry({ occurrenceDateLocal: dateLocal, mode: nextMode, updatedAt: new Date().toISOString() });
  await reconcileTaskAlarms();
  void recomputeFreeTimeWindowNotification();
  emitFlexibleDayChanged();
}

const SCHEDULED_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type RetimeScheduledEntryResult = { ok: true } | { ok: false; error: string };

/**
 * Mirrors build/TimePlanningModal.tsx's own former `handleSaveScheduledRow`
 * body exactly (the ONLY existing place with inline start-time/duration
 * editing for a scheduled entry) -- a per-date override for a weekly-
 * origin entry, a direct task edit for a oneoff one. Returns a result
 * instead of calling Alert.alert itself, so each host decides how to
 * surface the one validation error (an invalid HH:MM string).
 */
export async function retimeScheduledEntry(
  entry: ScheduledPlanEntry,
  draft: { scheduledTime: string; durationMinutes: string }
): Promise<RetimeScheduledEntryResult> {
  const trimmedTime = draft.scheduledTime.trim();
  if (trimmedTime && !SCHEDULED_TIME_PATTERN.test(trimmedTime)) {
    return { ok: false, error: "יש להזין שעה בפורמט HH:MM, לדוגמה 09:30." };
  }
  const scheduledTime = trimmedTime || null;
  const parsedDuration = draft.durationMinutes.trim() ? Number(draft.durationMinutes.trim()) : null;
  const expectedDurationMinutes = parsedDuration !== null && Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : null;
  const now = new Date().toISOString();

  if (entry.origin === "weekly") {
    const overrides = await loadTaskOccurrenceOverrides();
    const existingOverride = findTaskOccurrenceOverride(entry.task.id, entry.occurrenceDateLocal, overrides);
    await upsertTaskOccurrenceOverrideEntry(
      buildTaskOccurrenceOverride(entry.task, entry.occurrenceDateLocal, existingOverride, { scheduledTime, expectedDurationMinutes, timeIsManual: true }, now)
    );
  } else {
    const task = await getTask(entry.task.id);
    if (task) await upsertTask({ ...task, scheduledTime, expectedDurationMinutes });
  }
  await reconcileTaskAlarms();
  void recomputeFreeTimeWindowNotification();
  emitFlexibleDayChanged();
  return { ok: true };
}

/** Mirrors build/FlexibleDailyScreen.tsx's own former `handleTodoDragEnd`'s persistence half (the drop-target resolution stays in the hook below, since it needs the live drag gesture's own layout measurements) -- a RECURRING To-Do's drag is a today-only override (never its own weeklyTodoPinnedAfterTaskIdByDay template field); a one-off To-Do keeps writing Task.todoPinnedAfterTaskId directly. */
export async function pinTodoEntryAfter(todoEntry: TodoPlanEntry, newPin: string): Promise<void> {
  const now = new Date().toISOString();
  if (todoEntry.task.recurrence.kind === "recurring") {
    const overrides = await loadTaskOccurrenceOverrides();
    const existingOverride = findTaskOccurrenceOverride(todoEntry.task.id, todoEntry.occurrenceDateLocal, overrides);
    if ((existingOverride?.todoPinnedAfterTaskId ?? null) === newPin) return;
    await upsertTaskOccurrenceOverrideEntry(
      buildTaskOccurrenceOverride(todoEntry.task, todoEntry.occurrenceDateLocal, existingOverride, { todoPinnedAfterTaskId: newPin }, now)
    );
    emitFlexibleDayChanged();
    return;
  }
  if (todoEntry.task.todoPinnedAfterTaskId === newPin) return;
  await upsertTask({ ...todoEntry.task, todoPinnedAfterTaskId: newPin, updatedAt: now });
  emitFlexibleDayChanged();
}

export interface FlexibleDayController {
  scheduled: ScheduledPlanEntry[] | null;
  todoEntries: TodoPlanEntry[];
  mode: WeeklyScheduleMode;
  wovenDaySections: WovenDayItem[];
  reload: () => Promise<void>;
  reorderEntry: (taskId: string, direction: "up" | "down") => Promise<void>;
  removeForToday: (entry: ScheduledPlanEntry) => Promise<void>;
  setDateMode: (nextMode: WeeklyScheduleMode) => Promise<void>;
  retimeEntry: (entry: ScheduledPlanEntry, draft: { scheduledTime: string; durationMinutes: string }) => Promise<RetimeScheduledEntryResult>;
  draggingTodoId: string | null;
  // react-hooks/refs: a custom Hook (unlike an ordinary component) is
  // flagged for dereferencing a ref's own `.current` anywhere in its
  // body outside a callback -- so this hook exposes the RAW ref
  // objects themselves (never dereferenced here except inside the
  // drag gesture's own callbacks below, which the rule does allow),
  // leaving the one-line `.current` read to each host's own render
  // body, same pattern build/WeeklyRoutineScreen.tsx and
  // live/DynamicPlanningConfirmScreen.tsx already use directly.
  dragTranslateYRef: React.MutableRefObject<Animated.Value>;
  rowLayoutsRef: React.MutableRefObject<Map<string, { y: number; height: number }>>;
  createTodoDragResponder: (taskId: string) => ReturnType<typeof PanResponder.create>;
}

/**
 * The convenience, state-owning wrapper around the plain functions
 * above -- every mutation method persists AND reloads this hook's own
 * `scheduled`/`todoEntries`/`mode` state afterward, so any host that
 * mounts this hook gets full self-refreshing behavior for free (what
 * build/FlexibleDailyScreen.tsx's own big `reload()` does for its
 * Home-chrome state on top of this). `task` import kept for the
 * drag-responder's own type inference only.
 */
export function useFlexibleDayController(dateLocal: string): FlexibleDayController {
  const [scheduled, setScheduled] = useState<ScheduledPlanEntry[] | null>(null);
  const [todoEntries, setTodoEntries] = useState<TodoPlanEntry[]>([]);
  const [mode, setMode] = useState<WeeklyScheduleMode>({ mode: "continuous" });

  const rowLayoutsRef = useRef<Map<string, { y: number; height: number }>>(new Map());
  const [draggingTodoId, setDraggingTodoId] = useState<string | null>(null);
  const dragTranslateYRef = useRef(new Animated.Value(0));

  const reload = useCallback(async () => {
    const core = await loadFlexibleDayCore(dateLocal);
    setScheduled(core.scheduled);
    setTodoEntries(core.todoEntries);
    setMode(core.mode);
  }, [dateLocal]);

  // Floating Overlay Restructure task, Stage 3: picks up a write made by
  // ANY other mounted controller instance (this screen's own sibling, or
  // a later stage's floating-overlay surface) -- never this instance's
  // own mutation methods below, which already call `reload()` directly
  // themselves right after persisting; this is purely for the OTHER
  // root's writes.
  useEffect(() => {
    return subscribeFlexibleDayChanged(() => {
      void reload();
    });
  }, [reload]);

  const reorderEntry = useCallback(
    async (taskId: string, direction: "up" | "down") => {
      if (!scheduled) return;
      await reorderScheduledEntry(scheduled, taskId, direction);
      await reload();
    },
    [scheduled, reload]
  );

  const removeForToday = useCallback(
    async (entry: ScheduledPlanEntry) => {
      await removeScheduledEntryForToday(entry);
      await reload();
    },
    [reload]
  );

  const setDateMode = useCallback(
    async (nextMode: WeeklyScheduleMode) => {
      await setDailyScheduleMode(dateLocal, nextMode);
      await reload();
    },
    [dateLocal, reload]
  );

  const retimeEntry = useCallback(
    async (entry: ScheduledPlanEntry, draft: { scheduledTime: string; durationMinutes: string }) => {
      const result = await retimeScheduledEntry(entry, draft);
      if (result.ok) await reload();
      return result;
    },
    [reload]
  );

  const wovenDaySections = scheduled !== null ? resolveWovenDaySections(scheduled, todoEntries) : [];

  const handleTodoDragEnd = useCallback(
    async (taskId: string, dy: number) => {
      setDraggingTodoId(null);
      dragTranslateYRef.current.setValue(0);
      const baseLayout = rowLayoutsRef.current.get(taskId);
      const todoEntry = todoEntries.find((candidate) => candidate.task.id === taskId);
      if (!baseLayout || !todoEntry) return;
      const droppedMidY = baseLayout.y + baseLayout.height / 2 + dy;
      let targetId: string | null = null;
      for (const item of wovenDaySections) {
        if (item.entry.task.id === taskId) continue;
        const layout = rowLayoutsRef.current.get(item.entry.task.id);
        if (!layout) continue;
        if (layout.y + layout.height / 2 < droppedMidY) targetId = item.entry.task.id;
      }
      const newPin = targetId ?? TODO_PIN_START_OF_DAY;
      await pinTodoEntryAfter(todoEntry, newPin);
      await reload();
    },
    [todoEntries, wovenDaySections, reload]
  );

  const createTodoDragResponder = useCallback(
    (taskId: string) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setDraggingTodoId(taskId);
          dragTranslateYRef.current.setValue(0);
        },
        onPanResponderMove: Animated.event([null, { dy: dragTranslateYRef.current }], { useNativeDriver: false }),
        onPanResponderRelease: (_event, gestureState) => handleTodoDragEnd(taskId, gestureState.dy),
        onPanResponderTerminate: () => {
          setDraggingTodoId(null);
          dragTranslateYRef.current.setValue(0);
        },
      }),
    [handleTodoDragEnd]
  );

  return {
    scheduled,
    todoEntries,
    mode,
    wovenDaySections,
    reload,
    reorderEntry,
    removeForToday,
    setDateMode,
    retimeEntry,
    draggingTodoId,
    dragTranslateYRef,
    rowLayoutsRef,
    createTodoDragResponder,
  };
}

// Re-exported only so a host importing `Task` alongside this hook (as
// build/FlexibleDailyScreen.tsx and build/TimePlanningModal.tsx both
// already do from arc/tasks.ts directly) isn't forced to add a second
// import line purely for type-checking a drag responder's own closure.
export type { Task };
