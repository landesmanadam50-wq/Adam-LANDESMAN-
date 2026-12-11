import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/coachingWorkspace.test.ts
 *
 * Productivity roadmap, Stage Z: source-text regression guard for the
 * coaching workspace and session-prep screens' wiring and reachability.
 * Aggregation logic is covered separately in
 * arc/coachingSessionPrep.test.ts / arc/coachingWorkspace.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const layout = readSource("app/_layout.tsx");
const indexRoute = readSource("app/coaching/index.tsx");
const prepareRoute = readSource("app/coaching/prepare.tsx");
const workspaceScreen = readSource("live/CoachingWorkspaceScreen.tsx");
const prepScreen = readSource("live/CoachingSessionPrepScreen.tsx");

test("both coaching routes are registered in app/_layout.tsx", () => {
  assert.match(layout, /<Stack\.Screen name="coaching\/index"/);
  assert.match(layout, /<Stack\.Screen name="coaching\/prepare"/);
});

test("both routes render the correct screens", () => {
  assert.match(indexRoute, /from ["']\.\.\/\.\.\/live\/CoachingWorkspaceScreen\.tsx["']/);
  assert.match(prepareRoute, /from ["']\.\.\/\.\.\/live\/CoachingSessionPrepScreen\.tsx["']/);
});

// Simplified-architecture task, Phase 1 removed Today's link to the coaching
// workspace (hidden from normal navigation, never deleted -- the routes
// themselves stay registered, see the test above). MethodUnify Stage 29
// deleted build/TodayScreen.tsx itself as part of the mandatory removal
// pass; confirmed via repo-wide grep that no screen links to "/coaching" --
// that remains true, so there is no longer a dedicated screen to assert it
// against.

test("the workspace screen saves through upsertCoachingWorkspaceEntry (one entry per session, history preserved), never a single overwritten record", () => {
  assert.match(workspaceScreen, /import\s*\{[\s\S]*?upsertCoachingWorkspaceEntry[\s\S]*?\}\s*from\s*["']\.\.\/data\/storage\.ts["']/);
});

test("the workspace screen has a real Pressable to the session-prep summary", () => {
  assert.match(workspaceScreen, /onPress={\(\) => router\.push\("\/coaching\/prepare"\)}/);
});

test("the prep screen never imports any networking/sharing/export API -- nothing in this stage transmits data anywhere", () => {
  assert.ok(!prepScreen.includes("fetch(") && !prepScreen.includes("Share.") && !prepScreen.includes("Clipboard"));
});

test("every section in the prep screen defaults to visible and is hidden only by the trainee's own explicit tap -- never a default that silently withholds something", () => {
  assert.match(prepScreen, /import\s*\{[\s\S]*?createDefaultVisibleSections[\s\S]*?\}\s*from\s*["']\.\.\/arc\/coachingSessionPrep\.ts["']/);
  assert.ok(prepScreen.includes("setVisible({ ...visible, [section]: !visible[section] })"));
});
