/**
 * arc/arcPlayGame.ts
 *
 * ARCPlay Stage 5 (ARC Play task, spec sections 1-4/8-9): turns a
 * recurring task into a game built from ARC Enjoy's own saved
 * enjoyable parts (arc/taskEnjoyableAction.ts) -- never a duplicate of
 * that data, only an OPTIONAL pointer (`sourceEnjoyableActionId`) back
 * to the TaskEnjoyableAction a part was seeded from, if any. Exactly
 * one game per task IDENTITY (never per occurrence), so every
 * occurrence of a recurring task shares the exact same level/progress
 * live.
 *
 * Level math (the user's own הליכה/משקולות worked example): each
 * part grows, one level at a time, from its own `initialMinutes` to
 * `targetMinutes` in steps of `incrementMinutes`, then stays frozen at
 * `targetMinutes` forever after. Parts occupy DISJOINT, contiguous
 * level ranges in the order they were added (append-only) -- a part
 * only starts growing once every part added before it has already
 * reached its own target. There is no "locked but visible" concept
 * here: a part simply doesn't exist in the game at all until the
 * trainee explicitly adds it (after the previous one matures), per the
 * spec's own "prompt for a new part" flow.
 *
 * Editing is deliberately restricted (closes a level-math correctness
 * gap found in review): a part can only ever be APPENDED, or have its
 * label/essential-flag/target edited while it is NOT YET UNLOCKED (its
 * own level range hasn't been reached yet) -- an already-unlocked
 * part's initialMinutes/incrementMinutes are immutable once set, so
 * stepping back to an earlier level after a later part was added
 * always replays the exact same math it would have at the time.
 *
 * `currentLevel` is the trainee's own live position; `highestLevelReached`
 * never decreases even when currentLevel is stepped back (regressGameLevel)
 * -- "never erase achievements on regression."
 *
 * ARCPlay Stage 7: `buildArcPlayOverrideStages` turns one level's own
 * breakdown into a transient TaskStageProgress.overrideStages array
 * (arc/taskStage.ts) -- never written onto Task.actionStages itself,
 * same "transient, this-run-only override" convention ARC Enjoy's own
 * 2-stage breakdown already established in live/ActiveTaskScreen.tsx's
 * performStart().
 */

import { createTaskActionStage } from "./taskStage.ts";
import type { TaskActionStage } from "./taskStage.ts";

export interface ArcPlayGamePart {
  id: string;
  /** Append order -- also this part's own position in the level sequence (see this module's own doc). Never re-ordered. */
  order: number;
  label: string;
  /** Optional pointer back to the TaskEnjoyableAction this part was seeded from -- never a duplicate of that record's own text/duration. null for a part added without picking an existing enjoyable action (e.g. typed fresh). */
  sourceEnjoyableActionId: string | null;
  /** "Can define 'essential' parts independent of enjoyment (e.g. warm-up)" -- a plain flag, consulted by later stages' own scheduling/display; never affects this module's own level math. */
  isEssential: boolean;
  initialMinutes: number;
  targetMinutes: number;
  incrementMinutes: number;
}

export interface ArcPlayGame {
  id: string;
  taskIdentityId: string;
  name: string;
  /** Append-only, in order -- see this module's own doc. */
  parts: ArcPlayGamePart[];
  currentLevel: number;
  /** Never decreases, even when currentLevel is stepped back -- "never erase achievements on regression." */
  highestLevelReached: number;
  createdAt: string;
  updatedAt: string;
}

export interface ArcPlayLevelCompletion {
  id: string;
  gameId: string;
  level: number;
  completedAt: string;
  decision: "advance" | "stay" | "back";
  /**
   * ARCPlay Stage 8 (spec section 6): a short ARC-Enjoy-style feedback,
   * exactly like the "most fun part" / enjoyment / ease-of-persistence
   * questions ARC Enjoy's own capture screen already asks -- every
   * field optional, all null for a completion recorded before this
   * stage existed (normalizeArcPlayLevelCompletion backfills them).
   */
  mostFunPartLabel: string | null;
  /** 0-10, nullable. */
  enjoymentRating: number | null;
  /** 0-10, nullable -- "how easy was it to keep going at this level." */
  easeOfPersistenceRating: number | null;
}

