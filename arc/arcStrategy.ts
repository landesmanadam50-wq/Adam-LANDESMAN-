/**
 * arc/arcStrategy.ts
 *
 * ARC Strategy task: long-term/monthly strategic planning, the layer
 * ABOVE the Fixed Weekly Schedule and the Flexible Daily Schedule. An
 * ArcStrategy is a brand-new, lightweight entity (name, main goal,
 * goal description, date range) that breaks into an ordered sequence of
 * ArcStrategyStage rows, each with its own date range and color (shown
 * on a monthly calendar and a flowchart-style diagram -- two views of
 * the SAME data, never a separate store per screen).
 *
 * Mirrors arc/manifestGoals.ts's own "lightweight parent entity, order
 * lives on the child row, reorder leaves ids outside the owning parent
 * (or missing from orderedIds) completely untouched" shape exactly --
 * the one existing precedent in this codebase for "ordered children of
 * a parent." A stage's own linked To-Do items (recurring/one-time) live
 * in arc/arcStrategyTodo.ts, a separate module, same split as
 * arc/purposeManifest.ts vs arc/manifestGoals.ts.
 *
 * No AsyncStorage, no navigation, no React -- pure functions only, same
 * split as every other arc/*.ts module; data/storage.ts is the thin I/O
 * wrapper.
 */

