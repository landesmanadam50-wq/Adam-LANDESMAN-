import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/ArcStrategyStageSummaryScreen.test.ts
 *
 * ARC Strategy task, Stage 12: source-text regression guard for
 * live/ArcStrategyStageSummaryScreen.tsx and
 * app/arc-strategy/[id]/stage-summary.tsx -- no React Native component
 * test renderer exists in this codebase, same convention as every
 * other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcStrategyStageSummaryScreen.tsx");
const route = readSource("app/arc-strategy/[id]/stage-summary.tsx");
const layout = readSource("app/_layout.tsx");
const editScreen = readSource("live/ArcStrategyEditScreen.tsx");
const diagramScreen = readSource("live/ArcStrategyDiagramScreen.tsx");

function fnBody(source: string, needle: string): string {
  const fnIndex = source.indexOf(needle);
  assert.ok(fnIndex !== -1, `expected to find ${needle}`);
  return source.slice(fnIndex, source.indexOf("\n  }\n", fnIndex));
}

test("the route is registered in app/_layout.tsx and forwards id/stageId straight through", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-strategy/[id]/stage-summary"'));
  assert.ok(route.includes("<ArcStrategyStageSummaryScreen strategyId={id} stageId={stageId} />"));
});

test("saving the summary never marks the stage complete by itself -- only handleMarkComplete does that, via the shared completeArcStrategyStage", () => {
  const saveBody = fnBody(screen, "async function handleSaveSummary()");
  assert.ok(saveBody.includes("await upsertArcStrategyStage({ ...stage, summary: buildSummary(), updatedAt: new Date().toISOString() });"));
  assert.ok(!saveBody.includes("completedAt"), "a plain summary save must never itself set completedAt");

  const completeBody = fnBody(screen, "async function handleMarkComplete()");
  assert.ok(completeBody.includes("completeArcStrategyStage(stage, now, buildSummary())"));
});

test("buildSummary trims every free-text field and always stamps a fresh recordedAt", () => {
  const fnIndex = screen.indexOf("function buildSummary()");
  const fnBody_ = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody_.includes("achievedText: achievedText.trim()"));
  assert.ok(fnBody_.includes("notAchievedText: notAchievedText.trim()"));
  assert.ok(fnBody_.includes("insightsText: insightsText.trim()"));
  assert.ok(fnBody_.includes("recordedAt: new Date().toISOString()"));
});

test("saving an insight to ARC Learning reuses the EXISTING createArcLearningInsight + upsertArcLearningInsightEntry path verbatim -- no new field added anywhere, and is a no-op for blank text", () => {
  assert.ok(screen.includes('import { createArcLearningInsight, generateArcLearningInsightId } from "../arc/arcLearningInsight.ts";'));
  const fnBody_ = fnBody(screen, "async function handleSaveInsightToArcLearning()");
  assert.ok(fnBody_.includes("if (!insightsText.trim()) return;"));
  assert.ok(fnBody_.includes("createArcLearningInsight(generateArcLearningInsightId(), insightsText.trim(), now)"));
  assert.ok(fnBody_.includes("await upsertArcLearningInsightEntry(insight);"));
});

test("the 'save insight' button only renders when insightsText is non-blank -- the action is fully optional, never forced or always-visible", () => {
  assert.ok(screen.includes("{!!insightsText.trim() && ("));
});

test("the progress block reuses the shared resolveArcStrategyStageProgress -- never a second, independently-written progress computation", () => {
  assert.ok(screen.includes("resolveArcStrategyStageProgress(stage, todoItems, completions)"));
});

test("'הארכת השלב / עריכה' and 'מעבר לדיאגרמה' deep-link into the EXISTING edit/diagram screens -- no separate extend-stage or diagram UI is reinvented here", () => {
  assert.ok(screen.includes("router.push(`/arc-strategy/${strategyId}/edit`)"));
  assert.ok(screen.includes("router.push(`/arc-strategy/${strategyId}/diagram`)"));
});

test("this screen is reachable from BOTH the stage-edit screen and the diagram -- never forced at a stage's own end", () => {
  assert.ok(editScreen.includes('onPress={() => router.push({ pathname: "/arc-strategy/[id]/stage-summary", params: { id: strategyId, stageId: stage.id } })}'));
  assert.ok(diagramScreen.includes('onPress={() => router.push({ pathname: "/arc-strategy/[id]/stage-summary", params: { id: strategy.id, stageId: stage.id } })}'));
});