export interface ArcPlayLevelCompletionFeedback {
  mostFunPartLabel: string | null;
  enjoymentRating: number | null;
  easeOfPersistenceRating: number | null;
}

export function generateArcPlayGameId(): string {
  return `arc-play-game-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateArcPlayGamePartId(): string {
  return `arc-play-part-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateArcPlayLevelCompletionId(): string {
  return `arc-play-completion-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * How many levels this ONE part occupies, growing from initialMinutes
 * to targetMinutes in steps of incrementMinutes -- e.g. 1 -> 5 by 1 is
 * 5 levels (the user's own הליכה worked example). Defensive minimum of
 * 1 for an already-at-or-past-target part, or a non-positive
 * increment, so this can never loop/divide incorrectly.
 */
export function resolveArcPlayPartSpan(part: Pick<ArcPlayGamePart, "initialMinutes" | "targetMinutes" | "incrementMinutes">): number {
  if (part.targetMinutes <= part.initialMinutes || part.incrementMinutes <= 0) return 1;
  return Math.ceil((part.targetMinutes - part.initialMinutes) / part.incrementMinutes) + 1;
}

/** This part's own current minutes at a given level, relative to its own first level (`levelOffset`, 0-based) -- capped at targetMinutes, so a level past its own span still reads as "matured," never overshooting. */
function resolvePartMinutesAtOffset(part: Pick<ArcPlayGamePart, "initialMinutes" | "targetMinutes" | "incrementMinutes">, levelOffset: number): number {
  if (levelOffset <= 0) return part.initialMinutes;
  return Math.min(part.targetMinutes, part.initialMinutes + levelOffset * part.incrementMinutes);
}

export interface ArcPlayLevelBreakdownEntry {
  part: ArcPlayGamePart;
  minutesAtThisLevel: number;
  /** True once this part has reached its own targetMinutes as of this level -- frozen there forever after, even as later parts keep growing. */
  matured: boolean;
}

export interface ArcPlayLevelBreakdown {
  level: number;
  entries: ArcPlayLevelBreakdownEntry[];
  totalMinutes: number;
}

/**
 * The one place "what does level N actually look like" is decided --
 * parts before the active one frozen at their own target, the
 * currently-growing part computed from its own level-offset, parts
 * not yet unlocked (their own level range hasn't started yet)
 * excluded entirely, never included at 0 minutes.
 */
export function resolveLevelBreakdown(game: Pick<ArcPlayGame, "parts">, level: number): ArcPlayLevelBreakdown {
  const entries: ArcPlayLevelBreakdownEntry[] = [];
  let cumulativeLevels = 0;
  for (const part of game.parts) {
    const span = resolveArcPlayPartSpan(part);
    const startLevel = cumulativeLevels + 1;
    cumulativeLevels += span;
    if (level < startLevel) continue; // not yet unlocked at this level
    const levelOffset = Math.min(level - startLevel, span - 1);
    const minutesAtThisLevel = resolvePartMinutesAtOffset(part, levelOffset);
    entries.push({ part, minutesAtThisLevel, matured: minutesAtThisLevel >= part.targetMinutes });
  }
  return { level, entries, totalMinutes: entries.reduce((sum, entry) => sum + entry.minutesAtThisLevel, 0) };
}

/** The highest level currently defined by this game's own parts -- the level at which the LAST part finishes maturing. More levels become defined only once a further part is appended. */
export function resolveTotalLevelCount(game: Pick<ArcPlayGame, "parts">): number {
  return game.parts.reduce((total, part) => total + resolveArcPlayPartSpan(part), 0);
}

/**
 * ARCPlay Stage 7: turns one level's own breakdown (resolveLevelBreakdown
 * above) into a transient TaskActionStage[] -- the first N-1 entries
 * tagged kind "small" in order, the last tagged kind "main" (so
 * arc/taskStage.ts's own "exactly one main stage" rule is always
 * satisfied, and its stable sort by STAGE_KIND_ORDER preserves the
 * "small" entries' own relative order unchanged). Each stage's id is
 * the part's own id -- always unique, and stable across repeated calls
 * for the same level, so resolveNextActionStage's own id-based lookups
 * behave exactly as they would for any other task's stage breakdown.
 */
export function buildArcPlayOverrideStages(game: Pick<ArcPlayGame, "parts">, level: number): TaskActionStage[] {
  const breakdown = resolveLevelBreakdown(game, level);
  return breakdown.entries.map((entry, index) =>
    createTaskActionStage(entry.part.id, index === breakdown.entries.length - 1 ? "main" : "small", entry.part.label, entry.minutesAtThisLevel)
  );
}

/** True once currentLevel has reached the highest level currently defined -- the trigger for "prompt for a new part?" (never forced; declining simply leaves the game in maintenance mode at this level). */
export function isAtFinalLevel(game: Pick<ArcPlayGame, "parts" | "currentLevel">): boolean {
  return game.currentLevel >= resolveTotalLevelCount(game);
}

/** The level at which `part` first starts growing (1-based), among `parts`' own fixed append order. null if `part` isn't in the list at all. */
function resolvePartStartLevel(parts: readonly ArcPlayGamePart[], partId: string): number | null {
  let cumulativeLevels = 0;
  for (const part of parts) {
    const span = resolveArcPlayPartSpan(part);
    if (part.id === partId) return cumulativeLevels + 1;
    cumulativeLevels += span;
  }
  return null;
}

/** "A part not yet unlocked" -- its own level range hasn't started yet as of the game's current level. False for a part already mid-growth, matured, or not found. */
export function isArcPlayPartUnlocked(game: Pick<ArcPlayGame, "parts" | "currentLevel">, partId: string): boolean {
  const startLevel = resolvePartStartLevel(game.parts, partId);
  return startLevel !== null && game.currentLevel >= startLevel;
}

export function createArcPlayGame(
  id: string,
  taskIdentityId: string,
  name: string,
  firstPart: { label: string; sourceEnjoyableActionId: string | null; isEssential: boolean; initialMinutes: number; targetMinutes: number; incrementMinutes: number },
  now: string
): ArcPlayGame {
  return {
    id,
    taskIdentityId,
    name: name.trim(),
    parts: [{ id: generateArcPlayGamePartId(), order: 0, ...firstPart, label: firstPart.label.trim() }],
    currentLevel: 1,
    highestLevelReached: 1,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Append-only -- a new part is only ever added once the game has
 * genuinely reached its final (currently defined) level; a no-op
 * (returns `game` unchanged) otherwise, since that's the one game
 * state where appending can never retroactively change past level
 * math (every existing part has already fully matured by then).
 */
export function addArcPlayGamePart(
  game: ArcPlayGame,
  part: { label: string; sourceEnjoyableActionId: string | null; isEssential: boolean; initialMinutes: number; targetMinutes: number; incrementMinutes: number },
  now: string
): ArcPlayGame {
  if (!isAtFinalLevel(game)) return game;
  const nextOrder = game.parts.length;
  return {
    ...game,
    parts: [...game.parts, { id: generateArcPlayGamePartId(), order: nextOrder, ...part, label: part.label.trim() }],
    updatedAt: now,
  };
}

/**
 * Label/essential-flag/target only, and ONLY for a part not yet
 * unlocked -- see this module's own doc. A no-op (returns `game`
 * unchanged) for an already-unlocked part or an unknown partId.
 */
export function editArcPlayGamePart(
  game: ArcPlayGame,
  partId: string,
  patch: { label?: string; isEssential?: boolean; targetMinutes?: number },
  now: string
): ArcPlayGame {
  if (isArcPlayPartUnlocked(game, partId)) return game;
  const index = game.parts.findIndex((part) => part.id === partId);
  if (index === -1) return game;
  const next = game.parts.slice();
  next[index] = {
    ...next[index],
    ...(patch.label !== undefined ? { label: patch.label.trim() } : {}),
    ...(patch.isEssential !== undefined ? { isEssential: patch.isEssential } : {}),
    ...(patch.targetMinutes !== undefined ? { targetMinutes: patch.targetMinutes } : {}),
  };
  return { ...game, parts: next, updatedAt: now };
}

/** currentLevel +1, capped at the highest currently-defined level; highestLevelReached grows alongside it. */
export function advanceGameLevel(game: ArcPlayGame, now: string): ArcPlayGame {
  const nextLevel = Math.min(game.currentLevel + 1, resolveTotalLevelCount(game));
  return { ...game, currentLevel: nextLevel, highestLevelReached: Math.max(game.highestLevelReached, nextLevel), updatedAt: now };
}

/** Explicit "stay at this level" -- no change to currentLevel/highestLevelReached, just an updatedAt touch (the completion HISTORY, logged separately via ArcPlayLevelCompletion, is what actually records this decision happened). */
export function stayAtLevel(game: ArcPlayGame, now: string): ArcPlayGame {
  return { ...game, updatedAt: now };
}

/** currentLevel -1, never below 1 -- highestLevelReached is NEVER touched here, "never erase achievements on regression." */
export function regressGameLevel(game: ArcPlayGame, now: string): ArcPlayGame {
  return { ...game, currentLevel: Math.max(1, game.currentLevel - 1), updatedAt: now };
}

export function createArcPlayLevelCompletion(
  id: string,
  gameId: string,
  level: number,
  decision: ArcPlayLevelCompletion["decision"],
  now: string,
  feedback: ArcPlayLevelCompletionFeedback = { mostFunPartLabel: null, enjoymentRating: null, easeOfPersistenceRating: null }
): ArcPlayLevelCompletion {
  return { id, gameId, level, completedAt: now, decision, ...feedback };
}

/** Backfills a completion saved before the feedback fields existed -- same normalize-at-load-time convention as normalizeArcPlayGame above. */
export function normalizeArcPlayLevelCompletion(raw: ArcPlayLevelCompletion): ArcPlayLevelCompletion {
  return {
    ...raw,
    mostFunPartLabel: raw.mostFunPartLabel ?? null,
    enjoymentRating: raw.enjoymentRating ?? null,
    easeOfPersistenceRating: raw.easeOfPersistenceRating ?? null,
  };
}

/** Backfills a game saved before a later field existed -- same normalize-at-load-time convention as every other record in this codebase. */
export function normalizeArcPlayGame(raw: ArcPlayGame): ArcPlayGame {
  return {
    ...raw,
    parts: Array.isArray(raw.parts) ? raw.parts : [],
    currentLevel: raw.currentLevel ?? 1,
    highestLevelReached: Math.max(raw.highestLevelReached ?? 1, raw.currentLevel ?? 1),
  };
}

export function resolveArcPlayGameForTaskIdentity(games: readonly ArcPlayGame[], taskIdentityId: string): ArcPlayGame | null {
  return games.find((game) => game.taskIdentityId === taskIdentityId) ?? null;
}

export function upsertArcPlayGameInList(games: readonly ArcPlayGame[], updated: ArcPlayGame): ArcPlayGame[] {
  const index = games.findIndex((game) => game.id === updated.id);
  if (index === -1) return [...games, updated];
  const next = games.slice();
  next[index] = updated;
  return next;
}

export function arcPlayLevelCompletionsForGame(completions: readonly ArcPlayLevelCompletion[], gameId: string): ArcPlayLevelCompletion[] {
  return completions.filter((completion) => completion.gameId === gameId);
}
