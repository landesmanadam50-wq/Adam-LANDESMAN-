import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcStrategyDiagramScreen.test.ts
 *
 * ARC Strategy task, Stage 9: source-text regression guard for
 * live/ArcStrategyDiagramScreen.tsx and app/arc-strategy/[id]/diagram.tsx
 * -- no React Native component test renderer exists in this codebase,
 * same convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcStrategyDiagramScreen.tsx");
const route = readSource("app/arc-strategy/[id]/diagram.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and forwards id straight through as strategyId", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-strategy/[id]/diagram"'));
  assert.ok(route.includes("<ArcStrategyDiagramScreen strategyId={id} />"));
});

test("the diagram is a plain vertical stack with a '↓' text connector between consecutive stage boxes -- never react-native-svg or any graph-layout library", () => {
  assert.ok(!screen.includes('from "react-native-svg"'));
  assert.ok(!screen.includes("<Svg"));
  assert.ok(screen.includes('<Text style={styles.connector}>↓</Text>'));
});

test("reloads on focus by reading getArcStrategy/loadArcStrategyStages/loadArcStrategyTodoItems/loadArcStrategyTodoCompletions straight from data/storage.ts, never a separate in-memory cache", () => {
  assert.ok(screen.includes("useFocusEffect("));
  for (const fn of ["getArcStrategy", "loadArcStrategyStages", "loadArcStrategyTodoItems", "loadArcStrategyTodoCompletions"]) {
    assert.ok(screen.includes(fn), `expected ${fn} to be called`);
  }
});

test("stages are resolved via the shared resolveStagesForStrategy (already sorted by order) -- never a second, independently-written sort", () => {
  assert.ok(screen.includes("resolveStagesForStrategy(allStages, strategyId)"));
});

test("each stage box's own progress line is built from the shared resolveArcStrategyStageProgress -- never duplicating that computation", () => {
  assert.ok(screen.includes("resolveArcStrategyStageProgress(stage, todoItems, completions)"));
});

test("reordering a stage reuses the shared reorderArcStrategyStages, same shape as live/ArcStrategyEditScreen.tsx's own handleMoveStage -- never a hand-rolled swap written inline a second time", () => {
  const fnIndex = screen.indexOf("async function handleMoveStage(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("reorderArcStrategyStages(allStages, strategyId, ids, new Date().toISOString())"));
});

test("adding a stage from the diagram requires a name AND both dates before writing anything, and uses the shared createArcStrategyStage + resolveNextStageOrderForStrategy helpers", () => {
  const fnIndex = screen.indexOf("async function handleAddStage() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!newStageName.trim() || !newStageStartDate.trim() || !newStageEndDate.trim()) return;"));
  assert.ok(fnBody.includes("resolveNextStageOrderForStrategy(allStages, strategyId)"));
  assert.ok(fnBody.includes("createArcStrategyStage(generateArcStrategyStageId(), strategyId"));
});

test("tapping 'עריכה / הוספת משימה' toggles an inline expansion (expandedStageId) -- editing a stage's linked tasks never requires leaving this screen or returning to the calendar", () => {
  assert.ok(screen.includes("const [expandedStageId, setExpandedStageId] = useState<string | null>(null);"));
  assert.ok(screen.includes("setExpandedStageId(expanded ? null : stage.id)"));
});

test("'📅 לוח חודשי' deep-links to the shared calendar, pre-filtered to this strategy and pre-focused on the stage's own startDate -- the spec's own 'jump from the diagram directly to the stage's date range on the calendar' requirement", () => {
  assert.ok(screen.includes("router.push(`/arc-strategy/calendar?strategyId=${strategy.id}&date=${stage.startDate}`)"));
});

test("handleAddTodoItem clamps urgency/importance to the same 1-10 scale as Task.todoUrgency/todoImportance, same guard as live/ArcStrategyEditScreen.tsx's own handleAddTodoItem", () => {
  const fnIndex = screen.indexOf("async function handleAddTodoItem(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("Math.min(10, Math.max(1, Number(newTodoUrgency) || 5))"));
  assert.ok(fnBody.includes("Math.min(10, Math.max(1, Number(newTodoImportance) || 5))"));
});

test("deleting a todo item from the diagram goes through the cascade-safe deleteArcStrategyTodoItemCascade, same as the stage-edit screen's own deletion", () => {
  assert.ok(screen.includes('import { deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";'));
  const fnIndex = screen.indexOf("async function handleDeleteTodoItem(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await deleteArcStrategyTodoItemCascade(itemId);"));
});
