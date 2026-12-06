import test from "node:test";
import assert from "node:assert/strict";
import { UNPLEASANT_FEELINGS } from "./unpleasantFeelingCatalog.ts";

test("UNPLEASANT_FEELINGS is a non-empty, deduplicated list of {key, label} entries", () => {
  assert.ok(UNPLEASANT_FEELINGS.length > 0);
  const keys = UNPLEASANT_FEELINGS.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  for (const entry of UNPLEASANT_FEELINGS) {
    assert.ok(entry.key.length > 0);
    assert.ok(entry.label.length > 0);
  }
});
