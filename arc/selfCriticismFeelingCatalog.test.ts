import test from "node:test";
import assert from "node:assert/strict";
import { SELF_CRITICISM_FEELINGS } from "./selfCriticismFeelingCatalog.ts";

test("SELF_CRITICISM_FEELINGS is a non-empty, deduplicated list of {key, label} entries, mirroring UNPLEASANT_FEELINGS's own exact shape", () => {
  assert.ok(SELF_CRITICISM_FEELINGS.length > 0);
  const keys = SELF_CRITICISM_FEELINGS.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  for (const entry of SELF_CRITICISM_FEELINGS) {
    assert.ok(entry.key.length > 0);
    assert.ok(entry.label.length > 0);
  }
});

test("SELF_CRITICISM_FEELINGS has the 7 feelings from the spec", () => {
  assert.equal(SELF_CRITICISM_FEELINGS.length, 7);
  assert.deepEqual(
    SELF_CRITICISM_FEELINGS.map((entry) => entry.label),
    ["אשמה", "בושה", "ביקורת עצמית", "אכזבה מעצמי", "כעס על עצמי", "חרטה", "תסכול"]
  );
});
