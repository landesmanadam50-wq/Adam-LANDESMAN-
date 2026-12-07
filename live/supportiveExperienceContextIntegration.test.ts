import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/supportiveExperienceContextIntegration.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 7: a
 * dedicated cross-file consistency check for section 8's own "ONE
 * shared mechanism, never a separate per-feature copy" requirement --
 * for each of the 4 real entry screens that touch
 * arc/supportiveExperienceContext.ts, confirms (a) a genuinely fresh
 * start clears any stale leftover context before proceeding (never on
 * a resume/continue path), and (b) every WRITE of a
 * SupportiveExperienceContext goes exclusively through the shared
 * module's own two producer functions, never an inline object literal
 * reimplementing the same shape.
 *
 * Source-text regression, same convention as live/needArcButtonRemoval.test.ts
 * -- no React Native component test renderer exists in this codebase.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const actNowFlowScreen = readSource("live/ActNowFlowScreen.tsx");
const arcFocusCheckInScreen = readSource("live/ArcFocusCheckInScreen.tsx");
const greatPathScreen = readSource("live/GreatPathFeelingAndBodyLanguageScreen.tsx");
const arcBehaviourLiveScreen = readSource("live/ArcBehaviourLiveScreen.tsx");

const ENTRY_SCREENS = [
  { name: "live/ActNowFlowScreen.tsx", source: actNowFlowScreen },
  { name: "live/ArcFocusCheckInScreen.tsx", source: arcFocusCheckInScreen },
  { name: "live/GreatPathFeelingAndBodyLanguageScreen.tsx", source: greatPathScreen },
  { name: "live/ArcBehaviourLiveScreen.tsx", source: arcBehaviourLiveScreen },
];

test("every one of the 4 entry screens imports clearSupportiveExperienceContext and calls it somewhere in its own fresh-start path", () => {
  for (const { name, source } of ENTRY_SCREENS) {
    assert.ok(source.includes("clearSupportiveExperienceContext"), `${name} must import/call clearSupportiveExperienceContext`);
    assert.ok(source.includes("void clearSupportiveExperienceContext()") || source.includes("await clearSupportiveExperienceContext()"), `${name} must actually invoke it, not just import the name`);
  }
});

test("live/ActNowFlowScreen.tsx clears the context on every fresh ActNowSessionState creation path (the mount effect's own single unconditional clear call, covering both its saved-exercise pre-fill branch and its genuinely-fresh fallback branch, plus restartFlow, plus ARC Feel task's own mode === \"feel\" early-return branch, plus the ARC Urge capability track's own mode === \"arc_urge_capability\" early-return branch) -- never inside finishFlow's own capture/retag logic, which must stay the sole WRITE path", () => {
  // Need ARC: Adaptive Habit Preparation & Task Support task: the mount
  // effect's own task-mode clear call runs ONCE, unconditionally, before it
  // even checks for a preferred saved exercise -- so it already covers
  // both the eventual pre-fill branch and the fresh-fallback branch
  // with a single call, rather than one per branch. Together with
  // restartFlow's own call, that was 2 total (not 3). ARC Feel task:
  // the mount effect's own NEW mode === "feel" early-return branch
  // (checked and returned BEFORE any of the task-mode logic above is
  // ever reached) needs the exact same cleanup for its own always-fresh
  // session, via its own third call -- 3 total. Contextual Learning +
  // ARC Urge task, Part C: the mount effect's own NEWEST mode ===
  // "arc_urge_capability" early-return branch (checked and returned
  // even BEFORE the "feel" branch) needs the exact same cleanup for
  // its own always-fresh, task-less session, via a 4th call -- 4 total
  // now.
  const clearCount = (actNowFlowScreen.match(/void clearSupportiveExperienceContext\(\)/g) ?? []).length;
  assert.equal(
    clearCount,
    4,
    "expected the mount effect's task-mode unconditional clear call (shared by both its pre-fill and fresh-fallback branches), restartFlow's own call, the mount effect's own separate ARC-Feel-mode clear call, and the mount effect's own separate ARC-Urge-capability-mode clear call"
  );

  const finishFnIndex = actNowFlowScreen.indexOf("async function finishFlow(");
  const finishFnEnd = actNowFlowScreen.indexOf("\n  async function proceedPastArcManifest", finishFnIndex);
  const finishFnBody = actNowFlowScreen.slice(finishFnIndex, finishFnEnd);
  assert.ok(!finishFnBody.includes("clearSupportiveExperienceContext"), "completion must never clear the context it just wrote -- only create/write it");
  assert.ok(finishFnBody.includes("captureSupportiveExperienceContextFromActNowSession("), "completion must write via the shared producer function");
});

