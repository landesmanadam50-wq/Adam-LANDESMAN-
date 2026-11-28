import test from "node:test";
import assert from "node:assert/strict";

import { createEmptyTask } from "./tasks.ts";
import type { Task } from "./tasks.ts";
import { createTaskOccurrenceCompletion } from "./taskOccurrence.ts";
import { buildTaskOccurrenceOverride } from "./taskOccurrenceOverride.ts";
import {
  listWeekOneTimeEvents,
  reorderWeeklyTask,
  resetDayOccurrenceOverrides,
  resetWeekCompletions,
  resetWeekOccurrenceOverrides,
  resolveWeekDates,
  resolveWeekStartLocalDate,
  resolveWeeklyRoutineByDay,
  resolveWeeklyRoutineWovenByDay,
  WEEKDAY_LABELS_HE,
} from "./weeklyRoutine.ts";
import { TODO_PIN_START_OF_DAY } from "./todoList.ts";

const NOW = "2026-01-01T00:00:00.000Z";

function recurringTask(id: string, title: string, daysOfWeek: number[], overrides: Partial<Task> = {}): Task {
  return { ...createEmptyTask(id, title, "להתחיל", NOW), recurrence: { kind: "recurring", daysOfWeek }, ...overrides };
}

function recurringTodoTask(id: string, title: string, daysOfWeek: number[], overrides: Partial<Task> = {}): Task {
  return { ...recurringTask(id, title, daysOfWeek), isTodoItem: true, scheduledTime: null, ...overrides };
}

test("WEEKDAY_LABELS_HE has exactly 7 entries, Sunday through Saturday", () => {
  assert.equal(WEEKDAY_LABELS_HE.length, 7);
  assert.equal(WEEKDAY_LABELS_HE[0], "ראשון");
  assert.equal(WEEKDAY_LABELS_HE[6], "שבת");
});

test("resolveWeeklyRoutineByDay groups a task into every weekday it recurs on, and the same task can appear in multiple days", () => {
  const task = recurringTask("t1", "אימון", [1, 3, 5]);
  const byDay = resolveWeeklyRoutineByDay([task]);
  assert.deepEqual(byDay[1].map((t) => t.id), ["t1"]);
  assert.deepEqual(byDay[3].map((t) => t.id), ["t1"]);
  assert.deepEqual(byDay[5].map((t) => t.id), ["t1"]);
  assert.deepEqual(byDay[0], []);
});

test("resolveWeeklyRoutineByDay excludes a one-time task and an archived recurring task", () => {
  const oneOff = createEmptyTask("t1", "חד פעמי", "להתחיל", NOW);
  const archived = recurringTask("t2", "ישן", [1], { status: "archived" });
  const byDay = resolveWeeklyRoutineByDay([oneOff, archived]);
  for (const day of Object.values(byDay)) assert.equal(day.length, 0);
});

test("Weekly-Template To-Do Tasks task: resolveWeeklyRoutineByDay now also excludes a recurring isTodoItem task -- that task belongs only to the interleaved woven view (resolveWeeklyRoutineWovenByDay), never to the plain fixed-only list build/WeeklyRoutineScreen.tsx's own ▲/▼ reorder operates over", () => {
  const todo = recurringTodoTask("t1", "מדיטציה", [1]);
  const byDay = resolveWeeklyRoutineByDay([todo]);
  assert.deepEqual(byDay[1], []);
});

test("resolveWeeklyRoutineByDay sorts within a day by manual order, then scheduled time, then creation order -- same tie-break arc/dailyPlan.ts's own compare uses", () => {
  const early = recurringTask("t1", "מוקדם", [1], { scheduledTime: "07:00", createdAt: "2026-01-01T00:00:00.000Z" });
  const late = recurringTask("t2", "מאוחר", [1], { scheduledTime: "20:00", createdAt: "2026-01-01T00:00:01.000Z" });
  const manuallyFirst = recurringTask("t3", "ידני", [1], { scheduledTime: "23:00", order: 1, createdAt: "2026-01-01T00:00:02.000Z" });
  const byDay = resolveWeeklyRoutineByDay([late, early, manuallyFirst]);
  assert.deepEqual(byDay[1].map((t) => t.id), ["t3", "t1", "t2"]);
});

