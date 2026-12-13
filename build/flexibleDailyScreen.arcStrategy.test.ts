import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/flexibleDailyScreen.arcStrategy.test.ts
 *
 * ARC Strategy task, Stage 11: source-text regression guard for
 * build/FlexibleDailyScreen.tsx's new "strategic tasks for today"
 * section -- same source-text convention as
 * build/weeklyRoutineScreen.arcStrategy.test.ts's own Stage 10 tests,
 * since no React Native component test renderer exists in this codebase.
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const screen = readSource("build/FlexibleDailyScreen.tsx");
const controllerSource = readSource("live/components/useFlexibleDayController.ts");

test("Stage 12 fix: Home has an actual entry card linking to /arc-strategy -- the one piece missing from Stages 1-12 (every screen/route existed, but nothing on Home ever linked to any of them)", () => {
  assert.ok(screen.includes('onPress={() => router.push("/arc-strategy")}'));
  assert.ok(screen.includes("ARC Strategy"));
  const cardIndex = screen.indexOf('onPress={() => router.push("/arc-strategy")}');
  const cardBody = screen.slice(cardIndex - 200, cardIndex + 50);
  assert.ok(cardBody.includes("isTodayMode && !hideHomeOnlyCards"), "same visibility gating as every other ARC route card on this screen");
});

test("reload() loads the 3 new ARC Strategy collections alongside the existing ones, into their own state slots", () => {
  assert.match(screen, /const \[arcStrategies, setArcStrategies\] = useState<ArcStrategy\[\]>\(\[\]\);/);
  assert.match(screen, /const \[arcStrategyStages, setArcStrategyStages\] = useState<ArcStrategyStage\[\]>\(\[\]\);/);
  assert.match(screen, /const \[arcStrategyTodoItems, setArcStrategyTodoItems\] = useState<ArcStrategyTodoItem\[\]>\(\[\]\);/);
  const reloadIndex = screen.indexOf("const reload = useCallback");
  const reloadBody = screen.slice(reloadIndex, reloadIndex + 1300);
  assert.ok(reloadBody.includes("loadArcStrategies()"));
  assert.ok(reloadBody.includes("loadArcStrategyStages()"));
  assert.ok(reloadBody.includes("loadArcStrategyTodoItems()"));
  assert.ok(reloadBody.includes("setArcStrategies(arcStrategyList);"));
  assert.ok(reloadBody.includes("setArcStrategyStages(arcStrategyStageList);"));
  assert.ok(reloadBody.includes("setArcStrategyTodoItems(arcStrategyTodoItemList);"));
});

test("dailyArcStrategyTodos is resolved purely from resolveArcStrategyTodosForDateRange over THIS exact date (dateLocal to dateLocal), never the whole week", () => {
  assert.ok(
    screen.includes(
      "const dailyArcStrategyTodos = resolveArcStrategyTodosForDateRange(arcStrategyTodoItems, arcStrategyStages, dateLocal, dateLocal);",
    ),
  );
});

test("handleScheduleArcStrategyTodoToday deep-links to the ordinary task editor, always as a single To-Do instance for dateLocal (isTodoItem=1 + scheduledDate + lockRecurrenceToOnce, unconditionally -- regardless of the strategy todo's own recurring/one_time kind)", () => {
  const fnIndex = screen.indexOf("function handleScheduleArcStrategyTodoToday(item: ArcStrategyTodoItem)");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes('pathname: "/tasks/new/edit"'));
  assert.ok(fnBody.includes("title: item.name,"));
  assert.ok(fnBody.includes("scheduledDate: dateLocal,"));
  assert.ok(fnBody.includes('isTodoItem: "1",'));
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
  // unconditional, unlike the weekly screen's own kind-dependent spread --
  // a daily add is always a single instance no matter the item's own kind.
  assert.ok(fnBody.includes('lockRecurrenceToOnce: "1",'));
  assert.ok(!fnBody.includes('...(item.kind === "one_time" ? { lockRecurrenceToOnce: "1" } : {}),'));
});

test("the whole section is gated on dailyArcStrategyTodos.length > 0 -- renders nothing at all (no header, no empty-state card) for a zero-ARC-Strategy-data user", () => {
  assert.ok(screen.includes("{dailyArcStrategyTodos.length > 0 && ("));
  const sectionIndex = screen.indexOf("{dailyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1400);
  assert.ok(sectionBody.includes("משימות אסטרטגיות להיום"));
  assert.ok(sectionBody.includes("dailyArcStrategyTodos.map((item) => {"));
});

test("each row resolves its own stage/strategy by id from the already-loaded lists and shows the stage's own color as a dot, same convention as the weekly screen's own row", () => {
  const sectionIndex = screen.indexOf("{dailyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1400);
  assert.ok(sectionBody.includes("arcStrategyStages.find((candidate) => candidate.id === item.stageId)"));
  assert.ok(sectionBody.includes("arcStrategies.find((candidate) => candidate.id === item.strategyId)"));
  assert.ok(sectionBody.includes("backgroundColor: stage.color"));
});

test("the \"הוסף להיום\" button calls handleScheduleArcStrategyTodoToday with that exact row's own item, never a stale/shared reference", () => {
  const sectionIndex = screen.indexOf("{dailyArcStrategyTodos.length > 0 && (");
  const sectionBody = screen.slice(sectionIndex, sectionIndex + 1400);
  assert.ok(sectionBody.includes("onPress={() => handleScheduleArcStrategyTodoToday(item)}"));
  assert.ok(sectionBody.includes("הוסף להיום"));
});

test("arc/todoList.ts's own ranking/weaving engine is never imported or touched by this change -- resolveTodoList/resolveWovenDaySections/TODO_PIN_START_OF_DAY stay the only imports from that module", () => {
  // Floating Overlay Restructure task, Stage 2: this exact import now
  // lives in the shared live/components/useFlexibleDayController.ts
  // (which FlexibleDailyScreen.tsx mounts via useFlexibleDayController)
  // rather than directly in this screen -- the underlying guarantee
  // (no second, independent ranking/weaving implementation anywhere)
  // is unchanged.
  assert.match(controllerSource, /import \{ resolveTodoList, resolveWovenDaySections, TODO_PIN_START_OF_DAY \} from "\.\.\/\.\.\/arc\/todoList\.ts";/);
  assert.ok(screen.includes('import { useFlexibleDayController } from "../live/components/useFlexibleDayController.ts";'));
  assert.match(screen, /import type \{ TodoPlanEntry \} from "\.\.\/arc\/todoList\.ts";/);
});
