import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/arcGymRehearsalHistoryScreen.test.ts
 *
 * MethodUnify task, Stage 25: source-text regression guard for
 * build/ArcGymRehearsalHistoryScreen.tsx and app/arc-gym/rehearsal-history.tsx
 * -- no React Native component test renderer exists in this codebase,
 * same convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("build/ArcGymRehearsalHistoryScreen.tsx");
const route = readSource("app/arc-gym/rehearsal-history.tsx");
const layout = readSource("app/_layout.tsx");
const arcGymScreen = readSource("build/ArcGymScreen.tsx");

test("the route is registered in app/_layout.tsx and renders ArcGymRehearsalHistoryScreen with no params", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-gym/rehearsal-history"'));
  assert.ok(route.includes('import ArcGymRehearsalHistoryScreen from "../../build/ArcGymRehearsalHistoryScreen.tsx";'));
  assert.ok(route.includes("<ArcGymRehearsalHistoryScreen />"));
});

test("ArcGymScreen links to the history screen", () => {
  assert.ok(arcGymScreen.includes('onPress={() => router.push("/arc-gym/rehearsal-history")}'));
});

test("reads the Stage 23 rehearsal log via loadArcGymRehearsalLog, reloading on every focus -- never a second, independently-written log read", () => {
  assert.match(screen, /import \{ loadArcGymRehearsalLog \} from "\.\.\/data\/storage\.ts";/);
  assert.ok(screen.includes("useFocusEffect(reload);"));
});

test("shows a per-category count via countArcGymRehearsalsByCategory for all 4 categories, and the most recent entries via sortArcGymRehearsalLogByRecency", () => {
  assert.match(screen, /import \{ countArcGymRehearsalsByCategory, sortArcGymRehearsalLogByRecency \} from "\.\.\/arc\/arcGymRehearsal\.ts";/);
  assert.ok(screen.includes("countArcGymRehearsalsByCategory(entries, category)"));
  assert.ok(screen.includes("const recent = sortArcGymRehearsalLogByRecency(entries).slice(0, 30);"));
  const orderIndex = screen.indexOf("const CATEGORY_ORDER");
  const orderLine = screen.slice(orderIndex, screen.indexOf(";", orderIndex) + 1);
  for (const category of ["emotional_state", "urge", "behavior", "ability"]) {
    assert.ok(orderLine.includes(`"${category}"`), `CATEGORY_ORDER must include ${category}`);
  }
});

test("this screen never shows a second, duplicated 'real practice' counter -- it is rehearsal-only by design, since a real completion is already visible on its own existing history screen for every category", () => {
  assert.equal((screen.match(/loadArc\w*\(/g) ?? []).length, 1, "exactly one load call -- the rehearsal log itself, never a second load for a duplicated 'real' counter");
  assert.ok(!screen.includes("realCount") && !screen.includes("RealPractice"));
});
