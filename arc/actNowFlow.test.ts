import test from "node:test";
import assert from "node:assert/strict";
import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  ACT_NOW_STEP_ORDER,
  advanceActNowSession,
  completeActNowSession,
  createActNowSession,
  resolveBodyLanguageOptionRegionKeys,
  resolveEligibleBodyLanguageOptions,
  resolveEncodingImageryMantra,
  resolveNextStep,
  selectBodyLanguageOption,
  setDesiredSuccessText,
  setFeelingSelection,
  setFirstActionText,
  setHeardSoundText,
  setOpeningRegion,
  toggleContractionRegion,
} from "./actNowFlow.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("ACT_NOW_STEP_ORDER has exactly the 11 steps the spec describes, in order, with no duplicates", () => {
  assert.equal(ACT_NOW_STEP_ORDER.length, 11);
  assert.equal(new Set(ACT_NOW_STEP_ORDER).size, 11);
  assert.deepEqual(ACT_NOW_STEP_ORDER, [
    "goal_feeling",
    "goal_first_action",
    "goal_desired_success",
    "cut_thought",
    "widen_field",
    "sound_awareness",
    "dwell_in_sensation",
    "choose_body_language",
    "acceptance",
    "regulation",
    "encoding",
  ]);
});

test("resolveNextStep walks the full linear order with no branching, and returns null past the final step", () => {
  for (let i = 0; i < ACT_NOW_STEP_ORDER.length - 1; i++) {
    assert.equal(resolveNextStep(ACT_NOW_STEP_ORDER[i]), ACT_NOW_STEP_ORDER[i + 1]);
  }
  assert.equal(resolveNextStep("encoding"), null);
});

test("createActNowSession starts at the first step, with every field at its empty default", () => {
  const session = createActNowSession("task-1", NOW);
  assert.equal(session.taskId, "task-1");
  assert.equal(session.currentStep, "goal_feeling");
  assert.equal(session.selectedFeeling, null);
  assert.equal(session.resolvedFeelingMantra, "");
  assert.equal(session.contractionRegions.length, 0);
  assert.equal(session.openingRegions.length, 0);
  assert.equal(session.completedAt, null);
});

test("createActNowSession accepts a null taskId (the flow isn't always scoped to a task)", () => {
  const session = createActNowSession(null, NOW);
  assert.equal(session.taskId, null);
});

test("advanceActNowSession moves through every step in order and stops advancing once at 'encoding'", () => {
  let session = createActNowSession("task-1", NOW);
  for (let i = 1; i < ACT_NOW_STEP_ORDER.length; i++) {
    session = advanceActNowSession(session);
    assert.equal(session.currentStep, ACT_NOW_STEP_ORDER[i]);
  }
  const stillEncoding = advanceActNowSession(session);
  assert.equal(stillEncoding.currentStep, "encoding");
});

test("setFeelingSelection freezes the resolved mantra from the catalog at selection time", () => {
  const session = setFeelingSelection(createActNowSession(null, NOW), "calm", null);
  assert.equal(session.selectedFeeling, "calm");
  assert.equal(session.resolvedFeelingMantra, "אתה מאפשר לעצמך להירגע");
});

test("setFeelingSelection with custom text resolves the generic fallback mantra", () => {
  const session = setFeelingSelection(createActNowSession(null, NOW), null, "חדווה");
  assert.equal(session.resolvedFeelingMantra, "אתה מאפשר לעצמך להרגיש חדווה");
});

test("setFirstActionText / setDesiredSuccessText / setHeardSoundText set only their own field", () => {
  let session = createActNowSession(null, NOW);
  session = setFirstActionText(session, "קם ופותח את ספר הלימוד");
  session = setDesiredSuccessText(session, "  לקרוא פרק שלם  ");
  session = setHeardSoundText(session, "  ");
  assert.equal(session.firstActionText, "קם ופותח את ספר הלימוד");
  assert.equal(session.desiredSuccessText, "לקרוא פרק שלם");
  assert.equal(session.heardSoundText, null, "blank text normalizes to null, same convention as desiredSuccessText");
});

test("setDesiredSuccessText(null) clears the field back to null (the question is explicitly optional)", () => {
  let session = setDesiredSuccessText(createActNowSession(null, NOW), "הצלחה");
  session = setDesiredSuccessText(session, null);
  assert.equal(session.desiredSuccessText, null);
});

test("toggleContractionRegion toggles one (region, side) slot on then off, matching arc/bodyScanSelection.ts's own toggle contract", () => {
  let session = createActNowSession(null, NOW);
  session = toggleContractionRegion(session, "scanShoulders", "left");
  assert.equal(session.contractionRegions.length, 1);
  session = toggleContractionRegion(session, "scanShoulders", "left");
  assert.equal(session.contractionRegions.length, 0);
});

