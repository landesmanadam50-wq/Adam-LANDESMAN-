import test from "node:test";
import assert from "node:assert/strict";

import {
  addArcPlayGamePart,
  advanceGameLevel,
  arcPlayLevelCompletionsForGame,
  buildArcPlayOverrideStages,
  createArcPlayGame,
  createArcPlayLevelCompletion,
  editArcPlayGamePart,
  isArcPlayPartUnlocked,
  isAtFinalLevel,
  normalizeArcPlayGame,
  normalizeArcPlayLevelCompletion,
  regressGameLevel,
  resolveArcPlayGameForTaskIdentity,
  resolveArcPlayPartSpan,
  resolveLevelBreakdown,
  resolveTotalLevelCount,
  stayAtLevel,
  upsertArcPlayGameInList,
} from "./arcPlayGame.ts";
import type { ArcPlayGame, ArcPlayLevelCompletion } from "./arcPlayGame.ts";
import { hasConfiguredActionStages } from "./taskStage.ts";

const NOW = "2026-01-05T12:00:00.000Z";

function buildWalkingGame(): ArcPlayGame {
  return createArcPlayGame(
    "game-1",
    "identity-1",
    "קריאה",
    { label: "הליכה", sourceEnjoyableActionId: "enjoy-1", isEssential: false, initialMinutes: 1, targetMinutes: 5, incrementMinutes: 1 },
    NOW
  );
}

test("resolveArcPlayPartSpan: the user's own worked example -- 1 -> 5 by 1 is 5 levels, 1 -> 10 by 1 is 10 levels", () => {
  assert.equal(resolveArcPlayPartSpan({ initialMinutes: 1, targetMinutes: 5, incrementMinutes: 1 }), 5);
  assert.equal(resolveArcPlayPartSpan({ initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }), 10);
});

test("resolveArcPlayPartSpan defaults to 1 for an already-at-or-past-target part or a non-positive increment, never looping/dividing incorrectly", () => {
  assert.equal(resolveArcPlayPartSpan({ initialMinutes: 5, targetMinutes: 5, incrementMinutes: 1 }), 1);
  assert.equal(resolveArcPlayPartSpan({ initialMinutes: 6, targetMinutes: 5, incrementMinutes: 1 }), 1);
  assert.equal(resolveArcPlayPartSpan({ initialMinutes: 1, targetMinutes: 5, incrementMinutes: 0 }), 1);
});

test("createArcPlayGame starts at level 1 with exactly one part, highestLevelReached also 1", () => {
  const game = buildWalkingGame();
  assert.equal(game.parts.length, 1);
  assert.equal(game.currentLevel, 1);
  assert.equal(game.highestLevelReached, 1);
  assert.equal(game.parts[0].label, "הליכה");
  assert.equal(game.parts[0].sourceEnjoyableActionId, "enjoy-1");
});

