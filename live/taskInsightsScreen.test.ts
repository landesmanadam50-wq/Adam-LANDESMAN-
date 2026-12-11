import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/taskInsightsScreen.test.ts
 *
 * Productivity roadmap, Stage Y: source-text regression guard for the
 * insights screen's wiring and reachability. The actual aggregation
 * logic is covered separately in arc/taskInsights.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const layout = readSource("app/_layout.tsx");
const route = readSource("app/tasks/insights.tsx");
const screen = readSource("live/TaskInsightsScreen.tsx");

test("the insights route is registered in app/_layout.tsx", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/insights"/);
});

test("the route renders TaskInsightsScreen", () => {
  assert.match(route, /from ["']\.\.\/\.\.\/live\/TaskInsightsScreen\.tsx["']/);
});

// Simplified-architecture task, Phase 1 removed Today's link to this screen
// (hidden from normal navigation, never deleted -- the route itself stays
// registered, see the test above). MethodUnify Stage 29 deleted
// build/TodayScreen.tsx itself as part of the mandatory removal pass;
// confirmed via repo-wide grep that no screen links to "/tasks/insights" --
// that remains true, so there is no longer a dedicated screen to assert it
// against.

test("the screen only ever renders counts from arc/taskInsights.ts's pure aggregates -- never its own interpretation", () => {
  assert.match(screen, /import\s*\{[\s\S]*?buildTaskInsightsSummary[\s\S]*?\}\s*from\s*["']\.\.\/arc\/taskInsights\.ts["']/);
  assert.ok(screen.includes("-- ${row.count} פעמים"), "wording must be count-based ('selected X in N sessions'), never a diagnosis");
});

test("an empty journal shows a plain 'not enough data yet' message, never a crash or a fabricated number", () => {
  assert.ok(screen.includes("summary.totalEntries === 0"));
});