test("setOpeningRegion sets then clears one (region, side) slot's role", () => {
  let session = createActNowSession(null, NOW);
  session = setOpeningRegion(session, "wrists", "right", "opening_and_supportive");
  assert.equal(session.openingRegions.length, 1);
  assert.equal(session.openingRegions[0].role, "opening_and_supportive");
  session = setOpeningRegion(session, "wrists", "right", "none");
  assert.equal(session.openingRegions.length, 0);
});

test("ACT_NOW_BODY_LANGUAGE_OPTIONS has exactly the 6 fixed options the spec describes", () => {
  assert.equal(ACT_NOW_BODY_LANGUAGE_OPTIONS.length, 6);
  const ids = ACT_NOW_BODY_LANGUAGE_OPTIONS.map((option) => option.id).sort();
  assert.deepEqual(ids, ["open_chest", "open_hands", "raise_head", "relax_shoulders", "release_hands", "straighten_back"]);
});

test("every body-language option maps to at least one real, movement-eligible region/side key", () => {
  for (const option of ACT_NOW_BODY_LANGUAGE_OPTIONS) {
    const keys = resolveBodyLanguageOptionRegionKeys(option.id);
    assert.ok(keys.length > 0, `option ${option.id} must resolve to at least one region key`);
  }
});

test("with no contraction marked, every body-language option is eligible", () => {
  const eligible = resolveEligibleBodyLanguageOptions([]);
  assert.equal(eligible.length, ACT_NOW_BODY_LANGUAGE_OPTIONS.length);
});

test("marking a region contracted excludes exactly the body-language option(s) that involve it, and nothing else", () => {
  const targetOption = ACT_NOW_BODY_LANGUAGE_OPTIONS[0];
  const [key] = resolveBodyLanguageOptionRegionKeys(targetOption.id);
  const eligible = resolveEligibleBodyLanguageOptions([{ region: key.region, side: key.side }]);
  assert.ok(!eligible.some((option) => option.id === targetOption.id), "the option involving the contracted region must be excluded");
  for (const other of ACT_NOW_BODY_LANGUAGE_OPTIONS) {
    if (other.id === targetOption.id) continue;
    const otherKeys = resolveBodyLanguageOptionRegionKeys(other.id);
    const overlaps = otherKeys.some((k) => k.region === key.region && k.side === key.side);
    assert.equal(eligible.some((option) => option.id === other.id), !overlaps, `option ${other.id}'s eligibility must depend only on whether it overlaps the contracted region`);
  }
});

test("selectBodyLanguageOption sets every one of the option's own region keys as 'opening_and_supportive', and replaces a prior choice", () => {
  const session1 = selectBodyLanguageOption(createActNowSession(null, NOW), "relax_shoulders");
  const expectedKeys = resolveBodyLanguageOptionRegionKeys("relax_shoulders");
  assert.equal(session1.openingRegions.length, expectedKeys.length);
  assert.ok(session1.openingRegions.every((entry) => entry.role === "opening_and_supportive"));

  const session2 = selectBodyLanguageOption(session1, "open_chest");
  const expectedKeys2 = resolveBodyLanguageOptionRegionKeys("open_chest");
  assert.equal(session2.openingRegions.length, expectedKeys2.length, "choosing a new body-language option must replace the prior one's opening regions, not accumulate");
});

test("resolveEncodingImageryMantra builds imagery from the first-action text, folding in desired success when set", () => {
  assert.equal(resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", null), "אתה מדמיין את עצמך קם ופותח את ספר הלימוד");
  assert.equal(
    resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", "לקרוא פרק שלם"),
    "אתה מדמיין את עצמך קם ופותח את ספר הלימוד, ומגשים את לקרוא פרק שלם"
  );
});

test("resolveEncodingImageryMantra returns an empty string, never invented text, when firstActionText is empty", () => {
  assert.equal(resolveEncodingImageryMantra("", "הצלחה"), "");
  assert.equal(resolveEncodingImageryMantra("   ", null), "");
});

test("completeActNowSession sets completedAt once and is idempotent", () => {
  const session = createActNowSession(null, NOW);
  const completed = completeActNowSession(session, "2026-11-10T08:30:00.000Z");
  assert.equal(completed.completedAt, "2026-11-10T08:30:00.000Z");
  const completedAgain = completeActNowSession(completed, "2026-11-10T09:00:00.000Z");
  assert.equal(completedAgain.completedAt, "2026-11-10T08:30:00.000Z", "already-completed completedAt must never be overwritten");
});
