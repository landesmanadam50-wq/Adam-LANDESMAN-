import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/taskEditorScreen.arcStrategy.test.ts
 *
 * ARC Strategy task, Stage 10: source-text regression guard for
 * build/TaskEditorScreen.tsx's new initial-, forced-, and lock-prefixed
 * props and their threading through app/tasks/[id]/edit.tsx -- same convention
 * as build/taskEditorScreen.dynamicPlanning.test.ts's own checkpoint
 * tests for an earlier set of initial* props.
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const taskEditor = readSource("build/TaskEditorScreen.tsx");
const editRoute = readSource("app/tasks/[id]/edit.tsx");

test("initialArcStrategyTodoItemId carries through from `base` exactly like initialArcGymGoalId/initialTodoPinnedAfterTaskId -- buildTaskFromDraft never overrides this field", () => {
  assert.match(taskEditor, /initialArcStrategyTodoItemId\?: string \| null;/);
  const fnIndex = taskEditor.indexOf("async function handleSave");
  const fnBody = taskEditor.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("...(initialArcStrategyTodoItemId ? { arcStrategyTodoItemId: initialArcStrategyTodoItemId } : {}),"));
});

test("initialDescription/initialExpectedDurationMinutes/initialTodoUrgency/initialTodoImportance prefill a brand-new task's own DRAFT fields -- never applied to an existing task, same never-auto-saves rule as initialTitle", () => {
  assert.match(taskEditor, /initialDescription\?: string \| null;/);
  assert.match(taskEditor, /initialExpectedDurationMinutes\?: number \| null;/);
  assert.match(taskEditor, /initialTodoUrgency\?: number \| null;/);
  assert.match(taskEditor, /initialTodoImportance\?: number \| null;/);
  assert.ok(taskEditor.includes('...(initialDescription ? { description: initialDescription } : {}),'));
  assert.ok(taskEditor.includes('...(initialExpectedDurationMinutes !== null ? { expectedDurationMinutes: String(initialExpectedDurationMinutes) } : {}),'));
  assert.ok(taskEditor.includes('...(initialTodoUrgency !== null ? { todoUrgency: String(initialTodoUrgency) } : {}),'));
  assert.ok(taskEditor.includes('...(initialTodoImportance !== null ? { todoImportance: String(initialTodoImportance) } : {}),'));
});

test("forcedTaskIdentityId pre-sets BOTH taskOrigin to 'existing' and pickedTaskIdentityId -- a re-scheduled strategic todo can never mint a second taskIdentityId for the same real-world action", () => {
  assert.match(taskEditor, /forcedTaskIdentityId\?: string \| null;/);
  assert.ok(taskEditor.includes('useState<"new" | "existing">(forcedTaskIdentityId ? "existing" : "new")'));
  assert.ok(taskEditor.includes("useState<string | null>(forcedTaskIdentityId)"));
});

test("the new/existing task-origin chip row is never rendered at all when forcedTaskIdentityId is set, even for a brand-new task -- it's the mechanical guarantee, not just an omitted affordance", () => {
  assert.ok(taskEditor.includes("{isNew && !forcedTaskIdentityId && ("));
  const forcedBlockIndex = taskEditor.indexOf("{isNew && forcedTaskIdentityId && (");
  assert.ok(forcedBlockIndex !== -1, "a dedicated, chip-less message block must render instead when forced");
});

test("lockRecurrenceToOnce hides the recurring-days toggle entirely -- draft.recurrenceKind starts and stays 'once' (createEmptyTaskDraft's own default), so a one-time strategic todo can never accidentally become a recurring task", () => {
  assert.match(taskEditor, /lockRecurrenceToOnce\?: boolean;/);
  const fieldIndex = taskEditor.indexOf('<Field label="חזרתיות">');
  const fieldBody = taskEditor.slice(fieldIndex, fieldIndex + 1000);
  assert.ok(fieldBody.includes("{!lockRecurrenceToOnce && ("));
  assert.ok(fieldBody.includes('onPress={() => setDraft({ ...draft, recurrenceKind: "recurring" })}'));
});

test("handleSave caches the real taskIdentityId back onto the linked ArcStrategyTodoItem, but ONLY the first time it's scheduled (isNew, initialArcStrategyTodoItemId set, forcedTaskIdentityId still null) -- every later scheduling of the same item arrives with forcedTaskIdentityId already set, so this write only ever happens once per item", () => {
  const fnIndex = taskEditor.indexOf('if (isNew && initialArcStrategyTodoItemId && !forcedTaskIdentityId) {');
  assert.ok(fnIndex !== -1);
  const fnBody = taskEditor.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes("const todoItems = await loadArcStrategyTodoItems();"));
  assert.ok(fnBody.includes("todoItems.find((item) => item.id === initialArcStrategyTodoItemId)"));
  assert.ok(fnBody.includes("linkedTaskIdentityId: saved.taskIdentityId"));
  assert.ok(fnBody.includes("await upsertArcStrategyTodoItem("));
});

test("all 6 new params are threaded through the /tasks/[id]/edit route from plain string search params, the same convention every other initial* param here already follows", () => {
  for (const param of ["arcStrategyTodoItemId", "description", "expectedDurationMinutes", "todoUrgency", "todoImportance", "forcedTaskIdentityId", "lockRecurrenceToOnce"]) {
    assert.ok(editRoute.includes(`${param},`) || editRoute.includes(`${param}?:`), `expected ${param} to be destructured/typed in the route`);
  }
  assert.ok(editRoute.includes("initialArcStrategyTodoItemId={arcStrategyTodoItemId ?? null}"));
  assert.ok(editRoute.includes("initialDescription={description ?? null}"));
  assert.ok(editRoute.includes("initialExpectedDurationMinutes={expectedDurationMinutes ? Number(expectedDurationMinutes) : null}"));
  assert.ok(editRoute.includes("initialTodoUrgency={todoUrgency ? Number(todoUrgency) : null}"));
  assert.ok(editRoute.includes("initialTodoImportance={todoImportance ? Number(todoImportance) : null}"));
  assert.ok(editRoute.includes("forcedTaskIdentityId={forcedTaskIdentityId ?? null}"));
  assert.ok(editRoute.includes('lockRecurrenceToOnce={lockRecurrenceToOnce === "1"}'));
});
