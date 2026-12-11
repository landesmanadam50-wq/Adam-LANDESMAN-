import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createArcUrgeCapabilitySession } from "./arcUrgeCapability.ts";
import {
  advanceActNowSession,
  createActNowSession,
  resolveNextStepForSession,
  answerAcceptanceChoice,
  resolveEncodingCapabilityImageryMantra,
  setFeelingSelection,
  setFirstActionText,
  setIdentifiedNeed,
  setNeedAnsweringActionChoice,
  setPresenceRating,
  skipNeedAnsweringActionChoice,
  toggleBodyLanguageOption,
} from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { resolveEncodingSpreadMantra, resolveFeelingLabel } from "./feelingCatalog.ts";

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}
const source = read("arc/arcUrgeCapability.ts");

const NOW = "2026-11-10T08:00:00.000Z";

/**
 * Contextual Learning + ARC Urge task, Part C step 20 (end-to-end
 * regression): walks the capability track's own full step graph from a
 * genuinely fresh session all the way to "encoding", exercising every
 * one of its own new steps (urge_body_mark/need_selection/
 * need_answering_action_choice) along the real `advanceActNowSession`
 * path -- never a hand-constructed session, so a routing mistake in
 * resolveNextStepForSession's own capability-track cases would fail
 * this walk, not just an isolated unit test of one case in it.
 *
 * `reinforceFeeling`/`chooseAction` are independent switches (Part E's
 * own "separate the positive-feeling-reinforcement mechanism from the
 * action-imagery mechanism" requirement) -- every one of the 4
 * combinations is exercised across the tests below.
 */
function walkToEncoding(
  taskPhase: "mid_task" | "before_task" | "between_tasks",
  options: { reinforceFeeling: boolean; chooseAction: boolean }
): ActNowSessionState {
  let session = createArcUrgeCapabilitySession(NOW, taskPhase);
  // Contextual Learning + ARC Urge task, Part C step 20: mirrors
  // live/ActNowFlowScreen.tsx's own mount effect, which derives this
  // from the linked task's own title (or an in-flight ARC-Enjoy
  // action) whenever a real taskId is passed through from the ARC
  // Addiction hand-off -- mid_task/before_task's own imagery has
  // nothing else to reference. Harmless for between_tasks, whose own
  // imagery never reads this field at all.
  session = setFirstActionText(session, "לקום ולכתוב את המסמך");
  assert.equal(session.currentStep, "competing_urge_stop", "the competing-urge gate must be non-skippable -- competing_urge_check is never reachable for this track");
  session = advanceActNowSession(session); // -> competing_urge_awareness
  session = advanceActNowSession(session); // -> competing_urge_outside_view
  session = advanceActNowSession(session); // -> presence_rating
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 3); // <=5, so the full presence sub-sequence is walked
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // presenceThoughtPresent still null -> widen_field
  assert.equal(session.currentStep, "widen_field");
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> urge_body_mark (capability track's own diversion, never unpleasant_feeling_check)
  assert.equal(session.currentStep, "urge_body_mark");
  session = advanceActNowSession(session); // -> need_selection
  assert.equal(session.currentStep, "need_selection");
  session = setIdentifiedNeed(session, "calm", null);
  session = advanceActNowSession(session); // ARC Urge replacement-action task: every taskPhase -> need_answering_action_choice

  assert.equal(session.currentStep, "need_answering_action_choice");
  session = options.chooseAction
    ? setNeedAnsweringActionChoice(session, "need-answering-action-1", "ללכת להליכה קצרה")
    : skipNeedAnsweringActionChoice(session);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "acceptance_choice", "every taskPhase must reach acceptance_choice via need_answering_action_choice (the action is defined together with the need)");

  session = answerAcceptanceChoice(session, options.reinforceFeeling ? "strengthen_positive" : "ready_for_action");
  if (!options.reinforceFeeling) {
    // answerAcceptanceChoice's own "ready_for_action" branch only ever
    // SETS the field, same "set + advance, except for the early exit"
    // convention as answerUnpleasantFeelingCheck -- the screen's own
    // button handler (never this function) is what calls
    // advanceActNowSession for every mode except "feel" (Part B's own
    // mandatory-imagery fix), never ending the flow the way mode
    // "feel" would. "Ready for action" skip-regulation fix: no
    // regulation body language was ever chosen on this route, so the
    // meaningless regulation screen is skipped -- straight to encoding.
    assert.equal(session.currentStep, "acceptance_choice");
    session = advanceActNowSession(session);
    assert.equal(session.currentStep, "encoding");
    return session;
  }
  // "strengthen_positive" auto-advances to goal_feeling (answerAcceptanceChoice's own behavior).
  assert.equal(session.currentStep, "goal_feeling");
  session = setFeelingSelection(session, "self_efficacy", null);
  session = advanceActNowSession(session); // goal_feeling always -> choose_positive_body_language now (ARC Method Upgrade task, Part A: capability never visits the regulation-only choose_body_language)
  assert.equal(session.currentStep, "choose_positive_body_language");
  session = toggleBodyLanguageOption(session, "positive", "open_hands");
  session = advanceActNowSession(session); // unpleasantFeelingChoice stays null throughout this track -> regulation
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session); // unpleasantFeelingChoice stays null -> encoding directly (never "acceptance_choice" again)
  assert.equal(session.currentStep, "encoding");
  return session;
}