test("resolveLevelBreakdown: the user's own worked example end to end -- הליכה occupies levels 1-5 (1,2,3,4,5 minutes), then משקולות added at level 6 occupies levels 6-15 (1..10 minutes), הליכה frozen at 5 throughout", () => {
  let game = buildWalkingGame();
  // Walk the full span of part 1 (levels 1-5).
  for (let i = 0; i < 4; i++) game = advanceGameLevel(game, NOW);
  assert.equal(game.currentLevel, 5);
  assert.ok(isAtFinalLevel(game), "level 5 is the final currently-defined level for a single-part game spanning 1-5");

  const breakdownAt5 = resolveLevelBreakdown(game, 5);
  assert.equal(breakdownAt5.entries.length, 1);
  assert.equal(breakdownAt5.entries[0].minutesAtThisLevel, 5);
  assert.equal(breakdownAt5.totalMinutes, 5);

  game = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  assert.equal(game.parts.length, 2);
  assert.equal(resolveTotalLevelCount(game), 15);

  game = advanceGameLevel(game, NOW); // level 6
  assert.equal(game.currentLevel, 6);
  const breakdownAt6 = resolveLevelBreakdown(game, 6);
  assert.equal(breakdownAt6.entries.length, 2);
  assert.equal(breakdownAt6.entries[0].minutesAtThisLevel, 5, "הליכה must stay frozen at its own target once matured");
  assert.ok(breakdownAt6.entries[0].matured);
  assert.equal(breakdownAt6.entries[1].minutesAtThisLevel, 1, "משקולות starts fresh at its own initialMinutes");
  assert.equal(breakdownAt6.totalMinutes, 6);

  for (let i = 0; i < 9; i++) game = advanceGameLevel(game, NOW); // level 15
  assert.equal(game.currentLevel, 15);
  const breakdownAt15 = resolveLevelBreakdown(game, 15);
  assert.equal(breakdownAt15.entries[0].minutesAtThisLevel, 5);
  assert.equal(breakdownAt15.entries[1].minutesAtThisLevel, 10);
  assert.equal(breakdownAt15.totalMinutes, 15);
  assert.ok(isAtFinalLevel(game));
});

test("resolveLevelBreakdown excludes a part not yet unlocked at an earlier level entirely -- never includes it at 0 minutes", () => {
  let game = buildWalkingGame();
  for (let i = 0; i < 4; i++) game = advanceGameLevel(game, NOW); // level 5, final for part 1
  game = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  const breakdownAt3 = resolveLevelBreakdown(game, 3);
  assert.equal(breakdownAt3.entries.length, 1, "level 3 is still within part 1's own range -- part 2 doesn't exist yet at that level");
  assert.equal(breakdownAt3.entries[0].minutesAtThisLevel, 3);
});

test("addArcPlayGamePart is a no-op unless the game has genuinely reached its final (currently defined) level", () => {
  const game = buildWalkingGame(); // level 1, span 1-5 -- not yet final
  const attempted = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  assert.equal(attempted.parts.length, 1, "appending before the final level must be rejected, never silently corrupting the level math");
  assert.deepEqual(attempted, game);
});

test("advanceGameLevel never exceeds the currently-defined total level count, even when called repeatedly past it", () => {
  let game = buildWalkingGame();
  for (let i = 0; i < 20; i++) game = advanceGameLevel(game, NOW);
  assert.equal(game.currentLevel, 5, "capped at the single part's own span, since no further part was ever added");
  assert.equal(game.highestLevelReached, 5);
});

test("regressGameLevel steps currentLevel back but NEVER decreases highestLevelReached -- never erase achievements on regression", () => {
  let game = buildWalkingGame();
  game = advanceGameLevel(game, NOW);
  game = advanceGameLevel(game, NOW);
  assert.equal(game.currentLevel, 3);
  assert.equal(game.highestLevelReached, 3);
  game = regressGameLevel(game, NOW);
  assert.equal(game.currentLevel, 2);
  assert.equal(game.highestLevelReached, 3, "highestLevelReached must stay at its own all-time peak");
});

test("regressGameLevel never goes below level 1", () => {
  let game = buildWalkingGame();
  game = regressGameLevel(game, NOW);
  game = regressGameLevel(game, NOW);
  assert.equal(game.currentLevel, 1);
});

test("stayAtLevel changes neither currentLevel nor highestLevelReached", () => {
  const game = buildWalkingGame();
  const stayed = stayAtLevel(game, "2026-02-01T00:00:00.000Z");
  assert.equal(stayed.currentLevel, game.currentLevel);
  assert.equal(stayed.highestLevelReached, game.highestLevelReached);
  assert.equal(stayed.updatedAt, "2026-02-01T00:00:00.000Z");
});

