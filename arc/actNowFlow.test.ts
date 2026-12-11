import test from "node:test";
import assert from "node:assert/strict";
import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  ACT_NOW_STEP_ORDER,
  advanceActNowSession,
  answerAcceptanceChoice,
  answerCompetingUrgeCheck,
  answerPresenceThoughtCheck,
  answerUnpleasantFeelingCheck,
  applyAbilityProfileToSession,
  completeActNowSession,
  createActNowSession,
  resolveBodyLanguageArousalMode,
  resolveBodyLanguageOptionRegionKeys,
  resolveEligibleBodyLanguageOptions,
  resolveEncodingCapabilityImageryMantra,
  resolveAbilityGap,
  resolveEncodingImageryMantra,
  resolveNextStepForSession,
  resolveOpeningRegionsForBodyLanguageOptions,
  skipNeedAnsweringActionChoice,
  setCurrentAbilityRating,
  setFinalAbilityRating,
  setDesiredSuccessText,
  setFeelingSelection,
  setFirstActionText,
  setHeardSoundText,
  setIdentifiedNeed,
  setNeedAnsweringActionChoice,
  resolveRegulationOrEncoding,
  shouldSkipFeelingEncoding,
  setOpeningRegion,
  setPersonalMantra,
  setPresenceRating,
  setPresenceThoughtText,
  setUnpleasantFeelingName,
  reuseRegulationBodyLanguageForPositive,
  toggleBodyLanguageOption,
  toggleContractionRegion,
  toggleUrgeBodyMark,
  toggleUrgeBodyMarkRegion,
} from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { createArcUrgeCapabilitySession } from "./arcUrgeCapability.ts";
import { resolveEncodingSpreadMantra, resolveFeelingLabel } from "./feelingCatalog.ts";
import { resolveBodyLanguageInstructionLines } from "./bodyLanguageSecondPersonCopy.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("ACT_NOW_STEP_ORDER has exactly 30 steps (the prior 27, plus the ARC Act Restructure task's own action_imagery/ability_rating_final/task_completion tail -- ability_rating moved off the very end, now followed by the gap-dependent ability_encoding-or-action_imagery branch and the two new closing steps), in the display/lookup order, with no duplicates", () => {
  assert.equal(ACT_NOW_STEP_ORDER.length, 30);
  assert.equal(new Set(ACT_NOW_STEP_ORDER).size, 30);
  assert.deepEqual(ACT_NOW_STEP_ORDER, [
    "competing_urge_check",
    "competing_urge_stop",
    "competing_urge_awareness",
    "competing_urge_outside_view",
    "presence_rating",
    "cut_thought",
    "presence_dual_attention",
    "presence_attention_transfer",
    "widen_field",
    "sound_awareness",
    "urge_body_mark",
    "need_selection",
    "need_answering_action_choice",
    "unpleasant_feeling_check",
    "unpleasant_feeling_name",
    "dwell_in_sensation",
    "choose_body_language",
    "acceptance",
    "dual_attention_sensations",
    "accepting_unpleasant_sensations",
    "acceptance_choice",
    "goal_feeling",
    "choose_positive_body_language",
    "regulation",
    "encoding",
    "ability_rating",
    "ability_encoding",
    "action_imagery",
    "ability_rating_final",
    "task_completion",
  ]);
  // ARC Act Restructure task: createActNowSession's own default `currentStep: ACT_NOW_STEP_ORDER[0]` must stay "competing_urge_check" for every mode -- applyAbilityProfileToSession no longer overrides currentStep at all (ability_rating is now reached naturally via encoding's own case, mid-graph, never seeded at session creation).
  assert.equal(ACT_NOW_STEP_ORDER[0], "competing_urge_check");
  assert.ok(!ACT_NOW_STEP_ORDER.includes("goal_first_action" as never));
  assert.ok(!ACT_NOW_STEP_ORDER.includes("goal_desired_success" as never));
});

test("createActNowSession starts at the first step (the competing-urge check), with every new adaptive field null and every other field at its empty default", () => {
  const session = createActNowSession("task-1", NOW);
  assert.equal(session.taskId, "task-1");
  assert.equal(session.currentStep, "competing_urge_check");
  assert.equal(session.presenceRating, null);
  assert.equal(session.presenceThoughtPresent, null);
  assert.equal(session.presenceThoughtText, null);
  assert.equal(session.personalMantraId, null);
  assert.equal(session.personalMantraText, null);
  assert.equal(session.unpleasantFeelingChoice, null);
  assert.equal(session.unpleasantFeelingName, null);
  assert.equal(session.acceptanceChoice, null);
  assert.equal(session.selectedFeeling, null);
  assert.equal(session.resolvedFeelingMantra, "");
  assert.equal(session.firstActionText, "");
  assert.equal(session.desiredSuccessText, null);
  assert.equal(session.contractionRegions.length, 0);
  assert.equal(session.openingRegions.length, 0);
  assert.equal(session.completedAt, null);
});

test("createActNowSession accepts a null taskId (the standalone Home-screen entry point)", () => {
  const session = createActNowSession(null, NOW);
  assert.equal(session.taskId, null);
});

test("ARC Feel task: createActNowSession defaults mode to \"task\" -- every existing call site (which never passes a 3rd argument) is completely unaffected by this field's addition", () => {
  const session = createActNowSession("task-1", NOW);
  assert.equal(session.mode, "task");
});

test("ARC Feel task: createActNowSession accepts an explicit mode argument", () => {
  const session = createActNowSession(null, NOW, "feel");
  assert.equal(session.mode, "feel");
});

test("EntryUpgrade task: createActNowSession's 4th argument (skipCompetingUrgeGate) defaults to false -- every pre-existing 3-arg call site is unaffected, still starting at competing_urge_check with hasCompetingUrge false", () => {
  const session = createActNowSession("task-1", NOW, "task");
  assert.equal(session.currentStep, "competing_urge_check");
  assert.equal(session.hasCompetingUrge, false);
});

test("EntryUpgrade task: createActNowSession(..., true) starts directly at presence_rating with hasCompetingUrge pre-answered true -- the reverse-direction skip (a fresh ARC Act session started right after a direct-entry ARC Urge episode closes, where the competing urge was already identified and need not be re-asked)", () => {
  const session = createActNowSession("task-1", NOW, "task", true);
  assert.equal(session.currentStep, "presence_rating");
  assert.equal(session.hasCompetingUrge, true);
  assert.equal(session.taskId, "task-1");
});

test("\"remove the urge-intensity question\" fix: answerCompetingUrgeCheck(true) sets hasCompetingUrge AND lands directly on competing_urge_stop -- no 0-10 rating step in between any more; answerCompetingUrgeCheck(false) jumps straight to presence_rating, unchanged, with hasCompetingUrge left false", () => {
  const session = createActNowSession("task-1", NOW);
  const yes = answerCompetingUrgeCheck(session, true);
  assert.equal(yes.currentStep, "competing_urge_stop");
  assert.equal(yes.hasCompetingUrge, true);
  assert.equal(yes.mode, "task", "mode must never mutate -- this is a flag, not a hand-off");
  assert.equal(yes.taskId, "task-1", "taskId/firstActionText/everything else already entered stays completely untouched");
  const no = answerCompetingUrgeCheck(session, false);
  assert.equal(no.currentStep, "presence_rating");
  assert.equal(no.hasCompetingUrge, false);
});

test("MethodUnify Stage 11: hasCompetingUrge re-gates sound_awareness into the inline urge-coping components (urge_body_mark/need_selection/acceptance_choice), exactly like mode \"arc_urge_capability\" already does, with mode staying \"task\" throughout -- this is the SAME walk the old mode-mutating hand-off used to produce, now reached without ever mutating mode", () => {
  const atSoundAwareness = atStep("sound_awareness", { mode: "task", hasCompetingUrge: true });
  assert.equal(resolveNextStepForSession(atSoundAwareness), "urge_body_mark");
  let session = atSoundAwareness;
  session = { ...session, currentStep: "urge_body_mark" };
  assert.equal(resolveNextStepForSession(session), "need_selection");
  session = { ...session, currentStep: "need_selection" };
  // ARC Urge replacement-action task: the action that answers the need
  // is defined together with the need in EVERY track, including an
  // embedded competing urge.
  assert.equal(resolveNextStepForSession(session), "need_answering_action_choice");
  session = { ...session, currentStep: "need_answering_action_choice" };
  assert.equal(resolveNextStepForSession(session), "unpleasant_feeling_check", "Unified feeling question task: the same yes/no unpleasant-feeling question as every other track");
  session = { ...session, currentStep: "unpleasant_feeling_check", unpleasantFeelingChoice: "ready_for_action" };
  assert.equal(resolveNextStepForSession(session), "encoding", "\"לא\": mandatory action imagery is still reached; no regulation body language was chosen, so the regulation screen is skipped");
});

test("MethodUnify Stage 11: sound_awareness WITHOUT hasCompetingUrge (the ordinary case) is completely unaffected -- still goes to unpleasant_feeling_check", () => {
  assert.equal(resolveNextStepForSession(atStep("sound_awareness", { mode: "task", hasCompetingUrge: false })), "unpleasant_feeling_check");
});

// --- MethodUnify Stage 13: embedded-urge end-to-end regression ---