test("mid_task: reaches encoding with action-imagery 'ממשיך <action>' regardless of feeling reinforcement; mantra/spreading are normal (non-empty) only when the feeling was actually reinforced", () => {
  const reinforced = walkToEncoding("mid_task", { reinforceFeeling: true, chooseAction: false });
  assert.equal(resolveEncodingCapabilityImageryMantra(reinforced.taskPhase, reinforced.firstActionText, reinforced.needAnsweringActionText), "אתה מדמיין את עצמך ממשיך לקום ולכתוב את המסמך");
  assert.equal(reinforced.resolvedFeelingMantra, "אתה מאפשר לעצמך להרגיש מסוגל");
  assert.equal(resolveEncodingSpreadMantra(resolveFeelingLabel("capability", reinforced.selectedFeeling, reinforced.customFeelingText)), "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו.");

  const notReinforced = walkToEncoding("mid_task", { reinforceFeeling: false, chooseAction: false });
  assert.equal(resolveEncodingCapabilityImageryMantra(notReinforced.taskPhase, notReinforced.firstActionText, notReinforced.needAnsweringActionText), "אתה מדמיין את עצמך ממשיך לקום ולכתוב את המסמך", "action imagery must never depend on choosing to reinforce a positive feeling");
  assert.equal(notReinforced.resolvedFeelingMantra, "", "no feeling was ever chosen on this path");
});

test("before_task: reaches encoding with action-imagery 'מתחיל <action>', same independence from feeling reinforcement", () => {
  const session = walkToEncoding("before_task", { reinforceFeeling: true, chooseAction: false });
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "אתה מדמיין את עצמך מתחיל לקום ולכתוב את המסמך");
});

test("between_tasks with a chosen action: reaches encoding with action-imagery naming the chosen action itself, never the (irrelevant, task-less) firstActionText", () => {
  const session = walkToEncoding("between_tasks", { reinforceFeeling: true, chooseAction: true });
  assert.equal(session.needAnsweringActionId, "need-answering-action-1");
  assert.equal(session.needAnsweringActionText, "ללכת להליכה קצרה");
  assert.equal(session.needAnsweringActionSkipped, false);
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "אתה מדמיין את עצמך ללכת להליכה קצרה");
});

test("between_tasks with the action SKIPPED: reaches encoding with EMPTY action-imagery, while mantra/spreading stay completely normal when the feeling was reinforced -- Part E's own 'separate the positive-feeling-reinforcement mechanism from the action-imagery mechanism' requirement, proven end to end rather than just at the pure-resolver level", () => {
  const session = walkToEncoding("between_tasks", { reinforceFeeling: true, chooseAction: false });
  assert.equal(session.needAnsweringActionId, null);
  assert.equal(session.needAnsweringActionText, null);
  assert.equal(session.needAnsweringActionSkipped, true);
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "", "the one documented skip-imagery exception -- never invented text, never falling back to firstActionText either");
  assert.equal(session.resolvedFeelingMantra, "אתה מאפשר לעצמך להרגיש מסוגל", "mantra reinforcement is a completely independent mechanism -- the action skip must never suppress it");
  assert.equal(resolveEncodingSpreadMantra(resolveFeelingLabel("capability", session.selectedFeeling, session.customFeelingText)), "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו.", "spreading text likewise stays normal");
});

