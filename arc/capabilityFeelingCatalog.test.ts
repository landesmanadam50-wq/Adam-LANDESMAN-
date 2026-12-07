import test from "node:test";
import assert from "node:assert/strict";

import { CAPABILITY_FEELINGS, findCapabilityFeelingByKey, resolveCapabilityFeelingLabel, resolveCapabilityFeelingMantra } from "./capabilityFeelingCatalog.ts";

test("CAPABILITY_FEELINGS has the 8 feelings from the spec, each with a unique key", () => {
  assert.equal(CAPABILITY_FEELINGS.length, 8);
  const keys = CAPABILITY_FEELINGS.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  assert.deepEqual(
    CAPABILITY_FEELINGS.map((entry) => entry.label),
    ["מסוגלות", "ביטחון עצמי", "נחישות", "שליטה עצמית", "סבלנות", "אומץ", "יציבות", "חופש בחירה"]
  );
});

test("findCapabilityFeelingByKey finds a known key, and returns null for an unknown key or null", () => {
  assert.equal(findCapabilityFeelingByKey("self_efficacy")?.label, "מסוגלות");
  assert.equal(findCapabilityFeelingByKey("not-a-real-key"), null);
  assert.equal(findCapabilityFeelingByKey(null), null);
});

test("resolveCapabilityFeelingMantra: a known key wins outright, custom text gets a generic template, empty input resolves to an empty string -- mirroring resolveSupportiveFeelingMantra's own discipline exactly", () => {
  assert.equal(resolveCapabilityFeelingMantra("self_efficacy", null), "אתה מאפשר לעצמך להרגיש מסוגל");
  assert.equal(resolveCapabilityFeelingMantra(null, "רוגע פנימי"), "אתה מאפשר לעצמך להרגיש רוגע פנימי");
  assert.equal(resolveCapabilityFeelingMantra(null, null), "");
  assert.equal(resolveCapabilityFeelingMantra(null, "   "), "");
});

test("resolveCapabilityFeelingLabel: a known key's own label wins outright, trimmed custom text otherwise, empty string when neither -- mirroring resolveSupportiveFeelingLabel's own discipline exactly, and critically NEVER falling back to '' for a real catalog key just because it isn't a SUPPORTIVE_FEELINGS member", () => {
  assert.equal(resolveCapabilityFeelingLabel("self_efficacy", null), "מסוגלות");
  assert.equal(resolveCapabilityFeelingLabel(null, "  רוגע פנימי  "), "רוגע פנימי");
  assert.equal(resolveCapabilityFeelingLabel(null, null), "");
  assert.equal(resolveCapabilityFeelingLabel("not-a-real-key", null), "");
});
