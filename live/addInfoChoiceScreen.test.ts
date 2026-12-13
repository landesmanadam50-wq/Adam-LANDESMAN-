import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/addInfoChoiceScreen.test.ts
 *
 * Floating Overlay Restructure task, Stage 3: source-text regression
 * guard for the new standalone 5-way "+ הוסף מידע" picker
 * (live/AddInfoChoiceScreen.tsx, routed via app/add-info-choice.tsx).
 * React Native components aren't rendered under `node --test` in this
 * codebase, same convention as every other screen test here. Route
 * registration itself is already covered generically by
 * live/taskPreActionChoiceScreen.test.ts's own "every app/*.tsx route
 * file has a matching Stack.Screen entry" guard -- not duplicated here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/AddInfoChoiceScreen.tsx");
const route = readSource("app/add-info-choice.tsx");

test("the /add-info-choice route's thin wrapper renders AddInfoChoiceScreen", () => {
  assert.match(route, /import AddInfoChoiceScreen from "\.\.\/live\/AddInfoChoiceScreen\.tsx";/);
  assert.match(route, /<AddInfoChoiceScreen \/>/);
});

test("reads an optional taskId param, used as returnToTaskId for every destination that supports it", () => {
  assert.ok(screen.includes('const { taskId } = useLocalSearchParams<{ taskId?: string }>();'));
  assert.ok(screen.includes("const returnToTaskId = taskId ?? undefined;"));
});

test("all 5 options route to the correct existing destination screen, matching the spec's own order and labels", () => {
  assert.ok(screen.includes('router.push({ pathname: "/insights/new", params: returnToTaskId ? { returnToTaskId } : {} });'));
  assert.ok(screen.includes(">תובנה</Text>"));
  assert.ok(screen.includes('router.push({ pathname: "/questions/new", params: returnToTaskId ? { returnToTaskId } : {} });'));
  assert.ok(screen.includes(">שאלה</Text>"));
  assert.ok(screen.includes('router.push({ pathname: "/tasks/[id]/edit", params: { id: "new", isTodoItem: "1" } });'), "a quick To-Do task must pass isTodoItem=\"1\" (the editor route's own exact convention, not \"true\")");
  assert.ok(screen.includes(">משימה ל-To-Do List</Text>"));
  assert.ok(screen.includes('router.push({ pathname: "/positive-memories/new", params: returnToTaskId ? { returnToTaskId } : {} });'));
  assert.ok(screen.includes(">אירוע חיובי</Text>"));
  assert.ok(screen.includes('router.push({ pathname: "/diary/new", params: returnToTaskId ? { returnToTaskId } : {} });'));
  assert.ok(screen.includes(">יומן ARCHI</Text>"));
});

test("never renders its own 5-way menu inside anything but a full app screen -- no Modal/floating-specific wrapper here, per the spec's section 4 (the floating overlay only ever deep-links here)", () => {
  assert.ok(!screen.includes("Modal"));
});
