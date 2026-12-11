import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/weeklyRoutineScreen.arcStrategy.test.ts
 *
 * ARC Strategy task, Stage 10: source-text regression guard for
 * build/WeeklyRoutineScreen.tsx's new "weekly strategic todos" section --
 * same source-text convention as build/taskEditorScreen.arcStrategy.test.ts,
 * since no React Native component test renderer exists in this codebase.
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const screen = readSource("build/WeeklyRoutineScreen.tsx");

test("reload() loads the 3 new ARC Strategy collections alongside the existing ones, into their own state slots", () => {
  assert.match(screen, /const \[arcStrategies, setArcStrategies\] = useState<ArcStrategy\[\]>\(\[\]\);/);
  assert.match(screen, /const \[arcStrategyStages, setArcStrategyStages\] = useState<ArcStrategyStage\[\]>\(\[\]\);/);
  assert.match(screen, /const \[arcStrategyTodoItems, setArcStrategyTodoItems\] = useState<ArcStrategyTodoItem\[\]>\(\[\]\);/);
  const reloadIndex = screen.indexOf("const reload = useCallback");
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 1000);
  assert.ok(reloadBody.includes("loadArcStrategies()"));
  assert.ok(reloadBody.includes("loadArcStrategyStages()"));
  assert.ok(reloadBody.includes("loadArcStrategyTodoItems()"));
  assert.ok(reloadBody.includes("setArcStrategies(strategies);"));
  assert.ok(reloadBody.includes("setArcStrategyStages(stages);"));
  assert.ok(reloadBody.includes("setArcStrategyTodoItems(todoItems);"));
});

test("weeklyArcStrategyTodos is resolved purely from resolveArcStrategyTodosForDateRange over the displayed week's own first/last dates -- never a separately-fetched or separately-ranked list", () => {
  assert.ok(
    screen.includes(
      "const weeklyArcStrategyTodos = resolveArcStrategyTodosForDateRange(arcStrategyTodoItems, arcStrategyStages, weekDates[0], weekDates[6]);",
    ),
  );
});

test("handleScheduleArcStrategyTodo deep-links to the ordinary task editor with exactly the expected params, including the conditional spreads for description/duration/forcedTaskIdentityId/lockRecurrenceToOnce", () => {
  const fnIndex = screen.indexOf("function handleScheduleArcStrategyTodo(item: ArcStrategyTodoItem)");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes('pathname: "/tasks/new/edit"'));
  assert.ok(fnBody.includes("title: item.name,"));
  assert.ok(fnBody.includes("...(item.description ? { description: item.description } : {}),"));
  assert.ok(
    fnBody.includes(
      "...(item.estimatedDurationMinutes !== null ? { expectedDurationMinutes: String(item.estimatedDurationMinutes) } : {}),",
    ),
  );
  assert.ok(fnBody.includes("todoUrgency: String(item.urgency),"));
  assert.ok(fnBody.includes("todoImportance: String(item.importance),"));
  assert.ok(fnBody.includes("arcStrategyTodoItemId: item.id,"));
  assert.ok(fnBody.includes("...(item.linkedTaskIdentityId ? { forcedTaskIdentityId: item.linkedTaskIdentityId } : {}),"));
  assert.ok(fnBody.includes('...(item.kind === "one_time" ? { lockRecurrenceToOnce: "1" } : {}),'));
});

test("the whole section is gated on weeklyArcStrategyTodos.length > 0 -- renders nothing at all (no header, no empty-state card) for a zero-ARC-Strategy-data user", () => {
  assert.ok(screen.includes("{weeklyArcStrategyTodos.length > 0 && ("));
  const sectionIndex = screen.indexOf("{weeklyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1200);
  assert.ok(sectionBody.includes("משימות אסטרטגיות השבוע"));
  assert.ok(sectionBody.includes("weeklyArcStrategyTodos.map((item) => {"));
});

test("each row resolves its own stage/strategy by id from the already-loaded lists (never a second lookup/fetch) and shows the stage's own color as a dot", () => {
  const sectionIndex = screen.indexOf("{weeklyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1200);
  assert.ok(sectionBody.includes("arcStrategyStages.find((candidate) => candidate.id === item.stageId)"));
  assert.ok(sectionBody.includes("arcStrategies.find((candidate) => candidate.id === item.strategyId)"));
  assert.ok(sectionBody.includes("backgroundColor: stage.color"));
});

test("the schedule button calls handleScheduleArcStrategyTodo with that exact row's own item, never a stale/shared reference", () => {
  const sectionIndex = screen.indexOf("{weeklyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1400);
  assert.ok(sectionBody.includes("onPress={() => handleScheduleArcStrategyTodo(item)}"));
  assert.ok(sectionBody.includes("שיבוץ"));
});