test("isArcPlayPartUnlocked: a part is unlocked once the game's currentLevel has reached its own start level, never before", () => {
  let game = buildWalkingGame();
  for (let i = 0; i < 4; i++) game = advanceGameLevel(game, NOW); // level 5
  game = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  const secondPartId = game.parts[1].id;
  assert.equal(isArcPlayPartUnlocked(game, secondPartId), false, "still at level 5 -- part 2 starts at level 6");
  game = advanceGameLevel(game, NOW); // level 6
  assert.equal(isArcPlayPartUnlocked(game, secondPartId), true);
  assert.equal(isArcPlayPartUnlocked(game, game.parts[0].id), true, "part 1 was unlocked from the very start");
});

test("editArcPlayGamePart only ever edits label/isEssential/targetMinutes, and ONLY for a part not yet unlocked -- a no-op for an already-unlocked part", () => {
  let game = buildWalkingGame();
  const partId = game.parts[0].id;
  // Still at level 1 -- part 1 IS already unlocked (its own range starts at level 1), so editing it must be rejected too.
  const editedWhileUnlocked = editArcPlayGamePart(game, partId, { label: "שינוי" }, NOW);
  assert.equal(editedWhileUnlocked.parts[0].label, "הליכה", "an already-unlocked part must never be editable");

  for (let i = 0; i < 4; i++) game = advanceGameLevel(game, NOW); // level 5
  game = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  const secondPartId = game.parts[1].id;
  const edited = editArcPlayGamePart(game, secondPartId, { label: "ריצה", isEssential: true, targetMinutes: 20 }, "2026-02-01T00:00:00.000Z");
  assert.equal(edited.parts[1].label, "ריצה");
  assert.equal(edited.parts[1].isEssential, true);
  assert.equal(edited.parts[1].targetMinutes, 20);
  assert.equal(edited.parts[1].initialMinutes, 1, "initialMinutes must never be editable at all, even for a not-yet-unlocked part");
  assert.equal(edited.updatedAt, "2026-02-01T00:00:00.000Z");
});

test("normalizeArcPlayGame backfills a record saved before a later field existed, and never lets highestLevelReached fall below currentLevel", () => {
  const raw = { id: "g1", taskIdentityId: "identity-1", name: "x", currentLevel: 4 } as unknown as ArcPlayGame;
  const normalized = normalizeArcPlayGame(raw);
  assert.deepEqual(normalized.parts, []);
  assert.equal(normalized.highestLevelReached, 4);
});

test("resolveArcPlayGameForTaskIdentity/upsertArcPlayGameInList: exactly one game per task identity", () => {
  const game = buildWalkingGame();
  const list = upsertArcPlayGameInList([], game);
  assert.equal(resolveArcPlayGameForTaskIdentity(list, "identity-1")?.id, "game-1");
  assert.equal(resolveArcPlayGameForTaskIdentity(list, "identity-2"), null);

  const updated = { ...game, currentLevel: 2 };
  const replaced = upsertArcPlayGameInList(list, updated);
  assert.equal(replaced.length, 1);
  assert.equal(resolveArcPlayGameForTaskIdentity(replaced, "identity-1")?.currentLevel, 2);
});

test("ArcPlayLevelCompletion: createArcPlayLevelCompletion + arcPlayLevelCompletionsForGame -- an append-only history log, scoped per game. Feedback is optional -- omitted entirely, every field defaults to null.", () => {
  const completion = createArcPlayLevelCompletion("c1", "game-1", 3, "advance", NOW);
  assert.deepEqual(completion, {
    id: "c1",
    gameId: "game-1",
    level: 3,
    completedAt: NOW,
    decision: "advance",
    mostFunPartLabel: null,
    enjoymentRating: null,
    easeOfPersistenceRating: null,
  });
  const all: ArcPlayLevelCompletion[] = [completion, createArcPlayLevelCompletion("c2", "game-2", 1, "stay", NOW)];
  assert.deepEqual(arcPlayLevelCompletionsForGame(all, "game-1"), [completion]);
});

