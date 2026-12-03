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
  session = toggleBodyLanguageOption(session, "straighten_back");
  session = toggleBodyLanguageOption(session, "relax_shoulders");
  return session;
}

test("captureSupportiveExperienceContextFromActNowSession projects the session's feeling + selected body-language into the shared shape", () => {
  const session = buildNeedArcSession();
  const context = captureSupportiveExperienceContextFromActNowSession(session, { kind: "need_arc", taskId: "task-1" }, "ctx-1", NOW);
  assert.equal(context.selectedFeeling, "confidence");
  assert.equal(context.resolvedFeelingMantra, session.resolvedFeelingMantra);
  assert.equal(context.secondPersonFeelingStatement, "אתה מרגיש ביטחון.");
  assert.deepEqual(context.selectedBodyLanguageOptionIds, ["straighten_back", "relax_shoulders"]);
  assert.deepEqual(context.bodyLanguageInstructionLines, ["הגב שלך ישר.", "הכתפיים שלך רפויות."]);
  assert.deepEqual(context.origin, { kind: "need_arc", taskId: "task-1" });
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
