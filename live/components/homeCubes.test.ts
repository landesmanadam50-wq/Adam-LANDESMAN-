import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/homeCubes.test.ts
 *
 * ARCHI -- To-Do Bank + Duration/Split Selection + Home/Entry "Cubes"
 * task, section 5/6: source-text regression guard for
 * live/components/HomeCubes.tsx (TaskCube/FeelingCube) and
 * live/components/AddInfoMenu.tsx -- not callable from a plain
 * `node --test` run (React Native components, same convention as
 * every other screen/component test in this codebase). The pure
 * data-resolution logic behind TaskCube lives in data/taskCubeData.ts
 * and is exercised there.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const homeCubes = readSource("live/components/HomeCubes.tsx");
const addInfoMenu = readSource("live/components/AddInfoMenu.tsx");
const taskCubeData = readSource("data/taskCubeData.ts");
const flexibleDailyScreen = readSource("build/FlexibleDailyScreen.tsx");
const startupOverlay = readSource("live/DailyStartupSequenceOverlay.tsx");

test("required: TaskCube/FeelingCube/AddInfoMenu are each a SINGLE shared component, imported and mounted verbatim on BOTH the home screen (build/FlexibleDailyScreen.tsx) and the app's entry screen (live/DailyStartupSequenceOverlay.tsx) -- never two separate implementations", () => {
  assert.ok(flexibleDailyScreen.includes('import { FeelingCube, TaskCube } from "../live/components/HomeCubes.tsx";'));
  assert.ok(flexibleDailyScreen.includes('import AddInfoMenu from "../live/components/AddInfoMenu.tsx";'));
  assert.ok(startupOverlay.includes('import { FeelingCube, TaskCube } from "./components/HomeCubes.tsx";'));
  assert.ok(startupOverlay.includes('import AddInfoMenu from "./components/AddInfoMenu.tsx";'));
  assert.equal((flexibleDailyScreen.match(/<TaskCube \/>/g) ?? []).length, 1);
  assert.equal((flexibleDailyScreen.match(/<FeelingCube \/>/g) ?? []).length, 1);
  // The entry screen mounts the SAME pair on both of the planning step's own two card variants (suitable / not-yet-suitable).
  assert.equal((startupOverlay.match(/<TaskCube \/>/g) ?? []).length, 2);
  assert.equal((startupOverlay.match(/<FeelingCube \/>/g) ?? []).length, 2);
  assert.equal((startupOverlay.match(/<AddInfoMenu showHomeInsightButton={showHomeInsightButton} \/>/g) ?? []).length, 2);
});

test("required: TaskCube reads exclusively through data/taskCubeData.ts's resolveTaskCubeData -- never a second, independent scheduling/suggestion computation of its own", () => {
  assert.ok(homeCubes.includes('import { resolveTaskCubeData } from "../../data/taskCubeData.ts";'));
  assert.ok(homeCubes.includes("resolveTaskCubeData(new Date()).then(setData);"));
  assert.ok(!homeCubes.includes("resolveCurrentTaskState("), "TaskCube itself must never call the raw engine function directly -- only through the one data module");
});

test("required: resolveTaskCubeData is built from pre-existing pieces (resolveTodaysScheduledPlan, resolveNextScheduledTaskDisplay, resolveTodoList/resolveEffectiveTodoOrder, resolveCurrentTaskStateWithTodoSuggestion, resolveMostUrgentScheduledEntry, loadTaskTimerRun) -- never a new scheduling computation", () => {
  assert.ok(taskCubeData.includes('import { resolveNextScheduledTaskDisplay, resolveTodaysScheduledPlan } from "./dailyPlan.ts";'));
  assert.ok(taskCubeData.includes('import { resolveCurrentTaskState, resolveMostUrgentScheduledEntry } from "../arc/dailyPlan.ts";'));
  assert.ok(
    taskCubeData.includes(
      'import { resolveCurrentTaskStateWithTodoSuggestion, resolveEffectiveTodoOrder, resolveTodoList } from "../arc/todoList.ts";'
    )
  );
  assert.ok(taskCubeData.includes("const current = resolveMostUrgentScheduledEntry(state);"), "the SyncFix precedent's own urgent-entry fallback must be reused, not re-derived");
});