test("live/ArcFocusCheckInScreen.tsx and live/ArcBehaviourLiveScreen.tsx both clear the context only on their OWN no-match ('genuinely fresh') branch, never on their resume/continue branch", () => {
  // ArcFocusCheckInScreen: the clear call must sit AFTER the resumption
  // check's own early-return (chooseReady(); return;), never before it.
  const focusResumeReturnIndex = arcFocusCheckInScreen.indexOf("chooseReady();\n        return;");
  const focusClearIndex = arcFocusCheckInScreen.indexOf("await clearSupportiveExperienceContext()");
  assert.ok(focusResumeReturnIndex !== -1 && focusClearIndex !== -1 && focusResumeReturnIndex < focusClearIndex, "ArcFocusCheckInScreen's clear call must come after the resumption early-return, on the fresh-start branch only");

  // ArcBehaviourLiveScreen: same shape -- the clear call must sit AFTER
  // the matching-context branch's own early-return (setPhase("imagery"); return;).
  // ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7:
  // this logic was factored out of the mount effect's own inline IIFE
  // into its own top-level proceedWithTriggerSet() function (shared
  // with the new "define_trigger" form's submit handler), two
  // indentation levels shallower than before (6 spaces, not 8).
  const behaviourResumeReturnIndex = arcBehaviourLiveScreen.indexOf('setPhase("imagery");\n      return;');
  const behaviourClearIndex = arcBehaviourLiveScreen.indexOf("await clearSupportiveExperienceContext()");
  assert.ok(behaviourResumeReturnIndex !== -1 && behaviourClearIndex !== -1 && behaviourResumeReturnIndex < behaviourClearIndex, "ArcBehaviourLiveScreen's clear call must come after the resumption early-return, on the fresh-start ('choice') branch only");
});

test("live/GreatPathFeelingAndBodyLanguageScreen.tsx has no resumption concept of its own, so it clears unconditionally on mount, before its own confirm() writes a fresh context", () => {
  const effectIndex = greatPathScreen.indexOf("useEffect(() => {\n    void clearSupportiveExperienceContext();\n  }, []);");
  assert.ok(effectIndex !== -1, "expected an unconditional mount-time clear effect");
  const confirmFnIndex = greatPathScreen.indexOf("async function confirm()");
  assert.ok(confirmFnIndex > effectIndex, "the clear effect must be defined before confirm() in source order, consistent with 'clear first, write later'");
});

test("every WRITE of a SupportiveExperienceContext across all 4 screens goes exclusively through captureSupportiveExperienceContextFromActNowSession or createSupportiveExperienceContextFromGreatPathChoice -- never an inline object literal reimplementing the shape", () => {
  for (const { name, source } of ENTRY_SCREENS) {
    // These two field names only ever legitimately appear (a) inside
    // arc/supportiveExperienceContext.ts itself (not read here), or (b)
    // as part of the TYPE name `SupportiveExperienceContext` imported
    // for annotation purposes (no colon-construction). A literal
    // `fieldName: ...` assignment outside the two sanctioned function
    // calls would mean a screen rebuilt the shape by hand.
    const hasInlineSecondPersonField = /secondPersonFeelingStatement\s*:/.test(source);
    const hasInlineInstructionLinesField = /bodyLanguageInstructionLines\s*:/.test(source);
    assert.ok(!hasInlineSecondPersonField, `${name} must never construct a "secondPersonFeelingStatement:" field inline`);
    assert.ok(!hasInlineInstructionLinesField, `${name} must never construct a "bodyLanguageInstructionLines:" field inline`);
  }
});

test("every WRITE call site uses one of the two sanctioned producer functions, imported from arc/supportiveExperienceContext.ts", () => {
  const writers = [
    { name: "live/ActNowFlowScreen.tsx", source: actNowFlowScreen, fn: "captureSupportiveExperienceContextFromActNowSession" },
    { name: "live/GreatPathFeelingAndBodyLanguageScreen.tsx", source: greatPathScreen, fn: "createSupportiveExperienceContextFromGreatPathChoice" },
  ];
  for (const { name, source, fn } of writers) {
    assert.ok(source.includes(`import {`) && source.includes(fn), `${name} must import ${fn}`);
    assert.ok(source.includes(`${fn}(`), `${name} must actually call ${fn}`);
  }
  // ArcFocusCheckInScreen.tsx and ArcBehaviourLiveScreen.tsx are
  // readers of the shared context (for their own resumption checks),
  // never writers themselves -- confirm neither imports either
  // producer function, so there's no second, parallel write path.
  for (const { name, source } of [
    { name: "live/ArcFocusCheckInScreen.tsx", source: arcFocusCheckInScreen },
    { name: "live/ArcBehaviourLiveScreen.tsx", source: arcBehaviourLiveScreen },
  ]) {
    assert.ok(!source.includes("captureSupportiveExperienceContextFromActNowSession") && !source.includes("createSupportiveExperienceContextFromGreatPathChoice"), `${name} must never write a context itself -- it only reads/clears`);
  }
});
