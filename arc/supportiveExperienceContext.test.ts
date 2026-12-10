import test from "node:test";
import assert from "node:assert/strict";
import { createActNowSession, setFeelingSelection, toggleBodyLanguageOption } from "./actNowFlow.ts";
import {
  captureSupportiveExperienceContextFromActNowSession,
  createSupportiveExperienceContextFromGreatPathChoice,
  generateSupportiveExperienceContextId,
  retagSupportiveExperienceContextOrigin,
} from "./supportiveExperienceContext.ts";

const NOW = "2026-11-10T08:00:00.000Z";

function buildNeedArcSession() {
  let session = createActNowSession("task-1", NOW);
  session = setFeelingSelection(session, "confidence", null);
  // ARC Method Upgrade task, Part A: captureSupportiveExperienceContextFromActNowSession
  // now reads the POSITIVE body-language field, never the regulation
  // one -- this helper sets the positive field for every ordinary
  // test in this file; the dedicated test right below confirms the
  // regulation field is genuinely ignored.
  session = toggleBodyLanguageOption(session, "positive", "straighten_back");
  session = toggleBodyLanguageOption(session, "positive", "relax_shoulders");
  return session;
}

test("captureSupportiveExperienceContextFromActNowSession projects the session's feeling + selected POSITIVE body-language into the shared shape", () => {
  const session = buildNeedArcSession();
  const context = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-1", NOW);
  assert.equal(context.selectedFeeling, "confidence");
  assert.equal(context.resolvedFeelingMantra, session.resolvedFeelingMantra);
  assert.equal(context.secondPersonFeelingStatement, "אתה מרגיש ביטחון.");
  assert.deepEqual(context.selectedBodyLanguageOptionIds, ["straighten_back", "relax_shoulders"]);
  assert.deepEqual(context.bodyLanguageInstructionLines, ["הגב שלך ישר.", "הכתפיים שלך רפויות."]);
  assert.deepEqual(context.origin, { kind: "need_arc", taskId: "task-1" });
});

test("ARC Method Upgrade task, Part A: captureSupportiveExperienceContextFromActNowSession genuinely ignores the regulation-only selectedBodyLanguageOptionIds -- a session with a DIFFERENT regulation selection than its positive one carries only the positive one forward", () => {
  let session = buildNeedArcSession();
  session = toggleBodyLanguageOption(session, "regulation", "relax_chest");
  const context = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-reg", NOW);
  assert.deepEqual(context.selectedBodyLanguageOptionIds, ["straighten_back", "relax_shoulders"], "must reflect the positive field, never the regulation one");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["relax_chest"], "sanity check: the regulation field really does hold something different");
});

test("ARC Method Upgrade task, Part A: captureSupportiveExperienceContextFromActNowSession produces an empty body-language context for the one path that can reach it without ever reinforcing a positive feeling (ARC Feel/ARC Urge self-acceptance's own early exit) -- even when a regulation selection exists", () => {
  let session = toggleBodyLanguageOption(createActNowSession("task-1", NOW), "regulation", "open_chest");
  const context = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-empty", NOW);
  assert.deepEqual(context.selectedBodyLanguageOptionIds, []);
  assert.deepEqual(context.bodyLanguageInstructionLines, []);
});

test("the crux invariant: a Need ARC run that ends with feeling X + options Y produces a BYTE-IDENTICAL derived shape to the great-path picker choosing X + Y directly, for every field except id/origin/timestamps", () => {
  const session = buildNeedArcSession();
  const fromSession = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-a", NOW);
  const fromGreatPath = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_focus", practiceId: "practice-1", taskId: "task-1" }, "confidence", null, ["straighten_back", "relax_shoulders"], "ctx-b", NOW);

  assert.equal(fromSession.selectedFeeling, fromGreatPath.selectedFeeling);
  assert.equal(fromSession.customFeelingText, fromGreatPath.customFeelingText);
  assert.equal(fromSession.resolvedFeelingMantra, fromGreatPath.resolvedFeelingMantra);
  assert.equal(fromSession.secondPersonFeelingStatement, fromGreatPath.secondPersonFeelingStatement);
  assert.deepEqual(fromSession.selectedBodyLanguageOptionIds, fromGreatPath.selectedBodyLanguageOptionIds);
  assert.deepEqual(fromSession.bodyLanguageInstructionLines, fromGreatPath.bodyLanguageInstructionLines);
});

