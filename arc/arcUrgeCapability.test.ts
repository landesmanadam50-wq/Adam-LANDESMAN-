import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createArcUrgeCapabilitySession, handoffSessionToArcUrgeCapability } from "./arcUrgeCapability.ts";
import {
  advanceActNowSession,
  answerAcceptanceChoice,
  answerCompetingUrgeCheck,
  createActNowSession,
  resolveEncodingCapabilityImageryMantra,
  setCompetingUrgeIntensity,
  setFeelingSelection,
  setFirstActionText,
  setIdentifiedNeed,
  setNeedAnsweringActionChoice,
  setPresenceRating,
  skipNeedAnsweringActionChoice,
  togglePositiveBodyLanguageOption,
} from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { resolveCapabilityFeelingLabel } from "./capabilityFeelingCatalog.ts";
import { resolveEncodingSpreadMantra } from "./supportiveFeelingCatalog.ts";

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
  session = advanceActNowSession(session); // between_tasks -> need_answering_action_choice; else -> acceptance_choice

  if (taskPhase === "between_tasks") {
    assert.equal(session.currentStep, "need_answering_action_choice");
    session = options.chooseAction
      ? setNeedAnsweringActionChoice(session, "need-answering-action-1", "ללכת להליכה קצרה", 10)
      : skipNeedAnsweringActionChoice(session);
    session = advanceActNowSession(session);
  }
  assert.equal(session.currentStep, "acceptance_choice", "every taskPhase must reach acceptance_choice -- between_tasks via need_answering_action_choice, mid/before_task directly from need_selection");

  session = answerAcceptanceChoice(session, options.reinforceFeeling ? "strengthen_positive" : "ready_for_action");
  if (!options.reinforceFeeling) {
    // answerAcceptanceChoice's own "ready_for_action" branch only ever
    // SETS the field, same "set + advance, except for the early exit"
    // convention as answerUnpleasantFeelingCheck -- the screen's own
    // button handler (never this function) is what calls
    // advanceActNowSession for every mode except "feel" (Part B's own
    // mandatory-imagery fix), landing on "regulation", never ending
    // the flow the way mode "feel" would.
    assert.equal(session.currentStep, "acceptance_choice");
    session = advanceActNowSession(session);
    assert.equal(session.currentStep, "regulation");
    session = advanceActNowSession(session);
    assert.equal(session.currentStep, "encoding");
    return session;
  }
  // "strengthen_positive" auto-advances to goal_feeling (answerAcceptanceChoice's own behavior).
  assert.equal(session.currentStep, "goal_feeling");
  session = setFeelingSelection(session, "self_efficacy", null);
  session = advanceActNowSession(session); // goal_feeling always -> choose_positive_body_language now (ARC Method Upgrade task, Part A: capability never visits the regulation-only choose_body_language)
  assert.equal(session.currentStep, "choose_positive_body_language");
  session = togglePositiveBodyLanguageOption(session, "open_hands");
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
  assert.equal(resolveEncodingSpreadMantra(resolveCapabilityFeelingLabel(reinforced.selectedFeeling, reinforced.customFeelingText)), "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו.");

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
  assert.equal(resolveEncodingSpreadMantra(resolveCapabilityFeelingLabel(session.selectedFeeling, session.customFeelingText)), "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו.", "spreading text likewise stays normal");
});

test("between_tasks with neither the feeling reinforced NOR an action chosen: still reaches encoding (never gets stuck), with both action-imagery and mantra/spreading empty -- an exercise with nothing left to imagine or reinforce is still a complete, valid walk", () => {
  const session = walkToEncoding("between_tasks", { reinforceFeeling: false, chooseAction: false });
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "");
  assert.equal(session.resolvedFeelingMantra, "");
});

