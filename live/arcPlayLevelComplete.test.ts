import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcPlayLevelComplete.test.ts
 *
 * ARCPlay Stage 8: source-text regression guard for Task LIVE's own
 * in-place level-complete decision/feedback UI, the
 * handleArcPlayLevelDecision handler, and the plannedArcPlayMode
 * advance-decision chip row -- not callable from a plain `node --test`
 * run (React Native component, same convention as every other screen
 * test). The pure ArcPlayGame/ArcPlayLevelCompletion logic
 * (advanceGameLevel/stayAtLevel/regressGameLevel, the feedback fields'
 * own shape) is exercised directly in arc/arcPlayGame.test.ts;
 * Task.plannedArcPlayMode's own default/normalize behavior is
 * exercised in arc/tasks.test.ts. This file covers only the LIVE
 * wiring around them.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActiveTaskScreen.tsx");

test("handleStart() respects a task.plannedArcPlayMode set in advance -- 'level' skips straight into performStart() with chosenArcPlayLevel set, 'full' skips straight into proceedPastArcPlayChoice(), and neither ever falls through to showing the chooser gate for that task", () => {
  const fnIndex = screen.indexOf("async function handleStart() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('if (task.plannedArcPlayMode === "level") {'));
  const levelBranchIndex = fnBody.indexOf('if (task.plannedArcPlayMode === "level") {');
  const levelBranchBody = fnBody.slice(levelBranchIndex, levelBranchIndex + 150);
  assert.ok(levelBranchBody.includes("setChosenArcPlayLevel(true);"));
  assert.ok(levelBranchBody.includes("await performStart();"));
  assert.ok(levelBranchBody.includes("return;"));
  assert.ok(fnBody.includes('if (task.plannedArcPlayMode === "full") {'));
  const fullBranchIndex = fnBody.indexOf('if (task.plannedArcPlayMode === "full") {');
  const fullBranchBody = fnBody.slice(fullBranchIndex, fullBranchIndex + 150);
  assert.ok(fullBranchBody.includes("await proceedPastArcPlayChoice();"));
  assert.ok(fullBranchBody.includes("return;"));
  // Both plannedArcPlayMode branches must come BEFORE the chooser gate is shown, so a planned decision is never second-guessed by also showing the gate.
  const gateIndex = fnBody.indexOf("setShowArcPlayChooserGate(true);");
  assert.ok(levelBranchIndex < gateIndex && fullBranchIndex < gateIndex);
});

test("a task with no plannedArcPlayMode set (null, the default) is unaffected -- handleStart() still shows the ARC Play chooser gate exactly as in Stage 7", () => {
  const fnIndex = screen.indexOf("async function handleStart() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (arcPlayGame && !hasConfiguredActionStages(task.actionStages)) {"));
  assert.ok(fnBody.includes("setShowArcPlayChooserGate(true);"));
});

test("handleSetPlannedArcPlayMode persists the chosen mode onto the task via persistTask, and re-tapping the already-selected mode clears it back to null ('ask at start time')", () => {
  const fnIndex = screen.indexOf('async function handleSetPlannedArcPlayMode(mode: "level" | "full") {');
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("await persistTask({ ...task, plannedArcPlayMode: task.plannedArcPlayMode === mode ? null : mode });"));
});

test("the not-yet-started block offers the plannedArcPlayMode chip row ONLY when a game exists AND the task has no editor-configured stages of its own -- same gating rule as the chooser gate itself", () => {
  const chipRowIndex = screen.indexOf('{arcPlayGame && !hasConfiguredActionStages(task.actionStages) && (');
  assert.ok(chipRowIndex !== -1);
  const chipRowBody = screen.slice(chipRowIndex, chipRowIndex + 900);
  assert.ok(chipRowBody.includes('onPress={() => void handleSetPlannedArcPlayMode("level")}'));
  assert.ok(chipRowBody.includes('onPress={() => void handleSetPlannedArcPlayMode("full")}'));
  assert.ok(chipRowBody.includes('task.plannedArcPlayMode === "level" && styles.chipSelected'));
  assert.ok(chipRowBody.includes('task.plannedArcPlayMode === "full" && styles.chipSelected'));
});

test("performStart() resets every ARC Play level-decision/feedback state back to its initial value on every fresh start -- a later, unrelated run of this task never inherits a previous level's already-made decision or leftover feedback draft", () => {
  const fnIndex = screen.indexOf("async function performStart() {");
  const fnBody = screen.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("setArcPlayLevelDecisionDone(false);"));
  assert.ok(fnBody.includes("setArcPlayFeedbackMostFunPartId(null);"));
  assert.ok(fnBody.includes("setArcPlayFeedbackEnjoyment(null);"));
  assert.ok(fnBody.includes("setArcPlayFeedbackEase(null);"));
  // Postponement task, requirement 6: markOriginalTaskStartedIfPending must still be the very first thing performStart() does -- the reset block comes AFTER it, never before.
  assert.match(fnBody, /async function performStart\(\) \{\s*if \(!task\) return;\s*await markOriginalTaskStartedIfPending\(task\.id, new Date\(\)\.toISOString\(\)\);/);
  const markIndex = fnBody.indexOf("await markOriginalTaskStartedIfPending");
  const resetIndex = fnBody.indexOf("setArcPlayLevelDecisionDone(false);");
  assert.ok(markIndex < resetIndex);
});

