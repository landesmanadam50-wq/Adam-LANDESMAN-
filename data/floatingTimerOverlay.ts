/**
 * data/floatingTimerOverlay.ts
 *
 * Floating task timer task, requirements 1-3+7: the thin JS <-> native
 * bridge for modules/floating-timer-overlay (a local Expo Module --
 * Android only, a system-wide WindowManager overlay + its own ongoing
 * foreground-service notification; see that module's OverlayService.kt
 * for the actual implementation). Like data/taskAlarm.ts and
 * data/timerSound.ts, this depends on a native module and isn't
 * unit-tested with node --test; every export here is non-throwing and a
 * no-op on a platform/build without the native module present (e.g.
 * iOS, or a JS-only test run), so a missing/failed overlay call must
 * never block the regular in-app timer -- requirement 2's own explicit
 * "אין לחסום את פעולת הטיימר הרגיל כאשר ההרשאה חסרה", generalized to
 * "the native module itself might not exist" too.
 *
 * Deliberately reads the "is the overlay enabled" preference INSIDE
 * show/update, never at each call site -- the exact same "preferences
 * read fresh at the one place that matters" convention
 * data/taskAlarm.ts's registerTaskAlarmForegroundService already uses
 * for sound/vibration. The underlying native service keeps running (so
 * the ongoing notification -- requirement 3, never optional, never a
 * replacement for or replaced by the floating overlay -- stays visible)
 * even when the trainee has turned the floating overlay itself off;
 * only the WindowManager view is skipped in that case.
 */

import { Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";

import type { Task } from "../arc/tasks.ts";
import { resolveFloatingTimerOverlayPayload, resolveIdleFloatingOverlayPayload } from "../arc/floatingTimerOverlayPayload.ts";
import type { FloatingTimerOverlayPayload, NeedArcAlertForOverlay, NextScheduledTaskForOverlay } from "../arc/floatingTimerOverlayPayload.ts";
import type { TaskTimerRun } from "../arc/taskTimer.ts";
import type { TaskStageProgress } from "../arc/taskStageProgress.ts";
import { getTask, loadFloatingTimerOverlayPreferences, loadNeedArcPreTaskAlertState, loadProgressiveHabitFocusState } from "./storage.ts";
import { clearNeedArcPreTaskAlert } from "./needArcPreTaskNotification.ts";
import { CAPABILITY_FEELINGS, SUPPORTIVE_FEELINGS } from "../arc/feelingCatalog.ts";
import { updateHomeScreenWidget } from "./emotionalCheckInWidget.ts";

interface FloatingTimerOverlayNativeModule {
  hasOverlayPermission(): boolean;
  requestOverlayPermission(): void;
  show(payload: FloatingTimerOverlayPayload): void;
  update(payload: FloatingTimerOverlayPayload): void;
  hide(): void;
  // Proactive Support During Task LIVE task.
  isScreenLockedOrOff(): boolean;
  /** ARC Addiction: independent second line (absent on an APK built before it existed). */
  setSecondaryTimer?(label: string, endsAtMs: number): void;
  clearSecondaryTimer?(): void;
  /** Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: independent third line (absent on an APK built before it existed). */
  setTertiaryTimer?(label: string, endsAtMs: number): void;
  clearTertiaryTimer?(): void;
  /**
   * Automatic Preference Learning task: ARC Feel's own supportive-
   * action timer row -- deliberately its own, separate bridge from
   * setTertiaryTimer above (never reused): unlike the tertiary row
   * (a plain label, never tappable), this one is fully interactive
   * (pause/resume toggle + finish-early), so it needs its own paused
   * flag and its own native tap-zone handling. `paused` true freezes
   * the row's own display (native stops ticking) rather than letting
   * `endsAtMs` keep counting down underneath a paused run. Absent on
   * an APK built before it existed.
   */
  setSupportiveActionTimer?(label: string, endsAtMs: number, paused: boolean): void;
  clearSupportiveActionTimer?(): void;
  /** Floating Overlay Restructure task, Stage 4: expand/collapse the embedded Flexible Day React Native surface (absent on an APK built before it existed). */
  expandFlexibleDay?(): void;
  collapseFlexibleDay?(): void;
}

let cachedModule: FloatingTimerOverlayNativeModule | null | undefined;

/** Lazily resolved and cached -- requireNativeModule throws on any platform/build where the native module isn't registered (iOS, web, or a plain JS test run), so every other export here must go through this instead of importing it eagerly at module load time. */
function getNativeModule(): FloatingTimerOverlayNativeModule | null {
  if (cachedModule !== undefined) return cachedModule;
  if (Platform.OS !== "android") {
    cachedModule = null;
    return cachedModule;
  }
  try {
    cachedModule = requireNativeModule("FloatingTimerOverlay") as FloatingTimerOverlayNativeModule;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

export async function hasFloatingOverlayPermissionAsync(): Promise<boolean> {
  try {
    return getNativeModule()?.hasOverlayPermission() ?? false;
  } catch {
    return false;
  }
}

/**
 * Proactive Support During Task LIVE task: a point-in-time native query
 * ("is the screen off or locked right now"), never an ongoing signal --
 * see FloatingTimerOverlayModule.kt's own isScreenLockedOrOff doc.
 * Defaults to false (not locked) on any platform/build where the native
 * module isn't registered, or on any native-call error -- the same
 * "fail open to ordinary behavior" default hasFloatingOverlayPermissionAsync
 * itself uses for its own unrelated question.
 */
export async function isScreenLockedOrOffAsync(): Promise<boolean> {
  try {
    return getNativeModule()?.isScreenLockedOrOff() ?? false;
  } catch {
    return false;
  }
}

/** Requirement 2: there is no runtime "grant" dialog for this specific Android permission -- this opens the one OS settings screen that lets the trainee turn it on, same action whether this is the first request or a retry after it was denied. */
export async function requestFloatingOverlayPermissionAsync(): Promise<void> {
  try {
    getNativeModule()?.requestOverlayPermission();
  } catch {
    // Best-effort -- nothing else this side can do if even opening Settings fails.
  }
}

/**
 * Called once, the moment a task timer (or rest timer) starts --
 * requirement 6: this is also what makes the overlay "appear
 * immediately" once a task-alarm's own "Start Task" action auto-starts
 * the timer, with zero extra steps.
 *
 * `stageProgress` (Unified Task Stages task) is optional and defaults
 * to null -- every call site that doesn't pass it (a rest timer, or
 * any screen that hasn't been taught about stages) behaves exactly as
 * before this task: the overlay's own prominent text falls back to the
 * plain task title, and no ✓ button is shown.
 */
export async function showFloatingTimerOverlay(
  run: TaskTimerRun,
  task: Task,
  stageProgress: TaskStageProgress | null = null,
  nextScheduledTask: NextScheduledTaskForOverlay | null = null
): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  try {
    const preferences = await loadFloatingTimerOverlayPreferences();
    const payload = resolveFloatingTimerOverlayPayload(run, task, preferences.enabled, stageProgress, Date.now(), nextScheduledTask);
    native.show(payload);
    // ARCHI -- Home-Screen Widget Sync task: the SAME payload just
    // built for the cube also keeps the home-screen widget current --
    // never a second, independent resolution of what's active.
    await updateHomeScreenWidget(payload);
  } catch {
    // Best-effort -- the in-app timer (ActiveTaskScreen) is still completely correct regardless.
  }
}

/**
 * Called on every subsequent state change (pause/resume/finish-early/rest-start/rest-finish/stage advance) -- never a second, independent re-derivation of remaining time: always arc/taskTimer.ts's own getTaskTimerStatus (via arc/floatingTimerOverlayPayload.ts's shared pure computation), the exact same single source of truth every in-app screen already reads.
 *
 * Lock-Screen Timer task, requirement 1: `nextScheduledTask` is
 * OPTIONAL and defaults to null -- every pre-existing call site that
 * doesn't pass it keeps showing the notification with no "next task"
 * line, exactly as before this task.
 */
export async function updateFloatingTimerOverlay(
  run: TaskTimerRun,
  task: Task,
  stageProgress: TaskStageProgress | null = null,
  nextScheduledTask: NextScheduledTaskForOverlay | null = null
): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  try {
    const preferences = await loadFloatingTimerOverlayPreferences();
    const payload = resolveFloatingTimerOverlayPayload(run, task, preferences.enabled, stageProgress, Date.now(), nextScheduledTask);
    native.update(payload);
    await updateHomeScreenWidget(payload);
  } catch {
    // Best-effort.
  }
}

/** Requirement 1's last bullet: "כאשר אין משימה פעילה, החלונית תיעלם" -- stops the whole native service (overlay view AND its ongoing notification both go away together), never just the view alone. Superseded, at every call site that has a trainee-facing "what's next" moment, by showIdleFloatingOverlayPanel below (ARCHI -- Unified Floating Overlay & Mini ARC Improvements task) -- kept here unchanged for any caller that genuinely means "stop everything" (e.g. the overlay-enabled preference itself being turned off). */
export async function hideFloatingTimerOverlay(): Promise<void> {
  try {
    getNativeModule()?.hide();
    // ARC Addiction: hide() stops the whole overlay service; an active
    // urge waiting timer is independent of the task timer, so it is put
    // straight back (on its own, idle panel) -- ending a task never ends it.
    if (currentSecondaryTimer) applySecondaryTimer(currentSecondaryTimer);
  } catch {
    // Best-effort.
  }
}

/**
 * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task,
 * sections 1-4+8: shows the unified panel's IDLE state -- no current
 * task/timer, the 3-mood row (including "😄 ישר למשימה"), and the next
 * scheduled task (or "אין משימה נוספת מתוכננת"). Called from Home
 * (build/FlexibleDailyScreen.tsx) on every focus so the panel is kept
 * current while idle, and from live/ActiveTaskScreen.tsx in place of
 * hideFloatingTimerOverlay() wherever a task session just ENDED
 * (completed/skipped) -- "the interface must update automatically
 * without requiring the user to restart the app," satisfied by simply
 * re-showing the SAME service with a fresh idle payload rather than
 * stopping it and leaving nothing visible.
 */
export async function showIdleFloatingOverlayPanel(nextScheduledTask: NextScheduledTaskForOverlay | null = null): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  try {
    const preferences = await loadFloatingTimerOverlayPreferences();
    const needArcAlert = await resolveNeedArcAlertForOverlay();
    const { activeFeelingHabitName, activeUrgeHabitName } = await resolveActiveFocusHabitNamesForOverlay();
    const payload = resolveIdleFloatingOverlayPayload(preferences.enabled, nextScheduledTask, needArcAlert, activeFeelingHabitName, activeUrgeHabitName);
    native.show(payload);
    await updateHomeScreenWidget(payload);
  } catch {
    // Best-effort -- the in-app Home screen is still completely correct regardless.
  }
}