test("MethodUnify Stage 13: a competing urge detected mid-task walks the full inline urge-coping sequence -- competing_urge_check (\"remove the urge-intensity question\" fix: straight to competing_urge_stop, no rating step) -> ...presence... -> sound_awareness -> urge_body_mark -> need_selection -> need_answering_action_choice -> unpleasant_feeling_check (no) -> encoding -- with mode staying \"task\" at every single step (never mutated), every step visited exactly once (no repeated presence/dwelling/acceptance/regulation), and encoding reached as a genuinely terminal step exactly like any other ARC Act completion (mode \"task\" would fall through finishFlow's own mode === \"arc_urge_capability\"-only branch straight to the normal feedback/ARC-Manifest-eligible tail)", () => {
  const visited: string[] = [];
  let session = createActNowSession("task-1", NOW);
  visited.push(session.currentStep);
  session = answerCompetingUrgeCheck(session, true);
  visited.push(session.currentStep);
  assert.equal(session.hasCompetingUrge, true);

  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "presence_rating");

  session = setPresenceRating(session, 2); // <=5 -- walks the full presence-expansion sequence, same as the capability track's own worked example
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "cut_thought");
  session = advanceActNowSession(session); // presenceThoughtPresent unanswered -- skips straight to widen_field
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "widen_field");
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "sound_awareness");

  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "urge_body_mark", "the whole point of this task -- reached via hasCompetingUrge, mode staying \"task\" throughout, never a mode mutation to \"arc_urge_capability\"");
  assert.equal(session.mode, "task");

  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "need_selection");
  session = setIdentifiedNeed(session, "rest", null);
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "need_answering_action_choice", "ARC Urge replacement-action task: the action that answers the need is defined right after the need, even for an embedded competing urge");
  assert.equal(session.identifiedNeedKey, "rest");
  session = setNeedAnsweringActionChoice(session, "need-answering-action-1", "לשתות כוס מים");
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "unpleasant_feeling_check");

  session = answerUnpleasantFeelingCheck(session, "ready_for_action"); // "לא" -- sets the field only; the screen itself calls advanceActNowSession for mode "task"
  assert.equal(session.currentStep, "unpleasant_feeling_check", "must not auto-advance -- the screen itself calls advanceActNowSession explicitly for mode \"task\"");
  session = advanceActNowSession(session);
  visited.push(session.currentStep);
  assert.equal(session.currentStep, "encoding", "mandatory action imagery's own path -- never null, never ending the flow outright; regulation is skipped (no regulation body language was chosen)");
  assert.equal(session.mode, "task", "mode never mutated across the ENTIRE walk, start to finish");
  assert.equal(
    resolveNextStepForSession(session),
    "ability_rating",
    "ARC Act Restructure task: encoding's own case is now unconditional for mode \"task\" -- every ARC Act session reaches the (now mandatory) ability-rating tail, never terminal at encoding any more"
  );

  assert.equal(new Set(visited).size, visited.length, "every step in this walk was visited exactly once -- no repeated presence/dwelling/acceptance/regulation");
});

test("MethodUnify Stage 13: the ARC Addiction standalone hand-off path (createArcUrgeCapabilitySession) is completely unaffected by hasCompetingUrge -- it still forces mode \"arc_urge_capability\" unconditionally and starts at competing_urge_stop directly; hasCompetingUrge is now also set true as a side effect of answerCompetingUrgeCheck(true) (irrelevant for this mode either way, since sound_awareness's own case already diverts on mode alone)", () => {
  const standalone = createArcUrgeCapabilitySession(NOW, "mid_task");
  assert.equal(standalone.mode, "arc_urge_capability");
  assert.equal(standalone.currentStep, "competing_urge_stop");
  assert.equal(standalone.hasCompetingUrge, true);
  const atSoundAwareness = { ...standalone, currentStep: "sound_awareness" as const };
  assert.equal(resolveNextStepForSession(atSoundAwareness), "urge_body_mark", "mode \"arc_urge_capability\" alone is still sufficient -- hasCompetingUrge being true here changes nothing");
});

test("\"remove the urge-intensity question\" fix: the 'yes' competing-urge path lands directly on competing_urge_stop (no rating step) then walks all 3 steps in order before reaching presence_rating", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), true);
  assert.equal(session.currentStep, "competing_urge_stop");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_rating");
});

// --- Need ARC Choice Algorithm/Presence task, Part C/E: all 3 presence paths, end to end ---

test("presence path 1 of 3 -- no thought present: presence_rating(<=5) -> cut_thought -> (answer no) -> widen_field DIRECTLY, never visiting presence_dual_attention/presence_attention_transfer", () => {
  let session = atStep("presence_rating", { presenceRating: 4 });
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "cut_thought");
  session = answerPresenceThoughtCheck(session, false);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "widen_field");
});

test("presence path 2 of 3 -- thought present AND written: cut_thought -> (yes, text written) -> presence_dual_attention -> presence_attention_transfer -> widen_field, with the written text preserved throughout", () => {
  let session = atStep("cut_thought");
  session = answerPresenceThoughtCheck(session, true);
  session = setPresenceThoughtText(session, "אני לא בטוח שאני מספיק טוב");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_dual_attention");
  assert.equal(session.presenceThoughtText, "אני לא בטוח שאני מספיק טוב", "writing a thought and then advancing must never clear it");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_attention_transfer");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "widen_field");
});

test("presence path 3 of 3 -- thought present but writing SKIPPED ('עבור'): cut_thought -> (yes, then skip) -> the SAME presence_dual_attention -> presence_attention_transfer -> widen_field path as path 2, just with presenceThoughtText left null", () => {
  let session = atStep("cut_thought");
  session = answerPresenceThoughtCheck(session, true);
  // Skipping never sets presenceThoughtText -- same effective state as
  // setPresenceThoughtText(session, null), which handleSkipThoughtWrite
  // calls in the real screen before advancing (live/ActNowFlowScreen.tsx's
  // own handleSkipThoughtWrite).
  session = setPresenceThoughtText(session, null);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_dual_attention", "skipping the write-up must still continue to the SAME 2 intermediate steps as actually writing one -- only the text itself differs");
  assert.equal(session.presenceThoughtText, null);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_attention_transfer");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "widen_field");
});

// --- Need ARC: Adaptive Habit Preparation & Task Support task: the branching step graph ---

function atStep(step: ActNowSessionState["currentStep"], overrides: Partial<ActNowSessionState> = {}): ActNowSessionState {
  return { ...createActNowSession("task-1", NOW), currentStep: step, ...overrides };
}

test("ARC Acceptance Redesign task: presence_rating/sound_awareness both divert mode arc_urge_acceptance straight to dwell_in_sensation, never unpleasant_feeling_check -- the one mode check urge_body_mark's own diversion already has, now joined by a second arc_urge_acceptance-only branch", () => {
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { mode: "arc_urge_acceptance", presenceRating: 8 })), "dwell_in_sensation");
  assert.equal(resolveNextStepForSession(atStep("sound_awareness", { mode: "arc_urge_acceptance" })), "dwell_in_sensation");
  // Every other mode is completely unaffected by this new branch.
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { mode: "feel", presenceRating: 8 })), "unpleasant_feeling_check");
  assert.equal(resolveNextStepForSession(atStep("sound_awareness", { mode: "task" })), "unpleasant_feeling_check");
});

test("ARC Acceptance Redesign task: dwell_in_sensation skips choose_body_language entirely for mode arc_urge_acceptance (straight to acceptance -- the body language there is FIXED, never chosen), but is completely unchanged for every other mode", () => {
  assert.equal(resolveNextStepForSession(atStep("dwell_in_sensation", { mode: "arc_urge_acceptance" })), "acceptance");
  assert.equal(resolveNextStepForSession(atStep("dwell_in_sensation", { mode: "task" })), "choose_body_language");
  assert.equal(resolveNextStepForSession(atStep("dwell_in_sensation", { mode: "feel" })), "choose_body_language");
});

test("ARC Acceptance Redesign task: acceptance -> dual_attention_sensations -> accepting_unpleasant_sensations -> regulation is this mode's own new sub-sequence, sitting between the existing acceptance and regulation steps; every other mode still goes straight from acceptance to regulation, unchanged", () => {
  assert.equal(resolveNextStepForSession(atStep("acceptance", { mode: "arc_urge_acceptance" })), "dual_attention_sensations");
  assert.equal(resolveNextStepForSession(atStep("dual_attention_sensations", { mode: "arc_urge_acceptance" })), "accepting_unpleasant_sensations");
  assert.equal(resolveNextStepForSession(atStep("accepting_unpleasant_sensations", { mode: "arc_urge_acceptance" })), "regulation");
  assert.equal(resolveNextStepForSession(atStep("acceptance", { mode: "task" })), "regulation");
  assert.equal(resolveNextStepForSession(atStep("acceptance", { mode: "feel" })), "regulation");
});

test("presence_rating branches on the rating: <=5 goes to cut_thought, 6-10 (or unanswered) goes to unpleasant_feeling_check", () => {
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { presenceRating: 0 })), "cut_thought");
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { presenceRating: 5 })), "cut_thought");
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { presenceRating: 6 })), "unpleasant_feeling_check");
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { presenceRating: 10 })), "unpleasant_feeling_check");
  assert.equal(resolveNextStepForSession(atStep("presence_rating", { presenceRating: null })), "unpleasant_feeling_check", "an unanswered rating must never be treated as low presence");
});

