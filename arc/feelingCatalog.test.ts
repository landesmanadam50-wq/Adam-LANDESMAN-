import test from "node:test";
import assert from "node:assert/strict";
import {
  CAPABILITY_FEELINGS,
  SELF_ACCEPTANCE_FEELINGS,
  SUPPORTIVE_FEELINGS,
  findFeelingByKey,
  findSupportiveFeelingByLabel,
  resolveEncodingSpreadMantra,
  resolveFeelingLabel,
  resolveFeelingMantra,
  resolveSecondPersonFeelingStatement,
} from "./feelingCatalog.ts";

test("the supportive catalog has exactly 17 entries, each with a non-empty key, label, mantra, and secondPersonStatement -- every one second-person ('אתה...')", () => {
  assert.equal(SUPPORTIVE_FEELINGS.length, 17);
  for (const entry of SUPPORTIVE_FEELINGS) {
    assert.ok(entry.key.length > 0);
    assert.ok(entry.label.length > 0);
    assert.ok(entry.mantra.startsWith("אתה"), `mantra for ${entry.label} must be second-person ("אתה...")`);
    assert.ok(entry.secondPersonStatement.startsWith("אתה"), `secondPersonStatement for ${entry.label} must be second-person ("אתה...")`);
  }
});

test("every supportive catalog key resolves to its exact table secondPersonStatement via resolveSecondPersonFeelingStatement", () => {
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

test("every supportive catalog key resolves to its exact table mantra via resolveFeelingMantra", () => {
  for (const entry of SUPPORTIVE_FEELINGS) {
    assert.equal(resolveFeelingMantra("supportive", entry.key, null), entry.mantra);
  }
});

test("a specific, user-specified example: מסוגלות resolves to 'אתה מאפשר לעצמך להרגיש שאתה מסוגל'", () => {
  assert.equal(resolveFeelingMantra("supportive", "capability", null), "אתה מאפשר לעצמך להרגיש שאתה מסוגל");
});

test("custom text with no matching catalog key falls back to the generic second-person template", () => {
  assert.equal(resolveFeelingMantra("supportive", null, "חדווה"), "אתה מאפשר לעצמך להרגיש חדווה");
  assert.equal(resolveFeelingMantra("supportive", "not-a-real-key", "חדווה"), "אתה מאפשר לעצמך להרגיש חדווה");
});

test("resolveFeelingMantra returns an empty string, never throws, when neither a key nor custom text is set", () => {
  assert.equal(resolveFeelingMantra("supportive", null, null), "");
  assert.equal(resolveFeelingMantra("supportive", null, "   "), "");
});

test("resolveFeelingLabel returns the catalog label for a known key, or the trimmed custom text otherwise", () => {
  assert.equal(resolveFeelingLabel("supportive", "calm", null), "רוגע");
  assert.equal(resolveFeelingLabel("supportive", null, "  חדווה  "), "חדווה");
});

test("findFeelingByKey/findSupportiveFeelingByLabel return null for an unknown value, never throw", () => {
  assert.equal(findFeelingByKey("supportive", "nope"), null);
  assert.equal(findFeelingByKey("supportive", null), null);
  assert.equal(findSupportiveFeelingByLabel("nope"), null);
  assert.equal(findSupportiveFeelingByLabel(null), null);
});

test("resolveEncodingSpreadMantra defaults to the combined 'אתה שם לב לגוף ומאפשר לתחושת ה<label> להתפשט בתוכו.' sentence for every single-word label", () => {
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

test("CAPABILITY_FEELINGS has the 8 feelings from the spec, each with a unique key", () => {
  assert.equal(CAPABILITY_FEELINGS.length, 8);
  const keys = CAPABILITY_FEELINGS.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  assert.deepEqual(
    CAPABILITY_FEELINGS.map((entry) => entry.label),
    ["מסוגלות", "ביטחון עצמי", "נחישות", "שליטה עצמית", "סבלנות", "אומץ", "יציבות", "חופש בחירה"]
  );
});

test("findFeelingByKey('capability', ...) finds a known key, and returns null for an unknown key or null", () => {
  assert.equal(findFeelingByKey("capability", "self_efficacy")?.label, "מסוגלות");
  assert.equal(findFeelingByKey("capability", "not-a-real-key"), null);
  assert.equal(findFeelingByKey("capability", null), null);
});

test("resolveFeelingMantra('capability', ...): a known key wins outright, custom text gets a generic template, empty input resolves to an empty string -- mirroring the supportive catalog's own discipline exactly", () => {
  assert.equal(resolveFeelingMantra("capability", "self_efficacy", null), "אתה מאפשר לעצמך להרגיש מסוגל");
  assert.equal(resolveFeelingMantra("capability", null, "רוגע פנימי"), "אתה מאפשר לעצמך להרגיש רוגע פנימי");
  assert.equal(resolveFeelingMantra("capability", null, null), "");
  assert.equal(resolveFeelingMantra("capability", null, "   "), "");
});

test("resolveFeelingLabel('capability', ...): a known key's own label wins outright, trimmed custom text otherwise, empty string when neither -- critically NEVER falling back to '' for a real catalog key just because it isn't a SUPPORTIVE_FEELINGS member", () => {
  assert.equal(resolveFeelingLabel("capability", "self_efficacy", null), "מסוגלות");
  assert.equal(resolveFeelingLabel("capability", null, "  רוגע פנימי  "), "רוגע פנימי");
  assert.equal(resolveFeelingLabel("capability", null, null), "");
  assert.equal(resolveFeelingLabel("capability", "not-a-real-key", null), "");
});

test("SELF_ACCEPTANCE_FEELINGS has the 8 feelings from the spec, each with a unique key", () => {
  assert.equal(SELF_ACCEPTANCE_FEELINGS.length, 8);
  const keys = SELF_ACCEPTANCE_FEELINGS.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  assert.deepEqual(
    SELF_ACCEPTANCE_FEELINGS.map((entry) => entry.label),
    ["חמלה עצמית", "קבלה עצמית", "אהבה עצמית", "סבלנות עצמית", "הבנה עצמית", "סליחה עצמית", "עדינות", "תקווה"]
  );
});

test("self_compassion and hope deliberately reuse the EXACT same key/label/mantra as their SUPPORTIVE_FEELINGS counterparts -- the identical concept via a second, independent catalog", () => {
  const selfCompassion = findFeelingByKey("selfAcceptance", "self_compassion");
  assert.equal(selfCompassion?.label, "חמלה עצמית");
  assert.equal(selfCompassion?.mantra, "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך");
  const hope = findFeelingByKey("selfAcceptance", "hope");
  assert.equal(hope?.label, "תקווה");
  assert.equal(hope?.mantra, "אתה מאפשר לעצמך להרגיש תקווה");
});

test("findFeelingByKey('selfAcceptance', ...) finds a known key, and returns null for an unknown key or null", () => {
  assert.equal(findFeelingByKey("selfAcceptance", "self_acceptance")?.label, "קבלה עצמית");
  assert.equal(findFeelingByKey("selfAcceptance", "not-a-real-key"), null);
  assert.equal(findFeelingByKey("selfAcceptance", null), null);
});

test("resolveFeelingMantra('selfAcceptance', ...): a known key wins outright, custom text gets a generic template, empty input resolves to an empty string -- mirroring the capability catalog's own discipline exactly", () => {
  assert.equal(resolveFeelingMantra("selfAcceptance", "self_acceptance", null), "אתה מאפשר לעצמך לקבל את עצמך");
  assert.equal(resolveFeelingMantra("selfAcceptance", null, "רכות כלפי עצמי"), "אתה מאפשר לעצמך להרגיש רכות כלפי עצמי");
  assert.equal(resolveFeelingMantra("selfAcceptance", null, null), "");
  assert.equal(resolveFeelingMantra("selfAcceptance", null, "   "), "");
});

test("resolveFeelingLabel('selfAcceptance', ...): a known key's own label wins outright, trimmed custom text otherwise, empty string when neither -- mirroring the capability catalog's own discipline exactly", () => {
  assert.equal(resolveFeelingLabel("selfAcceptance", "gentleness", null), "עדינות");
  assert.equal(resolveFeelingLabel("selfAcceptance", null, "  רכות  "), "רכות");
  assert.equal(resolveFeelingLabel("selfAcceptance", null, null), "");
  assert.equal(resolveFeelingLabel("selfAcceptance", "not-a-real-key", null), "");
});

test("the three catalogs are fully independent -- a key unique to one never resolves against another", () => {
  assert.equal(findFeelingByKey("supportive", "self_efficacy"), null);
  assert.equal(findFeelingByKey("capability", "calm"), null);
  assert.equal(findFeelingByKey("selfAcceptance", "self_efficacy"), null);
});