// --- resolveWeeklyRoutineWovenByDay (Weekly-Template To-Do Tasks task) ---

test("resolveWeeklyRoutineWovenByDay weaves a weekday's fixed tasks together with its recurring To-Do tasks, an unpinned To-Do landing wherever it fits by duration -- same automatic-fit rule as arc/todoList.ts's own resolveWovenDaySections, one level up at the template", () => {
  const sport = recurringTask("sport", "ספורט", [1], { scheduledTime: "10:00", expectedDurationMinutes: 60 });
  const lunch = recurringTask("lunch", "ארוחת צהריים", [1], { scheduledTime: "12:00", expectedDurationMinutes: 60 });
  const meditation = recurringTodoTask("meditation", "מדיטציה", [1], { expectedDurationMinutes: 20 });
  const woven = resolveWeeklyRoutineWovenByDay([sport, lunch, meditation]);
  assert.deepEqual(
    woven[1].map((item) => item.task.id),
    ["sport", "meditation", "lunch"],
    "meditation (20 min) fits the 60-minute gap between sport's own end (11:00) and lunch's own start (12:00)"
  );
  assert.deepEqual(woven[0], [], "a weekday this task never recurs on stays empty");
});

test("resolveWeeklyRoutineWovenByDay honors a manual weeklyTodoPinnedAfterTaskIdByDay pin over the automatic fit, including TODO_PIN_START_OF_DAY, and resolves a chain of pins (one To-Do pinned after another) to a fixed point", () => {
  const sport = recurringTask("sport", "ספורט", [1], { scheduledTime: "10:00", expectedDurationMinutes: 60 });
  const reading = recurringTodoTask("reading", "קריאה", [1], { weeklyTodoPinnedAfterTaskIdByDay: { 1: TODO_PIN_START_OF_DAY } });
  const english = recurringTodoTask("english", "אנגלית", [1], { weeklyTodoPinnedAfterTaskIdByDay: { 1: "reading" } });
  const woven = resolveWeeklyRoutineWovenByDay([sport, reading, english]);
  assert.deepEqual(woven[1].map((item) => item.task.id), ["reading", "english", "sport"]);
});

test("resolveWeeklyRoutineWovenByDay's manual pin is PER WEEKDAY -- the SAME recurring To-Do can hold a different position on each weekday it recurs on, auto-restoring every week since the pin lives permanently on the template, never reset by any date/week-scoped operation", () => {
  const sport = recurringTask("sport", "ספורט", [1, 3], { scheduledTime: "10:00", expectedDurationMinutes: 60 });
  const lunch = recurringTask("lunch", "ארוחת צהריים", [1, 3], { scheduledTime: "12:00", expectedDurationMinutes: 60 });
  const reading = recurringTodoTask("reading", "קריאה", [1, 3], {
    weeklyTodoPinnedAfterTaskIdByDay: { 1: TODO_PIN_START_OF_DAY, 3: "sport" },
  });
  const woven = resolveWeeklyRoutineWovenByDay([sport, lunch, reading]);
  assert.deepEqual(woven[1].map((item) => item.task.id), ["reading", "sport", "lunch"], "Monday: reading pinned to the very start");
  assert.deepEqual(woven[3].map((item) => item.task.id), ["sport", "reading", "lunch"], "Wednesday: the SAME task pinned directly after sport instead");
});

test("resolveWeeklyRoutineWovenByDay never drops a dangling or cyclic pin -- it falls back to the exact same automatic placement an unpinned entry would get, same 'never silently drop an item' guarantee as the daily resolver", () => {
  const sport = recurringTask("sport", "ספורט", [1], { scheduledTime: "10:00", expectedDurationMinutes: 60 });
  const dangling = recurringTodoTask("dangling", "תלוי באוויר", [1], { weeklyTodoPinnedAfterTaskIdByDay: { 1: "does-not-exist" } });
  const woven = resolveWeeklyRoutineWovenByDay([sport, dangling]);
  assert.deepEqual(woven[1].map((item) => item.task.id), ["sport", "dangling"]);
});