test("cut_thought branches on presenceThoughtPresent: true walks presence_dual_attention -> presence_attention_transfer -> widen_field; false (or unanswered) skips straight to widen_field", () => {
  assert.equal(resolveNextStepForSession(atStep("cut_thought", { presenceThoughtPresent: true })), "presence_dual_attention");
  assert.equal(resolveNextStepForSession(atStep("cut_thought", { presenceThoughtPresent: false })), "widen_field");
  assert.equal(resolveNextStepForSession(atStep("cut_thought", { presenceThoughtPresent: null })), "widen_field", "an unanswered thought-present question must never get stuck -- defaults to the 'no' path, same 'never get stuck' discipline as presence_rating's own unanswered case");
  assert.equal(resolveNextStepForSession(atStep("presence_dual_attention")), "presence_attention_transfer");
  assert.equal(resolveNextStepForSession(atStep("presence_attention_transfer")), "widen_field");
});

test("widen_field/sound_awareness still walk in order and land on unpleasant_feeling_check, completely unaffected by the new cut_thought branching above", () => {
  assert.equal(resolveNextStepForSession(atStep("widen_field")), "sound_awareness");
  assert.equal(resolveNextStepForSession(atStep("sound_awareness")), "unpleasant_feeling_check");
});

test("answerPresenceThoughtCheck only ever sets the field -- it never advances the session by itself (both 'no' and 'yes' still have their own sub-phase UI to show first)", () => {
  const session = atStep("cut_thought");
  const answeredYes = answerPresenceThoughtCheck(session, true);
  assert.equal(answeredYes.presenceThoughtPresent, true);
  assert.equal(answeredYes.currentStep, "cut_thought", "answering never advances currentStep by itself");
  const answeredNo = answerPresenceThoughtCheck(session, false);
  assert.equal(answeredNo.presenceThoughtPresent, false);
  assert.equal(answeredNo.currentStep, "cut_thought");
});

test("answerPresenceThoughtCheck(false) clears any previously-typed presenceThoughtText -- a trainee who changes their mind from 'yes' back to 'no' never carries a stale thought into the 'no' branch", () => {
  let session = atStep("cut_thought");
  session = answerPresenceThoughtCheck(session, true);
  session = setPresenceThoughtText(session, "אני לא מספיק טוב");
  assert.equal(session.presenceThoughtText, "אני לא מספיק טוב");
  session = answerPresenceThoughtCheck(session, false);
  assert.equal(session.presenceThoughtText, null, "reversing to 'no' must clear the stale typed thought");
});

test("setPresenceThoughtText trims and collapses blank/whitespace-only input to null, same convention as setUnpleasantFeelingName/setHeardSoundText", () => {
  const session = atStep("cut_thought", { presenceThoughtPresent: true });
  assert.equal(setPresenceThoughtText(session, "  המחשבה שלי  ").presenceThoughtText, "המחשבה שלי");
  assert.equal(setPresenceThoughtText(session, "   ").presenceThoughtText, null, "whitespace-only input is the same as skipping ('עבור')");
  assert.equal(setPresenceThoughtText(session, null).presenceThoughtText, null);
});

test("setPersonalMantra sets both personalMantraId/personalMantraText together, exactly once -- encoding's own mantra_selection confirm", () => {
  const session = atStep("encoding");
  const updated = setPersonalMantra(session, "arc-mantra-1", "אני שלם עם עצמי");
  assert.equal(updated.personalMantraId, "arc-mantra-1");
  assert.equal(updated.personalMantraText, "אני שלם עם עצמי");
});

test("unpleasant_feeling_check branches on the 3-way choice: has_feeling -> unpleasant_feeling_name, strengthen_positive -> goal_feeling, ready_for_action -> regulation for mode \"task\" (Contextual Learning + ARC Urge task, Part B: action imagery is now mandatory) but still null for mode \"feel\" (unchanged -- ARC Feel has no action to imagine)", () => {
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_check", { unpleasantFeelingChoice: "has_feeling" })), "unpleasant_feeling_name");
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_check", { unpleasantFeelingChoice: "strengthen_positive" })), "goal_feeling");
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_check", { unpleasantFeelingChoice: "ready_for_action" })), "encoding", "no regulation body language chosen -- regulation skipped");
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_check", { unpleasantFeelingChoice: "ready_for_action", mode: "feel" })), null);
});

test("answerUnpleasantFeelingCheck sets the choice and advances for the two continuing answers, but only sets the field (never advances) for 'ready_for_action'", () => {
  const session = atStep("unpleasant_feeling_check");
  const hasFeeling = answerUnpleasantFeelingCheck(session, "has_feeling");
  assert.equal(hasFeeling.unpleasantFeelingChoice, "has_feeling");
  assert.equal(hasFeeling.currentStep, "unpleasant_feeling_name");

  const strengthen = answerUnpleasantFeelingCheck(session, "strengthen_positive");
  assert.equal(strengthen.currentStep, "goal_feeling");

  const readyForAction = answerUnpleasantFeelingCheck(session, "ready_for_action");
  assert.equal(readyForAction.unpleasantFeelingChoice, "ready_for_action");
  assert.equal(readyForAction.currentStep, "unpleasant_feeling_check", "must not advance -- the screen calls finishFlow directly instead");
});

test("bug fix: answerUnpleasantFeelingCheck(..., 'ready_for_action') clears selectedBodyLanguageOptionIds/openingRegions -- this exact point in the graph can only ever hold a STALE value (choose_body_language is never visited on this path), e.g. pre-filled at session creation from a preferred saved exercise's own past regulation choice, never something the trainee actually confirmed this run. Left uncleared, resolveRegulationOrEncoding would wrongly route into a whole extra 'regulation' screen reinforcing a body language the trainee never picked this run, right after they said they have no negative feeling at all", () => {
  const session = atStep("unpleasant_feeling_check", {
    selectedBodyLanguageOptionIds: ["straighten_neck"],
    openingRegions: [{ region: "scanNeck", side: null, role: "opening" }],
  });
  const readyForAction = answerUnpleasantFeelingCheck(session, "ready_for_action");
  assert.deepEqual(readyForAction.selectedBodyLanguageOptionIds, []);
  assert.deepEqual(readyForAction.openingRegions, []);
  // resolveRegulationOrEncoding now correctly routes straight to encoding instead of a stale regulation screen.
  assert.equal(resolveRegulationOrEncoding(readyForAction), "encoding");

  // the two continuing answers are completely unaffected -- choose_body_language IS still ahead of them in the graph, so their own prefilled fields must survive untouched for that step's own confirmation UI to show.
  const hasFeeling = answerUnpleasantFeelingCheck(session, "has_feeling");
  assert.deepEqual(hasFeeling.selectedBodyLanguageOptionIds, ["straighten_neck"]);
  const strengthen = answerUnpleasantFeelingCheck(session, "strengthen_positive");
  assert.deepEqual(strengthen.selectedBodyLanguageOptionIds, ["straighten_neck"]);
});

test("unpleasant_feeling_name is always optional and always proceeds to dwell_in_sensation", () => {
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_name")), "dwell_in_sensation");
  assert.equal(resolveNextStepForSession(atStep("unpleasant_feeling_name", { unpleasantFeelingName: "תסכול" })), "dwell_in_sensation");
});

test("setUnpleasantFeelingName trims, blank normalizes to null, and never advances by itself", () => {
  let session = atStep("unpleasant_feeling_name");
  session = setUnpleasantFeelingName(session, "  תסכול  ");
  assert.equal(session.unpleasantFeelingName, "תסכול");
  assert.equal(session.currentStep, "unpleasant_feeling_name");
  session = setUnpleasantFeelingName(session, "   ");
  assert.equal(session.unpleasantFeelingName, null);
});

test("dwell_in_sensation always proceeds to choose_body_language", () => {
  assert.equal(resolveNextStepForSession(atStep("dwell_in_sensation")), "choose_body_language");
});

test("choose_body_language's next step depends on WHICH branch reached it: the has_feeling path continues to acceptance; the strengthen-positive path (reached from goal_feeling's own guard) continues straight to regulation", () => {
  assert.equal(resolveNextStepForSession(atStep("choose_body_language", { unpleasantFeelingChoice: "has_feeling" })), "acceptance");
  assert.equal(resolveNextStepForSession(atStep("choose_body_language", { unpleasantFeelingChoice: "strengthen_positive" })), "regulation");
  assert.equal(resolveNextStepForSession(atStep("choose_body_language", { unpleasantFeelingChoice: null })), "regulation", "reached directly (e.g. from goal_feeling with no prior unpleasant-feeling branch) must also continue to regulation");
});

test("acceptance always proceeds to regulation (ARC Method Upgrade task, Part A: acceptance_choice moved to after regulation)", () => {
  assert.equal(resolveNextStepForSession(atStep("acceptance")), "regulation");
});

