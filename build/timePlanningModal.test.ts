import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/timePlanningModal.test.ts
 *
 * Smart To-Do List task, section 4: source-text regression guard for
 * build/TimePlanningModal.tsx (the "תכנון זמן" popup -- never a new
 * planning screen) and its wiring into build/FlexibleDailyScreen.tsx.
 * The pure To-Do ordering/reorder/resort/suggestion logic is covered
 * directly in arc/todoList.test.ts; this file only checks the popup's
 * two-tab structure, that it reuses the SAME existing mutation paths
 * (never a parallel persistence mechanism), and that FlexibleDailyScreen
 * wires its own already-held scheduled/todoEntries state into it rather
 * than letting the modal recompute either derivation itself.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const modal = readSource("build/TimePlanningModal.tsx");
const screen = readSource("build/FlexibleDailyScreen.tsx");
// Floating Overlay Restructure task, Stage 2: handleSaveScheduledRow's
// own persistence (and todoEntries/scheduled's own core data loading)
// moved out into this shared, host-agnostic controller.
const controllerSource = readSource("live/components/useFlexibleDayController.ts");

test("the popup offers exactly the two required tabs: To-Do List and משימות מתוזמנות", () => {
  assert.ok(modal.includes('<Text style={styles.tabChipText}>To-Do List</Text>') || modal.includes("To-Do List"));
  assert.ok(modal.includes("משימות מתוזמנות"));
  assert.ok(modal.includes('useState<"todo" | "scheduled">("todo")'));
});

test("required test 4: each To-Do row shows a clear ordinal number, computed from resolveEffectiveTodoOrder's own output -- never the raw unsorted list", () => {
  assert.ok(modal.includes("import { resolveEffectiveTodoOrder, reorderTodoEntry, resolveResortByRating } from \"../arc/todoList.ts\";"));
  assert.ok(modal.includes("const orderedTodoEntries = resolveEffectiveTodoOrder(todoEntries);"));
  assert.ok(modal.includes("orderedTodoEntries.map((entry, position)"));
  assert.ok(modal.includes("{position + 1}."));
});

test("urgency/importance sort before importance/urgency never combine into one score -- the sort itself lives in arc/todoList.ts's compareTodoPriority, never duplicated here", () => {
  assert.ok(!modal.includes("todoUrgency + todoImportance"), "the modal must never combine urgency+importance into a single score");
  assert.ok(!modal.includes("todoUrgency * "), "the modal must never weight urgency into a combined score");
});

test("manual reorder (▲/▼) persists via reorderTodoEntry + upsertTask's own todoOrder field -- never a separate override record", () => {
  const fnIndex = modal.indexOf("async function handleReorderTodo");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("reorderTodoEntry(todoEntries, taskId, direction)"));
  assert.ok(fnBody.includes("upsertTask({ ...task, todoOrder: result.todoOrder })"));
});

test("required test 3 (re-sync by rating): the 'סדר מחדש לפי דירוג' button calls resolveResortByRating and clears todoOrder back to null for every entry, never deleting/recreating a task", () => {
  assert.ok(modal.includes("סדר מחדש לפי דירוג"));
  const fnIndex = modal.indexOf("async function handleResortByRating");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("resolveResortByRating(todoEntries)"));
  assert.ok(fnBody.includes("upsertTask({ ...task, todoOrder: null })"));
});

test("inline urgency/importance editing persists immediately via plain upsertTask on the SAME task -- not a batched draft", () => {
  const fnIndex = modal.indexOf("async function handleSetTodoRating");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("upsertTask({ ...task, [field]: value })"));
});

test("deleting a To-Do item goes through the SAME deleteTask (never a soft-remove-only path) and reconciles alarms, matching the screen's own existing handleRemoveForToday convention", () => {
  const fnIndex = modal.indexOf("async function handleDeleteTodo");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("await deleteTask(taskId);"));
  assert.ok(fnBody.includes("await reconcileTaskAlarms();"));
});