test("resolveWeeklyRoutineWovenByDay never includes a one-off (non-recurring) To-Do -- it belongs to a specific date, never a weekday template", () => {
  const oneOffTodo = { ...createEmptyTask("t1", "פעם אחת", "להתחיל", NOW), isTodoItem: true };
  const woven = resolveWeeklyRoutineWovenByDay([oneOffTodo]);
  for (const day of Object.values(woven)) assert.deepEqual(day, []);
});

test("resolveWeekStartLocalDate returns the Sunday of the week containing the given date, for a date mid-week and for a Sunday itself", () => {
  assert.equal(resolveWeekStartLocalDate("2026-01-07"), "2026-01-04", "Wednesday Jan 7 2026 -> Sunday Jan 4 2026");
  assert.equal(resolveWeekStartLocalDate("2026-01-04"), "2026-01-04", "a Sunday is its own week start");
});

test("resetWeekCompletions removes only completions whose date falls within the given week, preserving every other week's entries", () => {
  const completions = [
    createTaskOccurrenceCompletion("t1", new Date("2026-01-05T09:00:00")), // Monday, within the week starting 2026-01-04
    createTaskOccurrenceCompletion("t1", new Date("2026-01-10T09:00:00")), // Saturday, same week
    createTaskOccurrenceCompletion("t1", new Date("2026-01-11T09:00:00")), // next Sunday, a different week
  ];
  const result = resetWeekCompletions(completions, "2026-01-04");
  assert.equal(result.length, 1);
  assert.equal(result[0].occurrenceDateLocal, "2026-01-11");
});

test("resetWeekCompletions never touches the Task records themselves -- it only operates on (and returns) a completions list", () => {
  const task = recurringTask("t1", "אימון", [1]);
  const completions = [createTaskOccurrenceCompletion("t1", new Date("2026-01-05T09:00:00"))];
  resetWeekCompletions(completions, "2026-01-04");
  assert.equal(task.recurrence.kind, "recurring", "the task itself is a plain object untouched by this function");
});

test("reorderWeeklyTask swaps a task with its upward/downward neighbor, normalizing every task in the day to sequential order values even when they started null", () => {
  const a = recurringTask("a", "ראשון", [1]);
  const b = recurringTask("b", "שני", [1]);
  const c = recurringTask("c", "שלישי", [1]);
  const movedDown = reorderWeeklyTask([a, b, c], "a", "down")!;
  assert.deepEqual(movedDown.map((t) => t.id), ["a", "b", "c"], "the returned array keeps its own original positions -- only `order` values change");
  assert.deepEqual(movedDown.map((t) => t.order), [1, 0, 2], "a moved to position 1's order, b took position 0's");
});

test("reorderWeeklyTask returns null when moving up from the top, down from the bottom, or for a task not in this day's list", () => {
  const a = recurringTask("a", "ראשון", [1]);
  const b = recurringTask("b", "שני", [1]);
  assert.equal(reorderWeeklyTask([a, b], "a", "up"), null);
  assert.equal(reorderWeeklyTask([a, b], "b", "down"), null);
  assert.equal(reorderWeeklyTask([a, b], "zzz", "up"), null);
});

// --- Weekly & Daily Routine Redesign task ---------------------------------

test("resolveWeekDates returns the exact 7 local dates (Sunday through Saturday) starting at weekStartLocal", () => {
  assert.deepEqual(resolveWeekDates("2026-01-04"), ["2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10"]);
});

// Required test 13/14: synchronized weekly reset, preservation of the permanent template.
test("resetWeekOccurrenceOverrides removes only overrides whose date falls within the given week, never any other week's, and never touches the Task records the overrides were built from", () => {
  const task = recurringTask("t1", "אימון", [1]);
  const inWeek = buildTaskOccurrenceOverride(task, "2026-01-05", null, { scheduledTime: "10:00" }, NOW);
  const nextWeek = buildTaskOccurrenceOverride(task, "2026-01-12", null, { scheduledTime: "11:00" }, NOW);
  const result = resetWeekOccurrenceOverrides([inWeek, nextWeek], "2026-01-04");
  assert.deepEqual(result, [nextWeek]);
  assert.equal(task.recurrence.kind, "recurring", "the permanent template (the task itself) is a plain object, untouched by this function");
});

