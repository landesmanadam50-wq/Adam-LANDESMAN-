import test from "node:test";
import assert from "node:assert/strict";

import { createArcUrgeAcceptanceSession } from "./arcUrgeAcceptance.ts";
import {
  advanceActNowSession,
  answerAcceptanceChoice,
  answerUnpleasantFeelingCheck,
  setFeelingSelection,
  setPresenceRating,
  setUnpleasantFeelingName,
  toggleBodyLanguageOption,
} from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { resolveSelfAcceptanceFeelingLabel, resolveSelfAcceptanceFeelingMantra } from "./selfAcceptanceFeelingCatalog.ts";
import { resolveEncodingSpreadMantra } from "./supportiveFeelingCatalog.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("createArcUrgeAcceptanceSession creates a task-less session (mode arc_urge_acceptance, taskId null), starting at side_view_imagery -- never the competing-urge gate at all", () => {
  const session = createArcUrgeAcceptanceSession(NOW);
  assert.equal(session.mode, "arc_urge_acceptance");
  assert.equal(session.taskId, null);
  assert.equal(session.currentStep, "side_view_imagery");
  assert.equal(session.startedAt, NOW);
  assert.equal(session.taskPhase, null, "taskPhase is a capability-track-only concept -- irrelevant here, left at its default");
});

test("side_view_imagery advances directly to presence_rating -- ARC Feel's own real first adaptive question, same as this track reuses the entire existing 'has_feeling' path structurally unchanged", () => {
  const session = advanceActNowSession(createArcUrgeAcceptanceSession(NOW));
  assert.equal(session.currentStep, "presence_rating");
});

/**
 * Contextual Learning + ARC Urge task, Part D step 26 (end-to-end
 * regression): walks the acceptance track's own full step graph from a
 * genuinely fresh session all the way to "encoding", via the real
 * advanceActNowSession/answerUnpleasantFeelingCheck/answerAcceptanceChoice
 * path -- never a hand-constructed session, mirroring
 * arc/arcUrgeCapability.test.ts's own walkToEncoding discipline so a
 * routing mistake in resolveNextStepForSession's own "has_feeling" path
 * would fail this walk, not just an isolated unit test of one case.
 */
function walkToEncoding(): ActNowSessionState {
  let session = createArcUrgeAcceptanceSession(NOW);
  assert.equal(session.currentStep, "side_view_imagery");
  session = advanceActNowSession(session); // -> presence_rating
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 3); // <=5, so the full presence sub-sequence is walked
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // presenceThoughtPresent still null -> widen_field
  assert.equal(session.currentStep, "widen_field");
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> unpleasant_feeling_check (never urge_body_mark -- that diversion is capability-only)
  assert.equal(session.currentStep, "unpleasant_feeling_check");
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  assert.equal(session.currentStep, "unpleasant_feeling_name");
  session = setUnpleasantFeelingName(session, "בושה"); // a SELF_CRITICISM_FEELINGS label, never a UNPLEASANT_FEELINGS one
  session = advanceActNowSession(session); // -> dwell_in_sensation
  assert.equal(session.currentStep, "dwell_in_sensation");
  session = advanceActNowSession(session); // -> choose_body_language
  assert.equal(session.currentStep, "choose_body_language");
  session = toggleBodyLanguageOption(session, "regulation", "open_hands");
  session = advanceActNowSession(session); // unpleasantFeelingChoice === "has_feeling" -> acceptance, never regulation directly
  assert.equal(session.currentStep, "acceptance");
  session = advanceActNowSession(session); // ARC Method Upgrade task, Part A: acceptance -> regulation (moved before acceptance_choice)
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session); // regulation: unpleasantFeelingChoice === "has_feeling" -> acceptance_choice
  assert.equal(session.currentStep, "acceptance_choice");
  session = answerAcceptanceChoice(session, "strengthen_positive"); // auto-advances
  assert.equal(session.currentStep, "goal_feeling");
  session = setFeelingSelection(session, "self_compassion", null);
  session = advanceActNowSession(session); // goal_feeling always -> choose_positive_body_language now
  assert.equal(session.currentStep, "choose_positive_body_language");
  session = advanceActNowSession(session); // unpleasantFeelingChoice === "has_feeling" -> encoding directly (regulation already visited)
  assert.equal(session.currentStep, "encoding");
  return session;
}