// ARCPlay Stage 8 (spec section 6): the optional short feedback -- most
// fun part / enjoyment / ease-of-persistence, each independently
// nullable.
test("ArcPlayLevelCompletion: createArcPlayLevelCompletion accepts an explicit feedback object, carrying every field through verbatim", () => {
  const completion = createArcPlayLevelCompletion("c3", "game-1", 4, "stay", NOW, {
    mostFunPartLabel: "הליכה",
    enjoymentRating: 8,
    easeOfPersistenceRating: 6,
  });
  assert.deepEqual(completion, {
    id: "c3",
    gameId: "game-1",
    level: 4,
    completedAt: NOW,
    decision: "stay",
    mostFunPartLabel: "הליכה",
    enjoymentRating: 8,
    easeOfPersistenceRating: 6,
  });
});

test("normalizeArcPlayLevelCompletion backfills every feedback field to null for a completion saved before Stage 8 existed", () => {
  const legacy = { id: "c4", gameId: "game-1", level: 2, completedAt: NOW, decision: "advance" } as unknown as ArcPlayLevelCompletion;
  assert.deepEqual(normalizeArcPlayLevelCompletion(legacy), {
    id: "c4",
    gameId: "game-1",
    level: 2,
    completedAt: NOW,
    decision: "advance",
    mostFunPartLabel: null,
    enjoymentRating: null,
    easeOfPersistenceRating: null,
  });
});

// --- ARCPlay Stage 7: buildArcPlayOverrideStages ---

test("buildArcPlayOverrideStages for a single-part game produces exactly one 'main'-kind stage, satisfying hasConfiguredActionStages", () => {
  const game = buildWalkingGame();
  const stages = buildArcPlayOverrideStages(game, 1);
  assert.equal(stages.length, 1);
  assert.equal(stages[0].kind, "main");
  assert.equal(stages[0].durationMinutes, 1);
  assert.equal(stages[0].description, "הליכה");
  assert.ok(hasConfiguredActionStages(stages), "every override must satisfy the generic 'exactly one main stage' rule");
});

test("buildArcPlayOverrideStages for an N-part level produces the right kind sequence -- the first N-1 parts tagged 'small' IN ORDER, the last tagged 'main' -- with each part's own current minutes at that level", () => {
  let game = buildWalkingGame();
  for (let i = 0; i < 4; i++) game = advanceGameLevel(game, NOW); // level 5, הליכה matured
  game = addArcPlayGamePart(game, { label: "משקולות", sourceEnjoyableActionId: null, isEssential: false, initialMinutes: 1, targetMinutes: 10, incrementMinutes: 1 }, NOW);
  game = advanceGameLevel(game, NOW); // level 6
  game = addArcPlayGamePart(game, { label: "מתיחות", sourceEnjoyableActionId: null, isEssential: true, initialMinutes: 1, targetMinutes: 3, incrementMinutes: 1 }, NOW);
  // Still at level 6 -- only הליכה (matured, 5) and משקולות (growing, 1) exist at this level; מתיחות isn't unlocked yet.
  const stages = buildArcPlayOverrideStages(game, 6);
  assert.equal(stages.length, 2);
  assert.equal(stages[0].kind, "small");
  assert.equal(stages[0].description, "הליכה");
  assert.equal(stages[0].durationMinutes, 5);
  assert.equal(stages[1].kind, "main");
  assert.equal(stages[1].description, "משקולות");
  assert.equal(stages[1].durationMinutes, 1);
  assert.ok(hasConfiguredActionStages(stages));
});

test("buildArcPlayOverrideStages: each stage's own id is the part's own id -- stable and unique, never regenerated between calls for the same level", () => {
  const game = buildWalkingGame();
  const first = buildArcPlayOverrideStages(game, 1);
  const second = buildArcPlayOverrideStages(game, 1);
  assert.equal(first[0].id, game.parts[0].id);
  assert.equal(second[0].id, first[0].id);
});