test("the inline add-form creates a real one-off isTodoItem Task for THIS date via createEmptyTask + upsertTask -- never a second, parallel To-Do entity", () => {
  const fnIndex = modal.indexOf("async function handleAddTodo");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("createEmptyTask(generateTaskId(), title, title, now)"));
  assert.ok(fnBody.includes("isTodoItem: true, scheduledDate: dateLocal"));
  assert.ok(fnBody.includes("await upsertTask(task);"));
});

test("Tab 2 (scheduled) renders from the `scheduled` PROP directly -- the modal never recomputes resolveDailyPlan/applyScheduleMode itself, avoiding a second competing derivation of the same plan", () => {
  assert.ok(!modal.includes("resolveDailyPlan("), "TimePlanningModal must never call resolveDailyPlan itself");
  assert.ok(!modal.includes("applyScheduleMode("), "TimePlanningModal must never call applyScheduleMode itself");
  assert.ok(modal.includes("{scheduled.map((entry) => {"));
});

// Floating Overlay Restructure task, Stage 2: the persistence itself
// now lives in live/components/useFlexibleDayController.ts's own
// retimeScheduledEntry (the ONLY inline duration/time editor for a
// scheduled entry) -- this modal's own handleSaveScheduledRow is a
// thin wrapper that calls it and surfaces its one validation error.
test("a scheduled-task edit uses the EXACT same mutation path FlexibleDailyScreen's own editing already relies on: buildTaskOccurrenceOverride+upsertTaskOccurrenceOverrideEntry for a weekly-origin entry, plain upsertTask for a oneoff one -- zero new persistence logic", () => {
  const fnIndex = controllerSource.indexOf("export async function retimeScheduledEntry(");
  const fnBody = controllerSource.slice(fnIndex, fnIndex + 1400);
  assert.ok(fnBody.includes('entry.origin === "weekly"'));
  assert.ok(fnBody.includes("buildTaskOccurrenceOverride(entry.task, entry.occurrenceDateLocal, existingOverride, { scheduledTime, expectedDurationMinutes, timeIsManual: true }, now)"));
  assert.ok(fnBody.includes("upsertTaskOccurrenceOverrideEntry("));
  assert.ok(fnBody.includes("await upsertTask({ ...task, scheduledTime, expectedDurationMinutes });"));
  const modalFnIndex = modal.indexOf("async function handleSaveScheduledRow");
  const modalFnBody = modal.slice(modalFnIndex, modal.indexOf("\n  }", modalFnIndex));
  assert.ok(modalFnBody.includes("await retimeScheduledEntry(entry, draft)"));
});

test("a scheduled-task edit made here is scoped to THIS ONE DATE -- it is the same per-occurrence override record every other edit on this screen already writes, never a change to the Fixed Weekly Routine template", () => {
  const fnIndex = controllerSource.indexOf("export async function retimeScheduledEntry(");
  const fnBody = controllerSource.slice(fnIndex, fnIndex + 1400);
  assert.ok(fnBody.includes("entry.occurrenceDateLocal"));
});

test("every row action calls onChanged() immediately (so the parent re-derives scheduled/todoEntries and this modal re-renders from fresh props) -- the modal itself never holds its own stale local copy of either list", () => {
  assert.ok(!modal.includes("useState<ScheduledPlanEntry"), "the modal must not keep its own local copy of the scheduled list");
  assert.ok(!modal.includes("useState<TodoPlanEntry"), "the modal must not keep its own local copy of the todo list");
  const onChangedCalls = modal.match(/onChanged\(\);/g) ?? [];
  assert.ok(onChangedCalls.length >= 7, "every mutating handler should call onChanged()");
});