test("acceptance_choice branches: strengthen_positive -> goal_feeling, ready_for_action (or unanswered) -> regulation for mode \"task\" (Contextual Learning + ARC Urge task, Part B), but still null for mode \"feel\" (unchanged)", () => {
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: "strengthen_positive" })), "goal_feeling");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: "ready_for_action" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: null })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: "ready_for_action", selectedBodyLanguageOptionIds: ["straighten_back"] })), "regulation", "regulation is still shown when a regulation body language WAS chosen");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: "ready_for_action", mode: "feel" })), null);
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { acceptanceChoice: null, mode: "feel" })), null);
});

test("answerAcceptanceChoice sets the choice and advances for 'strengthen_positive', but only sets the field (never advances) for 'ready_for_action'", () => {
  const session = atStep("acceptance_choice");
  const strengthen = answerAcceptanceChoice(session, "strengthen_positive");
  assert.equal(strengthen.acceptanceChoice, "strengthen_positive");
  assert.equal(strengthen.currentStep, "goal_feeling");

  const readyForAction = answerAcceptanceChoice(session, "ready_for_action");
  assert.equal(readyForAction.acceptanceChoice, "ready_for_action");
  assert.equal(readyForAction.currentStep, "acceptance_choice", "must not advance -- the screen calls finishFlow directly instead");
});

test("goal_feeling always proceeds to choose_positive_body_language (ARC Method Upgrade task, Part A: no more 'already chosen' redirect back to the regulation-only choose_body_language)", () => {
  assert.equal(resolveNextStepForSession(atStep("goal_feeling", { selectedBodyLanguageOptionIds: ["open_chest"] })), "choose_positive_body_language");
  assert.equal(resolveNextStepForSession(atStep("goal_feeling", { selectedBodyLanguageOptionIds: [] })), "choose_positive_body_language");
});

test("choose_positive_body_language's next step depends on unpleasantFeelingChoice: has_feeling (dwelling path, acceptance_choice already resolved to strengthen_positive) -> encoding; anything else (direct strengthen_positive/ready_for_action entry, or capability's own route, where regulation was never visited yet) -> regulation", () => {
  assert.equal(resolveNextStepForSession(atStep("choose_positive_body_language", { unpleasantFeelingChoice: "has_feeling" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("choose_positive_body_language", { unpleasantFeelingChoice: "strengthen_positive" })), "regulation");
  assert.equal(resolveNextStepForSession(atStep("choose_positive_body_language", { unpleasantFeelingChoice: null })), "regulation");
});

test("regulation's next step for the has_feeling path (dwelling) now reuses whatever positive feeling was already chosen -- or deliberately left unchosen -- back on unpleasant_feeling_name's own combined screen, never asking acceptance_choice again: Unified feeling question task: a chosen feeling (catalog or custom) -> encoding directly (the body language chosen after dwelling already strengthens it -- never a second body-language question); none chosen -> encoding; anything else -> encoding", () => {
  assert.equal(resolveNextStepForSession(atStep("regulation", { unpleasantFeelingChoice: "has_feeling", selectedFeeling: "motivation" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("regulation", { unpleasantFeelingChoice: "has_feeling", customFeelingText: "רוגע" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("regulation", { unpleasantFeelingChoice: "has_feeling" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("regulation", { unpleasantFeelingChoice: "strengthen_positive" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("regulation", { unpleasantFeelingChoice: null })), "encoding");
});

test("encoding is the end of the adaptive graph for every mode except \"task\" (null -- the existing ARC-Manifest-eligibility tail takes over); ARC Act Restructure task: mode \"task\" now continues unconditionally into the new (now mandatory) ability-rating tail instead of ever being terminal here", () => {
  assert.equal(resolveNextStepForSession(atStep("encoding", { mode: "feel" })), null);
  assert.equal(resolveNextStepForSession(atStep("encoding")), "ability_rating");
});

test("advanceActNowSession leaves the session unchanged once resolveNextStepForSession returns null -- a genuine end (encoding, mode \"feel\") or, for mode \"feel\" only, the 'ready for action' early exit the screen is expected to handle itself; mode \"task\" now actually advances through both that same choice AND (ARC Act Restructure task) through encoding itself, straight into the ability-rating tail", () => {
  const atEncodingFeel = atStep("encoding", { mode: "feel" });
  assert.equal(advanceActNowSession(atEncodingFeel).currentStep, "encoding", "mode \"feel\" has nothing after encoding -- still a genuine terminal step for it");
  const atEncodingTask = atStep("encoding");
  assert.equal(advanceActNowSession(atEncodingTask).currentStep, "ability_rating", "ARC Act Restructure task: mode \"task\" now continues unconditionally from encoding into the ability-rating tail");
  const readyForActionFeel = atStep("acceptance_choice", { acceptanceChoice: "ready_for_action", mode: "feel" });
  assert.equal(advanceActNowSession(readyForActionFeel).currentStep, "acceptance_choice");
  const readyForActionTask = atStep("acceptance_choice", { acceptanceChoice: "ready_for_action" });
  assert.equal(advanceActNowSession(readyForActionTask).currentStep, "encoding");
});

test("setPresenceRating sets the field (nullable, re-clearing included) and never advances by itself", () => {
  let session = atStep("presence_rating");
  session = setPresenceRating(session, 3);
  assert.equal(session.presenceRating, 3);
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, null);
  assert.equal(session.presenceRating, null);
});

// --- The 5 worked examples from the project's own spec, traced end to end ---

test("worked example א: low presence + unpleasant feeling -> competing urge -> presence rating -> presence steps -> unpleasant-feeling check -> name -> dwell -> body language -> acceptance -> regulation -> straight to encoding (positive-feeling-right-after-regulation fix: no positive feeling was chosen on unpleasant_feeling_name's own combined screen in this walk, so acceptance_choice is never asked)", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 2);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "cut_thought");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "widen_field");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "sound_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check");
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  assert.equal(session.currentStep, "unpleasant_feeling_name");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "dwell_in_sensation");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "choose_body_language");
  session = toggleBodyLanguageOption(session, "regulation", "open_chest");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "acceptance");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "encoding");
});

test("positive-feeling-right-after-regulation fix: the SAME walk as worked example א, but a positive feeling IS chosen on unpleasant_feeling_name's own combined screen -- Unified feeling question task: the body language chosen after dwelling strengthens that positive feeling, so regulation goes straight to encoding (no second body-language question, never acceptance_choice)", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setPresenceRating(session, 2);
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // -> widen_field
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> unpleasant_feeling_check
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  assert.equal(session.currentStep, "unpleasant_feeling_name");
  session = setFeelingSelection(session, "motivation", null); // chosen right here, same screen
  session = advanceActNowSession(session); // -> dwell_in_sensation
  session = advanceActNowSession(session); // -> choose_body_language
  session = toggleBodyLanguageOption(session, "regulation", "open_chest");
  session = advanceActNowSession(session); // -> acceptance
  session = advanceActNowSession(session); // -> regulation
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, ["open_chest"], "mirrored into the positive slot -- encoding follows the same body language");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "encoding", "never acceptance_choice, never a second body-language question");
  assert.equal(session.selectedFeeling, "motivation", "the earlier choice survives untouched all the way through dwell/body-language/acceptance/regulation");
});

test("worked example ב: high presence + unpleasant feeling -> presence steps skipped entirely", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setPresenceRating(session, 9);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check", "presence steps must be skipped when presence is high");
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "dwell_in_sensation");
});

test("worked example ג: low presence + no unpleasant feeling -> presence steps walked, then straight to action/strengthen choice", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setPresenceRating(session, 4);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "cut_thought");
  session = advanceActNowSession(advanceActNowSession(advanceActNowSession(session)));
  assert.equal(session.currentStep, "unpleasant_feeling_check");
  const readyForAction = answerUnpleasantFeelingCheck(session, "ready_for_action");
  assert.equal(readyForAction.currentStep, "unpleasant_feeling_check", "ready_for_action never advances via this function -- the screen finishes the flow directly");
  const strengthen = answerUnpleasantFeelingCheck(session, "strengthen_positive");
  assert.equal(strengthen.currentStep, "goal_feeling", "dwelling/body-language/acceptance must all be skipped on this branch");
});

test("worked example ד: high presence + no unpleasant feeling -> straight from the competing-urge gate to the action/strengthen choice", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setPresenceRating(session, 10);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check", "every presence/dwelling/body-language/acceptance step is skipped");
});

test("worked example ה: strengthening a positive feeling without ever reaching acceptance -- the POSITIVE body language is asked fresh via its own independent step, never conflated with the regulation-only choose_body_language (ARC Method Upgrade task, Part A)", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setPresenceRating(session, 10);
  session = advanceActNowSession(session);
  session = answerUnpleasantFeelingCheck(session, "strengthen_positive");
  assert.equal(session.currentStep, "goal_feeling");
  assert.equal(session.selectedBodyLanguageOptionIds.length, 0);
  assert.equal(session.selectedPositiveBodyLanguageOptionIds.length, 0);
  session = setFeelingSelection(session, "motivation", null);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "choose_positive_body_language", "goal_feeling always leads to the independent positive body-language step now, never back to choose_body_language");
  session = toggleBodyLanguageOption(session, "positive", "open_hands");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "encoding");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, [], "the regulation-only field must stay untouched -- this branch never visits choose_body_language at all");
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, ["open_hands"]);
});

// --- ARC Method Upgrade task, Stage 10: full end-to-end walks, both with and without reinforcing a positive feeling ---