/**
 * Need ARC: Adaptive Habit Preparation & Task Support task: resolves
 * the idle payload's own pre-task alert row fresh, from the persisted
 * NeedArcPreTaskAlertState plus a fresh Task lookup -- never trusts the
 * stored title (there is none; only taskId is persisted), so a later
 * task-title edit is always reflected. A task that's gone (deleted
 * since the alert armed) has its own stale state cleared here rather
 * than surfaced -- "never a stale alert for a task no longer
 * scheduled."
 */
async function resolveNeedArcAlertForOverlay(): Promise<NeedArcAlertForOverlay | null> {
  const state = await loadNeedArcPreTaskAlertState();
  if (!state) return null;
  const task = await getTask(state.taskId);
  if (!task) {
    await clearNeedArcPreTaskAlert();
    return null;
  }
  return { taskId: task.id, taskTitle: task.title };
}

/**
 * MethodUnify task, Stage 17: resolves the idle payload's own habit-name
 * labels fresh, from arc/progressiveHabitFocus.ts's one active primary
 * habit (never stores a catalog-derived label, so a later catalog edit is
 * always reflected). At most one of the two is ever non-null at once
 * (the gate is "one primary habit at a time"), but both are returned
 * independently so the native layer never has to assume that.
 */
async function resolveActiveFocusHabitNamesForOverlay(): Promise<{ activeFeelingHabitName: string | null; activeUrgeHabitName: string | null }> {
  const state = await loadProgressiveHabitFocusState();
  const habit = state.activePrimaryHabit;
  if (!habit || habit.kind === "task") return { activeFeelingHabitName: null, activeUrgeHabitName: null };
  const catalog = habit.kind === "feeling" ? SUPPORTIVE_FEELINGS : CAPABILITY_FEELINGS;
  const label = catalog.find((entry) => entry.key === habit.id)?.label ?? null;
  return habit.kind === "feeling" ? { activeFeelingHabitName: label, activeUrgeHabitName: null } : { activeFeelingHabitName: null, activeUrgeHabitName: label };
}

