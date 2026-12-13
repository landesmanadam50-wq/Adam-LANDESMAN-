import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/positiveMemoryQuickCapture.test.ts
 *
 * Positive Memory, Success Recall & Quick Capture task, Stage C (quick
 * capture from the floating cube and the Android home-screen widget):
 * source-text regression guard for both native entry points and the
 * JS-side deep-link consumer. No React Native component test renderer
 * exists in this codebase, and the native sources are Kotlin, so this
 * checks the real source text, same convention as every other
 * screen/native-module test in this codebase.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const taskRoute = readSource("app/tasks/[id].tsx");

test("live/ActiveTaskScreen.tsx accepts addPositiveEvent, defaulting to false, and the auto-action effect opens the entry screen with returnToTaskId -- never finishing/canceling/resetting the active task", () => {
  assert.match(activeTaskScreen, /addPositiveEvent = false,/);
  assert.match(activeTaskScreen, /addPositiveEvent\?: boolean;/);
  const fnIndex = activeTaskScreen.indexOf("if (addPositiveEvent) {");
  const fnBody = activeTaskScreen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('router.push({ pathname: "/positive-memories/new", params: { returnToTaskId: task.id } });'));
  // ARC Enjoy task, section 5: widened once resumeEnjoyStage was added
  // to the dependency array right after addPositiveEvent.
  assert.ok(activeTaskScreen.includes("addPositiveEvent, resumeEnjoyStage, taskId]);"), "addPositiveEvent must be in the effect's own dependency array");
});

test("app/tasks/[id].tsx reads addPositiveEvent from the URL and threads it straight through, same convention as addInsight", () => {
  assert.ok(taskRoute.includes("addPositiveEvent"));
  assert.ok(taskRoute.includes('addPositiveEvent={addPositiveEvent === "1"}'));
});
