import test from "node:test";
import assert from "node:assert/strict";
import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  ACT_NOW_STEP_ORDER,
  ARC_BEHAVIOUR_MANDATORY_STEPS,
  ARC_BEHAVIOUR_OPTIONAL_STEPS,
  advanceActNowSession,
  answerCompetingUrgeCheck,
  completeActNowSession,
  createActNowSession,
  resolveArcBehaviourFirstStep,
  resolveArcBehaviourIncludedSteps,
  resolveBodyLanguageArousalMode,
  resolveBodyLanguageOptionRegionKeys,
  resolveEligibleBodyLanguageOptions,
  resolveEncodingImageryMantra,
  resolveNextStep,
  toggleBodyLanguageOption,
  setDesiredSuccessText,
  setFeelingSelection,
  setFirstActionFromLinkedTask,
  setFirstActionText,
  setHeardSoundText,
  setOpeningRegion,
  toggleContractionRegion,
} from "./actNowFlow.ts";
import type { ActNowStepId } from "./actNowFlow.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("ACT_NOW_STEP_ORDER has exactly the 15 steps (the original 11 plus the 4 competing-urge-opening steps prepended), in order, with no duplicates", () => {
  assert.equal(ACT_NOW_STEP_ORDER.length, 15);
  assert.equal(new Set(ACT_NOW_STEP_ORDER).size, 15);
  assert.deepEqual(ACT_NOW_STEP_ORDER, [
    "competing_urge_check",
    "competing_urge_stop",
    "competing_urge_awareness",
    "competing_urge_outside_view",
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

test("createActNowSession starts at the first step (the competing-urge check), with every field at its empty default", () => {
  const session = createActNowSession("task-1", NOW);
  assert.equal(session.taskId, "task-1");
  assert.equal(session.currentStep, "competing_urge_check");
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

// --- Need ARC Competing-Urge Opening Sequence task ---

test("answerCompetingUrgeCheck(true) advances ordinarily, landing on the first of the 3 new steps", () => {
  const session = createActNowSession("task-1", NOW);
  assert.equal(session.currentStep, "competing_urge_check");
  const answered = answerCompetingUrgeCheck(session, true);
  assert.equal(answered.currentStep, "competing_urge_stop");
});

test("answerCompetingUrgeCheck(false) jumps straight to goal_feeling, skipping all 3 new steps", () => {
  const session = createActNowSession("task-1", NOW);
  const answered = answerCompetingUrgeCheck(session, false);
  assert.equal(answered.currentStep, "goal_feeling");
});

test("the 'yes' path walks all 3 new steps in order before reaching goal_feeling", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), true);
  assert.equal(session.currentStep, "competing_urge_stop");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "goal_feeling");
});

// --- ARC Behaviour / Need ARC Shared Exercise Templates integration: Need ARC auto-offering an arc_behaviour-sourced saved exercise ---

test("answerCompetingUrgeCheck(false, includedSteps) lands on that exercise's own first real step (resolveArcBehaviourFirstStep), not the hardcoded 'goal_feeling' -- for a session pre-filled from an arc_behaviour-sourced SavedArcExercise", () => {
  const includedSteps = resolveArcBehaviourIncludedSteps(["cut_thought"]);
  const session = createActNowSession("task-1", NOW);
  const answered = answerCompetingUrgeCheck(session, false, includedSteps);
  assert.equal(answered.currentStep, "cut_thought", "the earliest included optional step, per resolveArcBehaviourFirstStep's own convention");
});

test("answerCompetingUrgeCheck(false, includedSteps) with no optional steps included lands on the earliest mandatory step, 'choose_body_language'", () => {
  const includedSteps = resolveArcBehaviourIncludedSteps([]);
  const session = createActNowSession("task-1", NOW);
  const answered = answerCompetingUrgeCheck(session, false, includedSteps);
  assert.equal(answered.currentStep, "choose_body_language");
});

test("answerCompetingUrgeCheck(true, includedSteps) still lands on 'competing_urge_stop' -- includedSteps must NEVER affect this specific transition (none of the 3 new steps are ever members of an arc_behaviour exercise's own includedSteps set, so filtering here would wrongly skip past all 3 instead of walking through them)", () => {
  const includedSteps = resolveArcBehaviourIncludedSteps([]);
  const session = createActNowSession("task-1", NOW);
  const answered = answerCompetingUrgeCheck(session, true, includedSteps);
  assert.equal(answered.currentStep, "competing_urge_stop");
});

