import test from "node:test";
import assert from "node:assert/strict";

import {
  completeArcStrategyStage,
  createArcStrategy,
  createArcStrategyStage,
  deleteArcStrategyFromList,
  deleteArcStrategyStageFromList,
  normalizeArcStrategy,
  normalizeArcStrategyStage,
  reopenArcStrategyStage,
  reorderArcStrategyStages,
  resolveArcStrategyStageDisplayStatus,
  resolveNextStageOrderForStrategy,
  resolveStagesForStrategy,
  upsertArcStrategyInList,
  upsertArcStrategyStageInList,
  type ArcStrategy,
  type ArcStrategyStage,
} from "./arcStrategy.ts";

const NOW = "2026-01-01T00:00:00.000Z";

function makeStrategy(overrides: Partial<ArcStrategy> = {}): ArcStrategy {
  return { ...createArcStrategy(`strategy-${Math.random()}`, "פיתוח והשקת ARCHI", "להשיק את האפליקציה", "תיאור המטרה", "2026-01-01", null, NOW), ...overrides };
}

function makeStage(overrides: Partial<ArcStrategyStage> = {}): ArcStrategyStage {
  return { ...createArcStrategyStage(`stage-${Math.random()}`, "strategy-1", "שלב 1", "השלמת הפיתוח", "2026-01-01", "2026-01-31", "#1976D2", 0, NOW), ...overrides };
}

// --- ArcStrategy CRUD ---

test("createArcStrategy sets every field exactly as given, targetDate optional", () => {
  const strategy = createArcStrategy("s1", "אסטרטגיה", "מטרה", "תיאור", "2026-01-01", "2026-06-30", NOW);
  assert.equal(strategy.id, "s1");
  assert.equal(strategy.name, "אסטרטגיה");
  assert.equal(strategy.mainGoal, "מטרה");
  assert.equal(strategy.goalDescription, "תיאור");
  assert.equal(strategy.startDate, "2026-01-01");
  assert.equal(strategy.targetDate, "2026-06-30");
  assert.equal(strategy.createdAt, NOW);
  assert.equal(strategy.updatedAt, NOW);
});

test("createArcStrategy accepts a null targetDate -- the user isn't forced to commit to one", () => {
  const strategy = createArcStrategy("s1", "אסטרטגיה", "מטרה", "תיאור", "2026-01-01", null, NOW);
  assert.equal(strategy.targetDate, null);
});

test("generateArcStrategyId produces unique, stably-prefixed ids", async () => {
  const { generateArcStrategyId } = await import("./arcStrategy.ts");
  const a = generateArcStrategyId();
  const b = generateArcStrategyId();
  assert.match(a, /^arc-strategy-/);
  assert.notEqual(a, b);
});

test("upsertArcStrategyInList inserts new and updates existing by id, never touching other strategies", () => {
  const s1 = makeStrategy({ id: "s1" });
  const s2 = makeStrategy({ id: "s2" });
  let list = upsertArcStrategyInList([], s1);
  list = upsertArcStrategyInList(list, s2);
  const renamed = { ...s1, name: "שם מעודכן" };
  list = upsertArcStrategyInList(list, renamed);
  assert.equal(list.length, 2);
  assert.equal(list.find((s) => s.id === "s1")?.name, "שם מעודכן");
  assert.equal(list.find((s) => s.id === "s2")?.name, "פיתוח והשקת ARCHI");
});

test("deleteArcStrategyFromList removes only the matching strategy", () => {
  const list = [makeStrategy({ id: "s1" }), makeStrategy({ id: "s2" })];
  assert.deepEqual(deleteArcStrategyFromList(list, "s1").map((s) => s.id), ["s2"]);
});

test("normalizeArcStrategy backfills a missing targetDate to null for a pre-field round-tripped record", () => {
  const stripped = { ...makeStrategy({ targetDate: "2026-06-30" }) };
  // @ts-expect-error -- simulating a legacy persisted record that predates targetDate
  delete stripped.targetDate;
  const normalized = normalizeArcStrategy(stripped as ArcStrategy);
  assert.equal(normalized.targetDate, null);
});

// --- ArcStrategyStage CRUD/reorder/progress ---

