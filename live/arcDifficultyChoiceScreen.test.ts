import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcDifficultyChoiceScreen.test.ts
 *
 * Floating Overlay Restructure task, Stage 3: source-text regression
 * guard for the new standalone 3-way "יש קושי" picker
 * (live/ArcDifficultyChoiceScreen.tsx, routed via
 * app/arc-difficulty-choice.tsx) -- distinct from the existing,
 * task-scoped live/TaskPreActionChoiceScreen.tsx, which stays
 * unchanged and keeps serving the proactive pre-task notification.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcDifficultyChoiceScreen.tsx");
const route = readSource("app/arc-difficulty-choice.tsx");

test("the /arc-difficulty-choice route's thin wrapper renders ArcDifficultyChoiceScreen", () => {
  assert.match(route, /import ArcDifficultyChoiceScreen from "\.\.\/live\/ArcDifficultyChoiceScreen\.tsx";/);
  assert.match(route, /<ArcDifficultyChoiceScreen \/>/);
});

test("resolves today's most relevant task on mount via the real resolved plan, never requiring a pre-known taskId param", () => {
  assert.ok(screen.includes('import { resolveTodaysScheduledPlan } from "../data/dailyPlan.ts";'));
  assert.ok(screen.includes('import { resolveCurrentTaskState, resolveMostUrgentScheduledEntry } from "../arc/dailyPlan.ts";'));
  const effectIndex = screen.indexOf("useEffect(() => {");
  const effectBody = screen.slice(effectIndex, effectIndex + 400);
  assert.ok(effectBody.includes("void resolveTodaysScheduledPlan().then((scheduled) => {"));
  assert.ok(effectBody.includes("const state = resolveCurrentTaskState(scheduled, new Date());"));
  assert.ok(effectBody.includes("const entry = resolveMostUrgentScheduledEntry(state);"));
  assert.ok(effectBody.includes("setTaskId(entry?.task.id ?? null);"));
});

test("the 3-way choice matches the spec exactly: לפעול -> ARC Act; רגש -> ARC Feel (task-less, no track picker); דחף -> AddictionProfilePicker shown in place", () => {
  assert.ok(screen.includes('router.push({ pathname: "/act-now", params: taskId ? { taskId } : {} });'));
  assert.ok(screen.includes(">לפעול</Text>"));
  assert.ok(screen.includes('router.push("/arc-feel");'));
  assert.ok(screen.includes(">רגש</Text>"));
  assert.ok(screen.includes('import AddictionProfilePicker from "./components/AddictionProfilePicker.tsx";'));
  assert.ok(screen.includes("<AddictionProfilePicker returnToTaskId={taskId} />"));
  assert.ok(screen.includes(">דחף</Text>"));
});

test("never renders its own 3-way menu inside anything but a full app screen (no floating-specific wrapper here) -- the floating overlay only ever deep-links here, per the spec's section 5", () => {
  assert.ok(!screen.includes("Modal"));
});