test("end-to-end: the 'yes' path for a session pre-filled from an arc_behaviour-sourced exercise walks all 3 new steps in order UNRESTRICTED, then lands on that exercise's own first real step (not goal_feeling) only on the FINAL transition out of 'competing_urge_outside_view' -- mirrors exactly how live/ActNowFlowScreen.tsx's own renderCompetingUrgeStep threads includedSteps through only that one transition", () => {
  const includedSteps = resolveArcBehaviourIncludedSteps(["sound_awareness"]);
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), true, includedSteps);
  assert.equal(session.currentStep, "competing_urge_stop");
  session = advanceActNowSession(session); // no includedSteps -- the 3-step walk is always unrestricted
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session, includedSteps); // only the transition OUT of the last new step respects includedSteps
  assert.equal(session.currentStep, "sound_awareness", "the exercise's own earliest included optional step, skipping goal_feeling/goal_first_action/goal_desired_success/cut_thought entirely");
});

test("resolveArcBehaviourIncludedSteps/resolveArcBehaviourFirstStep never produce any of the 4 new competing-urge step ids (ARC Behaviour's own builder/playback is structurally unaffected)", () => {
  const competingUrgeIds: readonly ActNowStepId[] = ["competing_urge_check", "competing_urge_stop", "competing_urge_awareness", "competing_urge_outside_view"];
  const included = resolveArcBehaviourIncludedSteps([...ARC_BEHAVIOUR_OPTIONAL_STEPS, ...competingUrgeIds]);
  for (const id of competingUrgeIds) assert.ok(!included.has(id), `resolveArcBehaviourIncludedSteps must never include ${id}`);
  for (const id of competingUrgeIds) assert.notEqual(resolveArcBehaviourFirstStep(included), id);
});

// --- ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 2: skip-aware advancing ---

test("resolveNextStep with an includedSteps set skips every excluded step, and still returns null past the last included step", () => {
  const included: ReadonlySet<ActNowStepId> = new Set(["goal_feeling", "choose_body_language", "encoding"]);
  assert.equal(resolveNextStep("goal_feeling", included), "choose_body_language");
  assert.equal(resolveNextStep("choose_body_language", included), "encoding");
  assert.equal(resolveNextStep("encoding", included), null);
});

test("resolveNextStep with no includedSteps argument reproduces the exact plain walk, unaffected by the new parameter's existence", () => {
  for (let i = 0; i < ACT_NOW_STEP_ORDER.length - 1; i++) {
    assert.equal(resolveNextStep(ACT_NOW_STEP_ORDER[i]), ACT_NOW_STEP_ORDER[i + 1]);
  }
  assert.equal(resolveNextStep("encoding"), null);
});

test("advanceActNowSession with an includedSteps set skips straight to the next included step, and leaves the session unchanged once no included step remains", () => {
  const included: ReadonlySet<ActNowStepId> = new Set(["dwell_in_sensation", "encoding"]);
  let session = { ...createActNowSession("task-1", NOW), currentStep: "dwell_in_sensation" as ActNowStepId };
  session = advanceActNowSession(session, included);
  assert.equal(session.currentStep, "encoding");
  const unchanged = advanceActNowSession(session, included);
  assert.equal(unchanged.currentStep, "encoding");
});

test("ARC_BEHAVIOUR_MANDATORY_STEPS/ARC_BEHAVIOUR_OPTIONAL_STEPS are disjoint and never include any of the 3 bypassed goal-setting steps", () => {
  assert.deepEqual(ARC_BEHAVIOUR_MANDATORY_STEPS, ["choose_body_language", "acceptance", "regulation", "encoding"]);
  assert.deepEqual(ARC_BEHAVIOUR_OPTIONAL_STEPS, ["cut_thought", "widen_field", "sound_awareness", "dwell_in_sensation"]);
  for (const step of ["goal_feeling", "goal_first_action", "goal_desired_success"] as const) {
    assert.ok(!ARC_BEHAVIOUR_MANDATORY_STEPS.includes(step));
    assert.ok(!ARC_BEHAVIOUR_OPTIONAL_STEPS.includes(step));
  }
  for (const step of ARC_BEHAVIOUR_MANDATORY_STEPS) assert.ok(!ARC_BEHAVIOUR_OPTIONAL_STEPS.includes(step));
});