test("createArcStrategyStage sets every field exactly as given, starts uncompleted with no summary", () => {
  const stage = createArcStrategyStage("st1", "s1", "שלב 1", "השלמת הפיתוח", "2026-01-01", "2026-01-31", "#1976D2", 0, NOW);
  assert.equal(stage.strategyId, "s1");
  assert.equal(stage.name, "שלב 1");
  assert.equal(stage.purpose, "השלמת הפיתוח");
  assert.equal(stage.startDate, "2026-01-01");
  assert.equal(stage.endDate, "2026-01-31");
  assert.equal(stage.color, "#1976D2");
  assert.equal(stage.order, 0);
  assert.equal(stage.completedAt, null);
  assert.equal(stage.summary, null);
});

test("upsertArcStrategyStageInList inserts new and updates existing by id, never touching other stages", () => {
  const st1 = makeStage({ id: "st1" });
  const st2 = makeStage({ id: "st2" });
  let list = upsertArcStrategyStageInList([], st1);
  list = upsertArcStrategyStageInList(list, st2);
  const recolored = { ...st1, color: "#388E3C" };
  list = upsertArcStrategyStageInList(list, recolored);
  assert.equal(list.length, 2);
  assert.equal(list.find((s) => s.id === "st1")?.color, "#388E3C");
  assert.equal(list.find((s) => s.id === "st2")?.color, "#1976D2");
});

test("deleteArcStrategyStageFromList removes only the matching stage", () => {
  const list = [makeStage({ id: "st1" }), makeStage({ id: "st2" })];
  assert.deepEqual(deleteArcStrategyStageFromList(list, "st1").map((s) => s.id), ["st2"]);
});

test("resolveStagesForStrategy filters by strategyId and sorts by order", () => {
  const stages = [
    makeStage({ id: "st1", strategyId: "s1", order: 2 }),
    makeStage({ id: "st2", strategyId: "s1", order: 0 }),
    makeStage({ id: "st3", strategyId: "s2", order: 0 }),
    makeStage({ id: "st4", strategyId: "s1", order: 1 }),
  ];
  assert.deepEqual(resolveStagesForStrategy(stages, "s1").map((s) => s.id), ["st2", "st4", "st1"]);
});

test("resolveNextStageOrderForStrategy returns 0 for a strategy's first stage, else one past the current maximum", () => {
  assert.equal(resolveNextStageOrderForStrategy([], "s1"), 0);
  const stages = [makeStage({ id: "st1", strategyId: "s1", order: 0 }), makeStage({ id: "st2", strategyId: "s1", order: 3 })];
  assert.equal(resolveNextStageOrderForStrategy(stages, "s1"), 4);
  assert.equal(resolveNextStageOrderForStrategy(stages, "s2"), 0, "a different strategy's own stages must never influence this");
});

test("reorderArcStrategyStages reassigns order 0..n-1 per orderedIds for ONE strategy only, leaving a different strategy's stages and any id missing from orderedIds completely untouched", () => {
  const stages = [
    makeStage({ id: "st1", strategyId: "s1", order: 0 }),
    makeStage({ id: "st2", strategyId: "s1", order: 1 }),
    makeStage({ id: "st3", strategyId: "s1", order: 2 }),
    makeStage({ id: "other", strategyId: "s2", order: 0 }),
  ];
  const reordered = reorderArcStrategyStages(stages, "s1", ["st3", "st1", "st2"], "2026-02-01T00:00:00.000Z");
  assert.equal(reordered.find((s) => s.id === "st3")?.order, 0);
  assert.equal(reordered.find((s) => s.id === "st1")?.order, 1);
  assert.equal(reordered.find((s) => s.id === "st2")?.order, 2);
  assert.equal(reordered.find((s) => s.id === "other")?.order, 0, "a different strategy's stage must be completely untouched");
  assert.equal(reordered.find((s) => s.id === "other")?.updatedAt, NOW, "untouched means updatedAt must not change either");
});

test("reorderArcStrategyStages leaves a stage's order unchanged when its id is missing from orderedIds, rather than dropping or zeroing it", () => {
  const stages = [makeStage({ id: "st1", strategyId: "s1", order: 5 }), makeStage({ id: "st2", strategyId: "s1", order: 1 })];
  const reordered = reorderArcStrategyStages(stages, "s1", ["st2"], "2026-02-01T00:00:00.000Z");
  assert.equal(reordered.find((s) => s.id === "st2")?.order, 0);
  assert.equal(reordered.find((s) => s.id === "st1")?.order, 5, "missing from orderedIds -- order must stay exactly as it was");
});

