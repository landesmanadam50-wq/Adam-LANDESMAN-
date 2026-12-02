import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/postponementEmotionalScreen.test.ts
 *
 * Unified Emotional Check-In and Task Postponement System, section 3,
 * Option B: source-text regression guard for
 * live/PostponementEmotionalScreen.tsx -- the two smiley choices and
 * their routing through the SAME shared module the Home screen/widget
 * use.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/PostponementEmotionalScreen.tsx");
const route = readSource("app/tasks/[id]/postpone-emotional.tsx");
const layout = readSource("app/_layout.tsx");

test("the postpone-emotional route is registered and passes taskId straight through", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/\[id\]\/postpone-emotional"/);
  assert.ok(route.includes("PostponementEmotionalScreen taskId={id}"));
});

test("required test 7 (postponement intervention) + required test 17 (navigation back to Task LIVE): the 'קשה לפעול' button opens the new unified Act Now flow with THIS exact taskId -- never re-resolved, never left null (which would mean 'resolve the active task instead')", () => {
  assert.ok(screen.includes('router.push({ pathname: "/act-now", params: { taskId } })'));
});

test("Unified ARC Simplification: no smiley remains -- a single plain 'קשה לפעול' button replaces the old 2-smiley choice", () => {
  assert.ok(!screen.includes("😟") && !screen.includes("🙂"));
  assert.ok(screen.includes("קשה לפעול"));
});

test("never implements a second ARC engine itself -- only navigates to the existing route", () => {
  assert.ok(!screen.includes("NewArcLiveSessionState"));
  assert.ok(!screen.includes("createNewArcLiveSessionState"));
});

test("required test 12 (no premature postponement recording): this screen never records an actual postponement -- it only reads the task for display", () => {
  assert.ok(!screen.includes("recordPostponement"));
  assert.ok(!screen.includes("postponeTask"));
});
