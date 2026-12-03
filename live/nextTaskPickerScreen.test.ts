import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/nextTaskPickerScreen.test.ts
 *
 * "Need ARC" / ARC Focus / ARC Behaviour Expansion task, section 1:
 * source-text regression guard for live/NextTaskPickerScreen.tsx -- no
 * React Native component test renderer exists in this codebase, so
 * this checks the real source text, same convention as every other
 * screen test. The pure candidate-resolution logic is covered by
 * arc/nextTaskPicker.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/NextTaskPickerScreen.tsx");
const route = readSource("app/next-task-picker.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and renders the screen", () => {
  assert.match(layout, /<Stack\.Screen name="next-task-picker"/);
  assert.ok(route.includes("NextTaskPickerScreen"));
  assert.ok(route.includes("excludeTaskId"));
});

test("the screen resolves candidates via the shared resolveCurrentTaskState + resolveNextTaskPickerCandidates pipeline, never a second/duplicated current-vs-overdue computation", () => {
  assert.ok(screen.includes("resolveCurrentTaskState("));
  assert.ok(screen.includes("resolveNextTaskPickerCandidates("));
});

test("each row shows the task title, an overdue badge when isOverdue, and the remaining-time meta line when available", () => {
  assert.ok(screen.includes("candidate.entry.task.title"));
  assert.ok(screen.includes("candidate.isOverdue"));
  assert.ok(screen.includes("candidate.remainingMinutes"));
});

test("tapping a row opens the task directly, never auto-starting its timer", () => {
  const openTaskIndex = screen.indexOf("function openTask(taskId: string)");
  const openTaskBody = screen.slice(openTaskIndex, screen.indexOf("\n  }", openTaskIndex));
  assert.ok(openTaskBody.includes('router.push({ pathname: "/tasks/[id]", params: { id: taskId } })'));
  assert.ok(!openTaskBody.includes("autoStart"), "never auto-starts the timer -- same 'open without auto-start' convention as resolveAndOpenNextTask");
});

test("the empty state falls back to /tasks?noMoreTasks=1 as an explicit button tap, not an automatic redirect", () => {
  const openNoMoreIndex = screen.indexOf("function openNoMoreTasks()");
  const openNoMoreBody = screen.slice(openNoMoreIndex, screen.indexOf("\n  }", openNoMoreIndex));
  assert.ok(openNoMoreBody.includes('router.push({ pathname: "/tasks", params: { noMoreTasks: "1" } })'));
  assert.ok(screen.includes("candidates !== null && candidates.length === 0"), "the empty state is only shown once loading has finished");
});
