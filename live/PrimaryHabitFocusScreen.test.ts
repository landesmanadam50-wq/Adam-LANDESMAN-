import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/PrimaryHabitFocusScreen.test.ts
 *
 * MethodUnify task, Stage 16: source-text regression guard for
 * live/PrimaryHabitFocusScreen.tsx and app/primary-habit-focus.tsx -- no
 * React Native component test renderer exists in this codebase, same
 * convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/PrimaryHabitFocusScreen.tsx");
const route = readSource("app/primary-habit-focus.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and renders PrimaryHabitFocusScreen with no params", () => {
  assert.ok(layout.includes('<Stack.Screen name="primary-habit-focus"'));
  assert.ok(route.includes("<PrimaryHabitFocusScreen />"));
});

test("loads both the progressive habit-focus state and the task identity library on every focus, via the real storage/pure-logic modules, never a second duplicated engine", () => {
  assert.match(screen, /import \{ resolveTaskIdentityLibrary \} from "\.\.\/arc\/taskIdentityLibrary\.ts";/);
  assert.match(screen, /import \{ loadProgressiveHabitFocusState, loadTasks, saveProgressiveHabitFocusState \} from "\.\.\/data\/storage\.ts";/);
  assert.ok(screen.includes("useFocusEffect(reload);"));
  const reloadBody = screen.slice(screen.indexOf("const reload = useCallback"), screen.indexOf("const reload = useCallback") + 700);
  assert.ok(reloadBody.includes("await Promise.all([loadProgressiveHabitFocusState(), loadTasks()]);"));
  assert.ok(reloadBody.includes("resolveTaskIdentityLibrary(tasks)"));
});

test("offers all 3 progressive-habit kinds -- an existing task identity, a feeling from SUPPORTIVE_FEELINGS, and an urge-coping feeling from CAPABILITY_FEELINGS -- never a 4th parallel catalog", () => {
  assert.match(screen, /import \{ CAPABILITY_FEELINGS, SUPPORTIVE_FEELINGS \} from "\.\.\/arc\/feelingCatalog\.ts";/);
  assert.ok(screen.includes('renderPickerSection(\n                "משימה קיימת",\n                "task",'));
  assert.ok(screen.includes('renderPickerSection(\n                "תחושה לחיזוק",\n                "feeling",\n                SUPPORTIVE_FEELINGS.map'));
  assert.ok(screen.includes('renderPickerSection(\n                "התמודדות עם דחף",\n                "urge",\n                CAPABILITY_FEELINGS.map'));
});

test("the success-goal stepper uses the shared arc/progressiveHabitSuccessGoal.ts increment/decrement pair, never an inline ad-hoc +/-1", () => {
  assert.match(
    screen,
    /import \{\s*PROGRESSIVE_HABIT_SUCCESS_GOAL_DEFAULT,\s*decrementProgressiveHabitSuccessGoal,\s*incrementProgressiveHabitSuccessGoal,\s*\} from "\.\.\/arc\/progressiveHabitSuccessGoal\.ts";/
  );
  assert.ok(screen.includes("setSuccessGoal((current) => decrementProgressiveHabitSuccessGoal(current))"));
  assert.ok(screen.includes("setSuccessGoal((current) => incrementProgressiveHabitSuccessGoal(current))"));
});

test("handleStartTracking only calls setActivePrimaryHabit and persists when a habit is selected, via arc/progressiveHabitFocus.ts's own pure guard, never a bespoke local check", () => {
  const fnBody = screen.slice(screen.indexOf("async function handleStartTracking()"), screen.indexOf("async function handleStartTracking()") + 400);
  assert.ok(fnBody.includes("if (!selectedHabit) return;"));
  assert.ok(fnBody.includes("const next = setActivePrimaryHabit(state, selectedHabit, successGoal);"));
  assert.ok(fnBody.includes("if (next === state) return;"));
  assert.ok(fnBody.includes("await saveProgressiveHabitFocusState(next);"));
});

test("handleRecordSuccess persists via recordPrimaryHabitSuccess and detects a fresh unlock by comparing unlockedHabits.length before/after, to show the congratulatory banner", () => {
  const fnBody = screen.slice(screen.indexOf("async function handleRecordSuccess()"), screen.indexOf("async function handleRecordSuccess()") + 400);
  assert.ok(fnBody.includes("const next = recordPrimaryHabitSuccess(state);"));
  assert.ok(fnBody.includes("if (next === state) return;"));
  assert.ok(fnBody.includes("next.unlockedHabits.length > state.unlockedHabits.length"));
});

test("the active-habit section only renders a 'record success' action, never a second way to add a new primary habit while one is already in progress", () => {
  const activeSectionIndex = screen.indexOf("state.activePrimaryHabit ? (");
  const activeSectionBody = screen.slice(activeSectionIndex, screen.indexOf(") : ("));
  assert.ok(activeSectionBody.includes(">סימון הצלחה<"));
  assert.ok(!activeSectionBody.includes("handleStartTracking"));
});

test("the picker section only renders while canAddNewPrimaryHabit(state) is true -- the pure additive guard from arc/progressiveHabitFocus.ts, never re-derived locally", () => {
  assert.match(screen, /import \{\s*canAddNewPrimaryHabit,/);
  assert.ok(screen.includes("canAddNewPrimaryHabit(state) && ("));
});

test("this screen is additive -- it is never imported by live/HomeCubes.tsx or app/_layout.tsx's own tab/home composition, so no existing user's Home experience changes yet", () => {
  const homeCubes = readSource("live/components/HomeCubes.tsx");
  assert.ok(!homeCubes.includes("PrimaryHabitFocusScreen"));
  assert.ok(!homeCubes.includes("primary-habit-focus"));
});