test("resolveArcBehaviourIncludedSteps always includes all 4 mandatory steps regardless of input, and unions in only the valid optional ones", () => {
  const withNone = resolveArcBehaviourIncludedSteps([]);
  for (const step of ARC_BEHAVIOUR_MANDATORY_STEPS) assert.ok(withNone.has(step));
  assert.equal(withNone.size, ARC_BEHAVIOUR_MANDATORY_STEPS.length);

  const withSome = resolveArcBehaviourIncludedSteps(["cut_thought", "sound_awareness"]);
  assert.ok(withSome.has("cut_thought"));
  assert.ok(withSome.has("sound_awareness"));
  assert.ok(!withSome.has("widen_field"));
  assert.ok(!withSome.has("dwell_in_sensation"));
  for (const step of ARC_BEHAVIOUR_MANDATORY_STEPS) assert.ok(withSome.has(step));

  // Garbage/mandatory/bypassed step ids passed in componentStepIds are silently ignored, never double-counted or wrongly included.
  const withGarbage = resolveArcBehaviourIncludedSteps(["goal_feeling", "encoding", "cut_thought"]);
  assert.ok(withGarbage.has("cut_thought"));
  assert.equal(withGarbage.size, ARC_BEHAVIOUR_MANDATORY_STEPS.length + 1);
  assert.ok(!withGarbage.has("goal_feeling"));
});

test("resolveArcBehaviourFirstStep returns the earliest included optional step when at least one is included, else the earliest mandatory step", () => {
  assert.equal(resolveArcBehaviourFirstStep(resolveArcBehaviourIncludedSteps([])), "choose_body_language");
  assert.equal(resolveArcBehaviourFirstStep(resolveArcBehaviourIncludedSteps(["dwell_in_sensation"])), "dwell_in_sensation");
  assert.equal(resolveArcBehaviourFirstStep(resolveArcBehaviourIncludedSteps(["sound_awareness", "cut_thought"])), "cut_thought");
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

test("ACT_NOW_BODY_LANGUAGE_OPTIONS has exactly the 15 options the Need ARC / ARC Focus / ARC Behaviour Expansion task describes", () => {
  assert.equal(ACT_NOW_BODY_LANGUAGE_OPTIONS.length, 15);
  const ids = ACT_NOW_BODY_LANGUAGE_OPTIONS.map((option) => option.id).sort();
  assert.deepEqual(ids, [
    "leg_stability",
    "light_smile",
    "open_chest",
    "open_feet",
    "open_hands",
    "open_legs",
    "raise_head",
    "relax_abdomen",
    "relax_chest",
    "relax_face_muscles",
    "relax_jaw",
    "relax_shoulders",
    "release_hands",
    "straighten_back",
    "straighten_neck",
  ]);
});

test("every body-language option EXCEPT light_smile (which has no body-map region at all) maps to at least one real region/side key", () => {
  for (const option of ACT_NOW_BODY_LANGUAGE_OPTIONS) {
    const keys = resolveBodyLanguageOptionRegionKeys(option.id);
    if (option.id === "light_smile") {
      assert.equal(keys.length, 0, "light_smile must resolve to no regions at all");
      continue;
    }
    assert.ok(keys.length > 0, `option ${option.id} must resolve to at least one region key`);
  }
});

test("relax_jaw/relax_face_muscles resolve their directRegions verbatim, bypassing movement-set resolution entirely (scanJaw/forehead/cheeks have no movement-set membership)", () => {
  assert.deepEqual(resolveBodyLanguageOptionRegionKeys("relax_jaw"), [{ region: "scanJaw", side: null }]);
  assert.deepEqual(resolveBodyLanguageOptionRegionKeys("relax_face_muscles"), [
    { region: "forehead", side: null },
    { region: "cheeks", side: "left" },
    { region: "cheeks", side: "right" },
  ]);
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

test("toggleBodyLanguageOption sets every one of the option's own region keys as 'opening_and_supportive', and ACCUMULATES across multiple selections (multi-select, not a replacement)", () => {
  const session1 = toggleBodyLanguageOption(createActNowSession(null, NOW), "relax_shoulders");
  const expectedKeys1 = resolveBodyLanguageOptionRegionKeys("relax_shoulders");
  assert.equal(session1.openingRegions.length, expectedKeys1.length);
  assert.deepEqual(session1.selectedBodyLanguageOptionIds, ["relax_shoulders"]);
  assert.ok(session1.openingRegions.every((entry) => entry.role === "opening_and_supportive"));

  const session2 = toggleBodyLanguageOption(session1, "open_chest");
  const expectedKeys2 = resolveBodyLanguageOptionRegionKeys("open_chest");
  assert.deepEqual(session2.selectedBodyLanguageOptionIds, ["relax_shoulders", "open_chest"]);
  assert.equal(
    session2.openingRegions.length,
    expectedKeys1.length + expectedKeys2.length,
    "a second body-language option must ACCUMULATE onto openingRegions, never replace the first one's"
  );
});

test("toggleBodyLanguageOption toggling an already-selected option OFF removes it (and only it) from both selectedBodyLanguageOptionIds and openingRegions", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "relax_shoulders");
  session = toggleBodyLanguageOption(session, "open_chest");
  session = toggleBodyLanguageOption(session, "relax_shoulders");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_chest"]);
  assert.deepEqual(session.openingRegions, toggleBodyLanguageOption(createActNowSession(null, NOW), "open_chest").openingRegions);
});

test("toggleBodyLanguageOption deduplicates overlapping region/side keys between two selected options -- never writes the same (region, side) twice", () => {
  // raise_head and straighten_neck both map to the same movement set (headNeck/scanNeck) -- selecting both must still produce exactly one entry for scanNeck, not two.
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "raise_head");
  session = toggleBodyLanguageOption(session, "straighten_neck");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["raise_head", "straighten_neck"]);
  const scanNeckEntries = session.openingRegions.filter((entry) => entry.region === "scanNeck");
  assert.equal(scanNeckEntries.length, 1, "the same region/side must never be written twice even when two selected options both resolve to it");
});