test("handleArcPlayLevelDecision: advance/stay/back each call the matching pure ArcPlayGame function, persist the updated game via upsertArcPlayGameEntry, and append an ArcPlayLevelCompletion carrying whatever feedback was actually filled in (every field independently optional)", () => {
  const fnIndex = screen.indexOf('async function handleArcPlayLevelDecision(decision: ArcPlayLevelCompletion["decision"]) {');
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('decision === "advance" ? advanceGameLevel(arcPlayGame, now) : decision === "back" ? regressGameLevel(arcPlayGame, now) : stayAtLevel(arcPlayGame, now);'));
  assert.ok(fnBody.includes("await upsertArcPlayGameEntry(updatedGame);"));
  assert.ok(fnBody.includes("setArcPlayGame(updatedGame);"));
  assert.ok(fnBody.includes("await appendArcPlayLevelCompletionEntry("));
  assert.ok(fnBody.includes("createArcPlayLevelCompletion(generateArcPlayLevelCompletionId(), arcPlayGame.id, arcPlayGame.currentLevel, decision, now, {"));
  assert.ok(fnBody.includes("mostFunPartLabel: mostFunPart?.label ?? null,"));
  assert.ok(fnBody.includes("enjoymentRating: arcPlayFeedbackEnjoyment,"));
  assert.ok(fnBody.includes("easeOfPersistenceRating: arcPlayFeedbackEase,"));
  assert.ok(fnBody.includes("setArcPlayLevelDecisionDone(true);"), "a decision having been made must be recorded, so the decision/feedback UI hides itself");
});

test("handleArcPlayLevelDecision is guarded against a double-tap (savingArcPlayLevelDecision) and against running with no game at all", () => {
  const fnIndex = screen.indexOf('async function handleArcPlayLevelDecision(decision: ArcPlayLevelCompletion["decision"]) {');
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes("if (!arcPlayGame || savingArcPlayLevelDecision) return;"));
  assert.ok(fnBody.includes("setSavingArcPlayLevelDecision(true);"));
});

test("the in-place level-complete decision/feedback block is rendered ONLY when the just-finished run's own overrideSource is 'arc_play', a game still exists, and no decision has been made yet for this completion -- hidden immediately once handleArcPlayLevelDecision records one, falling through to the ordinary completed-task block", () => {
  const blockIndex = screen.indexOf('{stageProgress?.overrideSource === "arc_play" && arcPlayGame && !arcPlayLevelDecisionDone && (');
  assert.ok(blockIndex !== -1);
  const block = screen.slice(blockIndex, blockIndex + 3600);
  assert.ok(block.includes("`סיימת את רמה ${arcPlayGame.currentLevel} של ${arcPlayGame.name}!`"));
  // Three independent, explicitly optional feedback rows -- most fun part (from THIS level's own breakdown), enjoyment 0-10, ease-of-persistence 0-10.
  assert.ok(block.includes("resolveLevelBreakdown(arcPlayGame, arcPlayGame.currentLevel).entries.map((entry) =>"));
  assert.ok(block.includes("ARC_PLAY_RATING_VALUES.map((rating) =>"));
  assert.match(block, /ARC_PLAY_RATING_VALUES\.map[\s\S]*?setArcPlayFeedbackEnjoyment/);
  assert.match(block, /ARC_PLAY_RATING_VALUES\.map[\s\S]*?setArcPlayFeedbackEase/);
  // The three decision buttons -- advance / stay / back -- never gated behind each other, and "stay" is never penalized/disabled at the ceiling level.
  assert.ok(block.includes('onPress={() => void handleArcPlayLevelDecision("advance")}'));
  assert.ok(block.includes('onPress={() => void handleArcPlayLevelDecision("stay")}'));
  assert.ok(block.includes('onPress={() => void handleArcPlayLevelDecision("back")}'));
  assert.ok(block.includes("isAtFinalLevel(arcPlayGame) && ("), "a hint, never a block/forced choice, at the currently-defined ceiling level");
});

test("ARC_PLAY_RATING_VALUES is the full 0-10 range, matching the spec's own 0-10 feedback scale", () => {
  assert.ok(screen.includes("const ARC_PLAY_RATING_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];"));
});