test("between_tasks with neither the feeling reinforced NOR an action chosen: still reaches encoding (never gets stuck), with both action-imagery and mantra/spreading empty -- an exercise with nothing left to imagine or reinforce is still a complete, valid walk", () => {
  const session = walkToEncoding("between_tasks", { reinforceFeeling: false, chooseAction: false });
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "");
  assert.equal(session.resolvedFeelingMantra, "");
});

test("ARC Urge always-cope fix: a presenceRating above 5 skips only the presence sub-sequence -- the urge's own body location, need and replacement action are still reached (never the unpleasant-feeling question), then encoding", () => {
  let session = createArcUrgeCapabilitySession(NOW, "between_tasks");
  session = advanceActNowSession(session); // -> competing_urge_awareness
  session = advanceActNowSession(session); // -> competing_urge_outside_view
  session = advanceActNowSession(session); // -> presence_rating
  session = setPresenceRating(session, 8); // >5
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "urge_body_mark");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "need_selection");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "need_answering_action_choice");
  session = advanceActNowSession(skipNeedAnsweringActionChoice(session));
  assert.equal(session.currentStep, "acceptance_choice");
  session = advanceActNowSession(session); // unanswered -> no regulation body language chosen -> encoding
  assert.equal(session.currentStep, "encoding");
});

test("ARC Urge always-cope fix: an ARC Act competing urge (hasCompetingUrge) with high presence also goes to urge_body_mark; an ordinary ARC Act session still goes to the unpleasant-feeling question", () => {
  assert.equal(resolveNextStepForSession({ ...createActNowSession("t1", NOW), currentStep: "presence_rating", presenceRating: 8, hasCompetingUrge: true }), "urge_body_mark");
  assert.equal(resolveNextStepForSession({ ...createActNowSession("t1", NOW), currentStep: "presence_rating", presenceRating: 8 }), "unpleasant_feeling_check");
});

test("createArcUrgeCapabilitySession creates a task-less session (mode arc_urge_capability, taskId null), with the competing-urge gate forced unconditionally to its 'yes' branch", () => {
  const session = createArcUrgeCapabilitySession(NOW, "before_task");
  assert.equal(session.mode, "arc_urge_capability");
  assert.equal(session.taskId, null);
  assert.equal(session.currentStep, "competing_urge_stop", "never competing_urge_check -- the trainee can never see or answer a skip option");
  assert.equal(session.taskPhase, "before_task");
  assert.equal(session.startedAt, NOW);
});

test("each of the 3 taskPhase values is carried through verbatim, and nothing else about the fresh session differs between them", () => {
  for (const taskPhase of ["mid_task", "before_task", "between_tasks"] as const) {
    const session = createArcUrgeCapabilitySession(NOW, taskPhase);
    assert.equal(session.taskPhase, taskPhase);
    assert.equal(session.currentStep, "competing_urge_stop");
    assert.equal(session.mode, "arc_urge_capability");
  }
});

// --- ARC Urge Choice Algorithm task, Part A: resolveUrgeTaskPhase ---
// MethodUnify task, Stage 29 (mandatory removal pass): handoffSessionToArcUrgeCapability
// is gone -- Stage 11 replaced its one real call site with the
// hasCompetingUrge flag, and it had no other caller post-Phase-3 (confirmed
// by grep across the whole repo). Its own dedicated tests above went with
// it; the embedded-urge end-to-end walk now lives in arc/actNowFlow.test.ts
// (MethodUnify Stage 13), exercising the real, current mechanism instead.

test("resolveUrgeTaskPhase is exported here (moved from live/ArcAddictionSessionScreen.tsx's own module-local copy) and resolves between_tasks for a task-less call, mid_task when the active TaskTimerRun matches the given taskId, before_task otherwise -- computed by the CALLER, never inside the shared engine", () => {
  const fnIndex = source.indexOf("export async function resolveUrgeTaskPhase(returnToTaskId: string | null)");
  assert.ok(fnIndex !== -1);
  const fnBody = source.slice(fnIndex, source.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('if (!returnToTaskId) return "between_tasks";'));
  assert.ok(fnBody.includes("const activeRun = await loadTaskTimerRun();"));
  assert.ok(fnBody.includes('return activeRun && activeRun.taskId === returnToTaskId ? "mid_task" : "before_task";'));
});
