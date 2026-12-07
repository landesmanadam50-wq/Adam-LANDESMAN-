import test from "node:test";
import assert from "node:assert/strict";

import {
  findSelfAcceptanceFeelingByKey,
  resolveSelfAcceptanceFeelingLabel,
  resolveSelfAcceptanceFeelingMantra,
  SELF_ACCEPTANCE_FEELINGS,
} from "./selfAcceptanceFeelingCatalog.ts";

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
  const selfCompassion = findSelfAcceptanceFeelingByKey("self_compassion");
  assert.equal(selfCompassion?.label, "חמלה עצמית");
  assert.equal(selfCompassion?.mantra, "אתה מאפשר לעצמך לגלות חמלה כלפי עצמך");
  const hope = findSelfAcceptanceFeelingByKey("hope");
  assert.equal(hope?.label, "תקווה");
  assert.equal(hope?.mantra, "אתה מאפשר לעצמך להרגיש תקווה");
});

test("findSelfAcceptanceFeelingByKey finds a known key, and returns null for an unknown key or null", () => {
  assert.equal(findSelfAcceptanceFeelingByKey("self_acceptance")?.label, "קבלה עצמית");
  assert.equal(findSelfAcceptanceFeelingByKey("not-a-real-key"), null);
  assert.equal(findSelfAcceptanceFeelingByKey(null), null);
});

test("resolveSelfAcceptanceFeelingMantra: a known key wins outright, custom text gets a generic template, empty input resolves to an empty string -- mirroring resolveCapabilityFeelingMantra's own discipline exactly", () => {
  assert.equal(resolveSelfAcceptanceFeelingMantra("self_acceptance", null), "אתה מאפשר לעצמך לקבל את עצמך");
  assert.equal(resolveSelfAcceptanceFeelingMantra(null, "רכות כלפי עצמי"), "אתה מאפשר לעצמך להרגיש רכות כלפי עצמי");
  assert.equal(resolveSelfAcceptanceFeelingMantra(null, null), "");
  assert.equal(resolveSelfAcceptanceFeelingMantra(null, "   "), "");
});

test("resolveSelfAcceptanceFeelingLabel: a known key's own label wins outright, trimmed custom text otherwise, empty string when neither -- mirroring resolveCapabilityFeelingLabel's own discipline exactly", () => {
  assert.equal(resolveSelfAcceptanceFeelingLabel("gentleness", null), "עדינות");
  assert.equal(resolveSelfAcceptanceFeelingLabel(null, "  רכות  "), "רכות");
  assert.equal(resolveSelfAcceptanceFeelingLabel(null, null), "");
  assert.equal(resolveSelfAcceptanceFeelingLabel("not-a-real-key", null), "");
});
