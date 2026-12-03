import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcBehaviourLiveScreen.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: source-
 * text regression guard for live/ArcBehaviourLiveScreen.tsx -- the new
 * interactive exercise built on Task.actionTriggerText/
 * actionReactionText, same convention as every other RN-component test
 * in this repo (no React Native component test renderer exists here).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcBehaviourLiveScreen.tsx");
const route = readSource("app/tasks/[id]/arc-behaviour.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered and forwards taskId straight through", () => {
  assert.ok(layout.includes('name="tasks/[id]/arc-behaviour"'));
  assert.ok(route.includes("ArcBehaviourLiveScreen"));
  assert.ok(route.includes("taskId={id}"));
});

test("a task missing actionTriggerText/actionReactionText renders a safe 'missing_fields' message, never crashing", () => {
  assert.ok(screen.includes('setPhase("missing_fields")'));
  assert.ok(screen.includes("!task.actionTriggerText || !task.actionReactionText"));
});

test("the choice phase shows the trigger prominently, then the shared Need ARC / מעולה 😊 choice component", () => {
  const phaseIndex = screen.indexOf('if (phase === "choice")');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 500);
  assert.ok(phaseBody.includes("{session.triggerText}"));
  assert.ok(phaseBody.includes("<NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />"));
});

test("'מעולה' routes to /great-path-choice with origin 'arc_behaviour' and this exact taskId", () => {
  const fnIndex = screen.indexOf("function chooseGreatPath()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/great-path-choice"'));
  assert.ok(fnBody.includes('origin: "arc_behaviour", taskId'));
});

test("'Need ARC' routes to /act-now with returnTo 'arc_behaviour' and this exact taskId", () => {
  const fnIndex = screen.indexOf("function chooseNeedArc()");
  const fnBody = screen.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes('pathname: "/act-now"'));
  assert.ok(fnBody.includes('taskId, returnTo: "arc_behaviour"'));
});

test("once a matching SupportiveExperienceContext exists (origin.kind 'arc_behaviour' + matching taskId), the screen renders the imagery step instead of the choice buttons", () => {
  const mountEffectIndex = screen.indexOf("useEffect(() => {");
  const mountEffectBody = screen.slice(mountEffectIndex, mountEffectIndex + 2000);
  assert.ok(mountEffectBody.includes('context.origin.kind === "arc_behaviour" && context.origin.taskId === taskId'));
  assert.ok(mountEffectBody.includes('setPhase("imagery")'));
});

test("the imagery step always shows the trigger, the reaction text, the resolved imagery prompt, and every one of the context's supportive lines, around the timer controls", () => {
  const imageryIndex = screen.indexOf('// phase === "imagery"');
  const imageryBody = screen.slice(imageryIndex);
  assert.ok(imageryBody.includes("{session.triggerText}"));
  assert.ok(imageryBody.includes("{session.reactionText}"));
  assert.ok(imageryBody.includes("resolveArcBehaviourImageryPrompt(session.triggerText, session.reactionText)"));
  assert.ok(imageryBody.includes("supportiveContext.secondPersonFeelingStatement"));
  assert.ok(imageryBody.includes("supportiveContext.bodyLanguageInstructionLines.map("));
});

test("the imagery step's duration picker/pause/resume/finish controls follow the same pattern as arc/actNowDwellTimer.ts's own dwelling-step UI -- never gating completion", () => {
  assert.ok(screen.includes("IMAGERY_TIMER_DURATION_OPTIONS_MINUTES"));
  assert.ok(screen.includes("pauseImageryTimer"));
  assert.ok(screen.includes("resumeImageryTimer"));
  assert.ok(screen.includes("finishImageryStep"));
});

test("finishing the imagery step clears the ARC Behaviour session, the shared supportive context, and the timer run together, then returns to the task -- never leaking stale data into a later, unrelated exercise", () => {
  const fnIndex = screen.indexOf("async function finishImageryStep()");
  const fnBody = screen.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("await clearArcBehaviourImageryTimerRun()"));
  assert.ok(fnBody.includes("await clearArcBehaviourSession()"));
  assert.ok(fnBody.includes("await clearSupportiveExperienceContext()"));
  assert.ok(fnBody.includes('pathname: "/tasks/[id]"'));
});

test("both paths (Need ARC hand-off and the great-path picker) converge onto the SAME imagery render -- no separate rendering branch per path", () => {
  const imageryOccurrences = screen.split('if (phase === "imagery")').length - 1 + (screen.match(/\/\/ phase === "imagery"/g)?.length ?? 0);
  assert.ok(imageryOccurrences <= 1, "there must be exactly one imagery-step render path, reached via the shared `phase` state regardless of which choice led here");
});