// ---------------------------------------------------------------------------
// ARC Addiction: the floating overlay's independent second line
// ---------------------------------------------------------------------------

export interface FloatingSecondaryTimer {
  label: string;
  endsAtMs: number;
}

/** What the second line currently shows (in-memory; re-derived from the stored session on every app open). */
let currentSecondaryTimer: FloatingSecondaryTimer | null = null;

function applySecondaryTimer(timer: FloatingSecondaryTimer | null): void {
  const native = getNativeModule();
  if (!native) return;
  try {
    if (timer) native.setSecondaryTimer?.(timer.label, timer.endsAtMs);
    else native.clearSecondaryTimer?.();
  } catch {
    // Best-effort, same as every other overlay call here.
  }
}

/**
 * Shows / updates / clears the ARC Addiction waiting timer on the
 * floating overlay's second line. Never touches the task timer's own
 * payload (show/update above), so neither timer can pause or reset the
 * other. Respects the trainee's floating-overlay preference.
 */
export async function syncFloatingSecondaryTimer(timer: FloatingSecondaryTimer | null): Promise<void> {
  if (!getNativeModule()) return;
  let next = timer;
  if (next) {
    try {
      const preferences = await loadFloatingTimerOverlayPreferences();
      if (!preferences.enabled || !(await hasFloatingOverlayPermissionAsync())) next = null;
    } catch {
      next = null;
    }
  }
  const same = (a: FloatingSecondaryTimer | null, b: FloatingSecondaryTimer | null) => (a === null ? b === null : b !== null && a.label === b.label && a.endsAtMs === b.endsAtMs);
  // A cleared line is re-cleared every time (harmless; the native side stops a service started only for that),
  // an unchanged running line is not re-sent.
  if (next !== null && same(currentSecondaryTimer, next)) return;
  if (next === null && currentSecondaryTimer === null) return;
  currentSecondaryTimer = next;
  applySecondaryTimer(next);
}

// ---------------------------------------------------------------------------
// Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: the floating
// overlay's third, independent line -- Need ARC's own short-action timer, or
// ARC Behaviour's own imagery/rehearsal timer. The two are structurally never
// concurrent (each flow clears its own kind before starting a new one), so
// one shared slot is enough -- see OverlayService.kt's own tertiary fields.
// ---------------------------------------------------------------------------

export interface FloatingTertiaryTimer {
  label: string;
  endsAtMs: number;
}

/** What the third line currently shows (in-memory; re-derived from the stored run on every app open). */
let currentTertiaryTimer: FloatingTertiaryTimer | null = null;

function applyTertiaryTimer(timer: FloatingTertiaryTimer | null): void {
  const native = getNativeModule();
  if (!native) return;
  try {
    if (timer) native.setTertiaryTimer?.(timer.label, timer.endsAtMs);
    else native.clearTertiaryTimer?.();
  } catch {
    // Best-effort, same as every other overlay call here.
  }
}

/**
 * Shows / updates / clears the Need ARC short-action timer or the ARC
 * Behaviour imagery timer on the floating overlay's third line. Never
 * touches the task timer's own payload or the ARC Addiction secondary
 * line, so none of the three can pause or reset either of the others.
 * Respects the trainee's floating-overlay preference, same as
 * syncFloatingSecondaryTimer above.
 */
