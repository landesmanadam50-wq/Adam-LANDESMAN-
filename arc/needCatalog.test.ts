import test from "node:test";
import assert from "node:assert/strict";

import { findNeedByKey, NEED_CATALOG, NEED_GENERAL_KEY, resolveNeedKey, resolveNeedLabel } from "./needCatalog.ts";

test("NEED_CATALOG has the 9 needs from the spec, each with a unique key", () => {
  assert.equal(NEED_CATALOG.length, 9);
  const keys = NEED_CATALOG.map((entry) => entry.key);
  assert.equal(new Set(keys).size, keys.length, "every key must be unique");
  assert.deepEqual(
    NEED_CATALOG.map((entry) => entry.label),
    ["הנאה", "גירוי", "עניין", "רוגע", "הקלה", "מנוחה", "ביטחון", "שחרור מתח", "תחושת שליטה"]
  );
});

test("findNeedByKey finds a known key, and returns null for an unknown key or null", () => {
  assert.deepEqual(findNeedByKey("calm"), { key: "calm", label: "רוגע" });
  assert.equal(findNeedByKey("not-a-real-key"), null);
  assert.equal(findNeedByKey(null), null);
});

test("resolveNeedKey prefers a known catalog key, falls back to trimmed custom text, falls back to the general bucket", () => {
  assert.equal(resolveNeedKey("calm", "something else"), "calm");
  assert.equal(resolveNeedKey(null, "  משהו אחר  "), "משהו אחר");
  assert.equal(resolveNeedKey(null, "   "), NEED_GENERAL_KEY);
  assert.equal(resolveNeedKey(null, null), NEED_GENERAL_KEY);
  assert.equal(resolveNeedKey("not-a-real-key", "משהו אחר"), "משהו אחר", "an unknown catalog key falls through to custom text, never used as the key itself");
});

test("resolveNeedLabel shows the catalog label for a known key, or the trimmed custom text otherwise", () => {
  assert.equal(resolveNeedLabel("calm", null), "רוגע");
  assert.equal(resolveNeedLabel(null, "  משהו אחר  "), "משהו אחר");
  assert.equal(resolveNeedLabel(null, null), "");
});
