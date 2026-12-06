import { useCallback, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import {
  addSubtaskToDraft,
  applyTaskIdentityToDraft,
  buildTaskFromDraft,
  createEmptyTaskDraft,
  emptyTaskBase,
  removeSubtaskFromDraft,
  selectAllRecurrenceDaysInDraft,
  taskDraftFromTask,
  toggleRecurrenceDayInDraft,
  validateTaskDraft,
} from "../arc/taskDraft.ts";
import type { TaskDraft } from "../arc/taskDraft.ts";
import { archiveTask, generateTaskId, type Task } from "../arc/tasks.ts";
import { filterTaskIdentityLibrary, resolveTaskIdentityLibrary } from "../arc/taskIdentityLibrary.ts";
import type { TaskIdentityLibraryEntry } from "../arc/taskIdentityLibrary.ts";
import {
  getTask,
  loadArcBuilds,
  loadArcStrategyTodoItems,
  loadFeelingActionLinks,
  loadInternalActions,
  loadStateProfiles,
  loadSupportiveFeelings,
  loadTaskFeelingLinks,
  loadTaskOccurrenceOverrides,
  loadTasks,
  linkInternalActionToFeeling,
  linkSupportiveFeelingToTask,
  resolveOrMigrateTaskArcBehaviourSettings,
  unlinkInternalActionFromFeeling,
  unlinkSupportiveFeelingFromTask,
  upsertArcStrategyTodoItem,
  upsertInternalActionEntry,
  upsertSupportiveFeelingEntry,
  upsertTask,
  upsertTaskArcBehaviourSettingsEntry,
  upsertTaskOccurrenceOverrideEntry,
} from "../data/storage.ts";
import { cancelScheduledNotification } from "../data/notifications.ts";
import { cancelAnyAlarmFor, reconcilePlannedArcAlarms, scheduleTaskAlarm } from "../data/taskAlarm.ts";
import type { ArcBuild } from "../arc/types.ts";
import { PREPARATION_STATE_IDS, PREPARATION_STATE_LABELS } from "../arc/preparationStates.ts";
import type { StateProfile } from "../arc/stateProfile.ts";
import { buildTaskOccurrenceOverride, findTaskOccurrenceOverride, resolveEffectiveOccurrence } from "../arc/taskOccurrenceOverride.ts";
import {
  createInternalAction,
  createSupportiveFeeling,
  findInternalActionByText,
  findSupportiveFeelingByLabel,
  resolveActionsForFeeling,
  resolveFeelingsForTask,
} from "../arc/supportiveFeelings.ts";
import type { FeelingActionLink, InternalAction, SupportiveFeeling, TaskFeelingLink } from "../arc/supportiveFeelings.ts";
import MonthlyCalendar from "../live/components/MonthlyCalendar.tsx";
import TaskLinkedActionPicker from "../live/components/TaskLinkedActionPicker.tsx";
import { recomputeTaskMemoryReminderNotification } from "../data/taskActionReminderNotification.ts";
import { recomputeNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";
import { recomputeAllScheduleDependentNotifications } from "../data/scheduleDependentNotifications.ts";

const RECURRENCE_DAY_LABELS = ["יום א׳", "יום ב׳", "יום ג׳", "יום ד׳", "יום ה׳", "יום ו׳", "שבת"];

/** Smart To-Do List task: the fixed 1-10 chip scale shared by the urgency and importance pickers below. */
const TODO_RATING_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** A live, display-only total while the trainee is still typing -- an invalid/partial duration field contributes 0 rather than NaN, never blocking the running total from showing something sensible; the actual saved total is always recomputed properly (arc/taskDraft.ts's buildTaskFromDraft) after validateTaskDraft passes. */
function resolveDraftStageTotalMinutes(draft: TaskDraft): number {
  const triggerMinutes = draft.triggerEnabled ? Number(draft.triggerDurationMinutes) || 0 : 0;
  const smallMinutes = draft.smallEnabled ? Number(draft.smallDurationMinutes) || 0 : 0;
  const mainMinutes = Number(draft.mainDurationMinutes) || 0;
  return triggerMinutes + smallMinutes + mainMinutes;
}

/**
 * build/TaskEditorScreen.tsx (route /tasks/[id]/edit, id === "new" to create)
 *
 * Productivity roadmap, Stage H: the full task creation/editing screen,
 * exposing every field arc/tasks.ts's Task already models. Reached from
 * build/TasksListScreen.tsx's own "+ משימה מלאה" button (for a new
 * task) and live/ActiveTaskScreen.tsx's own "ערוך" button (for an
 * existing one) -- never a second task store: every save goes through
 * the exact same data/storage.ts upsertTask as the quick-create path
 * already on TasksListScreen.tsx, which stays untouched.
 *
 * Linked ArcBuild is chosen from the trainee's own saved records
 * (loadArcBuilds) -- a deterministic pick from a real list, never a
 * free-text id field and never inferred.
 */
export default function TaskEditorScreen({
  id,
  occurrenceDate = null,
  initialScheduledDate = null,
  initialTitle = null,
  initialArcGymGoalId = null,
  initialIsTodoItem = false,
  initialTodoPinnedAfterTaskId = null,
  initialArcStrategyTodoItemId = null,
  initialDescription = null,
  initialExpectedDurationMinutes = null,
  initialTodoUrgency = null,
  initialTodoImportance = null,
  forcedTaskIdentityId = null,
  lockRecurrenceToOnce = false,
}: {
  id: string;
  occurrenceDate?: string | null;
  /** Weekly & Daily Routine Redesign task: prefills a brand-new task's own scheduledDate -- e.g. the Flexible Daily Routine's own "+ משימה" direct-add action, for the exact date it was pressed from. Never applies to an EXISTING task (reload() below always overwrites the draft from that task's own real data once it loads), and ignored entirely once `id` isn't "new". */
  initialScheduledDate?: string | null;
  /** ARC Decision task: prefills a brand-new task's own title from a chosen decision option -- e.g. ARC Gym's own "הפוך את ההחלטה למשימה" action. Same isNew-only, never-auto-saves rule as initialScheduledDate above -- the trainee still has to review/confirm and explicitly press "יצירת משימה". */
  initialTitle?: string | null;
  /** ARC Gym + ARC Goal Integration task: links a brand-new task to its ArcGymGoal, the same way an existing task's own arcGymGoalId already survives every save (buildTaskFromDraft spreads `...base` and never overrides this field) -- here `base` for a NEW task is built from this value instead of arc/tasks.ts's own always-null default. Never applies to an EXISTING task and ignored once `id` isn't "new", same rule as the two props above. */
  initialArcGymGoalId?: string | null;
  /** ARCHI -- Rolling Dynamic Planning task, spec section 1: live/DynamicPlanningConfirmScreen.tsx's own "+ הוסף משימת To-Do" action -- prefills a brand-new task's own isTodoItem toggle, same never-auto-saves rule as every other initial* prop above. */
  initialIsTodoItem?: boolean;
  /** Same task/screen as above: prefills a brand-new To-Do's own todoPinnedAfterTaskId, so it weaves straight into the exact gap the trainee opened the planning screen for -- carried through from `base` exactly like initialArcGymGoalId above (buildTaskFromDraft never overrides this field). Ignored once `id` isn't "new". */
  initialTodoPinnedAfterTaskId?: string | null;
  /** ARC Strategy task, Stage 10: links a brand-new task back to the ArcStrategyTodoItem it was scheduled from -- same "base-level field, spread into a fresh base, buildTaskFromDraft never overrides it" shape as initialArcGymGoalId/initialTodoPinnedAfterTaskId above. Ignored once `id` isn't "new". */
  initialArcStrategyTodoItemId?: string | null;
  /** ARC Strategy task, Stage 10: prefills a brand-new task's own description/duration/urgency/importance from the strategic todo item it was scheduled from -- draft-level prefills, same never-auto-saves rule as initialTitle above. The trainee can still edit every one of these before saving. */
  initialDescription?: string | null;
  initialExpectedDurationMinutes?: number | null;
  initialTodoUrgency?: number | null;
  initialTodoImportance?: number | null;
  /**
   * ARC Strategy task, Stage 10: when set (the linked ArcStrategyTodoItem
   * was already scheduled once before, so it already has its own
   * linkedTaskIdentityId), locks `taskOrigin` to "existing" and the
   * new/existing chip row is never shown at all -- the mechanical
   * guarantee, not just a convention, that re-scheduling the same
   * strategic todo can never mint a second taskIdentityId for the same
   * real-world action.
   */
  forcedTaskIdentityId?: string | null;
  /**
   * ARC Strategy task, Stage 10: when set (the linked ArcStrategyTodoItem's
   * own `kind === "one_time"`), hides the recurring-days toggle entirely
   * -- the mechanical enforcement that a one-time strategic todo can
   * never accidentally become a recurring task.
   */
  lockRecurrenceToOnce?: boolean;
}) {
  const isNew = id === "new";
  const [existingTask, setExistingTask] = useState<Task | null>(null);
  const [draft, setDraft] = useState<TaskDraft>(() =>
    isNew
      ? {
          ...createEmptyTaskDraft(),
          ...(initialScheduledDate ? { scheduledDate: initialScheduledDate } : {}),
          ...(initialTitle ? { title: initialTitle } : {}),
          ...(initialIsTodoItem ? { isTodoItem: true, scheduledTime: "" } : {}),
          ...(initialDescription ? { description: initialDescription } : {}),
          ...(initialExpectedDurationMinutes !== null ? { expectedDurationMinutes: String(initialExpectedDurationMinutes) } : {}),
          ...(initialTodoUrgency !== null ? { todoUrgency: String(initialTodoUrgency) } : {}),
          ...(initialTodoImportance !== null ? { todoImportance: String(initialTodoImportance) } : {}),
        }
      : createEmptyTaskDraft()
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [arcBuilds, setArcBuilds] = useState<ArcBuild[]>([]);
  const [stateProfiles, setStateProfiles] = useState<StateProfile[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [confirmArchive, setConfirmArchive] = useState(false);
  /**
   * TaskIdentity Stage 2 (Persistent Task Identity task, spec section
   * 3): isNew-only "משימה חדשה" / "משימה קיימת" choice. Picking an
   * existing identity never re-runs ARC Behaviour's own simulation --
   * it just pre-fills the draft's identity-like fields via
   * applyTaskIdentityToDraft (title/description/trigger-reaction/etc.),
   * leaving the draft's own schedule fields (already set from this
   * screen's own initial* props, if any) untouched. handleSave below
   * uses pickedTaskIdentityId, when set, as the new row's taskIdentityId
   * instead of its own freshly generated id -- this is what actually
   * links the new occurrence's learned history (SavedArcExercise,
   * TaskEnjoyableAction, etc., all re-keyed to taskIdentityId in Stage 1)
   * back to the picked identity's prior occurrences.
   */
  const [taskOrigin, setTaskOrigin] = useState<"new" | "existing">(forcedTaskIdentityId ? "existing" : "new");
  const [pickedTaskIdentityId, setPickedTaskIdentityId] = useState<string | null>(forcedTaskIdentityId);
  const [showTaskLibraryPicker, setShowTaskLibraryPicker] = useState(false);
  const [taskLibraryEntries, setTaskLibraryEntries] = useState<TaskIdentityLibraryEntry[]>([]);
  const [taskLibraryQuery, setTaskLibraryQuery] = useState("");
  // Fixed Weekly Routine / Flexible Daily Routine task, "One Unified Task
  // Editor" requirement: editing a recurring (weekly-origin) task FROM the
  // Flexible Daily Routine edits only that one date's occurrence, via the
  // SAME screen/route (never a second, competing editor) -- scoped to just
  // time/duration, since the spec's own per-date actions are limited to
  // remove/retime/reduration/reorder/add/replace, never a per-date title or
  // first-action edit. isOverrideMode is only ever true for an EXISTING
  // recurring task reached with an occurrenceDate param; a brand-new task,
  // or editing the Fixed Weekly Routine's own template (no occurrenceDate),
  // both fall through to the full editor below completely unchanged.
  const isOverrideMode = !isNew && occurrenceDate !== null && existingTask !== null && existingTask.recurrence.kind === "recurring";
  const [overrideTime, setOverrideTime] = useState("");
  const [overrideDuration, setOverrideDuration] = useState("");
  /** ARCHI -- Unified Development Specification task, Part 7 ("MONTHLY
   * CALENDAR FOR ALL TASKS"): opens the SAME live/components/MonthlyCalendar
   * used elsewhere (InsightDetailScreen's own task-creation mini-form) --
   * never a second grid implementation. The plain "YYYY-MM-DD" TextInput
   * below stays as a manual-entry fallback; this just gives a picker on
   * top of it, writing to the exact same draft.scheduledDate field. */
  const [showDateCalendar, setShowDateCalendar] = useState(false);
  /**
   * ARCHI -- Adaptive Task Execution & Emotional Persistence task,
   * section 3: this task's own pre-defined "supportive feelings," each
   * with its own list of "internal actions" -- three distinct, always-
   * OPTIONAL concepts (task / supportive feeling / internal action),
   * never confused with the pre-existing `defaultSupportiveStateId`
   * field right above (that one picks a single PREPARATION state shown
   * BEFORE the task even starts; this section is the live/
   * SupportiveActionFlowScreen.tsx's own real-time "I need a supportive
   * action" bank for WHILE the task is in progress). Only ever shown
   * for an already-saved task -- linking requires a real taskId, the
   * same `!isNew` gate this screen's own "העברה לארכיון" button already
   * uses.
   */
  const [allFeelings, setAllFeelings] = useState<SupportiveFeeling[]>([]);
  const [allActions, setAllActions] = useState<InternalAction[]>([]);
  const [taskFeelingLinks, setTaskFeelingLinks] = useState<TaskFeelingLink[]>([]);
  const [feelingActionLinks, setFeelingActionLinks] = useState<FeelingActionLink[]>([]);
  const [expandedFeelingIds, setExpandedFeelingIds] = useState<Set<string>>(new Set());
  const [newFeelingDraft, setNewFeelingDraft] = useState("");
  const [newActionDraftByFeeling, setNewActionDraftByFeeling] = useState<Record<string, string>>({});
  const reload = useCallback(() => {
    Promise.all([
      isNew ? Promise.resolve(null) : getTask(id),
      loadArcBuilds(),
      loadStateProfiles(),
      occurrenceDate ? loadTaskOccurrenceOverrides() : Promise.resolve([]),
      loadSupportiveFeelings(),
      loadInternalActions(),
      loadTaskFeelingLinks(),
      loadFeelingActionLinks(),
    ]).then(([task, builds, profiles, overrides, feelings, actions, feelingLinks, actionLinks]) => {
      setArcBuilds(builds);
      setStateProfiles(profiles);
      setAllFeelings(feelings);
      setAllActions(actions);
      setTaskFeelingLinks(feelingLinks);
      setFeelingActionLinks(actionLinks);
      if (task) {
        setExistingTask(task);
        setDraft(taskDraftFromTask(task));
        if (occurrenceDate && task.recurrence.kind === "recurring") {
          const effective = resolveEffectiveOccurrence(task, occurrenceDate, overrides);
          setOverrideTime(effective.scheduledTime ?? "");
          setOverrideDuration(effective.expectedDurationMinutes !== null ? String(effective.expectedDurationMinutes) : "");
        }
        // TaskIdentity Stage 3: actionTriggerText/actionReactionText/
        // actionReminderEnabled are identity-shared (arc/taskArcBehaviourSettings.ts)
        // now, not carried on the Task row itself any more -- overridden
        // here, after taskDraftFromTask's own (now-stale-for-an-existing-
        // identity) legacy-field copy, with this identity's real,
        // lazily-migrated-if-needed settings record.
        resolveOrMigrateTaskArcBehaviourSettings(task).then((settings) => {
          setDraft((prev) => ({
            ...prev,
            actionTriggerText: settings.actionTriggerText,
            actionReactionText: settings.actionReactionText,
            actionReminderEnabled: settings.actionReminderEnabled,
          }));
        });
      }
      setLoaded(true);
    });
  }, [id, isNew, occurrenceDate]);

  async function handleAddTaskFeeling() {
    const label = newFeelingDraft.trim();
    if (!label || !existingTask) return;
    const now = new Date().toISOString();
    const existingFeeling = findSupportiveFeelingByLabel(allFeelings, label);
    const feeling = existingFeeling ?? createSupportiveFeeling(label, now);
    if (!existingFeeling) {
      await upsertSupportiveFeelingEntry(feeling);
      setAllFeelings((prev) => [...prev, feeling]);
    }
    await linkSupportiveFeelingToTask(existingTask.id, feeling.id, now);
    setNewFeelingDraft("");
    reload();
  }

  async function handleRemoveTaskFeeling(feelingId: string) {
    if (!existingTask) return;
    await unlinkSupportiveFeelingFromTask(existingTask.id, feelingId);
    reload();
  }

  async function handleAddInternalAction(feelingId: string) {
    const text = (newActionDraftByFeeling[feelingId] ?? "").trim();
    if (!text) return;
    const now = new Date().toISOString();
    const existingAction = findInternalActionByText(allActions, feelingId, text);
    const action = existingAction ?? createInternalAction(feelingId, text, now);
    if (!existingAction) {
      await upsertInternalActionEntry(action);
      setAllActions((prev) => [...prev, action]);
    }
    await linkInternalActionToFeeling(feelingId, action.id, now);
    setNewActionDraftByFeeling((prev) => ({ ...prev, [feelingId]: "" }));
    reload();
  }

  async function handleRemoveInternalAction(feelingId: string, actionId: string) {
    await unlinkInternalActionFromFeeling(feelingId, actionId);
    reload();
  }

  function toggleFeelingExpanded(feelingId: string) {
    setExpandedFeelingIds((prev) => {
      const next = new Set(prev);
      if (next.has(feelingId)) next.delete(feelingId);
      else next.add(feelingId);
      return next;
    });
  }

  useFocusEffect(reload);

  async function openTaskLibraryPicker() {
    const tasks = await loadTasks();
    setTaskLibraryEntries(resolveTaskIdentityLibrary(tasks));
    setShowTaskLibraryPicker(true);
  }

  async function handlePickTaskIdentity(entry: TaskIdentityLibraryEntry) {
    setDraft((prev) => applyTaskIdentityToDraft(prev, entry.representative));
    setPickedTaskIdentityId(entry.taskIdentityId);
    setShowTaskLibraryPicker(false);
    // TaskIdentity Stage 3: applyTaskIdentityToDraft's own copy of
    // actionTriggerText/actionReactionText/actionReminderEnabled comes
    // from the representative Task row's own (possibly stale/frozen)
    // legacy fields -- overridden here with this identity's REAL,
    // lazily-migrated-if-needed TaskArcBehaviourSettings record, the
    // same source reload() above uses for an existing task.
    const settings = await resolveOrMigrateTaskArcBehaviourSettings(entry.representative);
    setDraft((prev) => ({
      ...prev,
      actionTriggerText: settings.actionTriggerText,
      actionReactionText: settings.actionReactionText,
      actionReminderEnabled: settings.actionReminderEnabled,
    }));
  }

  function handleCancelTaskLibraryPicker() {
    setShowTaskLibraryPicker(false);
    if (!pickedTaskIdentityId) setTaskOrigin("new");
  }

  async function handleOverrideSave() {
    if (!existingTask || !occurrenceDate) return;
    const overrides = await loadTaskOccurrenceOverrides();
    const existingOverride = findTaskOccurrenceOverride(existingTask.id, occurrenceDate, overrides);
    const patch = {
      scheduledTime: overrideTime.trim() || null,
      expectedDurationMinutes: overrideDuration.trim() ? Number(overrideDuration) || null : null,
    };
    const next = buildTaskOccurrenceOverride(existingTask, occurrenceDate, existingOverride, patch, new Date().toISOString());
    await upsertTaskOccurrenceOverrideEntry(next);
    // Flexible Daily Routine task, integration fix: a retime/re-duration
    // override is only meaningful if the task's own alarm (if it's
    // still "planned") actually re-syncs to it immediately -- the same
    // "re-sync right after save" discipline handleSave below already
    // follows for the Fixed Weekly Routine template itself. Without
    // this, an alarm already armed for the template's original time
    // would keep ringing at the WRONG time even though the screen now
    // shows the override.
    const reconciledTask = existingTask.status === "planned" ? await scheduleTaskAlarm(existingTask, new Date()) : existingTask;
    if (reconciledTask !== existingTask) await upsertTask(reconciledTask);
    // ARCHI -- Rolling Dynamic Planning / Weekly-Template To-Do Tasks
    // task: a today-only retime/re-duration override can open or close a
    // free-time gap after THIS task, or materialize/un-materialize a
    // recurring To-Do -- every schedule-dependent notification kind
    // (not only this task's own memory reminder) must re-sync right
    // away, same "re-sync right after save" discipline as every other
    // call above.
    await recomputeAllScheduleDependentNotifications(new Date());
    router.back();
  }

  async function handleSave() {
    const validationErrors = validateTaskDraft(draft);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;
    const base = existingTask ?? {
      ...{ ...emptyTaskBase(generateTaskId(), new Date().toISOString()), arcGymGoalId: initialArcGymGoalId },
      ...(initialTodoPinnedAfterTaskId ? { todoPinnedAfterTaskId: initialTodoPinnedAfterTaskId } : {}),
      ...(initialArcStrategyTodoItemId ? { arcStrategyTodoItemId: initialArcStrategyTodoItemId } : {}),
      // TaskIdentity Stage 2: a picked library entry's taskIdentityId
      // links this brand-new row's own learned history (SavedArcExercise,
      // TaskEnjoyableAction, per-identity likes, ARC Play progress, ...)
      // back to every prior occurrence of the same real-world task --
      // spread last so it always wins over emptyTaskBase's own default
      // (taskIdentityId === this row's own freshly generated id).
      ...(pickedTaskIdentityId ? { taskIdentityId: pickedTaskIdentityId } : {}),
    };
    const saved = buildTaskFromDraft(draft, base, new Date().toISOString());
    // TaskIdentity Stage 3: actionTriggerText/actionReactionText/
    // actionReminderEnabled are identity-shared (arc/taskArcBehaviourSettings.ts)
    // now -- buildTaskFromDraft above deliberately never writes them
    // onto `saved` any more (see its own doc), so they are persisted
    // here instead, directly onto this identity's settings record.
    // Reads the identity's own current record first (lazily migrating
    // if needed) so this save only ever touches these 3 fields, never
    // resetting a needArcPreTaskMinutesBefore lead time
    // live/ArcBehaviourLiveScreen.tsx may have separately scheduled for
    // this same identity.
    const currentSettings = await resolveOrMigrateTaskArcBehaviourSettings(saved);
    await upsertTaskArcBehaviourSettingsEntry({
      ...currentSettings,
      actionTriggerText: draft.actionTriggerText,
      actionReactionText: draft.actionReactionText,
      actionReminderEnabled: draft.actionReminderEnabled,
      updatedAt: new Date().toISOString(),
    });
    // Productivity upgrade task, requirement 2: the schedule the trainee
    // just saved (date/time/recurrence) may have changed what "it's time
    // to start" alarm, if any, this task should have -- reconciled right
    // here so editing a task's time always re-syncs it immediately,
    // never waiting for Today's own next focus-triggered reconcile. Only
    // for a "planned" task: an active/paused/postponed/completed task's
    // existing notificationId (e.g. a postponed-return reminder) belongs
    // to a different concern and must never be touched here.
    const withStartNotification = saved.status === "planned" ? await scheduleTaskAlarm(saved, new Date()) : saved;
    await upsertTask(withStartNotification);
    // ARC Strategy task, Stage 10: the FIRST time a strategic todo item
    // is scheduled (forcedTaskIdentityId is null, meaning the item had
    // no linkedTaskIdentityId yet), cache the real taskIdentityId this
    // save just established back onto the item -- every LATER scheduling
    // of the same item instead arrives with forcedTaskIdentityId already
    // set (Stage 10's own task-editor wiring), so this write only ever
    // happens once per item, never overwritten after.
    if (isNew && initialArcStrategyTodoItemId && !forcedTaskIdentityId) {
      const todoItems = await loadArcStrategyTodoItems();
      const linkedItem = todoItems.find((item) => item.id === initialArcStrategyTodoItemId);
      if (linkedItem) await upsertArcStrategyTodoItem({ ...linkedItem, linkedTaskIdentityId: saved.taskIdentityId, updatedAt: new Date().toISOString() });
    }
    // ARC alarm task, section 1.א/7: this save may have just changed
    // the very schedule a "before_task" ARC alarm linked to THIS task
    // depends on (scheduledTime/scheduledDate/recurrence/
    // arcWindowMinutesBefore) -- reconciled immediately, same
    // "re-sync right after save" discipline as scheduleTaskAlarm above,
    // never left waiting for Today's own next focus.
    await reconcilePlannedArcAlarms(new Date());
    // Action-Based Tasks task, section 4: this save may have just
    // added/edited/removed a linked ARC-Memory exercise, or changed the
    // task's own time. ARCHI -- Rolling Dynamic Planning / Weekly-
    // Template To-Do Tasks task: it may also have just added/edited a
    // recurring To-Do (opening a new weekly gap) or retimed/removed a
    // fixed task (opening or closing a gap for every OTHER task's own
    // Dynamic Planning) -- every schedule-dependent notification kind
    // re-syncs right away, same "re-sync right after save" discipline as
    // the two calls above.
    await recomputeAllScheduleDependentNotifications(new Date());
    // Need ARC: Adaptive Habit Preparation & Task Support task, section
    // 2: a brand-new task offers to set up its own ARC Behaviour right
    // away -- purely additive, never shown when editing an existing
    // task, and declining keeps today's exact existing navigation.
    // ArcBehaviourLiveScreen itself already starts at "define_trigger"
    // for a task with no trigger/reaction set yet, so no further
    // wiring is needed on that side.
    if (isNew) {
      Alert.alert("הכנה רגשית למשימה", "להגדיר הכנה רגשית (ARC Behaviour) למשימה הזו?", [
        { text: "לא כעת", style: "cancel", onPress: () => router.replace({ pathname: "/tasks/[id]", params: { id: saved.id } }) },
        { text: "כן", onPress: () => router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: saved.id } }) },
      ]);
      return;
    }
    router.replace({ pathname: "/tasks/[id]", params: { id: saved.id } });
  }

  async function handleArchive() {
    if (!existingTask) return;
    if (existingTask.notificationId) await cancelScheduledNotification(existingTask.notificationId);
    // Alarm-automation task, requirement 4 ("מחיקת משימה -- ביטול
    // השעון"): cancelScheduledNotification above only knows about
    // expo-notifications' own reminders -- the real native alarm needs
    // its own cancellation, same fix as handleComplete/handleSkipTask,
    // or an archived task's alarm stays armed and fires anyway.
    await cancelAnyAlarmFor(existingTask.id);
    const now = new Date().toISOString();
    await upsertTask({ ...archiveTask(existingTask, now), notificationId: null, notificationScheduledFor: null });
    // ARC alarm task, section 1.א: archiving is this app's own "task
    // deleted/unscheduled" -- any "before_task" ARC alarm linked to it
    // must be disarmed immediately too, not just on Today's next focus.
    await reconcilePlannedArcAlarms(new Date());
    // Action-Based Tasks task, section 4: "cancel if the task is
    // deleted/canceled" -- archiving a task with linked ARC-Memory
    // exercises must retire its own armed reminder immediately too.
    await recomputeTaskMemoryReminderNotification(new Date());
    // Need ARC: Adaptive Habit Preparation & Task Support task: same
    // "cancel if deleted/canceled" requirement for a scheduled pre-task
    // Need ARC alert.
    await recomputeNeedArcPreTaskAlert(new Date());
    setConfirmArchive(false);
    router.replace("/tasks");
  }

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isOverrideMode) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>עריכת היום הזה בלבד</Text>
          <Text style={styles.hint}>{existingTask!.title} -- השינוי יחול רק על התאריך הזה; השבוע הקבוע לא ישתנה.</Text>
          <Field label="שעה (לתאריך זה בלבד)">
            <TextInput style={styles.textInput} value={overrideTime} onChangeText={setOverrideTime} textAlign="right" placeholder="HH:MM" />
          </Field>
          <Field label="משך בדקות (לתאריך זה בלבד)">
            <TextInput style={styles.textInput} value={overrideDuration} onChangeText={setOverrideDuration} textAlign="right" keyboardType="numeric" />
          </Field>
          <Pressable style={styles.primaryButton} onPress={handleOverrideSave}>
            <Text style={styles.primaryButtonText}>שמירה להיום</Text>
          </Pressable>
          <Pressable style={styles.overrideCancelButton} onPress={() => router.back()}>
            <Text style={styles.overrideCancelButtonText}>ביטול</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{isNew ? "משימה חדשה" : "עריכת משימה"}</Text>

        {errors.map((error) => (
          <Text key={error} style={styles.errorText}>
            {error}
          </Text>
        ))}

        {isNew && !forcedTaskIdentityId && (
          <Field label="מקור המשימה">
            <View style={styles.chipRow}>
              <Pressable
                style={[styles.chip, taskOrigin === "new" && styles.chipSelected]}
                onPress={() => {
                  setTaskOrigin("new");
                  setPickedTaskIdentityId(null);
                }}
              >
                <Text style={styles.chipText}>משימה חדשה</Text>
              </Pressable>
              <Pressable
                style={[styles.chip, taskOrigin === "existing" && styles.chipSelected]}
                onPress={() => {
                  setTaskOrigin("existing");
                  openTaskLibraryPicker();
                }}
              >
                <Text style={styles.chipText}>משימה קיימת מהספרייה</Text>
              </Pressable>
            </View>
            {pickedTaskIdentityId && (
              <View style={styles.taskLibraryPickedRow}>
                <Text style={styles.hint}>המשימה מבוססת על הגדרות/היסטוריה קיימת -- ARC Behaviour, ARC Enjoy ו-ARC Play שלה יישמרו.</Text>
                <Pressable onPress={openTaskLibraryPicker}>
                  <Text style={styles.taskLibraryChangeLink}>החלפה</Text>
                </Pressable>
              </View>
            )}
          </Field>
        )}
        {/* ARC Strategy task, Stage 10: forcedTaskIdentityId means this strategic todo was already scheduled before -- the identity is reused silently, never re-offered as a choice (the mechanical guarantee against minting a second taskIdentityId for the same real-world action). */}
        {isNew && forcedTaskIdentityId && (
          <View style={styles.taskLibraryPickedRow}>
            <Text style={styles.hint}>המשימה מבוססת על משימה אסטרטגית שתוזמנה בעבר -- ARC Behaviour, ARC Enjoy ו-ARC Play שלה יישמרו.</Text>
          </View>
        )}

        <Field label="כותרת">
          <TextInput style={styles.textInput} value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} textAlign="right" />
        </Field>

        <Field label="סוג משימה">
          <View style={styles.chipRow}>
            <Pressable
              style={[styles.chip, draft.taskKind === "standard" && styles.chipSelected]}
              onPress={() => setDraft({ ...draft, taskKind: "standard" })}
            >
              <Text style={styles.chipText}>רגילה</Text>
            </Pressable>
            <Pressable
              style={[styles.chip, draft.taskKind === "manifest" && styles.chipSelected]}
              onPress={() => setDraft({ ...draft, taskKind: "manifest" })}
            >
              <Text style={styles.chipText}>Manifest</Text>
            </Pressable>
          </View>
        </Field>

        {draft.taskKind === "manifest" && (
          <>
            <Field label="מטרה ארוכת טווח">
              <TextInput
                style={styles.textInput}
                value={draft.manifestLongTermGoal}
                onChangeText={(manifestLongTermGoal) => setDraft({ ...draft, manifestLongTermGoal })}
                textAlign="right"
              />
            </Field>
            <Field label="התוצאה הרצויה">
              <TextInput
                style={styles.textInput}
                value={draft.manifestDesiredResult}
                onChangeText={(manifestDesiredResult) => setDraft({ ...draft, manifestDesiredResult })}
                textAlign="right"
              />
            </Field>
            <Field label="הזהות שתרצה לפתח">
              <TextInput
                style={styles.textInput}
                value={draft.manifestDesiredIdentity}
                onChangeText={(manifestDesiredIdentity) => setDraft({ ...draft, manifestDesiredIdentity })}
                textAlign="right"
              />
            </Field>
            <Field label="שפת הגוף המאפיינת את הזהות הרצויה">
              <TextInput
                style={styles.textInput}
                value={draft.manifestBodyLanguageDescription}
                onChangeText={(manifestBodyLanguageDescription) => setDraft({ ...draft, manifestBodyLanguageDescription })}
                textAlign="right"
                multiline
              />
            </Field>
          </>
        )}

        <Field label="תיאור (רשות)">
          <TextInput
            style={styles.textInput}
            value={draft.description}
            onChangeText={(description) => setDraft({ ...draft, description })}
            textAlign="right"
            multiline
          />
        </Field>

        <Field label="מיקום (רשות)">
          <TextInput style={styles.textInput} value={draft.location} onChangeText={(location) => setDraft({ ...draft, location })} textAlign="right" />
        </Field>

        <Field label="פעולה פיזית ראשונה">
          <TextInput
            style={styles.textInput}
            value={draft.firstAction}
            onChangeText={(firstAction) => setDraft({ ...draft, firstAction })}
            textAlign="right"
          />
        </Field>

        {/*
          Smart To-Do List task: a To-Do item has no fixed start time at
          all -- it lives only in the Flexible Daily Schedule's own
          "To-Do List" tab, where urgency/importance decide its priority
          order instead. Selecting it hides the scheduled-time field
          below and the recurrence block further down (a To-Do item is
          always one-off -- see arc/taskDraft.ts's buildTaskFromDraft).
        */}
        <Field label="סוג המשימה">
          <View style={styles.chipRow}>
            <Pressable style={[styles.chip, !draft.isTodoItem && styles.chipSelected]} onPress={() => setDraft({ ...draft, isTodoItem: false })}>
              <Text style={styles.chipText}>משימה מתוזמנת</Text>
            </Pressable>
            <Pressable style={[styles.chip, draft.isTodoItem && styles.chipSelected]} onPress={() => setDraft({ ...draft, isTodoItem: true, scheduledTime: "" })}>
              <Text style={styles.chipText}>משימת To-Do (בלי שעה קבועה)</Text>
            </Pressable>
          </View>
        </Field>

        {draft.isTodoItem && (
          <>
            <Field label="דחיפות (1 נמוך -- 10 גבוה)">
              <View style={styles.chipRow}>
                {TODO_RATING_VALUES.map((value) => (
                  <Pressable
                    key={value}
                    style={[styles.chip, draft.todoUrgency === String(value) && styles.chipSelected]}
                    onPress={() => setDraft({ ...draft, todoUrgency: String(value) })}
                  >
                    <Text style={styles.chipText}>{value}</Text>
                  </Pressable>
                ))}
              </View>
            </Field>

            <Field label="חשיבות (1 נמוך -- 10 גבוה)">
              <View style={styles.chipRow}>
                {TODO_RATING_VALUES.map((value) => (
                  <Pressable
                    key={value}
                    style={[styles.chip, draft.todoImportance === String(value) && styles.chipSelected]}
                    onPress={() => setDraft({ ...draft, todoImportance: String(value) })}
                  >
                    <Text style={styles.chipText}>{value}</Text>
                  </Pressable>
                ))}
              </View>
            </Field>

            <Field label="ניתן לפצל את המשימה למספר חלקים?">
              <View style={styles.chipRow}>
                <Pressable style={[styles.chip, draft.todoIsSplittable && styles.chipSelected]} onPress={() => setDraft({ ...draft, todoIsSplittable: true })}>
                  <Text style={styles.chipText}>ניתן לפצל</Text>
                </Pressable>
                <Pressable style={[styles.chip, !draft.todoIsSplittable && styles.chipSelected]} onPress={() => setDraft({ ...draft, todoIsSplittable: false })}>
                  <Text style={styles.chipText}>לא ניתן לפצל</Text>
                </Pressable>
              </View>
            </Field>
          </>
        )}

        {/*
          Proactive Support During Task LIVE task: see Task.taskIsOnPhone's
          own doc -- settable here regardless of isTodoItem (a To-Do item
          can be phone-based too), remembered and reused automatically the
          next time this same task runs; also live-toggleable in real time
          from Task LIVE itself (ActiveTaskScreen.tsx).
        */}
        <Field label="המשימה היא בטלפון">
          <View style={styles.chipRow}>
            <Pressable style={[styles.chip, draft.taskIsOnPhone && styles.chipSelected]} onPress={() => setDraft({ ...draft, taskIsOnPhone: true })}>
              <Text style={styles.chipText}>כן</Text>
            </Pressable>
            <Pressable style={[styles.chip, !draft.taskIsOnPhone && styles.chipSelected]} onPress={() => setDraft({ ...draft, taskIsOnPhone: false })}>
              <Text style={styles.chipText}>לא</Text>
            </Pressable>
          </View>
        </Field>

        {/*
          ARCHI -- Unified ARC Simplification, Stage 4: replaces the
          removed ARC Memory track (arc/arcGym.ts) with a plain
          behavioral reminder living directly on the Task -- see
          Task.actionTriggerText/actionReactionText/actionReminderEnabled's
          own doc in arc/tasks.ts. Both free-text fields are optional;
          the reminder toggle is meaningless (and left unselectable)
          while either is empty.
        */}
        <Field label="טריגר (רשות, לדוגמה: כשאני מרגיש צורך לפתוח את הטלפון)">
          <TextInput
            style={styles.textInput}
            value={draft.actionTriggerText ?? ""}
            onChangeText={(text) => setDraft({ ...draft, actionTriggerText: text.trim() ? text : null })}
            textAlign="right"
            placeholder="כשאני מרגיש צורך לפתוח את הטלפון בזמן הלימודים"
          />
        </Field>
        <Field label="הפעולה הרצויה בתגובה (רשות)">
          <TextInput
            style={styles.textInput}
            value={draft.actionReactionText ?? ""}
            onChangeText={(text) => setDraft({ ...draft, actionReactionText: text.trim() ? text : null })}
            textAlign="right"
            placeholder="אני מניח את הטלפון בצד וממשיך לקרוא"
          />
        </Field>
        {!!draft.actionTriggerText && !!draft.actionReactionText && (
          <Field label="להציג תזכורת בהתראה 5 דקות לפני תחילת המשימה">
            <View style={styles.chipRow}>
              <Pressable style={[styles.chip, draft.actionReminderEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, actionReminderEnabled: true })}>
                <Text style={styles.chipText}>כן</Text>
              </Pressable>
              <Pressable style={[styles.chip, !draft.actionReminderEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, actionReminderEnabled: false })}>
                <Text style={styles.chipText}>לא</Text>
              </Pressable>
            </View>
          </Field>
        )}

        {/*
          Action-Based Tasks task, section 3/9: available regardless of
          isTodoItem -- see TaskLinkedActionPicker's own doc. Picking any
          non-"none" kind also defaults taskIsOnPhone to true (section 3's
          own "treat like the existing 'the task is on the phone'
          mechanism to prevent unnecessary notifications during
          execution"), still editable afterward via the chip row above.
        */}
        <TaskLinkedActionPicker
          value={draft.linkedAction}
          onChange={(linkedAction) => setDraft({ ...draft, linkedAction, taskIsOnPhone: linkedAction && linkedAction.kind !== "none" ? true : draft.taskIsOnPhone })}
        />

        <Field label="תאריך מתוכנן (YYYY-MM-DD, רשות)">
          <TextInput
            style={styles.textInput}
            value={draft.scheduledDate}
            onChangeText={(scheduledDate) => setDraft({ ...draft, scheduledDate })}
            textAlign="right"
            placeholder="2026-01-15"
          />
          <Pressable style={styles.calendarLinkButton} onPress={() => setShowDateCalendar(true)}>
            <Text style={styles.calendarLinkButtonText}>בחירה מלוח שנה</Text>
          </Pressable>
        </Field>

        {!draft.isTodoItem && (
          <Field label="שעה מתוכננת (HH:MM, רשות)">
            <TextInput
              style={styles.textInput}
              value={draft.scheduledTime}
              onChangeText={(scheduledTime) => setDraft({ ...draft, scheduledTime })}
              textAlign="right"
              placeholder="09:30"
            />
          </Field>
        )}

        {!draft.stagesEnabled && (
          <Field label="משך מתוכנן בדקות (רשות)">
            <TextInput
              style={styles.textInput}
              value={draft.expectedDurationMinutes}
              onChangeText={(expectedDurationMinutes) => setDraft({ ...draft, expectedDurationMinutes })}
              textAlign="right"
              keyboardType="number-pad"
            />
          </Field>
        )}

        {/*
          Unified Task Stages task: an OPTIONAL breakdown of this task
          into up to three sequential action stages -- environmental
          trigger (optional), small action (optional), main action
          (always present once this is turned on at all). Turning
          stages OFF (the default, and every pre-existing task) hides
          this whole block and restores the plain single duration field
          above exactly as before this task. While stages are ON, the
          overall "משך מתוכנן" is the SUM of the stages' own durations
          (requirement 3's own worked example, 2+3+25=30) -- computed
          and saved automatically (arc/taskDraft.ts's buildTaskFromDraft),
          never a second, independently-editable number that could drift
          out of sync with the stages themselves.
        */}
        <Field label="פיצול המשימה לשלבי פעולה (רשות)">
          <View style={styles.chipRow}>
            <Pressable style={[styles.chip, !draft.stagesEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, stagesEnabled: false })}>
              <Text style={styles.chipText}>פעולה אחת (ללא שלבים)</Text>
            </Pressable>
            <Pressable style={[styles.chip, draft.stagesEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, stagesEnabled: true })}>
              <Text style={styles.chipText}>פיצול לשלבים</Text>
            </Pressable>
          </View>
        </Field>

        {draft.stagesEnabled && (
          <View style={styles.stagesBlock}>
            <View style={styles.stageCard}>
              <Text style={styles.stageCardTitle}>שלב 1: פעולה שיוצרת טריגר (רשות)</Text>
              <View style={styles.chipRow}>
                <Pressable style={[styles.chip, !draft.triggerEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, triggerEnabled: false })}>
                  <Text style={styles.chipText}>ללא</Text>
                </Pressable>
                <Pressable style={[styles.chip, draft.triggerEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, triggerEnabled: true })}>
                  <Text style={styles.chipText}>הוספת פעולת טריגר</Text>
                </Pressable>
              </View>
              {draft.triggerEnabled && (
                <>
                  <Field label="תיאור הפעולה">
                    <TextInput
                      style={styles.textInput}
                      value={draft.triggerDescription}
                      onChangeText={(triggerDescription) => setDraft({ ...draft, triggerDescription })}
                      textAlign="right"
                      placeholder="לדוגמה: לוקח את הספר ומניח אותו על השולחן"
                    />
                  </Field>
                  <Field label="התוצאה הסביבתית (רשות)">
                    <TextInput
                      style={styles.textInput}
                      value={draft.triggerCueDescription}
                      onChangeText={(triggerCueDescription) => setDraft({ ...draft, triggerCueDescription })}
                      textAlign="right"
                      placeholder="לדוגמה: הספר מונח על השולחן"
                    />
                  </Field>
                  <Field label="משך מתוכנן בדקות">
                    <TextInput
                      style={styles.textInput}
                      value={draft.triggerDurationMinutes}
                      onChangeText={(triggerDurationMinutes) => setDraft({ ...draft, triggerDurationMinutes })}
                      textAlign="right"
                      keyboardType="number-pad"
                    />
                  </Field>
                </>
              )}
            </View>

            <View style={styles.stageCard}>
              <Text style={styles.stageCardTitle}>שלב 2: פעולה קטנה (רשות)</Text>
              <View style={styles.chipRow}>
                <Pressable style={[styles.chip, !draft.smallEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, smallEnabled: false })}>
                  <Text style={styles.chipText}>ללא</Text>
                </Pressable>
                <Pressable style={[styles.chip, draft.smallEnabled && styles.chipSelected]} onPress={() => setDraft({ ...draft, smallEnabled: true })}>
                  <Text style={styles.chipText}>הוספת פעולה קטנה</Text>
                </Pressable>
              </View>
              {draft.smallEnabled && (
                <>
                  <Field label="תיאור הפעולה">
                    <TextInput
                      style={styles.textInput}
                      value={draft.smallDescription}
                      onChangeText={(smallDescription) => setDraft({ ...draft, smallDescription })}
                      textAlign="right"
                      placeholder="לדוגמה: פותח את הספר וקורא פסקה אחת"
                    />
                  </Field>
                  <Field label="משך מתוכנן בדקות">
                    <TextInput
                      style={styles.textInput}
                      value={draft.smallDurationMinutes}
                      onChangeText={(smallDurationMinutes) => setDraft({ ...draft, smallDurationMinutes })}
                      textAlign="right"
                      keyboardType="number-pad"
                    />
                  </Field>
                </>
              )}
            </View>

            <View style={styles.stageCard}>
              <Text style={styles.stageCardTitle}>שלב 3: פעולה מרכזית (חובה)</Text>
              <Field label="תיאור הפעולה">
                <TextInput
                  style={styles.textInput}
                  value={draft.mainDescription}
                  onChangeText={(mainDescription) => setDraft({ ...draft, mainDescription })}
                  textAlign="right"
                  placeholder="לדוגמה: ממשיך לקרוא את הספר"
                />
              </Field>
              <Field label="משך מתוכנן בדקות">
                <TextInput
                  style={styles.textInput}
                  value={draft.mainDurationMinutes}
                  onChangeText={(mainDurationMinutes) => setDraft({ ...draft, mainDurationMinutes })}
                  textAlign="right"
                  keyboardType="number-pad"
                />
              </Field>
            </View>

            <Text style={styles.hint}>{`משך כולל מחושב: ${resolveDraftStageTotalMinutes(draft)} דקות`}</Text>
          </View>
        )}

        {/* ARC-system upgrade task, Part 2: an OPTIONAL time window for
            ARC right before this task -- never required, never
            auto-added; "דילוג" (skipping it) never affects the task
            itself. */}
        <Field label="חלון ARC אופציונלי לפני המשימה (רשות)">
          <View style={styles.chipRow}>
            <Pressable style={[styles.chip, !draft.arcWindowMinutesBefore && styles.chipSelected]} onPress={() => setDraft({ ...draft, arcWindowMinutesBefore: "" })}>
              <Text style={styles.chipText}>ללא</Text>
            </Pressable>
            {["5", "10", "15"].map((minutes) => (
              <Pressable
                key={minutes}
                style={[styles.chip, draft.arcWindowMinutesBefore === minutes && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, arcWindowMinutesBefore: minutes })}
              >
                <Text style={styles.chipText}>{minutes} דק&apos;</Text>
              </Pressable>
            ))}
          </View>
        </Field>

        {/* ARCHI -- Weekly-Template To-Do Tasks task: a To-Do item may now be recurring too (arc/taskDraft.ts's own buildTaskFromDraft no longer forces it one-off) -- this block renders for every task, To-Do or fixed alike, so a recurring To-Do can live in the weekly template. Only scheduledTime (above) stays exclusively for fixed tasks. */}
        <Field label="חזרתיות">
          {/* ARC Strategy task, Stage 10: lockRecurrenceToOnce hides the toggle entirely -- a one-time strategic todo must never accidentally become a recurring task. draft.recurrenceKind was already "once" from createEmptyTaskDraft and is never changed here, so this is a mechanical enforcement, not just an omitted affordance. */}
          {!lockRecurrenceToOnce && (
            <View style={styles.chipRow}>
              <Pressable
                style={[styles.chip, draft.recurrenceKind === "once" && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, recurrenceKind: "once" })}
              >
                <Text style={styles.chipText}>חד-פעמית</Text>
              </Pressable>
              <Pressable
                style={[styles.chip, draft.recurrenceKind === "recurring" && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, recurrenceKind: "recurring" })}
              >
                <Text style={styles.chipText}>חזרתית</Text>
              </Pressable>
            </View>
          )}
          {draft.recurrenceKind === "recurring" && (
            <View style={styles.chipRow}>
              {RECURRENCE_DAY_LABELS.map((label, dayOfWeek) => (
                <Pressable
                  key={dayOfWeek}
                  style={[styles.chip, draft.recurrenceDays.includes(dayOfWeek) && styles.chipSelected]}
                  onPress={() => setDraft(toggleRecurrenceDayInDraft(draft, dayOfWeek))}
                >
                  <Text style={styles.chipText}>{label}</Text>
                </Pressable>
              ))}
              <Pressable
                style={[styles.chip, draft.recurrenceDays.length === 7 && styles.chipSelected]}
                onPress={() => setDraft(selectAllRecurrenceDaysInDraft(draft))}
              >
                <Text style={styles.chipText}>כל הימים</Text>
              </Pressable>
            </View>
          )}
        </Field>

        <Field label="תתי-משימות (רשות)">
          {draft.subtasks.map((subtask) => (
            <View key={subtask.id} style={styles.subtaskRow}>
              <Pressable onPress={() => setDraft(removeSubtaskFromDraft(draft, subtask.id))}>
                <Text style={styles.removeLink}>הסרה</Text>
              </Pressable>
              <Text style={styles.subtaskRowText}>{subtask.title}</Text>
            </View>
          ))}
          <View style={styles.addRow}>
            <Pressable
              style={styles.addButton}
              onPress={() => {
                setDraft(addSubtaskToDraft(draft, newSubtaskTitle));
                setNewSubtaskTitle("");
              }}
            >
              <Text style={styles.addButtonText}>הוספה</Text>
            </Pressable>
            <TextInput style={[styles.textInput, styles.flexInput]} value={newSubtaskTitle} onChangeText={setNewSubtaskTitle} textAlign="right" />
          </View>
        </Field>

        <Field label="סיבה לפעולה (רשות)">
          <TextInput style={styles.textInput} value={draft.reason} onChangeText={(reason) => setDraft({ ...draft, reason })} textAlign="right" />
        </Field>

        <Field label="ערך (רשות)">
          <TextInput style={styles.textInput} value={draft.value} onChangeText={(value) => setDraft({ ...draft, value })} textAlign="right" />
        </Field>

        <Field label="זהות (רשות)">
          <TextInput style={styles.textInput} value={draft.identity} onChangeText={(identity) => setDraft({ ...draft, identity })} textAlign="right" />
        </Field>

        <Field label="מצב תומך מועדף להכנה לפני המשימה (רשות)">
          <View style={styles.chipRow}>
            <Pressable
              style={[styles.chip, !draft.defaultSupportiveStateId && styles.chipSelected]}
              onPress={() => setDraft({ ...draft, defaultSupportiveStateId: "" })}
            >
              <Text style={styles.chipText}>ללא</Text>
            </Pressable>
            {PREPARATION_STATE_IDS.map((stateId) => (
              <Pressable
                key={stateId}
                style={[styles.chip, draft.defaultSupportiveStateId === stateId && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, defaultSupportiveStateId: stateId })}
              >
                <Text style={styles.chipText}>{PREPARATION_STATE_LABELS[stateId]}</Text>
              </Pressable>
            ))}
            {stateProfiles.map((profile) => (
              <Pressable
                key={profile.id}
                style={[styles.chip, draft.defaultSupportiveStateId === profile.id && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, defaultSupportiveStateId: profile.id })}
              >
                <Text style={styles.chipText}>{profile.name}</Text>
              </Pressable>
            ))}
          </View>
        </Field>

        {/* ARCHI -- Adaptive Task Execution & Emotional Persistence
            task, section 3: visually separate from the preparation-state
            field right above -- a per-task bank of "supportive
            feelings," each expandable to its own "internal actions."
            Always optional; never required to save; only available once
            the task has a real id (see this screen's own `!isNew` gate
            on "העברה לארכיון" above for the same reason). */}
        {!isNew && (
          <Field label="רגשות תומכים ופעולות פנימיות למשימה זו (רשות)">
            <Text style={styles.hint}>אפשר להגדיר כמה רגשות תומכים, ולכל רגש כמה פעולות פנימיות -- ישמשו את &quot;אני צריך פעולה תומכת&quot; בזמן אמת.</Text>
            {resolveFeelingsForTask(id, taskFeelingLinks, allFeelings).map((feeling) => {
              const isExpanded = expandedFeelingIds.has(feeling.id);
              const feelingActions = resolveActionsForFeeling(feeling.id, feelingActionLinks, allActions);
              return (
                <View key={feeling.id} style={styles.feelingCard}>
                  <View style={styles.feelingCardHeader}>
                    <Pressable onPress={() => handleRemoveTaskFeeling(feeling.id)}>
                      <Text style={styles.removeLink}>הסרה</Text>
                    </Pressable>
                    <Pressable style={styles.flexOne} onPress={() => toggleFeelingExpanded(feeling.id)}>
                      <Text style={styles.feelingCardTitle}>{feeling.label}</Text>
                    </Pressable>
                  </View>
                  {isExpanded && (
                    <View>
                      {feelingActions.map((action) => (
                        <View key={action.id} style={styles.subtaskRow}>
                          <Pressable onPress={() => handleRemoveInternalAction(feeling.id, action.id)}>
                            <Text style={styles.removeLink}>הסרה</Text>
                          </Pressable>
                          <Text style={styles.subtaskRowText}>{action.text}</Text>
                        </View>
                      ))}
                      <View style={styles.addRow}>
                        <Pressable style={styles.addButton} onPress={() => handleAddInternalAction(feeling.id)}>
                          <Text style={styles.addButtonText}>+ פעולה</Text>
                        </Pressable>
                        <TextInput
                          style={[styles.textInput, styles.flexInput]}
                          value={newActionDraftByFeeling[feeling.id] ?? ""}
                          onChangeText={(text) => setNewActionDraftByFeeling((prev) => ({ ...prev, [feeling.id]: text }))}
                          textAlign="right"
                          placeholder="פעולה פנימית חדשה"
                        />
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
            <View style={styles.addRow}>
              <Pressable style={styles.addButton} onPress={handleAddTaskFeeling}>
                <Text style={styles.addButtonText}>+ רגש</Text>
              </Pressable>
              <TextInput style={[styles.textInput, styles.flexInput]} value={newFeelingDraft} onChangeText={setNewFeelingDraft} textAlign="right" placeholder="רגש תומך חדש" />
            </View>
          </Field>
        )}

        <Field label="תרגול ARC מקושר (רשות)">
          <View style={styles.chipRow}>
            <Pressable
              style={[styles.chip, draft.linkedArcBuildId === null && styles.chipSelected]}
              onPress={() => setDraft({ ...draft, linkedArcBuildId: null })}
            >
              <Text style={styles.chipText}>ללא</Text>
            </Pressable>
            {arcBuilds.map((build) => (
              <Pressable
                key={build.id}
                style={[styles.chip, draft.linkedArcBuildId === build.id && styles.chipSelected]}
                onPress={() => setDraft({ ...draft, linkedArcBuildId: build.id })}
              >
                <Text style={styles.chipText}>{build.name}</Text>
              </Pressable>
            ))}
          </View>
        </Field>

        <Pressable style={styles.primaryButton} onPress={handleSave}>
          <Text style={styles.primaryButtonText}>{isNew ? "יצירת משימה" : "שמירת שינויים"}</Text>
        </Pressable>

        {!isNew && (
          <Pressable style={styles.archiveButton} onPress={() => setConfirmArchive(true)}>
            <Text style={styles.archiveButtonText}>העברה לארכיון</Text>
          </Pressable>
        )}
      </ScrollView>

      <Modal visible={confirmArchive} transparent animationType="fade" onRequestClose={() => setConfirmArchive(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>להעביר את המשימה לארכיון?</Text>
            <Text style={styles.hint}>המשימה תוסתר מהרשימות, אך לא תימחק -- ההיסטוריה שלה תישמר.</Text>
            <View style={styles.modalButtonRow}>
              <Pressable style={[styles.primaryButton, styles.modalButton, styles.archiveConfirmButton]} onPress={handleArchive}>
                <Text style={styles.primaryButtonText}>העברה לארכיון</Text>
              </Pressable>
              <Pressable style={styles.actionButton} onPress={() => setConfirmArchive(false)}>
                <Text style={styles.actionButtonText}>ביטול</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showTaskLibraryPicker} transparent animationType="fade" onRequestClose={handleCancelTaskLibraryPicker}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>בחירת משימה קיימת מהספרייה</Text>
            <TextInput
              style={styles.textInput}
              value={taskLibraryQuery}
              onChangeText={setTaskLibraryQuery}
              textAlign="right"
              placeholder="חיפוש לפי כותרת..."
            />
            <ScrollView style={styles.taskLibraryList}>
              {filterTaskIdentityLibrary(taskLibraryEntries, taskLibraryQuery).map((entry) => (
                <Pressable key={entry.taskIdentityId} style={styles.taskLibraryItem} onPress={() => void handlePickTaskIdentity(entry)}>
                  <Text style={styles.taskLibraryItemTitle}>{entry.representative.title}</Text>
                  <Text style={styles.taskLibraryItemHint}>
                    {entry.occurrenceCount > 1 ? `${entry.occurrenceCount} מופעים` : "מופע אחד"}
                  </Text>
                </Pressable>
              ))}
              {filterTaskIdentityLibrary(taskLibraryEntries, taskLibraryQuery).length === 0 && <Text style={styles.hint}>לא נמצאו משימות בספרייה.</Text>}
            </ScrollView>
            <View style={styles.modalButtonRow}>
              <Pressable style={styles.actionButton} onPress={handleCancelTaskLibraryPicker}>
                <Text style={styles.actionButtonText}>ביטול</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showDateCalendar} transparent animationType="fade" onRequestClose={() => setShowDateCalendar(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <MonthlyCalendar
              selectedDate={draft.scheduledDate || null}
              onSelectDate={(scheduledDate) => setDraft({ ...draft, scheduledDate })}
              onConfirm={() => setShowDateCalendar(false)}
              onCancel={() => setShowDateCalendar(false)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  stagesBlock: { marginTop: 4, marginBottom: 12 },
  stageCard: { backgroundColor: "#F5FAFD", borderRadius: 12, padding: 14, marginBottom: 12 },
  stageCardTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", color: "#0a7ea4", marginBottom: 8 },
  content: { padding: 20, gap: 4 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 16 },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  errorText: { color: "#b00020", textAlign: "right", fontSize: 14, marginBottom: 4 },
  fieldBlock: { marginBottom: 16 },
  fieldLabel: { fontSize: 14, fontWeight: "600", textAlign: "right", marginBottom: 6, color: "#444" },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 16 },
  flexInput: { flex: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  chip: { backgroundColor: "#E6F4FE", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  chipSelected: { backgroundColor: "#0a7ea4" },
  chipText: { color: "#0a7ea4", fontSize: 13 },
  feelingCard: { backgroundColor: "#F5FAFD", borderRadius: 10, padding: 10, marginBottom: 8 },
  feelingCardHeader: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8 },
  feelingCardTitle: { fontSize: 15, fontWeight: "600", textAlign: "right" },
  flexOne: { flex: 1 },
  subtaskRow: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, marginBottom: 6 },
  subtaskRowText: { fontSize: 15, textAlign: "right" },
  removeLink: { color: "#b00020", fontSize: 13 },
  addRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  addButton: { backgroundColor: "#0a7ea4", borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, justifyContent: "center" },
  addButtonText: { color: "#fff", fontWeight: "600" },
  primaryButton: { backgroundColor: "#0a7ea4", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 12 },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  archiveButton: { borderWidth: 1, borderColor: "#b00020", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 12 },
  archiveButtonText: { color: "#b00020", fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center", padding: 24 },
  modalCard: { backgroundColor: "#fff", borderRadius: 12, padding: 20, width: "100%" },
  modalTitle: { fontSize: 18, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  modalButtonRow: { flexDirection: "row-reverse", justifyContent: "flex-end", alignItems: "center", gap: 12, marginTop: 16 },
  modalButton: { flex: 0, marginTop: 0, paddingHorizontal: 20 },
  archiveConfirmButton: { backgroundColor: "#b00020" },
  actionButton: { paddingVertical: 6, paddingHorizontal: 10 },
  actionButtonText: { color: "#0a7ea4", fontSize: 14 },
  overrideCancelButton: { paddingVertical: 12, alignItems: "center", marginTop: 4 },
  overrideCancelButtonText: { color: "#555", fontSize: 15 },
  taskLibraryPickedRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 4 },
  taskLibraryChangeLink: { color: "#0a7ea4", fontSize: 14 },
  taskLibraryList: { maxHeight: 320, marginTop: 12 },
  taskLibraryItem: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#eee" },
  taskLibraryItemTitle: { fontSize: 15, fontWeight: "600", textAlign: "right" },
  taskLibraryItemHint: { fontSize: 12, color: "#888", textAlign: "right", marginTop: 2 },
  calendarLinkButton: { alignSelf: "flex-end", marginTop: 6 },
  calendarLinkButtonText: { color: "#0a7ea4", fontSize: 13, textDecorationLine: "underline" },
});
