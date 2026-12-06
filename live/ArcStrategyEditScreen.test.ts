import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcStrategyEditScreen.test.ts
 *
 * ARC Strategy task, Stage 5: source-text regression guard for
 * live/ArcStrategyEditScreen.tsx and app/arc-strategy/[id]/edit.tsx --
 * no React Native component test renderer exists in this codebase,
 * same convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcStrategyEditScreen.tsx");
const route = readSource("app/arc-strategy/[id]/edit.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and forwards id straight through to ArcStrategyEditScreen", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-strategy/[id]/edit"'));
  assert.ok(route.includes("<ArcStrategyEditScreen id={id} />"));
});

test("isNew (id === \"new\") generates the strategy's own id upfront but never persists anything until handleSaveStrategy runs -- mirrors build/TaskEditorScreen.tsx's own deferred-creation convention", () => {
  assert.ok(screen.includes('const isNew = id === "new";'));
  assert.ok(screen.includes("const [strategyId, setStrategyId] = useState(isNew ? generateArcStrategyId() : id);"));
  const reloadIndex = screen.indexOf("const reload = useCallback(() => {");
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 200);
  assert.ok(reloadBody.includes("if (isNew) {"), "a brand-new strategy must never trigger a storage read for an id that doesn't exist yet");
});

test("reloads on focus by reading getArcStrategy/loadArcStrategyStages straight from data/storage.ts, never a separate in-memory cache", () => {
  assert.match(screen, /import \{ deleteArcStrategy, deleteArcStrategyStage, getArcStrategy, loadArcStrategyStages, upsertArcStrategy, upsertArcStrategyStage \} from "\.\.\/data\/storage\.ts";/);
  assert.ok(screen.includes("useFocusEffect("));
});

test("handleSaveStrategy requires both name and mainGoal to be non-blank before saving, and builds via createArcStrategy for a genuinely new record or a plain field-patch spread for an existing one", () => {
  const fnIndex = screen.indexOf("async function handleSaveStrategy()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!name.trim() || !mainGoal.trim()) return;"));
  assert.ok(fnBody.includes("createArcStrategy(strategyId, name.trim(), mainGoal.trim(), goalDescription.trim(), startDate, targetDate.trim() || null, now)"));
  assert.ok(fnBody.includes("await upsertArcStrategy(saved);"));
});

test("a blank targetDate is saved as null, never an empty string -- optional means optional", () => {
  assert.ok(screen.includes("targetDate: targetDate.trim() || null"));
});

test("handleAddStage generates a fresh stage id, computes its own next order via resolveNextStageOrderForStrategy, and persists through upsertArcStrategyStage -- never duplicating arc/arcStrategy.ts's own list logic inline", () => {
  const fnIndex = screen.indexOf("async function handleAddStage()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!newStageName.trim()) return;"));
  assert.ok(fnBody.includes("resolveNextStageOrderForStrategy(stages, strategyId)"));
  assert.ok(fnBody.includes("generateArcStrategyStageId()"));
  assert.ok(fnBody.includes("await upsertArcStrategyStage(stage);"));
});

test("handleToggleStageComplete uses the shared completeArcStrategyStage/reopenArcStrategyStage pure functions -- never setting completedAt inline", () => {
  const fnIndex = screen.indexOf("async function handleToggleStageComplete(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("completeArcStrategyStage(stage, now)"));
  assert.ok(fnBody.includes("reopenArcStrategyStage(stage, now)"));
});

test("handleMoveStage reorders via the shared reorderArcStrategyStages, never a hand-rolled swap written inline, and persists every stage belonging to THIS strategy (a reorder touches more than one row)", () => {
  const fnIndex = screen.indexOf("async function handleMoveStage(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("reorderArcStrategyStages(allStages, strategyId, ids, new Date().toISOString())"));
  assert.ok(fnBody.includes("reordered.filter((stage) => stage.strategyId === strategyId)"));
});

test("deleting a strategy requires an explicit confirm step (confirmDelete) before calling deleteArcStrategy -- never a bare, one-tap destructive action", () => {
  assert.ok(screen.includes("const [confirmDelete, setConfirmDelete] = useState(false);"));
  const fnIndex = screen.indexOf("async function handleDeleteStrategy()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await deleteArcStrategy(strategyId);"));
  assert.ok(screen.includes('onPress={() => setConfirmDelete(true)}'), "the destructive action must be gated behind a confirm step, not fired directly from the first tap");
});

test("the stage color picker reuses the shared ARC_STRATEGY_STAGE_COLOR_PRESETS table -- never a second, independently-hardcoded color list", () => {
  assert.match(screen, /import \{ ARC_STRATEGY_STAGE_COLOR_PRESETS, DEFAULT_ARC_STRATEGY_STAGE_COLOR \} from "\.\.\/arc\/arcStrategyStageColors\.ts";/);
  const chipRowOccurrences = screen.split("Object.entries(ARC_STRATEGY_STAGE_COLOR_PRESETS)").length - 1;
  assert.equal(chipRowOccurrences, 2, "both the per-stage edit block and the new-stage form render the same preset table");
});

test("the stage list (Stage 5 scope) never imports or renders the To-Do item model yet -- that lands in Stage 6+", () => {
  assert.ok(!screen.includes("ArcStrategyTodoItem"));
  assert.ok(!screen.includes('from "../arc/arcStrategyTodo.ts"'));
});
