import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/taskPreActionChoiceScreen.test.ts
 *
 * EntryUpgrade task: source-text regression guard for the new proactive
 * pre-task 3-way chooser (live/TaskPreActionChoiceScreen.tsx, routed via
 * app/task-pre-action-choice.tsx) and the lightweight urge-track picker
 * it shares with live/ActNowFlowScreen.tsx's own mid-ARC-Act red-button
 * crossover (live/components/AddictionProfilePicker.tsx). React Native
 * components aren't rendered under `node --test` in this codebase, same
 * convention as every other screen test here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/TaskPreActionChoiceScreen.tsx");
const route = readSource("app/task-pre-action-choice.tsx");
const layout = readSource("app/_layout.tsx");
const picker = readSource("live/components/AddictionProfilePicker.tsx");

test("the /task-pre-action-choice route exists, is registered in the root Stack, and its thin wrapper renders TaskPreActionChoiceScreen", () => {
  assert.match(layout, /<Stack\.Screen name="task-pre-action-choice"/);
  assert.match(route, /import TaskPreActionChoiceScreen from "\.\.\/live\/TaskPreActionChoiceScreen\.tsx";/);
  assert.match(route, /<TaskPreActionChoiceScreen \/>/);
});

test("the screen reads taskId and needArcAlertClear params, and on mount clears the pre-task alert exactly once (mirroring app/act-now.tsx's own existing needArcAlertClear convention) via a stable, empty-deps effect", () => {
  assert.ok(screen.includes("const { taskId, needArcAlertClear } = useLocalSearchParams<{ taskId?: string; needArcAlertClear?: string }>();"));
  const effectIndex = screen.indexOf("if (needArcAlertClear) void clearNeedArcPreTaskAlert();");
  assert.ok(effectIndex !== -1);
  assert.ok(screen.slice(effectIndex, effectIndex + 200).includes("}, []);"), "the clear effect must run exactly once per mount, never re-fire on a param change");
});

test("the screen loads the task by taskId (for its own title) but never requires one -- falling back to a generic title when absent", () => {
  assert.ok(screen.includes('void getTask(taskId).then((loaded) => {'));
  assert.ok(screen.includes('{task?.title ?? "המשימה שלך"}'));
});

test("the 3-way choice matches the spec exactly: קשה לי להתחיל לפעול -> ARC Act unchanged; יש לי דחף חזק -> reveals AddictionProfilePicker in place (never a separate screen/modal); אני מוכן להתחיל -> straight to the task, replacing this screen", () => {
  assert.ok(screen.includes('קשה לי להתחיל לפעול'));
  assert.ok(screen.includes("function goToArcAct() {"));
  assert.ok(screen.includes('router.push({ pathname: "/act-now", params: { taskId } });'));

  assert.ok(screen.includes("יש לי דחף חזק לעשות משהו אחר"));
  assert.ok(screen.includes('onPress={() => setBranch("urge")}'));
  assert.ok(screen.includes('branch === "urge" ? ('));
  assert.ok(screen.includes("<AddictionProfilePicker returnToTaskId={taskId ?? null} />"));
  assert.ok(!screen.includes("skipCompetingUrgeGate"), "a direct chooser entry must walk the FULL ARC Urge sequence -- never the skip flag the red-button crossover uses");

  assert.ok(screen.includes("אני מוכן להתחיל"));
  assert.ok(screen.includes("function goToTask() {"));
  assert.ok(screen.includes('router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });'));
});

test("AddictionProfilePicker owns its own full pick -> start -> conflict -> navigate flow (mirroring build/ArcAddictionHomeScreen.tsx's own start()/conflict-modal substance), defaults skipCompetingUrgeGate to false, and never renders its own create/edit affordance beyond a fallback link to the profile editor when the trainee has none yet", () => {
  assert.ok(picker.includes("skipCompetingUrgeGate = false"));
  assert.ok(picker.includes("async function start(profileId: string, replaceExisting = false) {"));
  assert.ok(picker.includes("await startAddictionSession(profileId, returnToTaskId, { replaceExisting, skipCompetingUrgeGate });"));
  assert.ok(picker.includes('result.status === "conflict"'));
  assert.ok(picker.includes("המשך התרגול הפעיל"));
  assert.ok(picker.includes("סיום והתחלת תרגול חדש"));
  assert.ok(picker.includes('router.push({ pathname: "/arc-addiction/profile/[id]", params: { id: "new" } })'));
});

test("every app/*.tsx route file has a matching <Stack.Screen> entry in app/_layout.tsx -- a route with no entry is unreachable the way expo-router's own file-based routing is used in this codebase (this guards against the exact gap EntryUpgrade's own task-pre-action-choice route briefly had)", () => {
  const appDir = fileURLToPath(new URL("../app", import.meta.url));
  const registered = new Set([...layout.matchAll(/Stack\.Screen name="([^"]+)"/g)].map((m) => m[1]));

  function collect(dir: string, prefix: string): string[] {
    const names: string[] = [];
    for (const entry of readdirSync(dir)) {
      if (entry === "_layout.tsx" || entry.startsWith("_layout.")) continue;
      const full = `${dir}/${entry}`;
      if (statSync(full).isDirectory()) {
        names.push(...collect(full, `${prefix}${entry}/`));
      } else if (entry.endsWith(".tsx")) {
        names.push(`${prefix}${entry.slice(0, -4)}`);
      }
    }
    return names;
  }

  const missing = collect(appDir, "").filter((name) => !registered.has(name));
  assert.deepEqual(missing, [], `every app/*.tsx route must have a matching Stack.Screen entry; missing: ${missing.join(", ")}`);
});
