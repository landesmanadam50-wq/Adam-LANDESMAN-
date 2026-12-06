import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/taskEditorScreen.test.ts
 *
 * Productivity roadmap, Stage H: source-text regression guard for the
 * full task creation/editing screen and its entry points. The pure
 * draft/validation logic is covered separately in arc/taskDraft.test.ts
 * -- this only checks wiring (routes registered, buttons present, the
 * same storage functions reused, never a parallel task store).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const editorScreen = readSource("build/TaskEditorScreen.tsx");
const editRoute = readSource("app/tasks/[id]/edit.tsx");
const layout = readSource("app/_layout.tsx");
const listScreen = readSource("build/TasksListScreen.tsx");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const todayScreen = readSource("build/TodayScreen.tsx");

test("the edit route is registered in app/_layout.tsx", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/\[id\]\/edit"/);
});

test("the edit route passes the id param straight through to TaskEditorScreen", () => {
  assert.match(editRoute, /from ["']\.\.\/\.\.\/\.\.\/build\/TaskEditorScreen\.tsx["']/);
  assert.ok(editRoute.includes("TaskEditorScreen id={id}"));
});

test("TaskEditorScreen saves through the SAME upsertTask as the quick-create path -- never a parallel task store", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?upsertTask[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
  // Productivity upgrade task, requirement 2: the saved record is first
  // reconciled for its own start-alarm notification (withStartNotification),
  // but it's still the SAME single upsertTask call on the result.
  assert.ok(editorScreen.includes("await upsertTask(withStartNotification)"));
});

test("TaskEditorScreen validates before saving and never saves when there are validation errors", () => {
  const saveIndex = editorScreen.indexOf("async function handleSave");
  const saveBody = editorScreen.slice(saveIndex, saveIndex + 400);
  assert.ok(saveBody.includes("validateTaskDraft(draft)"));
  assert.ok(saveBody.includes("if (validationErrors.length > 0) return;"));
});

test("Need ARC: Adaptive Habit Preparation & Task Support task, section 2: handleSave's own isNew path offers a confirm dialog to set up ARC Behaviour for the brand-new task, before the existing router.replace to /tasks/[id] -- accepting navigates to /tasks/[id]/arc-behaviour instead; declining (or editing an EXISTING task) keeps the exact existing navigation unchanged", () => {
  const saveIndex = editorScreen.indexOf("async function handleSave");
  const saveBody = editorScreen.slice(saveIndex, editorScreen.indexOf("\n  }", saveIndex));
  assert.ok(saveBody.includes("if (isNew) {"), "the confirm dialog must only ever show for a brand-new task");
  assert.ok(saveBody.includes('Alert.alert("הכנה רגשית למשימה"'));
  assert.ok(saveBody.includes('onPress: () => router.replace({ pathname: "/tasks/[id]", params: { id: saved.id } })'), "declining must keep today's exact existing navigation");
  assert.ok(saveBody.includes('onPress: () => router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: saved.id } })'), "accepting must navigate straight into ARC Behaviour for this task");
  assert.ok(saveBody.includes("return;"), "the isNew branch must return, never falling through to the plain navigation below it too");
  // The plain, unconditional navigation (an existing task's own save path) must still exist, unchanged, after the isNew branch.
  const afterIsNewIndex = saveBody.indexOf("return;\n    }");
  assert.ok(saveBody.slice(afterIsNewIndex).includes('router.replace({ pathname: "/tasks/[id]", params: { id: saved.id } });'));
});

test("TaskEditorScreen offers archive (arc/tasks.ts's archiveTask), never a hard delete, and only for an existing task", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?archiveTask[\s\S]*?\}\s*from\s*["']\.\.\/arc\/tasks\.ts["']/);
  assert.ok(editorScreen.includes("archiveTask(existingTask"));
  assert.ok(editorScreen.includes("{!isNew && ("), "the archive action must only render for an existing task, never while creating a new one");
});

test("Stage AD: archiving requires an explicit confirm step -- the archive button never calls handleArchive directly", () => {
  assert.ok(editorScreen.includes('onPress={() => setConfirmArchive(true)}'), "the visible archive button must only open a confirmation, never archive immediately on tap");
  assert.ok(editorScreen.includes("<Modal visible={confirmArchive}"));
  assert.ok(editorScreen.includes("onPress={handleArchive}"), "the modal's own confirm button is the only place handleArchive is actually wired to a press");
});

test("TaskEditorScreen offers linked ArcBuild as a deterministic pick from the trainee's own saved records, never a free-text id field", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?loadArcBuilds[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
  assert.ok(editorScreen.includes("arcBuilds.map((build)"));
});

// --- TaskIdentity Stage 2: "משימה חדשה" / "משימה קיימת" library picker ---

test("the task-origin toggle only renders for a brand-new task, never while editing an existing one, and never when ARC Strategy Stage 10's own forcedTaskIdentityId is set (the identity is reused silently instead)", () => {
  const fieldIndex = editorScreen.indexOf('<Field label="מקור המשימה">');
  assert.ok(fieldIndex >= 0);
  const gateIndex = editorScreen.lastIndexOf("{isNew && !forcedTaskIdentityId && (", fieldIndex);
  assert.ok(gateIndex >= 0 && fieldIndex - gateIndex < 60, "the toggle must be the first thing inside its own {isNew && !forcedTaskIdentityId && (...)} wrapper");
});

test("picking 'משימה קיימת' opens the library picker, loaded via resolveTaskIdentityLibrary(loadTasks()) -- never a second, parallel task store", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?resolveTaskIdentityLibrary[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskIdentityLibrary\.ts["']/);
  assert.match(editorScreen, /import\s*\{[\s\S]*?loadTasks[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
  const fnIndex = editorScreen.indexOf("async function openTaskLibraryPicker");
  const fnBody = editorScreen.slice(fnIndex, editorScreen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("await loadTasks()"));
  assert.ok(fnBody.includes("resolveTaskIdentityLibrary(tasks)"));
  assert.ok(fnBody.includes("setShowTaskLibraryPicker(true)"));
  assert.ok(editorScreen.includes('onPress={() => {\n                  setTaskOrigin("existing");\n                  openTaskLibraryPicker();\n                }}'));
});

test("the library picker is searchable (filterTaskIdentityLibrary) and picking an entry applies it via applyTaskIdentityToDraft, never taskDraftFromTask's own full instance round-trip", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?filterTaskIdentityLibrary[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskIdentityLibrary\.ts["']/);
  assert.ok(editorScreen.includes("filterTaskIdentityLibrary(taskLibraryEntries, taskLibraryQuery)"));
  const fnIndex = editorScreen.indexOf("function handlePickTaskIdentity");
  const fnBody = editorScreen.slice(fnIndex, editorScreen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("applyTaskIdentityToDraft(prev, entry.representative)"));
  assert.ok(fnBody.includes("setPickedTaskIdentityId(entry.taskIdentityId)"));
});

test("handleSave carries a picked library entry's taskIdentityId onto the new row's own base, spread last so it wins over the freshly generated default", () => {
  const saveIndex = editorScreen.indexOf("async function handleSave");
  const saveBody = editorScreen.slice(saveIndex, editorScreen.indexOf("const saved = buildTaskFromDraft", saveIndex));
  assert.ok(saveBody.includes("...(pickedTaskIdentityId ? { taskIdentityId: pickedTaskIdentityId } : {}),"));
});

test("TasksListScreen has a real Pressable to the full editor for a NEW task", () => {
  assert.match(listScreen, /pathname:\s*"\/tasks\/\[id\]\/edit",\s*params:\s*\{\s*id:\s*"new"\s*\}/);
});

test("ActiveTaskScreen has a real Pressable to the full editor for the current task", () => {
  assert.match(activeTaskScreen, /pathname:\s*"\/tasks\/\[id\]\/edit",\s*params:\s*\{\s*id:\s*task\.id\s*\}/);
});

test("TodayScreen's cards also link to the full editor", () => {
  assert.match(todayScreen, /pathname:\s*"\/tasks\/\[id\]\/edit",\s*params:\s*\{\s*id:\s*task\.id\s*\}/);
});

// --- Unified Task Stages task: the editor's own stage UI ---

test("the plain duration field is hidden once stages are enabled -- the two are never shown/editable at the same time", () => {
  assert.match(editorScreen, /\{!draft\.stagesEnabled && \(/);
});

test("all three named stages are editable, trigger/small each with their own enable toggle, main always shown once stages are on", () => {
  assert.ok(editorScreen.includes("שלב 1: פעולה שיוצרת טריגר"));
  assert.ok(editorScreen.includes("draft.triggerEnabled"));
  assert.ok(editorScreen.includes("שלב 2: פעולה קטנה"));
  assert.ok(editorScreen.includes("draft.smallEnabled"));
  assert.ok(editorScreen.includes("שלב 3: פעולה מרכזית"));
  assert.ok(editorScreen.includes("draft.mainDescription"));
  assert.ok(editorScreen.includes("draft.mainDurationMinutes"));
});

test("the trigger stage offers its own optional environmental-cue field, separate from its action description", () => {
  assert.ok(editorScreen.includes("draft.triggerCueDescription"));
  assert.ok(editorScreen.includes("התוצאה הסביבתית"));
});

test("a live computed total is shown while stages are enabled, via the one shared resolveDraftStageTotalMinutes helper -- never a second, independently-typed total", () => {
  assert.ok(editorScreen.includes("resolveDraftStageTotalMinutes(draft)"));
});

// --- Multi-Day Task Scheduling task: Select Multiple Weekdays ---

test("all seven weekdays (Sunday..Saturday) are shown as independently toggleable chips, reusing toggleRecurrenceDayInDraft -- multi-selection, never a single-choice picker", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?toggleRecurrenceDayInDraft[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskDraft\.ts["']/);
  assert.ok(editorScreen.includes("RECURRENCE_DAY_LABELS.map((label, dayOfWeek)"));
  assert.ok(editorScreen.includes("draft.recurrenceDays.includes(dayOfWeek) && styles.chipSelected"));
  assert.ok(editorScreen.includes("onPress={() => setDraft(toggleRecurrenceDayInDraft(draft, dayOfWeek))}"));
  const labelsMatch = editorScreen.match(/const RECURRENCE_DAY_LABELS = \[([^\]]+)\];/);
  assert.ok(labelsMatch);
  assert.equal(labelsMatch![1].split(",").length, 7, "exactly seven weekday labels, Sunday through Saturday");
});

test("a 'select all days' chip is offered alongside the seven weekday chips, reusing selectAllRecurrenceDaysInDraft (never a separate per-weekday duplicate-task mechanism)", () => {
  assert.match(editorScreen, /import\s*\{[\s\S]*?selectAllRecurrenceDaysInDraft[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskDraft\.ts["']/);
  assert.ok(editorScreen.includes("onPress={() => setDraft(selectAllRecurrenceDaysInDraft(draft))}"));
  assert.ok(editorScreen.includes("draft.recurrenceDays.length === 7 && styles.chipSelected"), "the 'select all' chip itself reflects whether all seven days are already selected");
});

test("the weekday chips (and the select-all chip) only render while this task is recurring -- a one-time task never shows a weekday picker", () => {
  const recurrenceFieldIndex = editorScreen.indexOf('<Field label="חזרתיות">');
  const fieldBody = editorScreen.slice(recurrenceFieldIndex, editorScreen.indexOf("</Field>", recurrenceFieldIndex));
  assert.match(fieldBody, /\{draft\.recurrenceKind === "recurring" && \(/);
});

test("reopening an existing recurring task's editor shows its already-saved weekdays -- taskDraftFromTask (loaded by reload()) is the only source of the initial selection, never a blank/reset one", () => {
  const reloadIndex = editorScreen.indexOf("const reload = useCallback");
  const reloadBody = editorScreen.slice(reloadIndex, reloadIndex + 1000);
  assert.ok(reloadBody.includes("setDraft(taskDraftFromTask(task))"));
});

// --- Smart To-Do List task: TaskEditorScreen's task-type toggle + urgency/importance/splittable UI ---

test("a 'סוג המשימה' chip pair lets the trainee choose scheduled task vs. To-Do item, and choosing To-Do clears any scheduledTime already on the draft", () => {
  const fieldIndex = editorScreen.indexOf('<Field label="סוג המשימה">');
  assert.ok(fieldIndex >= 0);
  const fieldBody = editorScreen.slice(fieldIndex, editorScreen.indexOf("</Field>", fieldIndex));
  assert.ok(fieldBody.includes("setDraft({ ...draft, isTodoItem: false })"));
  assert.ok(fieldBody.includes('setDraft({ ...draft, isTodoItem: true, scheduledTime: "" })'));
});

test("the urgency and importance chip rows (1-10, shared TODO_RATING_VALUES scale) only render while draft.isTodoItem is on", () => {
  const todoBlockIndex = editorScreen.indexOf("{draft.isTodoItem && (");
  assert.ok(todoBlockIndex >= 0);
  const todoBlockBody = editorScreen.slice(todoBlockIndex, editorScreen.indexOf("ניתן לפצל את המשימה", todoBlockIndex));
  assert.match(editorScreen, /const TODO_RATING_VALUES = \[1, 2, 3, 4, 5, 6, 7, 8, 9, 10\];/);
  assert.ok(todoBlockBody.includes('<Field label="דחיפות (1 נמוך -- 10 גבוה)">'));
  assert.ok(todoBlockBody.includes('<Field label="חשיבות (1 נמוך -- 10 גבוה)">'));
  assert.ok(todoBlockBody.includes("TODO_RATING_VALUES.map((value)"));
  assert.ok(todoBlockBody.includes('setDraft({ ...draft, todoUrgency: String(value) })'));
  assert.ok(todoBlockBody.includes('setDraft({ ...draft, todoImportance: String(value) })'));
});

test("a splittable/not-splittable chip pair for a To-Do item toggles draft.todoIsSplittable, also gated on draft.isTodoItem", () => {
  const fieldIndex = editorScreen.indexOf('<Field label="ניתן לפצל את המשימה למספר חלקים?">');
  assert.ok(fieldIndex >= 0);
  const fieldBody = editorScreen.slice(fieldIndex, editorScreen.indexOf("</Field>", fieldIndex));
  assert.ok(fieldBody.includes("setDraft({ ...draft, todoIsSplittable: true })"));
  assert.ok(fieldBody.includes("setDraft({ ...draft, todoIsSplittable: false })"));
  const gateIndex = editorScreen.lastIndexOf("{draft.isTodoItem && (", fieldIndex);
  assert.ok(gateIndex >= 0 && gateIndex < fieldIndex, "the splittable field must sit inside the same {draft.isTodoItem && (...)} block as the rating fields, not a separate ungated one");
});

test("the scheduled-time field is hidden for a To-Do item -- a To-Do item never carries a fixed start time in the editor UI", () => {
  const fieldIndex = editorScreen.indexOf('<Field label="שעה מתוכננת (HH:MM, רשות)">');
  assert.ok(fieldIndex >= 0);
  const gateIndex = editorScreen.lastIndexOf("{!draft.isTodoItem && (", fieldIndex);
  assert.ok(gateIndex >= 0 && gateIndex < fieldIndex && fieldIndex - gateIndex < 80, "the scheduled-time field must be the first thing inside its own {!draft.isTodoItem && (...)} wrapper");
});

test("Weekly-Template To-Do Tasks task: the recurrence ('חזרתיות') field is NO LONGER hidden for a To-Do item -- a To-Do can now be weekly-recurring and interleaved into the fixed weekly template, per arc/taskDraft.ts's own buildTaskFromDraft, which honors the draft's recurrenceKind/recurrenceDays regardless of isTodoItem", () => {
  const fieldIndex = editorScreen.indexOf('<Field label="חזרתיות">');
  assert.ok(fieldIndex >= 0);
  const gateIndex = editorScreen.lastIndexOf("{!draft.isTodoItem && (", fieldIndex);
  assert.ok(
    gateIndex === -1 || fieldIndex - gateIndex > 80,
    "the recurrence field must render unconditionally, never wrapped in its own {!draft.isTodoItem && (...)} gate"
  );
});

test("the scheduledTime field itself stays exclusively for fixed (non-To-Do) tasks -- a To-Do item never gets a mandatory start time, even while recurring", () => {
  const timeFieldIndex = editorScreen.indexOf('value={draft.scheduledTime}');
  assert.ok(timeFieldIndex >= 0);
  const gateIndex = editorScreen.lastIndexOf("{!draft.isTodoItem && (", timeFieldIndex);
  assert.ok(gateIndex >= 0 && gateIndex < timeFieldIndex && timeFieldIndex - gateIndex < 200, "the scheduledTime input must still be gated behind {!draft.isTodoItem && (...)}");
});