export async function syncFloatingTertiaryTimer(timer: FloatingTertiaryTimer | null): Promise<void> {
  if (!getNativeModule()) return;
  let next = timer;
  if (next) {
    try {
      const preferences = await loadFloatingTimerOverlayPreferences();
      if (!preferences.enabled || !(await hasFloatingOverlayPermissionAsync())) next = null;
    } catch {
      next = null;
    }
  }
  const same = (a: FloatingTertiaryTimer | null, b: FloatingTertiaryTimer | null) => (a === null ? b === null : b !== null && a.label === b.label && a.endsAtMs === b.endsAtMs);
  if (next !== null && same(currentTertiaryTimer, next)) return;
  if (next === null && currentTertiaryTimer === null) return;
  currentTertiaryTimer = next;
  applyTertiaryTimer(next);
}

// ---------------------------------------------------------------------------
// Automatic Preference Learning task: ARC Feel's own supportive-action
// timer row -- its own bridge, never sharing setTertiaryTimer/
// clearTertiaryTimer above. Mutually exclusive with the tertiary row by
// the same convention (a trainee is only ever in one flow at a time), but
// kept structurally separate since this row is fully interactive
// (pause/resume + finish-early), unlike the plain-label tertiary one.
// ---------------------------------------------------------------------------

export interface FloatingSupportiveActionTimer {
  label: string;
  endsAtMs: number;
  paused: boolean;
}

/** What the supportive-action row currently shows (in-memory; re-derived from the stored run on every app open). */
let currentSupportiveActionTimer: FloatingSupportiveActionTimer | null = null;

function applySupportiveActionTimer(timer: FloatingSupportiveActionTimer | null): void {
  const native = getNativeModule();
  if (!native) return;
  try {
    if (timer) native.setSupportiveActionTimer?.(timer.label, timer.endsAtMs, timer.paused);
    else native.clearSupportiveActionTimer?.();
  } catch {
    // Best-effort, same as every other overlay call here.
  }
}

/**
 * Shows / updates / clears ARC Feel's own supportive-action timer on
 * the floating overlay's own interactive row. Never touches the task
 * timer's own payload, the ARC Addiction secondary line, or the
 * tertiary line's own payload, so none can pause or reset any other.
 * Respects the trainee's floating-overlay preference, same as
 * syncFloatingTertiaryTimer above.
 */
export async function syncFloatingSupportiveActionTimer(timer: FloatingSupportiveActionTimer | null): Promise<void> {
  if (!getNativeModule()) return;
  let next = timer;
  if (next) {
    try {
      const preferences = await loadFloatingTimerOverlayPreferences();
      if (!preferences.enabled || !(await hasFloatingOverlayPermissionAsync())) next = null;
    } catch {
      next = null;
    }
  }
  const same = (a: FloatingSupportiveActionTimer | null, b: FloatingSupportiveActionTimer | null) =>
    a === null ? b === null : b !== null && a.label === b.label && a.endsAtMs === b.endsAtMs && a.paused === b.paused;
  if (next !== null && same(currentSupportiveActionTimer, next)) return;
  if (next === null && currentSupportiveActionTimer === null) return;
  currentSupportiveActionTimer = next;
  applySupportiveActionTimer(next);
}

/**
 * Floating Overlay Restructure task, Stage 4: the embedded Flexible
 * Day React Native surface's own "כווץ" button calls this (via
 * live/components/FlexibleDayFloatingRoot.tsx) -- it has no other way
 * to reach OverlayService, since it is a SECOND AppRegistry root, not
 * part of expo-router's own navigator. expandFlexibleDayOverlay is kept
 * for symmetry/direct testability even though Stage 5's native pill
 * button expands the surface directly, with no JS round-trip.
 */
export async function expandFlexibleDayOverlay(): Promise<void> {
  try {
    getNativeModule()?.expandFlexibleDay?.();
  } catch {
    // Best-effort, same as every other overlay call here.
  }
}

export async function collapseFlexibleDayOverlay(): Promise<void> {
  try {
    getNativeModule()?.collapseFlexibleDay?.();
  } catch {
    // Best-effort, same as every other overlay call here.
  }
}