test("toggleBodyLanguageOption refuses to mix the opening and calming arousal framings -- selecting a calming option clears every currently-selected opening option, and vice versa", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "open_chest"); // opening framing
  session = toggleBodyLanguageOption(session, "relax_chest"); // calming framing
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["relax_chest"], "selecting a calming option must drop the prior opening-framing selection");

  session = toggleBodyLanguageOption(session, "open_hands"); // opening framing again
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_hands"], "selecting an opening option must drop the prior calming-framing selection");
});

test("light_smile toggles into selectedBodyLanguageOptionIds but contributes nothing to openingRegions (it has no region mapping at all)", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "open_chest");
  session = toggleBodyLanguageOption(session, "light_smile");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_chest", "light_smile"]);
  assert.equal(session.openingRegions.length, resolveBodyLanguageOptionRegionKeys("open_chest").length, "light_smile must add zero opening-region entries");
});

test("resolveBodyLanguageArousalMode reports 'calming' only when a calming-variant option is selected, null otherwise", () => {
  assert.equal(resolveBodyLanguageArousalMode([]), null);
  assert.equal(resolveBodyLanguageArousalMode(["open_chest", "relax_shoulders"]), null);
  assert.equal(resolveBodyLanguageArousalMode(["relax_chest"]), "calming");
  assert.equal(resolveBodyLanguageArousalMode(["relax_abdomen"]), "calming");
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

// --- Need ARC / ARC Focus / ARC Behaviour Expansion task, section 2: short-action task-linking ---

test("a freshly-created session starts with no linked task", () => {
  const session = createActNowSession(null, NOW);
  assert.equal(session.linkedTaskId, null);
  assert.equal(session.linkedTaskTitle, null);
});

test("setFirstActionFromLinkedTask sets firstActionText to the task's own title, and records the link", () => {
  const session = setFirstActionFromLinkedTask(createActNowSession("task-1", NOW), "task-1", "לקרוא פרק בספר");
  assert.equal(session.firstActionText, "לקרוא פרק בספר");
  assert.equal(session.linkedTaskId, "task-1");
  assert.equal(session.linkedTaskTitle, "לקרוא פרק בספר");
});

test("setFirstActionText clears the link once the text diverges from the linked task's own title", () => {
  const linked = setFirstActionFromLinkedTask(createActNowSession("task-1", NOW), "task-1", "לקרוא פרק בספר");
  const edited = setFirstActionText(linked, "לקרוא פרק בספר ולסכם אותו");
  assert.equal(edited.firstActionText, "לקרוא פרק בספר ולסכם אותו");
  assert.equal(edited.linkedTaskId, null, "a real edit away from the linked title must drop the link");
  assert.equal(edited.linkedTaskTitle, null);
});

test("setFirstActionText preserves the link when re-set to the exact same linked title", () => {
  const linked = setFirstActionFromLinkedTask(createActNowSession("task-1", NOW), "task-1", "לקרוא פרק בספר");
  const reset = setFirstActionText(linked, "לקרוא פרק בספר");
  assert.equal(reset.linkedTaskId, "task-1", "re-setting to the identical linked title must never drop the link");
  assert.equal(reset.linkedTaskTitle, "לקרוא פרק בספר");
});

test("setFirstActionText on a session with no link never invents one", () => {
  const session = setFirstActionText(createActNowSession(null, NOW), "פעולה חופשית");
  assert.equal(session.linkedTaskId, null);
  assert.equal(session.linkedTaskTitle, null);
});
