import test from "node:test";
import assert from "node:assert/strict";

import { ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID, ARC_ACCEPTANCE_FIXED_MANTRA_ID, ARC_ACCEPTANCE_FIXED_MANTRA_TEXT, createArcUrgeAcceptanceSession } from "./arcUrgeAcceptance.ts";
import {
  advanceActNowSession,
  resolveOpeningRegionsForBodyLanguageOptions,
  setPresenceRating,
  toggleSensationAttentionRegion,
} from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT } from "./actNowCopy.ts";
import { resolveEncodingSpreadMantra } from "./feelingCatalog.ts";

const NOW = "2026-11-10T08:00:00.000Z";

test("createArcUrgeAcceptanceSession creates a task-less session (mode arc_urge_acceptance, taskId null), starting straight at presence_rating -- never the competing-urge gate, never a pre-presence step -- with a FIXED mantra and FIXED body-language already pre-filled, never chosen by the trainee", () => {
  const session = createArcUrgeAcceptanceSession(NOW);
  assert.equal(session.mode, "arc_urge_acceptance");
  assert.equal(session.taskId, null);
  assert.equal(session.currentStep, "presence_rating");
  assert.equal(session.startedAt, NOW);
  assert.equal(session.taskPhase, null, "taskPhase is a capability-track-only concept -- irrelevant here, left at its default");
  assert.equal(session.personalMantraId, ARC_ACCEPTANCE_FIXED_MANTRA_ID);
  assert.equal(session.personalMantraText, ARC_ACCEPTANCE_FIXED_MANTRA_TEXT);
  assert.deepEqual(session.selectedBodyLanguageOptionIds, [ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID]);
  assert.deepEqual(session.openingRegions, resolveOpeningRegionsForBodyLanguageOptions([ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID]));
  assert.deepEqual(session.pleasantSensationRegions, []);
  assert.deepEqual(session.unpleasantSensationRegions, []);
});

/**
 * ARC Acceptance Redesign task (end-to-end regression): walks the
 * redesigned acceptance track's own full step graph from a genuinely
 * fresh session all the way to "encoding", via the real
 * advanceActNowSession path -- never a hand-constructed session, so a
 * routing mistake in resolveNextStepForSession's own arc_urge_acceptance
 * cases would fail this walk, not just an isolated unit test of one
 * case. Mirrors arc/arcUrgeCapability.test.ts's own walkToEncoding
 * discipline.
 */
function walkToEncoding(): ActNowSessionState {
  let session = createArcUrgeAcceptanceSession(NOW);
  assert.equal(session.currentStep, "presence_rating");
  session = setPresenceRating(session, 3); // <=5, so the full presence sub-sequence is walked
  session = advanceActNowSession(session); // -> cut_thought
  session = advanceActNowSession(session); // presenceThoughtPresent still null -> widen_field
  assert.equal(session.currentStep, "widen_field");
  session = advanceActNowSession(session); // -> sound_awareness
  session = advanceActNowSession(session); // -> dwell_in_sensation -- never unpleasant_feeling_check/urge_body_mark; this mode has no negative-feeling concept at all any more
  assert.equal(session.currentStep, "dwell_in_sensation");
  session = advanceActNowSession(session); // -> acceptance, skipping choose_body_language entirely -- the body language here is FIXED, never chosen
  assert.equal(session.currentStep, "acceptance");
  session = advanceActNowSession(session); // -> dual_attention_sensations
  assert.equal(session.currentStep, "dual_attention_sensations");
  session = toggleSensationAttentionRegion(session, "pleasant", "scanChest", null);
  session = toggleSensationAttentionRegion(session, "unpleasant", "scanAbdomen", null);
  session = advanceActNowSession(session); // -> accepting_unpleasant_sensations
  assert.equal(session.currentStep, "accepting_unpleasant_sensations");
  session = advanceActNowSession(session); // -> regulation
  assert.equal(session.currentStep, "regulation");
  session = advanceActNowSession(session); // -> encoding (no mantra question for this mode, no second body-language question either)
  assert.equal(session.currentStep, "encoding");
  return session;
}

