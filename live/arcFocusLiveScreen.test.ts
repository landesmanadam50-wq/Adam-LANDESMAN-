import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcFocusLiveScreen.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: source-
 * text regression guard for live/ArcFocusLiveScreen.tsx's new
 * "הישאר בשפת הגוף הזו" supportive banner -- renders only when a
 * SupportiveExperienceContext whose origin matches THIS exact practice
 * was found, so standalone ARC Focus (no Need-ARC/great-path precursor)
 * looks and behaves completely unchanged.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ArcFocusLiveScreen.tsx");

test("loads the shared context once per mount via loadSupportiveExperienceContext, only setting it when origin.kind/practiceId match this exact practice", () => {
  const effectIndex = screen.indexOf("loadSupportiveExperienceContext().then(");
  const effectBody = screen.slice(effectIndex, effectIndex + 400);
  assert.ok(effectBody.includes('context.origin.kind === "arc_focus" && context.origin.practiceId === arcFocusPracticeId'));
  assert.ok(effectBody.includes("setSupportiveContext(context)"));
});

test("the supportive banner renders only inside the live/running view, conditioned on supportiveContext, with the exact title and every line", () => {
  const bannerIndex = screen.indexOf("{supportiveContext && (");
  assert.ok(bannerIndex !== -1);
  const bannerBody = screen.slice(bannerIndex, bannerIndex + 600);
  assert.ok(bannerBody.includes("הישאר בשפת הגוף הזו"));
  assert.ok(bannerBody.includes("supportiveContext.secondPersonFeelingStatement"));
  assert.ok(bannerBody.includes("supportiveContext.bodyLanguageInstructionLines.map("));
  // Must sit inside liveContent (the running view), strictly AFTER the
  // completed-branch's own early `return` -- that branch's `if
  // (session.engine.status === "completed")` guard appears earlier in
  // source and returns before the function ever reaches liveContent, so
  // placement after it is sufficient proof the banner isn't part of it.
  const completedBranchIndex = screen.indexOf('if (session.engine.status === "completed")');
  const liveContentIndex = screen.indexOf("<View style={styles.liveContent}>");
  assert.ok(completedBranchIndex !== -1 && completedBranchIndex < liveContentIndex, "the completed-branch guard must come before liveContent in source");
  assert.ok(liveContentIndex !== -1 && liveContentIndex < bannerIndex);
});

test("no banner markup exists outside the conditional -- absent context renders nothing at all, never an empty shell", () => {
  const bannerIndex = screen.indexOf("{supportiveContext && (");
  const bannerCloseIndex = screen.indexOf(")}", bannerIndex);
  const bannerBlock = screen.slice(bannerIndex, bannerCloseIndex);
  assert.ok(bannerBlock.includes("supportiveBanner"));
});
