import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/dynamicPlanningConversion.test.ts
 *
 * ARCHI -- Rolling Dynamic Planning / Weekly-Template To-Do Tasks
 * cross-cutting fix: source-text regression guard for the ONE shared
 * "confirm this gap's candidate" / "pin an existing To-Do into this gap"
 * write, used by both live/DynamicPlanningConfirmScreen.tsx's own
 * full-screen handleConfirm/handleMoveIntoGap and
 * live/components/DynamicPlanningTaskLiveEntry.tsx's own inline panel.
 * This module depends on data/storage.ts's AsyncStorage-backed loaders,
 * so it isn't executed directly with `node --test` -- same convention
 * as every other data/*.test.ts file (data/dailyPlan.test.ts,
 * data/taskMemoryReminderNotification.test.ts).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("data/dynamicPlanningConversion.ts");

test("confirmDynamicPlanningCandidate: a ONE-OFF candidate (recurrence.kind !== 'recurring') is converted exactly as before -- a single upsertTask field edit, isTodoItem:false plus the edited scheduledTime/expectedDurationMinutes, on the EXACT SAME Task record, never a second/duplicate task", () => {
  const fnIndex = source.indexOf("export async function confirmDynamicPlanningCandidate");
  const fnBody = source.slice(fnIndex, source.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes('if (task.recurrence.kind !== "recurring") {'));
  assert.ok(fnBody.includes("await upsertTask({ ...task, isTodoItem: false, scheduledTime, expectedDurationMinutes, updatedAt: nowIso });"));
});

test("confirmDynamicPlanningCandidate: a RECURRING candidate's own Task record is NEVER mutated -- instead today's own TaskOccurrenceOverride gets materializedAsFixedToday:true alongside the confirmed scheduledTime/expectedDurationMinutes, leaving the weekly template (Task.isTodoItem/recurrence) completely untouched", () => {
  const fnIndex = source.indexOf("export async function confirmDynamicPlanningCandidate");
  const fnBody = source.slice(fnIndex, source.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("const overrides = await loadTaskOccurrenceOverrides();"));
  assert.ok(fnBody.includes("const existing = findTaskOccurrenceOverride(task.id, occurrenceDateLocal, overrides);"));
  assert.ok(fnBody.includes("materializedAsFixedToday: true"));
  assert.ok(fnBody.includes("await upsertTaskOccurrenceOverrideEntry("));
  // The recurring branch's own code path (after the one-off branch's early `return;`) must never itself call upsertTask.
  const recurringBranchBody = fnBody.slice(fnBody.indexOf("const overrides = await loadTaskOccurrenceOverrides();"));
  assert.ok(!recurringBranchBody.includes("upsertTask("), "the recurring branch must never fall through to the one-off Task mutation");
});

test("pinTodoIntoDynamicPlanningGap mirrors build/FlexibleDailyScreen.tsx's own handleTodoDragEnd convention exactly: a one-off To-Do writes Task.todoPinnedAfterTaskId directly, a recurring one writes today's own TaskOccurrenceOverride.todoPinnedAfterTaskId instead, never the weekly template's own weeklyTodoPinnedAfterTaskIdByDay", () => {
  const fnIndex = source.indexOf("export async function pinTodoIntoDynamicPlanningGap");
  const fnBody = source.slice(fnIndex, source.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes('if (task.recurrence.kind !== "recurring") {'));
  assert.ok(fnBody.includes("await upsertTask({ ...task, todoPinnedAfterTaskId: precedingTaskId, updatedAt: nowIso });"));
  assert.ok(fnBody.includes("buildTaskOccurrenceOverride(task, occurrenceDateLocal, existing, { todoPinnedAfterTaskId: precedingTaskId }, nowIso)"));
  assert.ok(!fnBody.includes("weeklyTodoPinnedAfterTaskIdByDay"), "must never touch the weekly template's own per-weekday pin -- only today's override");
});