// Floating Overlay Restructure task, Stage 2: todoEntries' own loading
// now lives in the shared controller's loadFlexibleDayCore; this
// screen holds it via useFlexibleDayController and passes it down as
// a prop exactly as before -- still one source, never recomputed
// inside the modal.
test("FlexibleDailyScreen imports resolveTodoList and holds its own todoEntries state, computed in reload() from the SAME tasks it already loaded -- one source, passed down as a prop, never recomputed inside the modal", () => {
  assert.match(controllerSource, /import\s*\{[^}]*\bresolveTodoList\b[^}]*\}\s*from\s*["']\.\.\/\.\.\/arc\/todoList\.ts["']/);
  assert.ok(screen.includes("const controller = useFlexibleDayController(dateLocal);"));
  assert.ok(screen.includes("todoEntries"));
  const coreFnIndex = controllerSource.indexOf("export async function loadFlexibleDayCore");
  const coreFnBody = controllerSource.slice(coreFnIndex, coreFnIndex + 1200);
  assert.ok(coreFnBody.includes("resolveTodoList(tasks, overrides, dateLocal, dateObj)"));
});

test("the popup opens from the SAME pre-existing '⏱️ תכנון הזמן שלי' time-planning card, right beside its own pre-existing timer-start button -- 'התחל תכנון' is never removed", () => {
  const cardIndex = screen.indexOf("⏱️ תכנון הזמן שלי");
  assert.ok(cardIndex >= 0);
  const cardBody = screen.slice(cardIndex, cardIndex + 1600);
  assert.ok(cardBody.includes("התחל תכנון"));
  assert.ok(cardBody.includes("onPress={handleStartTimePlanning}"));
  assert.ok(cardBody.includes("onPress={() => setTimePlanningModalVisible(true)}"));
});

test("TimePlanningModal is rendered with the screen's own scheduled/todoEntries state, and closing it reloads so the main list reflects any Tab 2 edit right away", () => {
  const renderIndex = screen.indexOf("<TimePlanningModal");
  assert.ok(renderIndex >= 0);
  const renderBody = screen.slice(renderIndex, screen.indexOf("/>", renderIndex));
  assert.ok(renderBody.includes("scheduled={scheduled}"));
  assert.ok(renderBody.includes("todoEntries={todoEntries}"));
  assert.ok(renderBody.includes("onChanged={reload}"));
  assert.ok(renderBody.includes("setTimePlanningModalVisible(false);"));
  assert.ok(renderBody.includes("reload();"));
});

test("required: a clear '+ הוסף משימה מתוזמנת' button is rendered in the 'משימות מתוזמנות' tab, unconditionally -- it shows even when scheduled.length === 0, since it sits above the empty-state hint and the list, never inside either", () => {
  assert.ok(modal.includes("+ הוסף משימה מתוזמנת"));
  const tabBodyStart = modal.indexOf(") : (");
  const addButtonIndex = modal.indexOf("styles.addScheduledButton", tabBodyStart);
  const hintIndex = modal.indexOf("אין משימות מתוזמנות לתאריך הזה", tabBodyStart);
  assert.ok(addButtonIndex !== -1 && hintIndex !== -1 && addButtonIndex < hintIndex, "the add button must render BEFORE the empty-state hint, so it is never conditioned on scheduled.length");
});

test("required: the add button opens the SAME full task editor (/tasks/[id]/edit, id=\"new\") the pre-existing '+ משימה' quick action on FlexibleDailyScreen already uses for this date -- never a second, cut-down creation form inside the modal", () => {
  const fnIndex = modal.indexOf("function handleAddScheduledTask()");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]/edit", params: { id: "new", scheduledDate: dateLocal } });'));
});

test("required: adding a scheduled task never closes the modal itself -- onClose/setTimePlanningModalVisible is never called from the add handler, so the SAME modal (still open, re-fed by the parent's own reload on refocus) shows the new task immediately on return, with no extra tap to reopen anything", () => {
  const fnIndex = modal.indexOf("function handleAddScheduledTask()");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes("onClose"));
});