test("Unified feeling question task full walk: ARC Act WITH reinforcement -- ONE body language, chosen after dwelling for the positive feeling, drives acceptance/regulation AND encoding, and the resolved encoding texts for both the 'spreading' and 'imagery' sub-phases reflect the POSITIVE one only, with hasReinforcedFeeling folding ' מתוך התחושה הזאת' into the imagery sentence", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setFirstActionText(session, "קם ופותח את ספר הלימוד");
  session = setPresenceRating(session, 2);
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // -> widen_field
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> unpleasant_feeling_check
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  // Positive-feeling-right-after-regulation fix: chosen right here, on
  // unpleasant_feeling_name's own combined screen -- never a separate
  // acceptance_choice/goal_feeling detour later.
  assert.equal(session.currentStep, "unpleasant_feeling_name");
  session = setFeelingSelection(session, "capability", null);
  session = advanceActNowSession(session); // -> dwell_in_sensation
  session = advanceActNowSession(session); // -> choose_body_language
  session = toggleBodyLanguageOption(session, "regulation", "straighten_back"); // "איזו שפת גוף מחזקת את הרגש החיובי?"
  session = advanceActNowSession(session); // -> acceptance
  session = advanceActNowSession(session); // -> regulation
  session = advanceActNowSession(session); // -> encoding (no second body-language question)
  assert.equal(session.currentStep, "encoding");

  // One choice, both slots: acceptance/regulation and encoding follow the same body language.
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["straighten_back"]);
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, ["straighten_back"]);
  assert.deepEqual(session.openingRegions, session.positiveOpeningRegions);

  const hasReinforcedFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());
  assert.equal(hasReinforcedFeeling, true);
  const feelingLabel = resolveFeelingLabel("supportive", session.selectedFeeling, session.customFeelingText);

  // "spreading": the POSITIVE body language's own second-person lines + the spread sentence.
  const spreadingLines = [...resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds), resolveEncodingSpreadMantra(feelingLabel)];
  assert.deepEqual(spreadingLines, ["הגב שלך ישר.", "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו."]);

  // "imagery": the reinforced-feeling variant, folding in " מתוך התחושה הזאת".
  const imageryText = resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText, hasReinforcedFeeling);
  assert.equal(imageryText, "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד מתוך התחושה הזאת.");
});

test("ARC Method Upgrade task full walk: ARC Act WITHOUT reinforcement (no positive feeling chosen on unpleasant_feeling_name's own combined screen -- the positive-feeling-right-after-regulation fix's own skip-the-question branch) -- the 'spreading' phase has nothing to show, and the imagery sentence omits ' מתוך התחושה הזאת' entirely, while the regulation field/like-worthy selection from dwelling is preserved untouched", () => {
  let session = answerCompetingUrgeCheck(createActNowSession("task-1", NOW), false);
  session = setFirstActionText(session, "קם ופותח את ספר הלימוד");
  session = setPresenceRating(session, 2);
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // -> widen_field
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> unpleasant_feeling_check
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  // No setFeelingSelection call here -- the trainee left the optional
  // positive-feeling picker on unpleasant_feeling_name's own screen untouched.
  session = advanceActNowSession(session); // -> dwell_in_sensation
  session = advanceActNowSession(session); // -> choose_body_language
  session = toggleBodyLanguageOption(session, "regulation", "relax_shoulders");
  session = advanceActNowSession(session); // -> acceptance
  session = advanceActNowSession(session); // -> regulation
  session = advanceActNowSession(session); // -> encoding directly -- acceptance_choice is never asked
  assert.equal(session.currentStep, "encoding");

  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["relax_shoulders"], "the regulation field from dwelling must survive untouched, even though goal_feeling/choose_positive_body_language were never visited");
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders"], "Unified feeling question task: the one body language after dwelling is mirrored into the positive slot on this path");
  assert.ok(!session.selectedFeeling && !session.customFeelingText, "no positive feeling was ever chosen on this path");

  const hasReinforcedFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());
  assert.equal(hasReinforcedFeeling, false);
  const spreadingLines = hasReinforcedFeeling
    ? [...resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds), resolveEncodingSpreadMantra(resolveFeelingLabel("supportive", session.selectedFeeling, session.customFeelingText))]
    : [];
  assert.deepEqual(spreadingLines, [], "nothing to describe -- no positive feeling/body language was ever chosen on this path");

  const imageryText = resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText, hasReinforcedFeeling);
  assert.equal(imageryText, "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד.", "action imagery stays mandatory even without reinforcement, just without the reinforced-feeling clause");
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

test("setFeelingSelection is mode-aware: mode \"arc_urge_capability\" resolves against arc/capabilityFeelingCatalog.ts's own catalog instead of the plain SUPPORTIVE_FEELINGS one -- every other mode keeps the original resolver unchanged", () => {
  const capabilitySession = setFeelingSelection(createActNowSession(null, NOW, "arc_urge_capability"), "self_efficacy", null);
  assert.equal(capabilitySession.resolvedFeelingMantra, "אתה מאפשר לעצמך להרגיש מסוגל");

  // "calm" is a real SUPPORTIVE_FEELINGS key but NOT a capabilityFeelingCatalog.ts key -- must resolve as unknown (custom-text fallback), never silently fall through to the wrong catalog.
  const unknownInCapability = setFeelingSelection(createActNowSession(null, NOW, "arc_urge_capability"), "calm", null);
  assert.equal(unknownInCapability.resolvedFeelingMantra, "", "a key unknown in this track's own catalog, with no custom text either, must resolve to empty -- never cross-resolve against a different catalog");

  const taskSession = setFeelingSelection(createActNowSession(null, NOW, "task"), "calm", null);
  assert.equal(taskSession.resolvedFeelingMantra, "אתה מאפשר לעצמך להירגע", "mode \"task\" must still resolve against the original SUPPORTIVE_FEELINGS catalog, unchanged");
});

test("setFeelingSelection is mode-aware for mode \"arc_urge_acceptance\" too: resolves against arc/selfAcceptanceFeelingCatalog.ts's own catalog, independent of both the plain SUPPORTIVE_FEELINGS one and the capability track's own catalog", () => {
  const acceptanceSession = setFeelingSelection(createActNowSession(null, NOW, "arc_urge_acceptance"), "self_acceptance", null);
  assert.equal(acceptanceSession.resolvedFeelingMantra, "אתה מאפשר לעצמך לקבל את עצמך");

  // "self_efficacy" is a real capabilityFeelingCatalog.ts key but NOT a SELF_ACCEPTANCE_FEELINGS key -- must resolve as unknown, never cross-resolve against the capability track's own catalog.
  const unknownInAcceptance = setFeelingSelection(createActNowSession(null, NOW, "arc_urge_acceptance"), "self_efficacy", null);
  assert.equal(unknownInAcceptance.resolvedFeelingMantra, "", "a key unknown in this track's own catalog, with no custom text either, must resolve to empty -- never cross-resolve against a different catalog");

  // "self_compassion" is deliberately shared between SUPPORTIVE_FEELINGS and SELF_ACCEPTANCE_FEELINGS (the identical concept) -- both must resolve it to the same mantra.
  const sharedKeySession = setFeelingSelection(createActNowSession(null, NOW, "arc_urge_acceptance"), "self_compassion", null);
  assert.equal(sharedKeySession.resolvedFeelingMantra, "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך");
});

test("setIdentifiedNeed sets both fields, trims custom text to null when blank, and each call is independent of the field it doesn't touch -- same mutual-exclusivity convention as setFeelingSelection", () => {
  const catalogChosen = setIdentifiedNeed(createActNowSession(null, NOW, "arc_urge_capability"), "calm", null);
  assert.equal(catalogChosen.identifiedNeedKey, "calm");
  assert.equal(catalogChosen.customNeedText, null);

  const customChosen = setIdentifiedNeed(catalogChosen, null, "  לברוח מהמחשבות  ");
  assert.equal(customChosen.identifiedNeedKey, null, "picking custom text must clear any previously-chosen catalog key");
  assert.equal(customChosen.customNeedText, "לברוח מהמחשבות", "custom text is trimmed");

  const blanked = setIdentifiedNeed(customChosen, null, "   ");
  assert.equal(blanked.customNeedText, null, "blank custom text trims to null, same as every other free-text setter in this module");
});

test("setNeedAnsweringActionChoice sets the action id/text together and clears any prior skip -- selection only, no duration (set at the end of the ARC Urge), never bumps usage/starts anything", () => {
  const skippedFirst = skipNeedAnsweringActionChoice(createActNowSession(null, NOW, "arc_urge_capability"));
  assert.equal(skippedFirst.needAnsweringActionSkipped, true);

  const chosen = setNeedAnsweringActionChoice(skippedFirst, "need-answering-action-1", "ללכת להליכה קצרה");
  assert.equal(chosen.needAnsweringActionId, "need-answering-action-1");
  assert.equal(chosen.needAnsweringActionText, "ללכת להליכה קצרה");
  assert.equal(chosen.needAnsweringActionSkipped, false, "confirming a real choice must clear any prior skip");
});