// ARCHI -- Rolling Dynamic Planning / Weekly-Template To-Do Tasks task, spec section 6: "reset TODAY to the weekly template".
test("resetDayOccurrenceOverrides removes only overrides for the EXACT given date -- neither the same week's other dates nor a different week's, and never touches the Task records the overrides were built from", () => {
  const task = recurringTask("t1", "אימון", [1]);
  const today = buildTaskOccurrenceOverride(task, "2026-01-05", null, { scheduledTime: "10:00" }, NOW);
  const sameWeekDifferentDay = buildTaskOccurrenceOverride(task, "2026-01-06", null, { scheduledTime: "11:00" }, NOW);
  const differentWeek = buildTaskOccurrenceOverride(task, "2026-01-12", null, { scheduledTime: "12:00" }, NOW);
  const result = resetDayOccurrenceOverrides([today, sameWeekDifferentDay, differentWeek], "2026-01-05");
  assert.deepEqual(result, [sameWeekDifferentDay, differentWeek]);
  assert.equal(task.recurrence.kind, "recurring", "the permanent template (the task itself) is a plain object, untouched by this function");
});

test("resetDayOccurrenceOverrides reverts EVERY kind of today-only override at once -- a retime/re-duration, a removed fixed occurrence, a dragged To-Do's own todoPinnedAfterTaskId, and a materialized-today recurring To-Do -- since it is one blanket per-date filter, never a per-field selective reset", () => {
  const fixedTask = recurringTask("fixed", "ספורט", [1]);
  const todoTask = { ...recurringTask("todo", "מדיטציה", [1]), isTodoItem: true };
  const retimed = buildTaskOccurrenceOverride(fixedTask, "2026-01-05", null, { scheduledTime: "09:00" }, NOW);
  const removed = buildTaskOccurrenceOverride(fixedTask, "2026-01-05", null, { removed: true }, NOW);
  const draggedPin = buildTaskOccurrenceOverride(todoTask, "2026-01-05", null, { todoPinnedAfterTaskId: "fixed" }, NOW);
  const materialized = buildTaskOccurrenceOverride(todoTask, "2026-01-05", null, { scheduledTime: "11:00", expectedDurationMinutes: 20, materializedAsFixedToday: true }, NOW);
  const otherDate = buildTaskOccurrenceOverride(fixedTask, "2026-01-06", null, { scheduledTime: "09:00" }, NOW);
  const result = resetDayOccurrenceOverrides([retimed, removed, draggedPin, materialized, otherDate], "2026-01-05");
  assert.deepEqual(result, [otherDate]);
});

// Required test 11/12: future one-time events, and that they surface for the correct week.
test("listWeekOneTimeEvents lists only one-time (non-recurring) tasks scheduled for a date within the given week, excluding recurring and archived tasks", () => {
  const appointment = createEmptyTask("o1", "תור לרופא", "להתחיל", NOW); // recurrence: once by default
  const inWeek: Task = { ...appointment, scheduledDate: "2026-01-07" };
  const outsideWeek: Task = { ...createEmptyTask("o2", "אחר", "להתחיל", NOW), scheduledDate: "2026-01-20" };
  const recurring = recurringTask("t1", "אימון", [1]);
  const archivedOneOff: Task = { ...createEmptyTask("o3", "ישן", "להתחיל", NOW), scheduledDate: "2026-01-07", status: "archived" };
  const unscheduled = createEmptyTask("o4", "לא מתוזמן", "להתחיל", NOW);

  const result = listWeekOneTimeEvents([inWeek, outsideWeek, recurring, archivedOneOff, unscheduled], "2026-01-04");
  assert.deepEqual(result.map((t) => t.id), ["o1"]);
});

test("listWeekOneTimeEvents never automatically repeats a one-time event into a later week -- it is absent from any week other than its own scheduledDate", () => {
  const appointment: Task = { ...createEmptyTask("o1", "תור", "להתחיל", NOW), scheduledDate: "2026-01-07" };
  assert.deepEqual(listWeekOneTimeEvents([appointment], "2026-01-11").map((t) => t.id), [], "the following week must never show it");
});