test("required: the cube's 'המשימה הבאה' row is resolved through the EXACT SAME resolveNextScheduledTaskDisplay(current.task.id, now) pipeline Task LIVE's own 'הבאה' row and the floating-timer overlay already use -- so a To-Do item woven into the free gap right after `current` (never only the next FIXED entry) surfaces here too, and the three can never disagree. null only when `current` itself is null (nothing fixed remains today at all, so a second To-Do suggestion for 'next' would only duplicate `todoSuggestion`)", () => {
  assert.ok(taskCubeData.includes("const next = current ? await resolveNextScheduledTaskDisplay(current.task.id, now, activeRun) : null;"));
  const fnIndex = taskCubeData.indexOf("export async function resolveTaskCubeData");
  const fnBody = taskCubeData.slice(fnIndex, taskCubeData.indexOf("\n}", fnIndex));
  assert.ok(!fnBody.includes("next: state.next,"), "must never fall back to the plain next-FIXED-entry calculation once `current` is non-null");
});

test("required: HomeCubes.tsx's 'המשימה הבאה' row tags a To-Do item shown there with '(To-Do)', the same disambiguation the woven day list already gives To-Do entries, so two similarly-named tasks (one fixed, one a To-Do suggestion) are never shown as plain, indistinguishable text -- reading data.next's own EFFECTIVE isTodoItem field, never task.isTodoItem directly, so a recurring To-Do materialized as today's fixed anchor is never mislabeled", () => {
  assert.ok(homeCubes.includes('data.next.isTodoItem ? " (To-Do)" : ""'));
  assert.ok(!homeCubes.includes("data.next.task.isTodoItem"), "must read the effective field on NextScheduledTaskDisplay, never the raw Task field");
});

test("required: a scheduled/overdue 'current' entry always wins over a To-Do suggestion for display -- the suggestion is only surfaced when current is null", () => {
  assert.ok(taskCubeData.includes("todoSuggestion: current === null ? withSuggestion.todoSuggestion : null,"));
});

test("required: the combined Tasks list for the cube's expand is built from the already-filtered scheduled plan and the already-filtered/ordered To-Do list -- never a second, independent filter that could re-admit a removed-for-today or never-placed item", () => {
  assert.ok(taskCubeData.includes("combinedTasksList: { scheduled, todo: resolveEffectiveTodoOrder(todoEntries) },"));
});

test("required: TaskCube's current-task button distinguishes a break (opens the existing timer, shown as restRun), an already-active run (opens the existing timer), and a not-yet-started task (auto-starts, which for a To-Do item lands on the duration-selection screen via handleStart's own existing redirect)", () => {
  const fnIndex = homeCubes.indexOf("function handlePressCurrent()");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (data?.restRun) {"));
  assert.ok(fnBody.includes("if (data?.activeRun) {"));
  assert.ok(fnBody.includes('params: { id: currentTask.id, autoStart: "1" }'));
});

test("Unified ARC Simplification: no mood smiley remains on FeelingCube, and the old '+ ARC Save' quick-action is gone entirely", () => {
  const fnIndex = homeCubes.indexOf("export function FeelingCube()");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("const styles = StyleSheet.create("));
  assert.ok(!fnBody.includes("😄") && !fnBody.includes("😟") && !fnBody.includes("🙂"));
  assert.ok(!fnBody.includes("arc-saving"));
  assert.ok(!fnBody.includes("ARC Save"));
});

test("MethodUnify task, Stage 17: FeelingCube now offers TWO independent entry points -- ARC Feel (the standalone /arc-feel route) and ARC Urge (/act-now with mode: \"arc_urge_capability\", standalone, never tied to ARC Addiction's own separate hand-off route) -- while idle", () => {
  const fnIndex = homeCubes.indexOf("export function FeelingCube()");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("const styles = StyleSheet.create("));
  const idleRowIndex = fnBody.indexOf("<View style={styles.feelingRow}>");
  assert.ok(idleRowIndex !== -1);
  const idleRowBody = fnBody.slice(idleRowIndex, fnBody.indexOf("</View>", idleRowIndex) + "</View>".length);
  assert.ok(idleRowBody.includes('onPress={() => router.push("/arc-feel")}'));
  assert.ok(idleRowBody.includes('onPress={() => router.push({ pathname: "/act-now", params: { mode: "arc_urge_capability" } })}'));
  assert.equal((idleRowBody.match(/<Pressable style=\{styles\.feelingButton\}/g) ?? []).length, 2, "exactly 2 buttons while idle -- ARC Feel and ARC Urge");
});