test("skipNeedAnsweringActionChoice clears the selection fields and sets the skip flag -- the trainee is never forced to pick an action", () => {
  const chosen = setNeedAnsweringActionChoice(createActNowSession(null, NOW, "arc_urge_capability"), "need-answering-action-1", "ללכת להליכה קצרה");
  const skipped = skipNeedAnsweringActionChoice(chosen);
  assert.equal(skipped.needAnsweringActionId, null);
  assert.equal(skipped.needAnsweringActionText, null);
  assert.equal(skipped.needAnsweringActionSkipped, true);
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

test("setDesiredSuccessText(null) clears the field back to null -- kept only for arc/actNowSaving.ts's legacy snapshot path and arc/savedArcExercise.ts's backward-compat reads; no step in this flow sets it any more", () => {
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

// --- Contextual Learning + ARC Urge task, Part C step 3: urge body marking + the new session fields ---

test("createActNowSession defaults every new ARC Urge field to its documented empty/null state, for every mode", () => {
  const session = createActNowSession(null, NOW);
  assert.equal(session.taskPhase, null);
  assert.deepEqual(session.urgeBodyMarks, []);
  assert.equal(session.identifiedNeedKey, null);
  assert.equal(session.customNeedText, null);
  assert.equal(session.needAnsweringActionId, null);
  assert.equal(session.needAnsweringActionText, null);
  assert.equal(session.needAnsweringActionSkipped, false);
});

test("createActNowSession accepts the 2 new mode values, keeping every other field's default behavior unchanged", () => {
  assert.equal(createActNowSession(null, NOW, "arc_urge_capability").mode, "arc_urge_capability");
  assert.equal(createActNowSession(null, NOW, "arc_urge_acceptance").mode, "arc_urge_acceptance");
});

test("toggleUrgeBodyMark toggles one (region, side) slot on then off, a plain, independent array from contractionRegions/openingRegions", () => {
  let marks = toggleUrgeBodyMark([], "scanShoulders", "left");
  assert.deepEqual(marks, [{ region: "scanShoulders", side: "left" }]);
  marks = toggleUrgeBodyMark(marks, "scanShoulders", "left");
  assert.deepEqual(marks, []);
});

test("toggleUrgeBodyMarkRegion is a thin session-level wrapper over toggleUrgeBodyMark, never touching contractionRegions/openingRegions", () => {
  let session = createActNowSession(null, NOW);
  session = toggleUrgeBodyMarkRegion(session, "scanJaw", null);
  assert.equal(session.urgeBodyMarks.length, 1);
  assert.equal(session.contractionRegions.length, 0);
  assert.equal(session.openingRegions.length, 0);
  session = toggleUrgeBodyMarkRegion(session, "scanJaw", null);
  assert.equal(session.urgeBodyMarks.length, 0);
});

test("setOpeningRegion sets then clears one (region, side) slot's role", () => {
  let session = createActNowSession(null, NOW);
  session = setOpeningRegion(session, "wrists", "right", "opening_and_supportive");
  assert.equal(session.openingRegions.length, 1);
  assert.equal(session.openingRegions[0].role, "opening_and_supportive");
  session = setOpeningRegion(session, "wrists", "right", "none");
  assert.equal(session.openingRegions.length, 0);
});

test("ACT_NOW_BODY_LANGUAGE_OPTIONS has exactly the 15 options this expansion describes", () => {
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
  const session1 = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "relax_shoulders");
  const expectedKeys1 = resolveBodyLanguageOptionRegionKeys("relax_shoulders");
  assert.equal(session1.openingRegions.length, expectedKeys1.length);
  assert.deepEqual(session1.selectedBodyLanguageOptionIds, ["relax_shoulders"]);
  assert.ok(session1.openingRegions.every((entry) => entry.role === "opening_and_supportive"));

  const session2 = toggleBodyLanguageOption(session1, "regulation", "open_chest");
  const expectedKeys2 = resolveBodyLanguageOptionRegionKeys("open_chest");
  assert.deepEqual(session2.selectedBodyLanguageOptionIds, ["relax_shoulders", "open_chest"]);
  assert.equal(
    session2.openingRegions.length,
    expectedKeys1.length + expectedKeys2.length,
    "a second body-language option must ACCUMULATE onto openingRegions, never replace the first one's"
  );
});

test("toggleBodyLanguageOption toggling an already-selected option OFF removes it (and only it) from both selectedBodyLanguageOptionIds and openingRegions", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "relax_shoulders");
  session = toggleBodyLanguageOption(session, "regulation", "open_chest");
  session = toggleBodyLanguageOption(session, "regulation", "relax_shoulders");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_chest"]);
  assert.deepEqual(session.openingRegions, toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "open_chest").openingRegions);
});

test("toggleBodyLanguageOption deduplicates overlapping region/side keys between two selected options -- never writes the same (region, side) twice", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "raise_head");
  session = toggleBodyLanguageOption(session, "regulation", "straighten_neck");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["raise_head", "straighten_neck"]);
  const scanNeckEntries = session.openingRegions.filter((entry) => entry.region === "scanNeck");
  assert.equal(scanNeckEntries.length, 1, "the same region/side must never be written twice even when two selected options both resolve to it");
});

test("toggleBodyLanguageOption refuses to mix the opening and calming arousal framings -- selecting a calming option clears every currently-selected opening option, and vice versa", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "open_chest");
  session = toggleBodyLanguageOption(session, "regulation", "relax_chest");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["relax_chest"], "selecting a calming option must drop the prior opening-framing selection");

  session = toggleBodyLanguageOption(session, "regulation", "open_hands");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_hands"], "selecting an opening option must drop the prior calming-framing selection");
});

test("light_smile toggles into selectedBodyLanguageOptionIds but contributes nothing to openingRegions (it has no region mapping at all)", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "open_chest");
  session = toggleBodyLanguageOption(session, "regulation", "light_smile");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_chest", "light_smile"]);
  assert.equal(session.openingRegions.length, resolveBodyLanguageOptionRegionKeys("open_chest").length, "light_smile must add zero opening-region entries");
});

test("togglePositiveBodyLanguageOption is the independent positive sibling of toggleBodyLanguageOption: same accumulate/dedupe/arousal-exclusivity behavior, but writes selectedPositiveBodyLanguageOptionIds/positiveOpeningRegions and never touches the regulation fields", () => {
  const session1 = toggleBodyLanguageOption(createActNowSession(null, NOW), "positive", "relax_shoulders");
  const expectedKeys1 = resolveBodyLanguageOptionRegionKeys("relax_shoulders");
  assert.deepEqual(session1.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders"]);
  assert.equal(session1.positiveOpeningRegions.length, expectedKeys1.length);
  assert.deepEqual(session1.selectedBodyLanguageOptionIds, [], "must never write the regulation-only field");
  assert.deepEqual(session1.openingRegions, [], "must never write the regulation-only field");

  const session2 = toggleBodyLanguageOption(session1, "positive", "open_chest");
  assert.deepEqual(session2.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders", "open_chest"], "accumulates, same as toggleBodyLanguageOption");

  const session3 = toggleBodyLanguageOption(session2, "positive", "relax_shoulders");
  assert.deepEqual(session3.selectedPositiveBodyLanguageOptionIds, ["open_chest"], "toggling an already-selected option off removes only it");

  const session4 = toggleBodyLanguageOption(session3, "positive", "relax_chest");
  assert.deepEqual(session4.selectedPositiveBodyLanguageOptionIds, ["relax_chest"], "selecting a calming option must drop the prior opening-framing selection, same exclusivity rule as toggleBodyLanguageOption");
});

test("reuseRegulationBodyLanguageForPositive copies selectedBodyLanguageOptionIds/openingRegions onto the positive fields, REPLACING (not merging with) whatever positive selection already existed, and is a safe no-op when regulation chose nothing", () => {
  let session = toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "open_chest");
  session = toggleBodyLanguageOption(session, "positive", "relax_shoulders");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_chest"]);
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, ["relax_shoulders"]);

  const reused = reuseRegulationBodyLanguageForPositive(session);
  assert.deepEqual(reused.selectedPositiveBodyLanguageOptionIds, ["open_chest"], "must replace, not merge with, the prior positive selection");
  assert.deepEqual(reused.positiveOpeningRegions, toggleBodyLanguageOption(createActNowSession(null, NOW), "regulation", "open_chest").openingRegions);
  assert.deepEqual(reused.selectedBodyLanguageOptionIds, ["open_chest"], "must never alter the regulation field it copies from");

  const emptySession = createActNowSession(null, NOW);
  const reusedEmpty = reuseRegulationBodyLanguageForPositive(emptySession);
  assert.deepEqual(reusedEmpty.selectedPositiveBodyLanguageOptionIds, [], "a safe no-op when regulation chose nothing");
  assert.deepEqual(reusedEmpty.positiveOpeningRegions, []);
});

test("resolveBodyLanguageArousalMode reports 'calming' only when a calming-variant option is selected, null otherwise", () => {
  assert.equal(resolveBodyLanguageArousalMode([]), null);
  assert.equal(resolveBodyLanguageArousalMode(["open_chest", "relax_shoulders"]), null);
  assert.equal(resolveBodyLanguageArousalMode(["relax_chest"]), "calming");
  assert.equal(resolveBodyLanguageArousalMode(["relax_abdomen"]), "calming");
});

