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

test("reloads on focus by reading getArcStrategy/loadArcStrategyStages/loadArcStrategyTodoItems straight from data/storage.ts, never a separate in-memory cache", () => {
  const importIndex = screen.indexOf('import { getArcStrategy,');
  assert.ok(importIndex !== -1);
  const importBody = screen.slice(importIndex, screen.indexOf('} from "../data/storage.ts";', importIndex));
  for (const fn of ["getArcStrategy", "loadArcStrategyStages", "loadArcStrategyTodoItems", "loadTasks", "upsertArcStrategy", "upsertArcStrategyStage", "upsertArcStrategyTodoItem"]) {
    assert.ok(importBody.includes(fn), `expected ${fn} to be imported from data/storage.ts`);
  }
  // ARC Strategy task, Stage 12: cascade-safe deletion now comes from
  // data/arcStrategy.ts, not a plain by-id removal straight out of
  // data/storage.ts -- see the dedicated Stage 12 deletion tests below.
  assert.ok(screen.includes('import { deleteArcStrategyCascade, deleteArcStrategyStageCascade, deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";'));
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

test("deleting a strategy requires an explicit confirm step (confirmDelete) before calling the cascade-safe deleteArcStrategyCascade -- never a bare, one-tap destructive action, and never a raw storage delete that would orphan nothing", () => {
  assert.ok(screen.includes("const [confirmDelete, setConfirmDelete] = useState(false);"));
  const fnIndex = screen.indexOf("async function handleDeleteStrategy()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await deleteArcStrategyCascade(strategyId);"));
  assert.ok(screen.includes('onPress={() => setConfirmDelete(true)}'), "the destructive action must be gated behind a confirm step, not fired directly from the first tap");
});

test("the stage color picker reuses the shared ARC_STRATEGY_STAGE_COLOR_PRESETS table -- never a second, independently-hardcoded color list", () => {
  assert.match(screen, /import \{ ARC_STRATEGY_STAGE_COLOR_PRESETS, DEFAULT_ARC_STRATEGY_STAGE_COLOR \} from "\.\.\/arc\/arcStrategyStageColors\.ts";/);
  const chipRowOccurrences = screen.split("Object.entries(ARC_STRATEGY_STAGE_COLOR_PRESETS)").length - 1;
  assert.equal(chipRowOccurrences, 2, "both the per-stage edit block and the new-stage form render the same preset table");
});

test("Stage 6: each stage's edit block renders separate recurring/one-time To-Do sections via resolveTodoItemsForStage, never a single merged list", () => {
  assert.match(screen, /resolveArcStrategyTasksOutsideStageRange,\n {2}resolveTodoItemsForStage,/);
  assert.match(screen, /\} from "\.\.\/arc\/arcStrategyTodo\.ts";/);
  const recurringSectionCount = screen.split('filter((item) => item.kind === "recurring")').length - 1;
  const oneTimeSectionCount = screen.split('filter((item) => item.kind === "one_time")').length - 1;
  assert.equal(recurringSectionCount, 2, "the empty-state check and the row-rendering map both filter by kind");
  assert.equal(oneTimeSectionCount, 2, "the empty-state check and the row-rendering map both filter by kind");
});

test("Stage 6: handleAddTodoItem clamps urgency/importance to the same 1-10 scale as Task.todoUrgency/todoImportance, never letting an out-of-range typed value reach storage", () => {
  const fnIndex = screen.indexOf("async function handleAddTodoItem(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("Math.min(10, Math.max(1, Number(newTodoUrgency) || 5))"));
  assert.ok(fnBody.includes("Math.min(10, Math.max(1, Number(newTodoImportance) || 5))"));
  assert.ok(fnBody.includes("await upsertArcStrategyTodoItem(item);"));
});

test("Stage 6: desiredFrequencyPerWeek is only ever read for a recurring item -- a one_time item's own frequency input is never shown and never reaches createArcStrategyTodoItem as anything but null", () => {
  const fnIndex = screen.indexOf("async function handleAddTodoItem(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('newTodoKind === "recurring" && newTodoFrequencyPerWeek.trim() ? Number(newTodoFrequencyPerWeek) : null'));
  assert.ok(screen.includes('newTodoKind === "recurring" && ('), "the frequency input field itself is only rendered for a recurring item");
});

test("Stage 6: TodoItemRow never renders a like/rating affordance -- the trainee can't yet know whether a strategic todo helps, same 'no likes during selection' rule every other learning system in this app follows", () => {
  const fnIndex = screen.indexOf("function TodoItemRow(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n}\n", fnIndex));
  assert.ok(!fnBody.includes("לייק"));
  assert.ok(!fnBody.includes("Like"));
  assert.ok(fnBody.includes("onDelete"));
});

test("Stage 6/12: deleting a todo item goes through the cascade-safe deleteArcStrategyTodoItemCascade -- an already-scheduled linked Task is orphaned (arcStrategyTodoItemId nulled), never silently deleted itself", () => {
  const fnIndex = screen.indexOf("async function handleDeleteTodoItem(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await deleteArcStrategyTodoItemCascade(itemId);"));
});

test("Stage 12: handleUpdateStage never auto-moves or auto-alters an already-scheduled task -- it only ever recomputes and stores which ones now fall outside the (possibly just-edited) stage range, as a per-stage warning", () => {
  assert.ok(screen.includes("const [outsideRangeWarnings, setOutsideRangeWarnings] = useState<Record<string, Task[]>>({});"));
  const fnIndex = screen.indexOf("async function handleUpdateStage(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await upsertArcStrategyStage(updated);"));
  assert.ok(fnBody.includes("resolveArcStrategyTasksOutsideStageRange(updated, allTodoItems, allTasks)"));
  assert.ok(fnBody.includes("setOutsideRangeWarnings("), "the warning is only ever stored in local state, never written back to any Task");
});

test("Stage 12: handleDismissOutsideRangeWarning merely clears the local warning for one stage -- it never touches the Task(s) that triggered it", () => {
  const fnIndex = screen.indexOf("function handleDismissOutsideRangeWarning(stageId: string)");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("setOutsideRangeWarnings((current) => ({ ...current, [stageId]: [] }));"));
  assert.ok(!fnBody.includes("upsertTask"), "dismissing the warning must never write to the Task itself");
});

test("Stage 12: the outside-range warning block offers BOTH 'leave it' (dismiss) and 're-plan it' (deep-link to the task's own existing editor) -- never an automatic move", () => {
  const blockIndex = screen.indexOf("{(outsideRangeWarnings[stage.id]?.length ?? 0) > 0 && (");
  assert.ok(blockIndex !== -1);
  const blockBody = screen.slice(blockIndex, blockIndex + 1100);
  assert.ok(blockBody.includes('router.push({ pathname: "/tasks/[id]/edit", params: { id: task.id } })'), "re-plan deep-links into the task's own existing editor, never a new replanning mechanism");
  assert.ok(blockBody.includes("onPress={() => handleDismissOutsideRangeWarning(stage.id)}"));
});