test("the redesigned full path reaches encoding with the FIXED mantra/body-language untouched throughout, and both independent pleasant/unpleasant region markings preserved", () => {
  const session = walkToEncoding();
  assert.equal(session.personalMantraId, ARC_ACCEPTANCE_FIXED_MANTRA_ID, "the mantra is never re-chosen or reset anywhere along this walk");
  assert.equal(session.personalMantraText, ARC_ACCEPTANCE_FIXED_MANTRA_TEXT);
  assert.deepEqual(session.selectedBodyLanguageOptionIds, [ARC_ACCEPTANCE_FIXED_BODY_LANGUAGE_OPTION_ID]);
  assert.deepEqual(session.pleasantSensationRegions, [{ region: "scanChest", side: null }]);
  assert.deepEqual(session.unpleasantSensationRegions, [{ region: "scanAbdomen", side: null }]);
  // Never set at all for this mode -- no negative-feeling/positive-feeling concept exists any more on this track.
  assert.equal(session.unpleasantFeelingChoice, null);
  assert.equal(session.unpleasantFeelingName, null);
  assert.equal(session.selectedFeeling, null);
  assert.equal(session.customFeelingText, null);
  assert.deepEqual(session.selectedPositiveBodyLanguageOptionIds, [], "the independent positive slot is never touched by this track any more -- the fixed body-language lives in the regulation slot instead");
});

test("encoding's own compassion-spreading ('spreading' sub-phase) and self-observation-from-outside imagery ('imagery' sub-phase) content for this mode, reusing the fixed regulation body-language and the generic resolveEncodingSpreadMantra resolver with a fixed 'חמלה' label -- no mantra_selection question, no empty content, unlike mode 'feel'", () => {
  const session = walkToEncoding();
  assert.equal(resolveEncodingSpreadMantra("חמלה"), "אתה שם לב לגוף ומאפשר לתחושת החמלה להתפשט בתוכו.");
  assert.equal(ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT, "אתה מתבונן בעצמך ובמצב שבו פעלת לפי הדחף, מהצד, ומעניק לעצמך חמלה וקבלה.");
  assert.notEqual(session.personalMantraText, "", "the circle's own mantra prop has something to show from the very first encoding render, never blank");
});

test("a presenceRating above 5 skips the entire presence sub-sequence but still reaches dwell_in_sensation directly, never unpleasant_feeling_check -- confirming resolveNextStepForSession's own 'never get stuck' discipline holds for this track's own redesigned graph too", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = setPresenceRating(session, 10);
  session = advanceActNowSession(session);
  assert.equal(session.currentStep, "dwell_in_sensation", "presence_rating's own >5 branch goes straight here for this mode, bypassing cut_thought/widen_field/sound_awareness AND unpleasant_feeling_check");
});

test("dual_attention_sensations's own marking is fully optional -- continuing with nothing marked at all still advances normally, same convention as every other region-marking step in this engine", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = setPresenceRating(session, 10);
  session = advanceActNowSession(session); // -> dwell_in_sensation
  session = advanceActNowSession(session); // -> acceptance
  session = advanceActNowSession(session); // -> dual_attention_sensations
  assert.equal(session.currentStep, "dual_attention_sensations");
  session = advanceActNowSession(session); // -> accepting_unpleasant_sensations, nothing marked
  assert.equal(session.currentStep, "accepting_unpleasant_sensations");
  assert.deepEqual(session.pleasantSensationRegions, []);
  assert.deepEqual(session.unpleasantSensationRegions, []);
});

test("toggleSensationAttentionRegion keeps the pleasant and unpleasant sets fully independent -- marking/unmarking one never touches the other, same plain present/absent toggle as toggleUrgeBodyMarkRegion", () => {
  let session = createArcUrgeAcceptanceSession(NOW);
  session = toggleSensationAttentionRegion(session, "pleasant", "scanChest", null);
  assert.deepEqual(session.pleasantSensationRegions, [{ region: "scanChest", side: null }]);
  assert.deepEqual(session.unpleasantSensationRegions, []);
  session = toggleSensationAttentionRegion(session, "unpleasant", "scanChest", null);
  assert.deepEqual(session.pleasantSensationRegions, [{ region: "scanChest", side: null }], "marking the SAME region as unpleasant too never removes it from pleasant -- the two sets are independent, not mutually exclusive");
  assert.deepEqual(session.unpleasantSensationRegions, [{ region: "scanChest", side: null }]);
  session = toggleSensationAttentionRegion(session, "pleasant", "scanChest", null);
  assert.deepEqual(session.pleasantSensationRegions, [], "a second tap on the same (kind, region, side) removes it");
  assert.deepEqual(session.unpleasantSensationRegions, [{ region: "scanChest", side: null }], "unaffected by removing it from the other set");
});
