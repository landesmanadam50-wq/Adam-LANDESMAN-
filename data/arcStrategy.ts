/**
 * data/arcStrategy.ts
 *
 * ARC Strategy task, Stage 12: cascade-safe deletion orchestration --
 * deleting a todo item/stage/strategy never hard-deletes or silently
 * alters an already-scheduled Task. It only ever nulls that Task's own
 * `arcStrategyTodoItemId` (never `taskIdentityId`, status, completion
 * history, or any other field), orphaning it back into an ordinary,
 * unlinked task that keeps existing exactly as it did before -- "never
 * auto-delete completed tasks or silently alter already-scheduled
 * tasks due to a strategy edit." The lightweight ArcStrategyTodoItem/
 * ArcStrategyStage/ArcStrategy records themselves ARE really removed
 * (nothing else ever references them once their own parent is gone);
 * only the real Task rows they once linked to are preserved.
 *
 * data/storage.ts's own deleteArcStrategy / deleteArcStrategyStage /
 * deleteArcStrategyTodoItem stay deliberately non-cascading (plain
 * by-id removal from their own list, see each function's own doc) --
 * this module is the one place that orchestrates the cascade across
 * collections, same "thin I/O orchestration lives in data/*.ts, pure
 * logic lives in arc/*.ts" split as every other data/*.ts module.
 */

import { resolveStagesForStrategy } from "../arc/arcStrategy.ts";
import { resolveTodoItemsForStage } from "../arc/arcStrategyTodo.ts";
import {
  deleteArcStrategy,
  deleteArcStrategyStage,
  deleteArcStrategyTodoItem,
  loadArcStrategyStages,
  loadArcStrategyTodoItems,
  loadTasks,
  upsertTask,
} from "./storage.ts";

/** Nulls arcStrategyTodoItemId on every Task still linked to this one item, then deletes the item itself. The base case every cascade below calls repeatedly. */
export async function deleteArcStrategyTodoItemCascade(todoItemId: string): Promise<void> {
  const now = new Date().toISOString();
  const tasks = await loadTasks();
  for (const task of tasks.filter((task) => task.arcStrategyTodoItemId === todoItemId)) {
    await upsertTask({ ...task, arcStrategyTodoItemId: null, updatedAt: now });
  }
  await deleteArcStrategyTodoItem(todoItemId);
}

/** Cascades through this stage's own todo items (each orphaning its own linked Task rows), then deletes the stage itself. */
export async function deleteArcStrategyStageCascade(stageId: string): Promise<void> {
  const todoItems = await loadArcStrategyTodoItems();
  for (const item of resolveTodoItemsForStage(todoItems, stageId)) {
    await deleteArcStrategyTodoItemCascade(item.id);
  }
  await deleteArcStrategyStage(stageId);
}

/** Cascades through this strategy's own stages (each cascading through its own todo items in turn), then deletes the strategy itself. */
export async function deleteArcStrategyCascade(strategyId: string): Promise<void> {
  const stages = await loadArcStrategyStages();
  for (const stage of resolveStagesForStrategy(stages, strategyId)) {
    await deleteArcStrategyStageCascade(stage.id);
  }
  await deleteArcStrategy(strategyId);
}