test("ARC Method Upgrade task, Part B: resolveEncodingImageryMantra builds the 'עכשיו...' imagery sentence from the action text, folding in ' מתוך התחושה הזאת' only when hasReinforcedFeeling is true, and a desired success (legacy-only) after that", () => {
  assert.equal(resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", null, false), "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד.");
  assert.equal(resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", null, true), "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד מתוך התחושה הזאת.");
  assert.equal(
    resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", "לקרוא פרק שלם", false),
    "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד, ומגשים את לקרוא פרק שלם."
  );
  assert.equal(
    resolveEncodingImageryMantra("קם ופותח את ספר הלימוד", "לקרוא פרק שלם", true),
    "עכשיו אתה מדמיין את עצמך קם ופותח את ספר הלימוד מתוך התחושה הזאת, ומגשים את לקרוא פרק שלם."
  );
});

test("resolveEncodingImageryMantra returns an empty string, never invented text, when firstActionText is empty -- regardless of hasReinforcedFeeling", () => {
  assert.equal(resolveEncodingImageryMantra("", "הצלחה", false), "");
  assert.equal(resolveEncodingImageryMantra("   ", null, true), "");
});

test("completeActNowSession sets completedAt once and is idempotent", () => {
  const session = createActNowSession(null, NOW);
  const completed = completeActNowSession(session, "2026-11-10T08:30:00.000Z");
  assert.equal(completed.completedAt, "2026-11-10T08:30:00.000Z");
  const completedAgain = completeActNowSession(completed, "2026-11-10T09:00:00.000Z");
  assert.equal(completedAgain.completedAt, "2026-11-10T08:30:00.000Z", "already-completed completedAt must never be overwritten");
});

// --- Contextual Learning + ARC Urge task, Part C: the ARC Urge capability track's own branching ---

test("sound_awareness diverts to urge_body_mark for mode \"arc_urge_capability\" (no unpleasant-feeling concept at all on this track), but still goes to unpleasant_feeling_check for every other mode, unchanged", () => {
  assert.equal(resolveNextStepForSession(atStep("sound_awareness", { mode: "arc_urge_capability" })), "urge_body_mark");
  assert.equal(resolveNextStepForSession(atStep("sound_awareness")), "unpleasant_feeling_check");
  assert.equal(resolveNextStepForSession(atStep("sound_awareness", { mode: "feel" })), "unpleasant_feeling_check");
});

test("urge_body_mark always proceeds to need_selection", () => {
  assert.equal(resolveNextStepForSession(atStep("urge_body_mark", { mode: "arc_urge_capability" })), "need_selection");
});

test("ARC Urge replacement-action task: need_selection ALWAYS continues to need_answering_action_choice -- the action that answers the need is defined together with the need in every task phase (before/mid/between tasks, null) and for an embedded competing urge", () => {
  for (const taskPhase of ["between_tasks", "mid_task", "before_task", null] as const) {
    assert.equal(resolveNextStepForSession(atStep("need_selection", { mode: "arc_urge_capability", taskPhase })), "need_answering_action_choice", `taskPhase ${taskPhase}`);
  }
  assert.equal(resolveNextStepForSession(atStep("need_selection", { mode: "task", hasCompetingUrge: true })), "need_answering_action_choice");
});

test("need_answering_action_choice always proceeds to the unified yes/no unpleasant-feeling question -- selection only, never starting/timing the action here", () => {
  assert.equal(resolveNextStepForSession(atStep("need_answering_action_choice", { mode: "arc_urge_capability" })), "unpleasant_feeling_check");
});

test("acceptance_choice's mandatory-imagery routing now ALSO covers mode \"arc_urge_capability\" (Part C step 6), alongside mode \"task\" -- this is the capability track's real path through this case, since unpleasantFeelingChoice stays null throughout that track", () => {
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { mode: "arc_urge_capability", acceptanceChoice: "ready_for_action" })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { mode: "arc_urge_capability", acceptanceChoice: null })), "encoding");
  assert.equal(resolveNextStepForSession(atStep("acceptance_choice", { mode: "arc_urge_capability", acceptanceChoice: "strengthen_positive" })), "goal_feeling");
});

test("choose_body_language reached directly in capability mode (unpleasantFeelingChoice stays null throughout) continues straight to regulation, exactly like Need ARC's own 'strengthen_positive, no prior branch' path", () => {
  assert.equal(resolveNextStepForSession(atStep("choose_body_language", { mode: "arc_urge_capability", unpleasantFeelingChoice: null })), "regulation");
});

test("createArcUrgeCapabilitySession forces the competing-urge gate's 'yes' branch unconditionally (currentStep starts at competing_urge_stop, never competing_urge_check), sets mode and taskPhase, and is task-less (taskId null)", () => {
  const session = createArcUrgeCapabilitySession(NOW, "mid_task");
  assert.equal(session.mode, "arc_urge_capability");
  assert.equal(session.currentStep, "competing_urge_stop");
  assert.equal(session.taskPhase, "mid_task");
  assert.equal(session.taskId, null);
});

test("createArcUrgeCapabilitySession carries each of the 3 taskPhase values through verbatim", () => {
  assert.equal(createArcUrgeCapabilitySession(NOW, "mid_task").taskPhase, "mid_task");
  assert.equal(createArcUrgeCapabilitySession(NOW, "before_task").taskPhase, "before_task");
  assert.equal(createArcUrgeCapabilitySession(NOW, "between_tasks").taskPhase, "between_tasks");
});

test("the capability track's opening gate walks the full mandatory competing-urge sequence (never skippable), then the full presence block, exactly like Need ARC's own 'yes' path", () => {
  let session = createArcUrgeCapabilitySession(NOW, "mid_task");
  assert.equal(session.currentStep, "competing_urge_stop");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 2);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "cut_thought");
});

test("resolveEncodingCapabilityImageryMantra: mid_task imagines CONTINUING the action, before_task imagines STARTING it, between_tasks imagines PERFORMING the chosen need-answering action -- or '' when none was chosen (the one documented skip-imagery exception, never invented text)", () => {
  assert.equal(resolveEncodingCapabilityImageryMantra("mid_task", "לכתוב דוח", null), "אתה מדמיין את עצמך ממשיך לכתוב דוח");
  assert.equal(resolveEncodingCapabilityImageryMantra("before_task", "לכתוב דוח", null), "אתה מדמיין את עצמך מתחיל לכתוב דוח");
  assert.equal(resolveEncodingCapabilityImageryMantra("between_tasks", "", "לצאת להליכה"), "אתה מדמיין את עצמך לצאת להליכה");
  assert.equal(resolveEncodingCapabilityImageryMantra("between_tasks", "", null), "", "the one documented exception -- between tasks, no action chosen, skip imagery only");
  assert.equal(resolveEncodingCapabilityImageryMantra("mid_task", "", null), "", "never invented text for an empty action");
  assert.equal(resolveEncodingCapabilityImageryMantra(null, "לכתוב דוח", null), "", "defensive: a null taskPhase should never happen for a real session, but must never invent text either");
});

// --- MethodUnify Stage 10: ability-encoding end-to-end regression ---

/** Walks the real ARC Act ready-for-action path (no positive feeling reinforced) from session creation through encoding, exactly as the screen does: ability_rating (if a profile is applied) -> competing_urge_check -> presence_rating -> unpleasant_feeling_check -> regulation -> encoding. */
function walkToEncoding(session: ActNowSessionState): ActNowSessionState {
  let current = session;
  assert.equal(current.currentStep, "competing_urge_check", "ARC Act Restructure task: applyAbilityProfileToSession never seeds currentStep any more -- every session, profile or not, starts at the ordinary first step");
  current = answerCompetingUrgeCheck(current, false);
  assert.equal(current.currentStep, "presence_rating");
  current = setPresenceRating(current, 8);
  current = advanceActNowSession(current);
  assert.equal(current.currentStep, "unpleasant_feeling_check");
  current = answerUnpleasantFeelingCheck(current, "ready_for_action");
  current = advanceActNowSession(current); // the screen's own explicit advance for mode "task"
  assert.equal(current.currentStep, "encoding", "no regulation body language was chosen -- the regulation screen is skipped");
  return current;
}

/** ARC Act Restructure task: walks on from "encoding" to "ability_rating" -- unconditional for mode "task" now (encoding's own case), reached regardless of whether a real ability profile was ever configured. */
function walkToAbilityRating(session: ActNowSessionState): ActNowSessionState {
  const atEncoding = walkToEncoding(session);
  const atAbilityRating = advanceActNowSession(atEncoding);
  assert.equal(atAbilityRating.currentStep, "ability_rating");
  return atAbilityRating;
}

test("ARC Act Restructure task, no-gap scenario: a task identity with NO ability profile configured still reaches the now-mandatory ability_rating step, but resolveAbilityGap is 0 by construction (null requiredAbilityLevel), so it routes straight to the standalone action_imagery step, never ability_encoding", () => {
  const fresh = createActNowSession("t1", NOW);
  // applyAbilityProfileToSession is a no-op for requiredMomentumLevel === null -- confirms the screen's own session-creation call site never invents a profile.
  const session = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: null,
    customAbilityBodyLanguageText: null,
    abilityMantraId: null,
    customAbilityMantraText: null,
  });
  assert.equal(session.currentStep, "competing_urge_check", "must start at the ordinary first step -- applyAbilityProfileToSession never seeds currentStep any more");
  let atAbilityRating = walkToAbilityRating(session);
  assert.equal(atAbilityRating.requiredAbilityLevel, null);
  atAbilityRating = setCurrentAbilityRating(atAbilityRating, 0);
  assert.equal(resolveAbilityGap(atAbilityRating.requiredAbilityLevel, atAbilityRating.currentAbilityRating), 0, "no profile was ever configured -- gap is 0 by construction");
  assert.equal(resolveNextStepForSession(atAbilityRating), "action_imagery", "no gap -- routes to the standalone action-imagery step, never ability_encoding");
});

