import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/arcStrategy.test.ts
 *
 * ARC Strategy task, Stage 12: source-text regression guard for
 * data/arcStrategy.ts's own cascade-safe deletion orchestration, and
 * checkpoints confirming every real call site (ArcStrategyEditScreen,
 * ArcStrategyDiagramScreen) uses the cascade-safe functions rather than
 * data/storage.ts's own deliberately non-cascading raw deletes -- same
 * "not callable from a plain `node --test` run, source-text only"
 * convention every other data/*.ts AsyncStorage-orchestration file in
 * this codebase already uses.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/arcStrategy.ts");
const editScreen = readSource("live/ArcStrategyEditScreen.tsx");
const diagramScreen = readSource("live/ArcStrategyDiagramScreen.tsx");

test("deleteArcStrategyTodoItemCascade orphans (never deletes) every Task still linked to this item -- arcStrategyTodoItemId nulled, every other field including taskIdentityId/status/history left untouched", () => {
  const fnIndex = module_.indexOf("export async function deleteArcStrategyTodoItemCascade(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("tasks.filter((task) => task.arcStrategyTodoItemId === todoItemId)"));
  assert.ok(fnBody.includes("await upsertTask({ ...task, arcStrategyTodoItemId: null, updatedAt: now });"));
  assert.ok(fnBody.includes("await deleteArcStrategyTodoItem(todoItemId);"));
});

test("deleteArcStrategyStageCascade orphans every one of THIS stage's own todo items (via resolveTodoItemsForStage, never every todo item in storage) before deleting the stage itself", () => {
  const fnIndex = module_.indexOf("export async function deleteArcStrategyStageCascade(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("resolveTodoItemsForStage(todoItems, stageId)"));
  assert.ok(fnBody.includes("await deleteArcStrategyTodoItemCascade(item.id);"));
  assert.ok(fnBody.includes("await deleteArcStrategyStage(stageId);"));
});

test("deleteArcStrategyCascade cascades through THIS strategy's own stages (via resolveStagesForStrategy) before deleting the strategy itself", () => {
  const fnIndex = module_.indexOf("export async function deleteArcStrategyCascade(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("resolveStagesForStrategy(stages, strategyId)"));
  assert.ok(fnBody.includes("await deleteArcStrategyStageCascade(stage.id);"));
  assert.ok(fnBody.includes("await deleteArcStrategy(strategyId);"));
});

test("checkpoint: live/ArcStrategyEditScreen.tsx's handleDeleteStage/handleDeleteTodoItem/handleDeleteStrategy all go through the cascade-safe functions, never the raw data/storage.ts deletes directly", () => {
  assert.ok(editScreen.includes('import { deleteArcStrategyCascade, deleteArcStrategyStageCascade, deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";'));
  assert.ok(!editScreen.includes('deleteArcStrategyStage,\n') && !editScreen.includes('deleteArcStrategyTodoItem,\n'), "the plain, non-cascading deletes must no longer be imported straight from data/storage.ts");
  const deleteStageBody = editScreen.slice(editScreen.indexOf("async function handleDeleteStage("), editScreen.indexOf("\n  }\n", editScreen.indexOf("async function handleDeleteStage(")));
  assert.ok(deleteStageBody.includes("await deleteArcStrategyStageCascade(stageId);"));
  const deleteTodoBody = editScreen.slice(editScreen.indexOf("async function handleDeleteTodoItem("), editScreen.indexOf("\n  }\n", editScreen.indexOf("async function handleDeleteTodoItem(")));
  assert.ok(deleteTodoBody.includes("await deleteArcStrategyTodoItemCascade(itemId);"));
  const deleteStrategyBody = editScreen.slice(editScreen.indexOf("async function handleDeleteStrategy("), editScreen.indexOf("\n  }\n", editScreen.indexOf("async function handleDeleteStrategy(")));
  assert.ok(deleteStrategyBody.includes("await deleteArcStrategyCascade(strategyId);"));
});

test("checkpoint: live/ArcStrategyDiagramScreen.tsx's own handleDeleteTodoItem also goes through the cascade-safe function", () => {
  assert.ok(diagramScreen.includes('import { deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";'));
  const fnBody = diagramScreen.slice(diagramScreen.indexOf("async function handleDeleteTodoItem("), diagramScreen.indexOf("\n  }\n", diagramScreen.indexOf("async function handleDeleteTodoItem(")));
  assert.ok(fnBody.includes("await deleteArcStrategyTodoItemCascade(itemId);"));
});
