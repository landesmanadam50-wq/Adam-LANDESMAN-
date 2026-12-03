import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcFocusCheckInScreen.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: source-
 * text regression guard for live/ArcFocusCheckInScreen.tsx's new
 * 2-choice start screen ("Need ARC" / "מעולה 😊") and its resumption
 * rule, same convention as every other RN-component test in this repo
 * (no React Native component test renderer exists here).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcFocusCheckInScreen.tsx");
const sharedChoice = readSource("live/components/NeedArcOrGreatPathChoice.tsx");

test("the old 3-emoji check-in's successor renders the shared Need ARC / מעולה 😊 choice component, never the old 'קשה לי להתחיל'/'אני מוכן' labels", () => {
  assert.ok(screen.includes("<NeedArcOrGreatPathChoice"));
  assert.ok(screen.includes("onChooseNeedArc={chooseNeedArc}"));
  assert.ok(screen.includes("onChooseGreatPath={chooseGreatPath}"));
  assert.ok(!screen.includes("קשה לי להתחיל"));
  assert.ok(!screen.includes(">אני מוכן<"));
  assert.ok(sharedChoice.includes(">Need ARC<"));
  assert.ok(sharedChoice.includes(">מעולה 😊<"));
});

test("'Need ARC' pushes to /act-now carrying returnTo: \"arc_focus\" and arcFocusPracticeId, for both the real-task and standalone cases", () => {
  const fnIndex = screen.indexOf("function chooseNeedArc()");
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('params: { taskId, returnTo: "arc_focus", arcFocusPracticeId }'));
  assert.ok(fnBody.includes('params: { returnTo: "arc_focus", arcFocusPracticeId }'), "the standalone branch (no real taskId) must still carry the return-context");
});

test("'מעולה 😊' pushes to /great-path-choice with origin 'arc_focus', never straight into handleArcFocusCheckInChoice", () => {
  const fnIndex = screen.indexOf("function chooseGreatPath()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/great-path-choice"'));
  assert.ok(fnBody.includes('origin: "arc_focus"'));
});

test("resumption rule: on mount, a saved SupportiveExperienceContext whose origin matches THIS exact practice skips straight to chooseReady -- never a context from an unrelated origin/practice", () => {
  const effectIndex = screen.indexOf("useEffect(() => {");
  const effectBody = screen.slice(effectIndex, effectIndex + 700);
  assert.ok(effectBody.includes("await loadSupportiveExperienceContext()"));
  assert.ok(effectBody.includes('context.origin.kind === "arc_focus" && context.origin.practiceId === arcFocusPracticeId'));
  assert.ok(effectBody.includes("chooseReady()"));
});

test("chooseReady still dispatches through the unchanged handleArcFocusCheckInChoice -- direct-start into ARC Focus itself is unaffected by this redesign", () => {
  assert.ok(screen.includes("handleArcFocusCheckInChoice({ arcFocusPracticeId, returnToTaskId })"));
});