test("MethodUnify task, Stage 18: enforces the ARC button visibility rule -- idle: ARC Feel+Urge; active/paused task: ARC Act only -- reading the SAME activeRun/restRun signal TaskCube's own handlePressCurrent already reads from resolveTaskCubeData, never a second 'is a task active' computation", () => {
  const fnIndex = homeCubes.indexOf("export function FeelingCube()");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("const styles = StyleSheet.create("));
  assert.ok(fnBody.includes("resolveTaskCubeData(new Date()).then((data) => {"));
  assert.ok(fnBody.includes("const activeOrPausedTaskId = taskCubeData?.restRun?.taskId ?? taskCubeData?.activeRun?.taskId ?? null;"));
  assert.ok(fnBody.includes("{activeOrPausedTaskId ? ("));
  const activeButtonIndex = fnBody.indexOf("{activeOrPausedTaskId ? (");
  const activeButtonBody = fnBody.slice(activeButtonIndex, fnBody.indexOf(") : ("));
  assert.ok(activeButtonBody.includes('router.push({ pathname: "/act-now", params: { taskId: activeOrPausedTaskId } })'));
  assert.ok(activeButtonBody.includes(">ARC Act<"));
  assert.ok(!activeButtonBody.includes("/arc-feel"), "while a task is active/paused, only ARC Act renders -- never ARC Feel alongside it");
  assert.ok(!activeButtonBody.includes("arc_urge_capability"), "while a task is active/paused, only ARC Act renders -- never ARC Urge alongside it");
});

test("MethodUnify task, Stage 17: each button shows the user's active primary habit's own name (arc/progressiveHabitFocus.ts's state, kind-matched) when one is being built for that kind, falling back to a generic label otherwise -- never a hardcoded label regardless of state", () => {
  assert.match(homeCubes, /import \{ loadProgressiveHabitFocusState \} from "\.\.\/\.\.\/data\/storage\.ts";/);
  assert.match(homeCubes, /import \{ CAPABILITY_FEELINGS, SUPPORTIVE_FEELINGS \} from "\.\.\/\.\.\/arc\/feelingCatalog\.ts";/);
  const fnIndex = homeCubes.indexOf("function resolveActiveHabitLabel(");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!habit || habit.kind !== kind) return genericLabel;"));
  assert.ok(fnBody.includes('const catalog = kind === "feeling" ? SUPPORTIVE_FEELINGS : CAPABILITY_FEELINGS;'));
  assert.ok(homeCubes.includes('resolveActiveHabitLabel("feeling", "ARC Feel")'));
  assert.ok(homeCubes.includes('resolveActiveHabitLabel("urge", "ARC Urge")'));
});

test("Need ARC Expansion task, Stage 4: FeelingCube's separate '🧠 מחשבה / דחף' (ARC Urge) secondary button is removed -- ARC Urge stays independent via its other entry points", () => {
  const fnIndex = homeCubes.indexOf("export function FeelingCube()");
  const fnBody = homeCubes.slice(fnIndex, homeCubes.indexOf("const styles = StyleSheet.create("));
  assert.ok(!fnBody.includes("מחשבה / דחף"));
  assert.ok(!fnBody.includes('handleEmotionalCheckInChoice("urge")'));
});

test("required: each cube collapses/expands independently (its own local useState), and its header/title stays visible while collapsed", () => {
  assert.equal((homeCubes.match(/const \[collapsed, setCollapsed\] = useState\(false\);/g) ?? []).length, 2, "TaskCube and FeelingCube each need their own independent collapsed state");
  assert.ok(homeCubes.includes("{!collapsed && ("), "the header row itself must render unconditionally, only the body is gated on !collapsed");
});

test("required: AddInfoMenu centralizes the SAME four existing destinations/gating build/FlexibleDailyScreen.tsx's own former quickActionsRow had -- never deleted, only reorganized behind one '+ להוסיף מידע' button", () => {
  assert.ok(addInfoMenu.includes("+ להוסיף מידע"));
  assert.ok(addInfoMenu.includes('router.push({ pathname: "/tasks/[id]/edit", params: { id: "new" } });'));
  assert.ok(addInfoMenu.includes("showHomeInsightButton &&"));
  assert.ok(addInfoMenu.includes('router.push("/insights/new");'));
  assert.ok(addInfoMenu.includes('router.push("/positive-memories/new");'));
  assert.ok(addInfoMenu.includes('router.push("/arc-saving/activate");'));
});

test("required: FlexibleDailyScreen/DailyStartupSequenceOverlay mount AddInfoMenu with the real showHomeInsightButton setting -- never a hardcoded true, so Settings' own toggle is respected on both screens", () => {
  assert.ok(flexibleDailyScreen.includes("<AddInfoMenu showHomeInsightButton={showHomeInsightButton} />"));
  assert.ok(startupOverlay.includes("loadShowHomeInsightButtonSetting().then(setShowHomeInsightButton);"));
});