test("ARC Act Restructure task, gap-present scenario: current ability rated below the identity's required level routes from ability_rating on to ability_encoding, then on through the merged action-imagery sub-phase into the FINAL ability rating and the terminal task_completion step -- never a dead end mid-walk", () => {
  const fresh = createActNowSession("t1", NOW);
  const session = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: 7,
    abilityBodyLanguageOptionId: "straighten_back",
    customAbilityBodyLanguageText: null,
    abilityMantraId: "capable",
    customAbilityMantraText: null,
  });
  assert.equal(session.currentStep, "competing_urge_check", "ARC Act Restructure task: applyAbilityProfileToSession never seeds currentStep any more -- ability_rating is reached naturally, mid-graph, right after encoding");
  let atAbilityRating = walkToAbilityRating(session);
  atAbilityRating = setCurrentAbilityRating(atAbilityRating, 3); // below the required level of 7 -- a real gap
  assert.equal(resolveAbilityGap(atAbilityRating.requiredAbilityLevel, atAbilityRating.currentAbilityRating), 4);
  const atAbilityEncoding = advanceActNowSession(atAbilityRating);
  assert.equal(atAbilityEncoding.currentStep, "ability_encoding", "a real gap routes from ability_rating straight to ability_encoding");
  const atAbilityRatingFinal = advanceActNowSession(atAbilityEncoding);
  assert.equal(atAbilityRatingFinal.currentStep, "ability_rating_final", "ability_encoding's own merged spreading+imagery content (screen-owned sub-phases) finishes into the FINAL ability rating, never a dead end");
  const finalRating = setFinalAbilityRating(atAbilityRatingFinal, 6);
  const atTaskCompletion = advanceActNowSession(finalRating);
  assert.equal(atTaskCompletion.currentStep, "task_completion", "ability_rating_final always continues to the terminal task_completion step");
  assert.equal(resolveNextStepForSession(atTaskCompletion), null, "task_completion is genuinely terminal -- a tap there is the screen's own handleTaskCompletionAdvance (shorten-or-keep choice, then finishFlow), never a further engine transition");
  const completed = completeActNowSession(atTaskCompletion, NOW);
  assert.ok(completed.completedAt, "completeActNowSession works identically regardless of which terminal step the session finished at");
});

test("ARC Act Restructure task, no-gap-despite-profile scenario: a configured ability profile whose current rating already meets the required level skips ability_encoding entirely, routing to the standalone action_imagery step instead -- exactly like the no-profile scenario", () => {
  const fresh = createActNowSession("t1", NOW);
  const session = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: 5,
    abilityBodyLanguageOptionId: "raise_head",
    customAbilityBodyLanguageText: null,
    abilityMantraId: "will_succeed",
    customAbilityMantraText: null,
  });
  let atAbilityRating = walkToAbilityRating(session);
  atAbilityRating = setCurrentAbilityRating(atAbilityRating, 5); // meets the required level exactly -- no gap
  assert.equal(resolveAbilityGap(atAbilityRating.requiredAbilityLevel, atAbilityRating.currentAbilityRating), 0);
  assert.equal(resolveNextStepForSession(atAbilityRating), "action_imagery", "a current rating at or above the required level must never route to ability_encoding");
});

test("ARC Act Restructure task, custom override scenario: a freely-typed custom ability body-language/mantra choice (overriding the fixed catalog) carries through applyAbilityProfileToSession and the full walk to ability_encoding exactly like a catalog choice does", () => {
  const fresh = createActNowSession("t1", NOW);
  let session = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: 9,
    abilityBodyLanguageOptionId: "custom",
    customAbilityBodyLanguageText: "ידיים פתוחות לצדדים",
    abilityMantraId: "custom",
    customAbilityMantraText: "אני עומד בזה",
  });
  assert.equal(session.selectedAbilityBodyLanguageOptionId, "custom");
  assert.equal(session.customAbilityBodyLanguageText, "ידיים פתוחות לצדדים");
  assert.equal(session.abilityMantraId, "custom");
  assert.equal(session.abilityMantraText, "אני עומד בזה");
  assert.deepEqual(session.abilityOpeningRegions, [], "a custom body-language choice has no catalog option to derive opening regions from");
  let atAbilityRating = walkToAbilityRating(session);
  atAbilityRating = setCurrentAbilityRating(atAbilityRating, 2);
  const afterAbilityRating = advanceActNowSession(atAbilityRating);
  assert.equal(afterAbilityRating.currentStep, "ability_encoding");
  assert.equal(afterAbilityRating.customAbilityBodyLanguageText, "ידיים פתוחות לצדדים", "the custom override survives the full walk unchanged");
  assert.equal(afterAbilityRating.abilityMantraText, "אני עומד בזה");
});

test("MethodUnify Stage 6: applyAbilityProfileToSession leaves a session completely unchanged when requiredMomentumLevel is null -- never inventing an ability profile for an identity that never configured one", () => {
  const fresh = createActNowSession("t1", NOW);
  const result = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: null,
    abilityBodyLanguageOptionId: "straighten_back",
    customAbilityBodyLanguageText: null,
    abilityMantraId: "capable",
    customAbilityMantraText: null,
  });
  assert.deepEqual(result, fresh, "a null requiredMomentumLevel must short-circuit every other field too -- there is nothing to apply");
});

test("ARC Act Restructure task: applyAbilityProfileToSession copies a configured profile onto the session WITHOUT touching currentStep any more -- ability_rating is reached naturally, mid-graph, right after encoding, never seeded at session creation", () => {
  const fresh = createActNowSession("t1", NOW);
  const result = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: 7,
    abilityBodyLanguageOptionId: "straighten_back",
    customAbilityBodyLanguageText: null,
    abilityMantraId: "capable",
    customAbilityMantraText: null,
  });
  assert.equal(result.currentStep, "competing_urge_check", "no longer jumps currentStep -- the session always starts at the ordinary first step now, same as every other mode");
  assert.equal(result.requiredAbilityLevel, 7);
  assert.equal(result.selectedAbilityBodyLanguageOptionId, "straighten_back");
  assert.equal(result.abilityMantraId, "capable");
  assert.equal(result.abilityMantraText, "אני מסוגל");
  assert.deepEqual(result.abilityOpeningRegions, resolveOpeningRegionsForBodyLanguageOptions(["straighten_back"]));
});

test("MethodUnify Stage 6: applyAbilityProfileToSession resolves the ability mantra's own custom text the same way a configured catalog id does", () => {
  const fresh = createActNowSession("t1", NOW);
  const result = applyAbilityProfileToSession(fresh, {
    requiredMomentumLevel: 4,
    abilityBodyLanguageOptionId: "custom",
    customAbilityBodyLanguageText: "ידיים פתוחות",
    abilityMantraId: "custom",
    customAbilityMantraText: "אני עומד בזה",
  });
  assert.equal(result.selectedAbilityBodyLanguageOptionId, "custom");
  assert.equal(result.customAbilityBodyLanguageText, "ידיים פתוחות");
  assert.equal(result.abilityMantraId, "custom");
  assert.equal(result.abilityMantraText, "אני עומד בזה");
  assert.deepEqual(result.abilityOpeningRegions, [], "a custom body-language choice has no catalog option to derive opening regions from");
});

// --- "Ready for action" fixes: no meaningless regulation/feeling-encoding screens ---

test("resolveRegulationOrEncoding: regulation only when a regulation body language was chosen, otherwise straight to encoding", () => {
  assert.equal(resolveRegulationOrEncoding(createActNowSession(null, NOW)), "encoding");
  assert.equal(resolveRegulationOrEncoding({ ...createActNowSession(null, NOW), selectedBodyLanguageOptionIds: ["straighten_back"] }), "regulation");
});

test("shouldSkipFeelingEncoding: ARC Act / ARC Urge capability with no positive feeling skip the mantra + spreading screens; a chosen feeling, or ARC Feel / self-acceptance, never skip", () => {
  assert.equal(shouldSkipFeelingEncoding(createActNowSession(null, NOW, "task")), true);
  assert.equal(shouldSkipFeelingEncoding(createActNowSession(null, NOW, "arc_urge_capability")), true);
  assert.equal(shouldSkipFeelingEncoding({ ...createActNowSession(null, NOW, "task"), selectedFeeling: "confidence" } as ActNowSessionState), false);
  assert.equal(shouldSkipFeelingEncoding({ ...createActNowSession(null, NOW, "task"), customFeelingText: "שקט" }), false);
  assert.equal(shouldSkipFeelingEncoding(createActNowSession(null, NOW, "feel")), false);
  assert.equal(shouldSkipFeelingEncoding(createActNowSession(null, NOW, "arc_urge_acceptance")), false);
});
