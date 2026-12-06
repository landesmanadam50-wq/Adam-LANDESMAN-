import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcStrategyCalendarScreen.test.ts
 *
 * ARC Strategy task, Stage 8: source-text regression guard for
 * live/ArcStrategyCalendarScreen.tsx and app/arc-strategy/calendar.tsx
 * -- no React Native component test renderer exists in this codebase,
 * same convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcStrategyCalendarScreen.tsx");
const route = readSource("app/arc-strategy/calendar.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and forwards strategyId/date query params straight through as initialStrategyId/initialFocusDate", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-strategy/calendar"'));
  assert.ok(route.includes("<ArcStrategyCalendarScreen initialStrategyId={strategyId ?? null} initialFocusDate={date ?? null} />"));
});

test("reloads on focus by reading loadArcStrategies/loadArcStrategyStages straight from data/storage.ts, never a separate in-memory cache", () => {
  assert.match(screen, /import \{ loadArcStrategies, loadArcStrategyStages, upsertArcStrategyStage \} from "\.\.\/data\/storage\.ts";/);
  assert.ok(screen.includes("useFocusEffect("));
});

test("the strategy filter is a plain array filter over the loaded stages -- never a second, independently-fetched/cached list; 'הכל' (null) shows every strategy's own stages", () => {
  assert.ok(screen.includes('const visibleStages = filterStrategyId ? stages.filter((stage) => stage.strategyId === filterStrategyId) : stages;'));
});

test("the calendar component is rendered exactly once, fed visibleStages (the already-filtered list) -- the component itself never filters by strategy", () => {
  const occurrences = screen.split("<ArcStrategyMonthCalendar").length - 1;
  assert.equal(occurrences, 1);
  assert.ok(screen.includes("stages={visibleStages}"));
});

test("starting a range selection resets any leftover draft/day-detail state first, so a stale previous draft can never bleed into a fresh pick", () => {
  const fnIndex = screen.indexOf("function startRangeSelection() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("setSelectedDayDetail(null);"));
  assert.ok(fnBody.includes("setDraftRange(null);"));
  assert.ok(fnBody.includes("setRangeSelectionActive(true);"));
});

test("handleCreateStage requires a range, a target strategy, and a non-blank name before writing anything, and creates the stage via the shared createArcStrategyStage + resolveNextStageOrderForStrategy helpers -- never a hand-rolled order computation", () => {
  const fnIndex = screen.indexOf("async function handleCreateStage() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!draftRange || !draftStrategyId || !draftName.trim()) return;"));
  assert.ok(fnBody.includes("resolveNextStageOrderForStrategy(allStages, draftStrategyId)"));
  assert.ok(fnBody.includes("createArcStrategyStage(generateArcStrategyStageId(), draftStrategyId, draftName.trim()"));
  assert.ok(fnBody.includes("await upsertArcStrategyStage(stage);"));
});

test("when a strategy filter is active, creating a stage skips the strategy picker entirely and uses the filtered strategy directly -- startRangeSelection seeds draftStrategyId from filterStrategyId", () => {
  const fnIndex = screen.indexOf("function startRangeSelection() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("setDraftStrategyId(filterStrategyId);"));
  assert.ok(screen.includes("filterStrategyId === null && (")); // the strategy-picker chip row is only rendered when no filter is active
});

test("tapping a day calls resolveArcStrategyStagesForDate with the SAME visibleStages the calendar's own color bars are drawn from, so the detail list and the bars can never disagree", () => {
  assert.match(screen, /import \{ resolveArcStrategyStagesForDate \} from "\.\.\/arc\/arcStrategyTodo\.ts";/);
  assert.ok(screen.includes("const dayDetailStages = selectedDayDetail ? resolveArcStrategyStagesForDate(visibleStages, selectedDayDetail) : [];"));
});

test("the day-detail panel's edit action deep-links to the stage's OWN strategy edit screen, never a generic/ambiguous route", () => {
  assert.ok(screen.includes("router.push(`/arc-strategy/${stage.strategyId}/edit`)"));
});