test("completeArcStrategyStage sets completedAt and optionally attaches a summary in the same write", () => {
  const stage = makeStage();
  const completed = completeArcStrategyStage(stage, "2026-02-01T00:00:00.000Z", { achievedText: "הושלם הפיתוח", notAchievedText: "", insightsText: "למדתי הרבה", recordedAt: "2026-02-01T00:00:00.000Z" });
  assert.equal(completed.completedAt, "2026-02-01T00:00:00.000Z");
  assert.equal(completed.summary?.achievedText, "הושלם הפיתוח");
});

test("completeArcStrategyStage without a summary argument preserves whatever summary the stage already had", () => {
  const withSummary = { ...makeStage(), summary: { achievedText: "x", notAchievedText: "", insightsText: "", recordedAt: NOW } };
  const completed = completeArcStrategyStage(withSummary, "2026-02-01T00:00:00.000Z");
  assert.equal(completed.summary?.achievedText, "x");
});

test("reopenArcStrategyStage clears completedAt without touching the summary", () => {
  const completed = completeArcStrategyStage(makeStage(), "2026-02-01T00:00:00.000Z", { achievedText: "x", notAchievedText: "", insightsText: "", recordedAt: NOW });
  const reopened = reopenArcStrategyStage(completed, "2026-02-02T00:00:00.000Z");
  assert.equal(reopened.completedAt, null);
  assert.equal(reopened.summary?.achievedText, "x");
});

test("normalizeArcStrategyStage backfills order/completedAt/summary for a pre-field round-tripped record", () => {
  const stripped = { ...makeStage() } as Partial<ArcStrategyStage>;
  delete stripped.order;
  delete stripped.completedAt;
  delete stripped.summary;
  const normalized = normalizeArcStrategyStage(stripped as ArcStrategyStage);
  assert.equal(normalized.order, 0);
  assert.equal(normalized.completedAt, null);
  assert.equal(normalized.summary, null);
});

// --- resolveArcStrategyStageDisplayStatus ---

test("resolveArcStrategyStageDisplayStatus: today before startDate is future", () => {
  const stage = makeStage({ startDate: "2026-03-01", endDate: "2026-03-31" });
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-02-15"), "future");
});

test("resolveArcStrategyStageDisplayStatus: today within [startDate, endDate] is active", () => {
  const stage = makeStage({ startDate: "2026-03-01", endDate: "2026-03-31" });
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-03-01"), "active", "startDate itself is inclusive");
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-03-15"), "active");
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-03-31"), "active", "endDate itself is inclusive");
});

test("resolveArcStrategyStageDisplayStatus: today after endDate with no completedAt is overdue, NEVER silently 'completed'", () => {
  const stage = makeStage({ startDate: "2026-03-01", endDate: "2026-03-31" });
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-04-01"), "overdue");
});

test("resolveArcStrategyStageDisplayStatus: an explicit completedAt always wins, regardless of where today falls relative to the date range", () => {
  const completedEarly = completeArcStrategyStage(makeStage({ startDate: "2026-03-01", endDate: "2026-03-31" }), "2026-03-10T00:00:00.000Z");
  assert.equal(resolveArcStrategyStageDisplayStatus(completedEarly, "2026-03-05"), "completed", "completed before the range even started");
  assert.equal(resolveArcStrategyStageDisplayStatus(completedEarly, "2026-03-15"), "completed", "completed while still 'within range'");
  assert.equal(resolveArcStrategyStageDisplayStatus(completedEarly, "2026-05-01"), "completed", "completed long after the range ended");
});

test("resolveArcStrategyStageDisplayStatus handles a stage spanning multiple months/years correctly", () => {
  const stage = makeStage({ startDate: "2026-11-15", endDate: "2027-02-10" });
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-10-01"), "future");
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2026-12-25"), "active");
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2027-01-15"), "active");
  assert.equal(resolveArcStrategyStageDisplayStatus(stage, "2027-03-01"), "overdue");
});
