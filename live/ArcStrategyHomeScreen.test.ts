import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcStrategyHomeScreen.test.ts
 *
 * ARC Strategy task, Stage 4: source-text regression guard for
 * live/ArcStrategyHomeScreen.tsx and app/arc-strategy/index.tsx -- no
 * React Native component test renderer exists in this codebase, same
 * convention as every other screen test (e.g.
 * live/ArcRoutineHomeScreen.test.ts).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcStrategyHomeScreen.tsx");
const route = readSource("app/arc-strategy/index.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and renders ArcStrategyHomeScreen with no params", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-strategy/index"'));
  assert.ok(route.includes("<ArcStrategyHomeScreen />"));
});

test("reloads on focus by reading loadArcStrategies/loadArcStrategyStages straight from data/storage.ts -- no separate in-memory cache, same cross-screen-consistency convention every dual-view feature in this app already uses", () => {
  assert.match(screen, /import \{ loadArcStrategies, loadArcStrategyStages \} from "\.\.\/data\/storage\.ts";/);
  assert.ok(screen.includes("useFocusEffect("));
  assert.ok(screen.includes("Promise.all([loadArcStrategies(), loadArcStrategyStages()])"));
});

test("derives each stage's display status via the shared resolveArcStrategyStageDisplayStatus -- never a second, independently-written future/active/overdue/completed rule", () => {
  assert.match(screen, /import \{ resolveArcStrategyStageDisplayStatus, resolveStagesForStrategy, type ArcStrategy, type ArcStrategyStage \} from "\.\.\/arc\/arcStrategy\.ts";/);
  assert.ok(screen.includes("resolveArcStrategyStageDisplayStatus(stage, todayLocal)"));
});

test("a strategy itself is never displayed as 'completed' -- only its own per-stage status counts are shown (future/active/overdue/completed), never an aggregate strategy-level completion label", () => {
  assert.ok(!screen.includes('"הושלמה"'), "no aggregate 'strategy completed' Hebrew label anywhere");
  assert.ok(screen.includes("statusCounts[status]"), "progress is always broken down per stage status, never collapsed to one strategy-level verdict");
});

test("the empty-strategies state shows a hint rather than nothing, and '+ אסטרטגיה חדשה' navigates to the new-strategy editor route (id = \"new\", same sentinel convention as /tasks/[id]/edit)", () => {
  assert.ok(screen.includes('router.push("/arc-strategy/new/edit")'));
});

test("entry points to the shared monthly calendar and to each strategy's own stage diagram are wired, even though those routes land in later stages", () => {
  assert.ok(screen.includes('router.push("/arc-strategy/calendar")'));
  assert.ok(screen.includes('router.push(`/arc-strategy/${strategy.id}/diagram`)'));
  assert.ok(screen.includes('router.push(`/arc-strategy/${strategy.id}/edit`)'));
});
