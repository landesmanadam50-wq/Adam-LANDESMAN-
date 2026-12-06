import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcPlayGameScreen.test.ts
 *
 * ARCPlay Stage 6: source-text regression guard for
 * live/ArcPlayGameScreen.tsx (route /tasks/[id]/arc-play) and its own
 * entry points -- same convention as every other RN-component test in
 * this repo (no React Native component test renderer exists here).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcPlayGameScreen.tsx");
const route = readSource("app/tasks/[id]/arc-play.tsx");
const layout = readSource("app/_layout.tsx");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");

test("the route is registered and forwards taskId straight through, same convention as /tasks/[id]/arc-behaviour", () => {
  assert.ok(layout.includes('name="tasks/[id]/arc-play"'));
  assert.ok(route.includes("ArcPlayGameScreen"));
  assert.ok(route.includes("taskId={id}"));
});

test("a task with no game yet renders a graceful fallback, never crashing on a null game", () => {
  const fallbackIndex = screen.indexOf("if (!game) {");
  assert.ok(fallbackIndex !== -1);
  const fallbackBody = screen.slice(fallbackIndex, fallbackIndex + 400);
  assert.ok(fallbackBody.includes("אין עדיין משחק"));
  assert.ok(fallbackBody.includes("onPress={() => router.back()}"));
});

test("the main render shows the game name, current level out of the total currently-defined level count, and an overall progress bar (current total minutes at this level over the sum of every part's own target)", () => {
  assert.ok(screen.includes("resolveLevelBreakdown(game, game.currentLevel)"));
  assert.ok(screen.includes("const totalCurrentMinutes = breakdown.totalMinutes;"));
  assert.ok(screen.includes("const totalTargetMinutes = game.parts.reduce((sum, part) => sum + part.targetMinutes, 0);"));
  assert.ok(screen.includes("resolveTotalLevelCount(game)"));
  assert.ok(screen.includes('{`שלב ${game.currentLevel} מתוך ${totalLevelCount}`}'));
});

test("highestLevelReached is surfaced only when it genuinely exceeds the current level -- never erasing/hiding a past achievement, but never a redundant line when they're equal", () => {
  const index = screen.indexOf("game.highestLevelReached > game.currentLevel &&");
  assert.ok(index !== -1);
});

test("each part card shows a locked state (via isArcPlayPartUnlocked) before the part's own level range starts, and the growing/matured breakdown once unlocked", () => {
  const fnIndex = screen.indexOf("function ArcPlayPartCard(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\nconst styles", fnIndex));
  assert.ok(fnBody.includes("const unlocked = isArcPlayPartUnlocked(game, part.id);"));
  assert.ok(fnBody.includes("if (!unlocked) {"));
  assert.ok(fnBody.includes("🔒"));
  assert.ok(fnBody.includes("resolveLevelBreakdown(game, game.currentLevel)"));
  assert.ok(fnBody.includes("entry?.matured"));
});

test("'התחל את הרמה הנוכחית' deep-links into Task LIVE with startArcPlayLevel=1, never starting/mutating any timer or stage progress itself", () => {
  const fnIndex = screen.indexOf("function startCurrentLevel()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('pathname: "/tasks/[id]"'));
  assert.ok(fnBody.includes('startArcPlayLevel: "1"'));
  assert.ok(!screen.includes("saveTaskTimerRun"));
  assert.ok(!screen.includes("saveTaskStageProgress"));
});

test("the completion history renders most-recent-first, showing level/decision/date for every ArcPlayLevelCompletion scoped to this one game", () => {
  assert.ok(screen.includes("arcPlayLevelCompletionsForGame(allCompletions, resolvedGame.id)"));
  assert.ok(screen.includes("[...completions].reverse().map((completion) =>"));
  assert.ok(screen.includes("DECISION_LABELS[completion.decision]"));
});

test("ActiveTaskScreen gets a new '🎮 ARC Play' entry point, in both the active-task and not-yet-started render blocks, only once this task identity actually has a game -- same convention as the ARC Behaviour button", () => {
  const occurrences = activeTaskScreen.split('router.push({ pathname: "/tasks/[id]/arc-play", params: { id: task.id } })').length - 1;
  assert.equal(occurrences, 2, "the ARC Play button must appear in both render blocks, mirroring ARC Behaviour's own two occurrences");
  const gateOccurrences = activeTaskScreen.split("{arcPlayGame && (").length - 1;
  assert.equal(gateOccurrences, 2);
});

test("ActiveTaskScreen's own reload() resolves arcPlayGame via resolveArcPlayGameForTaskIdentity from the SAME Promise.all as every other per-task side-table, never a second effect", () => {
  const reloadIndex = activeTaskScreen.indexOf("const reload = useCallback(() => {");
  const reloadBody = activeTaskScreen.slice(reloadIndex, reloadIndex + 1200);
  assert.ok(reloadBody.includes("loadArcPlayGames(),"));
  assert.ok(reloadBody.includes("setArcPlayGame(resolveArcPlayGameForTaskIdentity(arcPlayGames, loadedTask?.taskIdentityId ?? taskId));"));
});