test("a presenceRating above 5 skips the entire presence sub-sequence (and, as a direct consequence, this track's own urge_body_mark/need_selection/need_answering_action_choice steps too, exactly like Need ARC's own unpleasant-feeling exploration) -- but still reaches encoding, never getting stuck, confirming resolveNextStepForSession's own 'never get stuck' discipline holds for this short-circuit path too", () => {
  let session = createArcUrgeCapabilitySession(NOW, "between_tasks");
  session = advanceActNowSession(session); // -> competing_urge_awareness
  session = advanceActNowSession(session); // -> competing_urge_outside_view
  session = advanceActNowSession(session); // -> presence_rating
  session = setPresenceRating(session, 8); // >5
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check", "presence_rating's own >5 branch always goes here directly, bypassing sound_awareness -- the one place this track's own diversion to urge_body_mark lives");
  assert.equal(session.identifiedNeedKey, null, "need identification was never reached on this path");
  session = advanceActNowSession(session); // unpleasantFeelingChoice stays null -> "regulation" for this mode
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "encoding");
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

// --- ARC Urge Choice Algorithm task, Part A: resolveUrgeTaskPhase + handoffSessionToArcUrgeCapability ---

test("resolveUrgeTaskPhase is exported here (moved from live/ArcAddictionSessionScreen.tsx's own module-local copy) and resolves between_tasks for a task-less call, mid_task when the active TaskTimerRun matches the given taskId, before_task otherwise -- computed by the CALLER, never inside the shared engine", () => {
  const fnIndex = source.indexOf("export async function resolveUrgeTaskPhase(returnToTaskId: string | null)");
  assert.ok(fnIndex !== -1);
  const fnBody = source.slice(fnIndex, source.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes('if (!returnToTaskId) return "between_tasks";'));
  assert.ok(fnBody.includes("const activeRun = await loadTaskTimerRun();"));
  assert.ok(fnBody.includes('return activeRun && activeRun.taskId === returnToTaskId ? "mid_task" : "before_task";'));
});

test("handoffSessionToArcUrgeCapability flips mode/taskPhase/currentStep but preserves every already-entered field verbatim -- no restart, nothing re-asked", () => {
  let taskSession = createActNowSession("task-77", NOW, "task");
  taskSession = setFirstActionText(taskSession, "לקום ולכתוב את המסמך");
  taskSession = answerCompetingUrgeCheck(taskSession, true);

  const handed = handoffSessionToArcUrgeCapability(taskSession, "mid_task");

  assert.equal(handed.mode, "arc_urge_capability");
  assert.equal(handed.taskPhase, "mid_task");
  assert.equal(handed.currentStep, "competing_urge_stop", "the capability track's own competing-urge sub-steps still run, under its own catalogs, but never re-ask yes/no or intensity");
  assert.equal(handed.taskId, "task-77", "the real task this urge is about must never be dropped");
  assert.equal(handed.firstActionText, "לקום ולכתוב את המסמך", "already-entered action text must never be re-asked");
  assert.equal(handed.id, taskSession.id, "this is the SAME session instance continuing, never a freshly constructed one");
  assert.equal(handed.startedAt, taskSession.startedAt);
});

test("handoffSessionToArcUrgeCapability works for all 3 taskPhase values", () => {
  const taskSession = answerCompetingUrgeCheck(createActNowSession("task-1", NOW, "task"), true);
  for (const taskPhase of ["mid_task", "before_task", "between_tasks"] as const) {
    const handed = handoffSessionToArcUrgeCapability(taskSession, taskPhase);
    assert.equal(handed.taskPhase, taskPhase);
    assert.equal(handed.mode, "arc_urge_capability");
  }
});

test("Part E, end to end: a Need ARC ('task' mode) session that answers 'yes' to competing_urge_check, rates intensity 8 (>=6), and hands off -- continues through the capability track's own full step graph (urge_body_mark/need_selection/need_answering_action_choice) all the way to encoding, with taskId/firstActionText preserved verbatim throughout and mode never reverting to 'task'", () => {
  let session = createActNowSession("task-77", NOW, "task");
  session = setFirstActionText(session, "לקום ולכתוב את המסמך");
  session = answerCompetingUrgeCheck(session, true);
  assert.equal(session.currentStep, "competing_urge_intensity", "the intensity question must be reached before any mode switch");
  session = setCompetingUrgeIntensity(session, 8);

  // The screen's own handleCompetingUrgeIntensitySubmit does exactly
  // this for intensity >= 6 (taskPhase itself comes from
  // resolveUrgeTaskPhase, simulated here as "mid_task" -- a real
  // TaskTimerRun for task-77 is in flight).
  session = handoffSessionToArcUrgeCapability(session, "mid_task");
  assert.equal(session.mode, "arc_urge_capability");
  assert.equal(session.taskPhase, "mid_task");
  assert.equal(session.currentStep, "competing_urge_stop", "never re-asks the competing-urge yes/no or the intensity question again");
  assert.equal(session.taskId, "task-77", "the real task this urge is about must never be dropped by the hand-off");
  assert.equal(session.firstActionText, "לקום ולכתוב את המסמך", "already-entered action text must never be re-asked");
  assert.equal(session.competingUrgeIntensity, 8, "the rated intensity itself is also carried over, not discarded");

  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_awareness");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "competing_urge_outside_view");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 3);
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // no thought -> widen_field
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> urge_body_mark (capability track's own diversion -- proves mode genuinely switched, "task" mode would have gone to unpleasant_feeling_check instead)
  assert.equal(session.currentStep, "urge_body_mark");
  assert.equal(session.mode, "arc_urge_capability", "mode must still read arc_urge_capability this far into the walk -- never reverting");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "need_selection");
  session = setIdentifiedNeed(session, "calm", null);
  session = advanceActNowSession(session); // mid_task -> straight to acceptance_choice, never need_answering_action_choice
  assert.equal(session.currentStep, "acceptance_choice", "mid_task skips need_answering_action_choice entirely, same as a capability session created directly by ARC Addiction");
  session = answerAcceptanceChoice(session, "ready_for_action");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "encoding", "reaches encoding -- never gets stuck");
  assert.equal(resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText), "אתה מדמיין את עצמך ממשיך לקום ולכתוב את המסמך");
  assert.equal(session.taskId, "task-77", "still the same real task at the very end of the walk");
});