test("createSupportiveExperienceContextFromGreatPathChoice resolves custom feeling text the same way the catalog's own fallback does", () => {
  const context = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_behaviour", taskId: "task-2" }, null, "חדווה", [], "ctx-c", NOW);
  assert.equal(context.resolvedFeelingMantra, "אתה מאפשר לעצמך להרגיש חדווה");
  assert.equal(context.secondPersonFeelingStatement, "אתה מרגיש חדווה.");
  assert.deepEqual(context.bodyLanguageInstructionLines, []);
});

test("generateSupportiveExperienceContextId produces distinct ids", () => {
  const a = generateSupportiveExperienceContextId();
  const b = generateSupportiveExperienceContextId();
  assert.notEqual(a, b);
});

test("retagSupportiveExperienceContextOrigin updates only origin + updatedAt, leaving every other field untouched", () => {
  const context = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_focus", practiceId: "practice-1", taskId: null }, "calm", null, ["open_chest"], "ctx-d", NOW);
  const retagged = retagSupportiveExperienceContextOrigin(context, { kind: "arc_behaviour", taskId: "task-3" }, "2026-11-10T09:00:00.000Z");
  assert.deepEqual(retagged.origin, { kind: "arc_behaviour", taskId: "task-3" });
  assert.equal(retagged.updatedAt, "2026-11-10T09:00:00.000Z");
  assert.equal(retagged.selectedFeeling, "calm");
  assert.deepEqual(retagged.selectedBodyLanguageOptionIds, ["open_chest"]);
  assert.equal(retagged.createdAt, NOW, "createdAt must never change on a retag");
});

// --- Stage 7 integration pass: all 3 real origins, and the "never leak stale data" invariant at the data-model level ---

test("integration: a context captured from a completed Need ARC run, re-tagged to the arc_focus origin (the ARC Focus hand-off's own real shape), carries every consumer-read field correctly", () => {
  const session = buildNeedArcSession();
  const captured = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-focus-handoff", NOW);
  const retagged = retagSupportiveExperienceContextOrigin(captured, { kind: "arc_focus", practiceId: "practice-7", taskId: "task-1" }, NOW);
  assert.deepEqual(retagged.origin, { kind: "arc_focus", practiceId: "practice-7", taskId: "task-1" });
  assert.equal(retagged.secondPersonFeelingStatement, "אתה מרגיש ביטחון.");
  assert.deepEqual(retagged.bodyLanguageInstructionLines, ["הגב שלך ישר.", "הכתפיים שלך רפויות."]);
  assert.ok(retagged.resolvedFeelingMantra.length > 0);
});

test("integration: a context created directly via the great-path picker, for the arc_behaviour origin (never having run Need ARC at all), carries every consumer-read field correctly", () => {
  const context = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_behaviour", taskId: "task-9" }, "courage", null, ["open_chest", "raise_head"], "ctx-behaviour", NOW);
  assert.deepEqual(context.origin, { kind: "arc_behaviour", taskId: "task-9" });
  assert.equal(context.secondPersonFeelingStatement, "אתה פועל באומץ.");
  assert.deepEqual(context.bodyLanguageInstructionLines, ["בית החזה שלך פתוח.", "הראש שלך מורם."]);
  assert.ok(context.resolvedFeelingMantra.length > 0);
});

test("integration: 'never leak stale data' at the data-model level -- a second context created for a DIFFERENT origin with different inputs is fully independent of a first one created just before it", () => {
  const first = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_focus", practiceId: "practice-A", taskId: "task-A" }, "calm", null, ["open_chest"], "ctx-first", NOW);
  const second = createSupportiveExperienceContextFromGreatPathChoice({ kind: "arc_behaviour", taskId: "task-B" }, "courage", null, ["raise_head"], "ctx-second", NOW);

  // The second context must reflect ONLY its own inputs -- no field
  // accidentally copied/shared from the first (e.g. via a mutated
  // shared array reference).
  assert.notDeepEqual(second.origin, first.origin);
  assert.notEqual(second.selectedFeeling, first.selectedFeeling);
  assert.notDeepEqual(second.selectedBodyLanguageOptionIds, first.selectedBodyLanguageOptionIds);
  assert.notEqual(second.secondPersonFeelingStatement, first.secondPersonFeelingStatement);

  // Mutating the second context's own array must never affect the first's.
  second.selectedBodyLanguageOptionIds.push("open_legs");
  assert.deepEqual(first.selectedBodyLanguageOptionIds, ["open_chest"], "the first context's array must be unaffected by mutating the second's");
});