test("required test 5 (remove a scheduled task): a weekly-origin entry is marked removed for THIS ONE DATE ONLY via markTaskOccurrenceRemoved (never touching the Fixed Weekly Routine template), while a oneoff entry is deleted outright -- the exact same remove primitive FlexibleDailyScreen's own handleRemoveForToday already uses", () => {
  // Floating Overlay Restructure task, Stage 2: buildTaskOccurrenceOverride/
  // findTaskOccurrenceOverride moved out of this modal's own imports
  // (now only needed by the shared retimeScheduledEntry in
  // live/components/useFlexibleDayController.ts) -- markTaskOccurrenceRemoved
  // stays, still used directly by handleRemoveScheduled below.
  assert.ok(modal.includes('import { markTaskOccurrenceRemoved } from "../arc/taskOccurrenceOverride.ts";'));
  const fnIndex = modal.indexOf("async function handleRemoveScheduled(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('entry.origin === "weekly"'));
  assert.ok(fnBody.includes("markTaskOccurrenceRemoved(entry.task, entry.occurrenceDateLocal, overrides, new Date().toISOString())"));
  assert.ok(fnBody.includes("await deleteTask(entry.task.id);"));
  assert.ok(fnBody.includes("await reconcileTaskAlarms();"));
  assert.ok(fnBody.includes("onChanged();"));
});

test("removing a scheduled task is confirmed first, with wording that makes the weekly-vs-oneoff distinction explicit to the trainee", () => {
  const fnIndex = modal.indexOf("function confirmRemoveScheduled(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('"המשימה תוסר מהיום הזה בלבד -- השבוע הקבוע לא ישתנה."'));
  assert.ok(fnBody.includes('"המשימה תימחק."'));
  assert.ok(fnBody.includes('Alert.alert("הסרת משימה"'));
});

test("every scheduled row offers both שמור (save the inline time/duration edit) and הסר (remove), so the tab is a complete add/edit/remove surface for scheduled tasks, not just an editor for tasks that already exist", () => {
  const scheduledMapIndex = modal.indexOf("{scheduled.map((entry) => {");
  const rowBody = modal.slice(scheduledMapIndex, modal.indexOf("})}", scheduledMapIndex));
  assert.ok(rowBody.includes("onPress={() => handleSaveScheduledRow(entry)}"));
  assert.ok(rowBody.includes("onPress={() => confirmRemoveScheduled(entry)}"));
});

test("required (To-Do Bank task): the To-Do tab offers a '+ הוסף מהמאגר' button that places a bank item onto THIS date as an ordinary To-Do Task plus a pure todoBankItemId back-reference -- never urgency/importance/duration copied from or written back onto the bank item itself", () => {
  assert.ok(modal.includes('import { listActiveTodoBankItems } from "../arc/todoBank.ts";'));
  assert.ok(modal.includes('onPress={() => setShowBankPicker((shown) => !shown)}'));
  assert.ok(modal.includes("+ הוסף מהמאגר"));
  const fnIndex = modal.indexOf("async function handleAddFromBank(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", modal.indexOf("await upsertTask(task);", fnIndex)));
  assert.ok(fnBody.includes("isTodoItem: true,"));
  assert.ok(fnBody.includes("scheduledDate: dateLocal,"));
  assert.ok(fnBody.includes("todoBankItemId: bankItem.id,"));
  assert.ok(fnBody.includes("await upsertTask(task);"));
  assert.ok(!fnBody.includes("todoUrgency"), "a fresh placement never copies/sets urgency from the bank item -- it keeps the default, same as any other new to-do");
});

test("required (Build/To-Do Action-Type Integration task, requirement 4): placing a bank item onto a day ALSO carries its own linkedAction onto the fresh day-occurrence Task -- unlike urgency/importance/duration, this IS configuration meant to transfer", () => {
  const fnIndex = modal.indexOf("async function handleAddFromBank(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", modal.indexOf("await upsertTask(task);", fnIndex)));
  assert.ok(fnBody.includes("linkedAction: bankItem.linkedAction,"));
});

test("required (To-Do Bank task): the bank picker lists only ACTIVE (non-archived) bank items, via listActiveTodoBankItems -- never the raw unfiltered list", () => {
  assert.ok(modal.includes("listActiveTodoBankItems(bankItems).map((bankItem) =>"));
});

