import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTIVE_FEELINGS,
  findSupportiveFeelingByKey,
  findSupportiveFeelingByLabel,
  resolveEncodingSpreadMantra,
  resolveSecondPersonFeelingStatement,
  resolveSupportiveFeelingLabel,
  resolveSupportiveFeelingMantra,
} from "./supportiveFeelingCatalog.ts";

test("the catalog has exactly 17 entries, each with a non-empty key, label, mantra, and secondPersonStatement -- every one second-person ('אתה...')", () => {
  assert.equal(SUPPORTIVE_FEELINGS.length, 17);
  for (const entry of SUPPORTIVE_FEELINGS) {
    assert.ok(entry.key.length > 0);
    assert.ok(entry.label.length > 0);
    assert.ok(entry.mantra.startsWith("אתה"), `mantra for ${entry.label} must be second-person ("אתה...")`);
    assert.ok(entry.secondPersonStatement.startsWith("אתה"), `secondPersonStatement for ${entry.label} must be second-person ("אתה...")`);
  }
});

test("every catalog key resolves to its exact table secondPersonStatement via resolveSecondPersonFeelingStatement", () => {
  for (const entry of SUPPORTIVE_FEELINGS) {
    assert.equal(resolveSecondPersonFeelingStatement(entry.key, null), entry.secondPersonStatement);
  }
});

test("the user's own worked example: confidence resolves to 'אתה מרגיש ביטחון.'", () => {
  assert.equal(resolveSecondPersonFeelingStatement("confidence", null), "אתה מרגיש ביטחון.");
});

test("resolveSecondPersonFeelingStatement falls back to a generic second-person template for custom text, and to an empty string when neither is set", () => {
  assert.equal(resolveSecondPersonFeelingStatement(null, "חדווה"), "אתה מרגיש חדווה.");
  assert.equal(resolveSecondPersonFeelingStatement("not-a-real-key", "חדווה"), "אתה מרגיש חדווה.");
  assert.equal(resolveSecondPersonFeelingStatement(null, null), "");
  assert.equal(resolveSecondPersonFeelingStatement(null, "   "), "");
});

test("every catalog key resolves to its exact table mantra via resolveSupportiveFeelingMantra", () => {
  for (const entry of SUPPORTIVE_FEELINGS) {
    assert.equal(resolveSupportiveFeelingMantra(entry.key, null), entry.mantra);
  }
});

test("a specific, user-specified example: מסוגלות resolves to 'אתה מאפשר לעצמך להרגיש שאתה מסוגל'", () => {
  assert.equal(resolveSupportiveFeelingMantra("capability", null), "אתה מאפשר לעצמך להרגיש שאתה מסוגל");
});

test("custom text with no matching catalog key falls back to the generic second-person template", () => {
  assert.equal(resolveSupportiveFeelingMantra(null, "חדווה"), "אתה מאפשר לעצמך להרגיש חדווה");
  assert.equal(resolveSupportiveFeelingMantra("not-a-real-key", "חדווה"), "אתה מאפשר לעצמך להרגיש חדווה");
});

test("resolveSupportiveFeelingMantra returns an empty string, never throws, when neither a key nor custom text is set", () => {
  assert.equal(resolveSupportiveFeelingMantra(null, null), "");
  assert.equal(resolveSupportiveFeelingMantra(null, "   "), "");
});

test("resolveSupportiveFeelingLabel returns the catalog label for a known key, or the trimmed custom text otherwise", () => {
  assert.equal(resolveSupportiveFeelingLabel("calm", null), "רוגע");
  assert.equal(resolveSupportiveFeelingLabel(null, "  חדווה  "), "חדווה");
});

test("findSupportiveFeelingByKey/ByLabel return null for an unknown value, never throw", () => {
  assert.equal(findSupportiveFeelingByKey("nope"), null);
  assert.equal(findSupportiveFeelingByKey(null), null);
  assert.equal(findSupportiveFeelingByLabel("nope"), null);
  assert.equal(findSupportiveFeelingByLabel(null), null);
});

test("ARC Method Upgrade task, Part B: resolveEncodingSpreadMantra defaults to the combined 'אתה שם לב לגוף ומאפשר לתחושת ה<label> להתפשט בתוכו.' sentence for every single-word label", () => {
  assert.equal(resolveEncodingSpreadMantra("רוגע"), "אתה שם לב לגוף ומאפשר לתחושת הרוגע להתפשט בתוכו.");
  assert.equal(resolveEncodingSpreadMantra("אומץ"), "אתה שם לב לגוף ומאפשר לתחושת האומץ להתפשט בתוכו.");
  assert.equal(resolveEncodingSpreadMantra("התלהבות"), "אתה שם לב לגוף ומאפשר לתחושת ההתלהבות להתפשט בתוכו.");
});

test("resolveEncodingSpreadMantra overrides the two-word 'חמלה עצמית' label so the definite article lands on both words", () => {
  assert.equal(resolveEncodingSpreadMantra("חמלה עצמית"), "אתה שם לב לגוף ומאפשר לתחושת החמלה העצמית להתפשט בתוכו.");
});

test("resolveEncodingSpreadMantra returns an empty string for an empty label, never throws", () => {
  assert.equal(resolveEncodingSpreadMantra(""), "");
  assert.equal(resolveEncodingSpreadMantra("   "), "");
});
