import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/flexibleDayFloatingView.test.ts
 *
 * Floating Overlay Restructure task, Stage 3: source-text regression
 * guard for live/components/FlexibleDayFloatingView.tsx -- the compact
 * day-management view Stage 4 will host inside the floating overlay's
 * own native-embedded RN surface. Not rendered under `node --test` in
 * this codebase, same convention as every other screen/component test
 * here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("live/components/FlexibleDayFloatingView.tsx");

test("mounts the shared controller for today's date -- the SAME hook build/FlexibleDailyScreen.tsx uses, never a second implementation", () => {
  assert.ok(source.includes('import { useFlexibleDayController } from "./useFlexibleDayController.ts";'));
  assert.ok(source.includes("const dateLocal = todayLocalDateString();"));
  assert.ok(source.includes("const controller = useFlexibleDayController(dateLocal);"));
});

test("loads the core data once on mount via a stable, empty-deps effect", () => {
  const effectIndex = source.indexOf("useEffect(() => {\n    void controller.reload();");
  assert.ok(effectIndex !== -1);
  assert.ok(source.slice(effectIndex, effectIndex + 200).includes("}, []);"));
});

test("has no dependency on expo-router's navigation hooks -- everything out of scope goes through the onRequestAppScreen/onCollapse callback props instead", () => {
  assert.ok(!source.includes('from "expo-router"'));
  assert.ok(source.includes("onCollapse?: () => void;"));
  assert.ok(source.includes("onRequestAppScreen?: (path: string, params?: Record<string, string>) => void;"));
  assert.ok(source.includes('onPress={onCollapse}'));
  assert.ok(source.includes('onPress={() => onRequestAppScreen("/tasks/[id]/edit", { id: "new" })}'));
});

test("row actions call the real arc/tasks.ts status transitions directly, then sync (reload + emit + recompute free time) -- never a parallel status mechanism", () => {
  assert.ok(source.includes('import { completeTask, createEmptyTask, generateTaskId, pauseTask, postponeTask, startTask } from "../../arc/tasks.ts";'));
  for (const fn of ["handleStart", "handlePause", "handleComplete", "handlePostpone"]) {
    const index = source.indexOf(`async function ${fn}(task: Task) {`);
    assert.ok(index !== -1, `${fn} must exist`);
    const body = source.slice(index, index + 220);
    assert.ok(body.includes("await upsertTask("), `${fn} must persist via upsertTask`);
    assert.ok(body.includes("await syncAfterTaskAction();"), `${fn} must sync via syncAfterTaskAction() after persisting, not a bare controller.reload()`);
  }
  assert.ok(source.includes("await upsertTask(startTask(task, new Date().toISOString()));"));
  assert.ok(source.includes("await upsertTask(pauseTask(task, new Date().toISOString()));"));
  assert.ok(source.includes("await upsertTask(completeTask(task, new Date().toISOString()));"));
  assert.ok(source.includes("await upsertTask(postponeTask(task, null, null, new Date().toISOString()));"));
});

test("Floating Overlay Restructure task, Stage 6: syncAfterTaskAction reloads the controller, notifies other mounted Flexible Day roots, and recomputes the free-time-window notification -- the one place the 4 direct-upsertTask actions above close the gap the shared controller's own mutation functions don't cover (they don't do start/pause/complete/postpone at all)", () => {
  assert.ok(source.includes('import { emitFlexibleDayChanged } from "./flexibleDayChangeEmitter.ts";'));
  assert.ok(source.includes('import { recomputeFreeTimeWindowNotification } from "../../data/freeTimeWindowNotification.ts";'));
  const index = source.indexOf("async function syncAfterTaskAction() {");
  assert.ok(index !== -1);
  const body = source.slice(index, index + 200);
  assert.ok(body.includes("await controller.reload();"));
  assert.ok(body.includes("emitFlexibleDayChanged();"));
  assert.ok(body.includes("void recomputeFreeTimeWindowNotification();"));
});

test("fixed-row reorder (up/down) and inline retime both call the controller's own methods, never a second mutation path", () => {
  assert.ok(source.includes('onPress={() => void controller.reorderEntry(entry.task.id, "up")}'));
  assert.ok(source.includes('onPress={() => void controller.reorderEntry(entry.task.id, "down")}'));
  assert.ok(source.includes("const result = await controller.retimeEntry(entry, editDraft);"));
  assert.ok(source.includes("setEditError(result.error);"), "a retime validation failure must surface controller.retimeEntry's own error, never swallow it");
});

test("To-Do rows wire the controller's own drag responder/refs, never a second drag implementation", () => {
  const rowIndex = source.indexOf("function renderTodoRow(");
  const rowBody = source.slice(rowIndex, rowIndex + 900);
  assert.ok(rowBody.includes("controller.draggingTodoId"));
  assert.ok(rowBody.includes("controller.dragTranslateYRef.current"));
  assert.ok(rowBody.includes("controller.rowLayoutsRef.current.set(task.id,"));
  assert.ok(rowBody.includes("{...controller.createTodoDragResponder(task.id).panHandlers}"));
});

test("free-time windows are resolved via arc/freeTimeWindow.ts's own resolveFreeTimeWindows, never recomputed locally, and the quick-add control creates a real Task scheduled into the tapped window", () => {
  assert.ok(source.includes('import { resolveFreeTimeWindows } from "../../arc/freeTimeWindow.ts";'));
  assert.ok(source.includes("const freeWindows = resolveFreeTimeWindows(scheduled, null);"));
  const quickAddIndex = source.indexOf("async function submitQuickAdd(");
  const quickAddBody = source.slice(quickAddIndex, quickAddIndex + 900);
  assert.ok(quickAddBody.includes("createEmptyTask(generateTaskId(), title, title, now)"));
  assert.ok(quickAddBody.includes("scheduledDate: dateLocal,"));
  assert.ok(quickAddBody.includes("scheduledTime: formatMinutesToClockTime(window.startMinutes),"));
  assert.ok(quickAddBody.includes("if (startImmediately) task = startTask(task, now);"));
  assert.ok(quickAddBody.includes("await upsertTask(task);"));
  assert.ok(quickAddBody.includes("await syncAfterTaskAction();"));
});

test("current/next highlighting comes from arc/dailyPlan.ts's own resolveCurrentTaskState, never a second current-task decision", () => {
  assert.ok(source.includes('import { resolveCurrentTaskState } from "../../arc/dailyPlan.ts";'));
  assert.ok(source.includes("const { current, next } = resolveCurrentTaskState(scheduled, new Date());"));
});