test("TaskIdentity Stage 2: the To-Do tab also offers a separate '+ הוסף מהספרייה' affordance, a second independent list from the bank picker, reusing resolveTaskIdentityLibrary/filterTaskIdentityLibrary -- never merged with arc/todoBank.ts's own bank", () => {
  assert.match(modal, /import\s*\{[\s\S]*?filterTaskIdentityLibrary[\s\S]*?resolveTaskIdentityLibrary[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskIdentityLibrary\.ts["']/);
  assert.ok(modal.includes('onPress={() => setShowTaskLibraryPicker((shown) => !shown)}'));
  assert.ok(modal.includes("+ הוסף מהספרייה"));
  assert.ok(modal.includes("filterTaskIdentityLibrary(taskLibraryEntries, taskLibraryQuery)"));
});

test("handleAddFromTaskLibrary places a fresh To-Do row for THIS date, carrying the picked entry's own taskIdentityId via applyTaskIdentityToDraft + buildTaskFromDraft -- reusing the same pipeline TaskEditorScreen's own library picker uses, never a duplicated field-copying mechanism", () => {
  const fnIndex = modal.indexOf("async function handleAddFromTaskLibrary(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("applyTaskIdentityToDraft({ ...createEmptyTaskDraft(), isTodoItem: true, scheduledDate: dateLocal }, entry.representative)"));
  assert.ok(fnBody.includes("taskIdentityId: entry.taskIdentityId"));
  assert.ok(fnBody.includes("buildTaskFromDraft(draft, base, now)"));
  assert.ok(fnBody.includes("await upsertTask(task);"));
});

test("Build/To-Do Action-Type Integration task, requirement 6: the inline To-Do edit block mounts the exact same TaskLinkedActionPicker component every other task's editor already uses, bound directly to entry.task.linkedAction -- never a second, To-Do-specific picker", () => {
  assert.ok(modal.includes('import TaskLinkedActionPicker from "../live/components/TaskLinkedActionPicker.tsx";'));
  assert.ok(modal.includes("<TaskLinkedActionPicker"));
  assert.ok(modal.includes("value={entry.task.linkedAction}"));
  assert.ok(modal.includes("onChange={(linkedAction) => handleSetTodoLinkedAction(entry.task.id, linkedAction)}"));
});

test("handleSetTodoLinkedAction persists via plain upsertTask on the SAME task (never a batched draft), auto-defaults taskIsOnPhone to true for a non-'none' kind (mirroring TaskEditorScreen's own onChange)", () => {
  const fnIndex = modal.indexOf("async function handleSetTodoLinkedAction(");
  const fnBody = modal.slice(fnIndex, modal.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('await upsertTask({ ...task, linkedAction, taskIsOnPhone: linkedAction && linkedAction.kind !== "none" ? true : task.taskIsOnPhone });'));
  assert.ok(fnBody.includes("onChanged();"));
});

// Unified ARC Simplification: ARC Memory is removed, so the
// handleSetTodoLinkedMemoryExercises chip row no longer exists here.
test("handleSetTodoLinkedMemoryExercises/the ARC Memory chip row are fully removed from this popup", () => {
  assert.ok(!modal.includes("handleSetTodoLinkedMemoryExercises"));
  assert.ok(!modal.includes("loadArcGymMemoryExercises"));
  assert.ok(!modal.includes("linkedArcGymMemoryExerciseIds"));
});

test("required: each To-Do row in this popup offers its own direct 'התחל' start button -- closing the modal and navigating straight to the task with autoStart=1, the SAME redirect every other To-Do start entry point already uses, never a second/competing start path", () => {
  assert.ok(modal.includes('router.push({ pathname: "/tasks/[id]", params: { id: entry.task.id, autoStart: "1" } });'));
  const rowIndex = modal.indexOf("<View style={styles.todoActionsRow}>");
  const rowBody = modal.slice(rowIndex, modal.indexOf("<Pressable style={styles.entryActionButton} onPress={() => setEditingTodoId", rowIndex));
  assert.ok(rowBody.includes("onClose();"), "closes the popup before navigating away, exactly like every other full-screen navigation this modal triggers");
  assert.ok(rowBody.includes("<Text style={styles.entryActionText}>התחל</Text>"));
});