export interface ArcStrategy {
  id: string;
  name: string;
  mainGoal: string;
  goalDescription: string;
  /** Civil "YYYY-MM-DD", like every other date field in this codebase (program/dateUtils.ts). */
  startDate: string;
  /** Optional -- the user may not want to commit to a target date. */
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Derived, never stored: "future" (today before startDate), "active"
 * (today within [startDate, endDate]), "overdue" (today after endDate
 * but never explicitly marked completed -- this is what satisfies the
 * spec's own "never show a stage/strategy as completed just because
 * its date range ended"), "completed" (completedAt is set, regardless
 * of where today falls relative to the range -- an explicit signal
 * always wins).
 */
export type ArcStrategyStageDisplayStatus = "future" | "active" | "overdue" | "completed";

export interface ArcStrategyStageSummary {
  achievedText: string;
  notAchievedText: string;
  insightsText: string;
  recordedAt: string;
}

export interface ArcStrategyStage {
  id: string;
  strategyId: string;
  name: string;
  purpose: string;
  startDate: string;
  endDate: string;
  /** Hex, validated by arc/arcStrategyStageColors.ts -- the color shown for every day in [startDate, endDate] on the monthly calendar and for this stage's own box in the diagram. */
  color: string;
  /** Manual ordering among this SAME strategy's other stages only -- see reorderArcStrategyStages below. Independent of date order: the user may deliberately order stages differently than pure chronological order. */
  order: number;
  /** Set only by an explicit user action (the optional stage-summary screen, or a direct "mark complete" toggle) -- never derived from the date range. */
  completedAt: string | null;
  summary: ArcStrategyStageSummary | null;
  createdAt: string;
  updatedAt: string;
}

/** Same stable-id-string pattern as arc/tasks.ts's generateTaskId -- not cryptographically unique; collision odds are astronomically low at this single-device, trainee-authored scale. */
export function generateArcStrategyId(): string {
  return `arc-strategy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generateArcStrategyStageId(): string {
  return `arc-strategy-stage-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createArcStrategy(id: string, name: string, mainGoal: string, goalDescription: string, startDate: string, targetDate: string | null, now: string): ArcStrategy {
  return { id, name, mainGoal, goalDescription, startDate, targetDate, createdAt: now, updatedAt: now };
}

export function createArcStrategyStage(
  id: string,
  strategyId: string,
  name: string,
  purpose: string,
  startDate: string,
  endDate: string,
  color: string,
  order: number,
  now: string,
): ArcStrategyStage {
  return { id, strategyId, name, purpose, startDate, endDate, color, order, completedAt: null, summary: null, createdAt: now, updatedAt: now };
}

/** Backfills fields for a round-tripped record that may predate a field addition -- same forward-compatible-normalize convention as every other arc/*.ts record type in this codebase. */
export function normalizeArcStrategy(strategy: ArcStrategy): ArcStrategy {
  return { ...strategy, targetDate: strategy.targetDate ?? null };
}

export function normalizeArcStrategyStage(stage: ArcStrategyStage): ArcStrategyStage {
  return { ...stage, order: stage.order ?? 0, completedAt: stage.completedAt ?? null, summary: stage.summary ?? null };
}

export function upsertArcStrategyInList(strategies: ArcStrategy[], strategy: ArcStrategy): ArcStrategy[] {
  const index = strategies.findIndex((existing) => existing.id === strategy.id);
  if (index === -1) return [...strategies, strategy];
  const next = [...strategies];
  next[index] = strategy;
  return next;
}

export function deleteArcStrategyFromList(strategies: ArcStrategy[], id: string): ArcStrategy[] {
  return strategies.filter((strategy) => strategy.id !== id);
}

export function upsertArcStrategyStageInList(stages: ArcStrategyStage[], stage: ArcStrategyStage): ArcStrategyStage[] {
  const index = stages.findIndex((existing) => existing.id === stage.id);
  if (index === -1) return [...stages, stage];
  const next = [...stages];
  next[index] = stage;
  return next;
}

export function deleteArcStrategyStageFromList(stages: ArcStrategyStage[], id: string): ArcStrategyStage[] {
  return stages.filter((stage) => stage.id !== id);
}

/** This strategy's own stages only, in their own manual display order. */
export function resolveStagesForStrategy(stages: ArcStrategyStage[], strategyId: string): ArcStrategyStage[] {
  return stages.filter((stage) => stage.strategyId === strategyId).sort((a, b) => a.order - b.order);
}

/** Where a brand-new stage should land in its strategy's own manual order -- one past the current maximum (or 0 for the strategy's first stage), never reusing an existing position. */
export function resolveNextStageOrderForStrategy(stages: ArcStrategyStage[], strategyId: string): number {
  const orders = stages.filter((stage) => stage.strategyId === strategyId).map((stage) => stage.order);
  return orders.length === 0 ? 0 : Math.max(...orders) + 1;
}

/** Reassigns `order` (0..n-1) for ONE strategy's stages per `orderedIds`, leaving every other strategy's own stages, and any stage id missing from `orderedIds`, completely untouched -- same shape as arc/manifestGoals.ts's reorderManifestGoals. */
export function reorderArcStrategyStages(stages: ArcStrategyStage[], strategyId: string, orderedIds: string[], now: string): ArcStrategyStage[] {
  return stages.map((stage) => {
    if (stage.strategyId !== strategyId) return stage;
    const newOrder = orderedIds.indexOf(stage.id);
    if (newOrder === -1) return stage;
    return { ...stage, order: newOrder, updatedAt: now };
  });
}

/** Marks a stage completed (idempotent -- a no-op if already completed with this same timestamp semantics is not required since this always sets the field to `now`, but calling it twice never loses data). Optionally attaches/updates the stage's own summary in the same write. */
export function completeArcStrategyStage(stage: ArcStrategyStage, now: string, summary: ArcStrategyStageSummary | null = stage.summary): ArcStrategyStage {
  return { ...stage, completedAt: now, summary, updatedAt: now };
}

export function reopenArcStrategyStage(stage: ArcStrategyStage, now: string): ArcStrategyStage {
  return { ...stage, completedAt: null, updatedAt: now };
}

/**
 * Pure "future / active / overdue / completed" derivation. `completedAt`
 * being set always wins, regardless of where `todayLocal` falls
 * relative to the stage's own date range -- an explicit user signal is
 * never overridden by date math. Otherwise: today before startDate is
 * "future", today after endDate is "overdue" (NOT "completed" --
 * ending a date range is never itself completion), and otherwise
 * "active". String comparison is safe here since every date is a
 * strict zero-padded "YYYY-MM-DD" (program/dateUtils.ts's own format
 * guarantee), which sorts lexicographically exactly like chronological
 * order.
 */
export function resolveArcStrategyStageDisplayStatus(stage: ArcStrategyStage, todayLocal: string): ArcStrategyStageDisplayStatus {
  if (stage.completedAt !== null) return "completed";
  if (todayLocal < stage.startDate) return "future";
  if (todayLocal > stage.endDate) return "overdue";
  return "active";
}