test("the full 'has_feeling' path reaches encoding with the self-criticism name set, the self-acceptance feeling's own mantra/spread resolved correctly, and the body-language selection carried through -- never reusing SUPPORTIVE_FEELINGS/UNPLEASANT_FEELINGS for either resolution", () => {
  const session = walkToEncoding();
  assert.equal(session.unpleasantFeelingName, "בושה");
  assert.equal(session.selectedFeeling, "self_compassion");
  assert.equal(resolveSelfAcceptanceFeelingMantra(session.selectedFeeling, session.customFeelingText), "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך");
  assert.equal(session.resolvedFeelingMantra, "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך", "setFeelingSelection must resolve against SELF_ACCEPTANCE_FEELINGS for this mode, not SUPPORTIVE_FEELINGS");
  assert.equal(resolveSelfAcceptanceFeelingLabel(session.selectedFeeling, session.customFeelingText), "חמלה עצמית");
  // self_compassion/"חמלה עצמית" deliberately reuses SUPPORTIVE_FEELINGS' own key/label/mantra, so the EXISTING
  // ENCODING_SPREAD_MANTRA_OVERRIDES entry for that label keeps applying with no new override needed.
  assert.equal(resolveEncodingSpreadMantra(resolveSelfAcceptanceFeelingLabel(session.selectedFeeling, session.customFeelingText)), "אתה שם לב לגוף ומאפשר לתחושת החמלה העצמית להתפשט בתוכו.");
  assert.deepEqual(session.selectedBodyLanguageOptionIds, ["open_hands"]);
});

test("Contextual Learning + ARC Urge task, Part D step 26: unlike mode 'task'/'arc_urge_capability', the 'ready for action' early exit at unpleasant_feeling_check does NOT advance past itself -- resolveNextStepForSession returns null for this mode at that case, exactly matching plain ARC Feel's own existing early-exit behavior, so encoding is never reached on this path at the pure-engine level (the screen's own button calls finishFlow directly instead)", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = advanceActNowSession(session); // -> presence_rating
  session = setPresenceRating(session, 8); // >5, short-circuits straight to unpleasant_feeling_check
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check");
  session = answerUnpleasantFeelingCheck(session, "ready_for_action");
  assert.equal(session.currentStep, "unpleasant_feeling_check", "answerUnpleasantFeelingCheck's own 'ready_for_action' branch only ever SETS the field, never auto-advances");
  const advanced = advanceActNowSession(session);
  assert.equal(advanced.currentStep, "unpleasant_feeling_check", "Part B's mandatory-imagery fix must NOT apply to this mode -- advancing here is a no-op, same as mode 'feel'");
});

test("the 'ready for action' early exit at acceptance_choice likewise never advances for this mode -- the SAME mandatory-imagery-fix exclusion as unpleasant_feeling_check's own early exit above, confirming the exclusion holds at BOTH of resolveNextStepForSession's early-exit cases, not just one", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = advanceActNowSession(session); // -> presence_rating
  session = setPresenceRating(session, 8);
  session = advanceActNowSession(session); // -> unpleasant_feeling_check
  session = answerUnpleasantFeelingCheck(session, "has_feeling");
  session = setUnpleasantFeelingName(session, null); // "לא יודע" -- naming stays optional
  session = advanceActNowSession(session); // -> dwell_in_sensation
  session = advanceActNowSession(session); // -> choose_body_language
  session = advanceActNowSession(session); // -> acceptance
  session = advanceActNowSession(session); // -> regulation (ARC Method Upgrade task, Part A: acceptance -> regulation now)
  session = advanceActNowSession(session); // regulation: unpleasantFeelingChoice === "has_feeling" -> acceptance_choice
  assert.equal(session.currentStep, "acceptance_choice");
  session = answerAcceptanceChoice(session, "ready_for_action");
  assert.equal(session.currentStep, "acceptance_choice", "answerAcceptanceChoice's own 'ready_for_action' branch only ever SETS the field, never auto-advances");
  const advanced = advanceActNowSession(session);
  assert.equal(advanced.currentStep, "acceptance_choice", "never regulation/encoding for this mode, matching plain ARC Feel");
});

test("a presenceRating above 5 skips the entire presence sub-sequence but still reaches unpleasant_feeling_check directly -- same short-circuit Need ARC's own unpleasant-feeling exploration already relies on, confirming resolveNextStepForSession's own 'never get stuck' discipline holds for this track's own graph too", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = advanceActNowSession(session); // -> presence_rating
  session = setPresenceRating(session, 10);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "unpleasant_feeling_check", "presence_rating's own >5 branch goes here directly, bypassing cut_thought/widen_field/sound_awareness");
});
