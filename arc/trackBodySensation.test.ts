import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTrackBodySensation, normalizeTrackBodySensations } from "./trackBodySensation.ts";

test("normalizeTrackBodySensation: requires a non-blank label, trims strings, drops an invalid region", () => {
  const sensation = normalizeTrackBodySensation({ region: "scanChest", side: "left", label: "  לחץ  ", movementLabel: "  הצטמקות  " });
  assert.deepEqual(sensation, { region: "scanChest", side: "left", label: "לחץ", movementLabel: "הצטמקות" });

  assert.equal(normalizeTrackBodySensation({ label: "" }), null);
  assert.equal(normalizeTrackBodySensation({}), null);

  const noRegion = normalizeTrackBodySensation({ region: "not-a-real-region", side: "up", label: "לחץ" });
  assert.deepEqual(noRegion, { region: null, side: null, label: "לחץ", movementLabel: null });
});

test("normalizeTrackBodySensations: filters out malformed entries, keeps valid ones", () => {
  const result = normalizeTrackBodySensations([{ label: "לחץ" }, { label: "" }, "junk", null, { region: "scanChest", side: "right", label: "חום" }]);
  assert.deepEqual(result, [
    { region: null, side: null, label: "לחץ", movementLabel: null },
    { region: "scanChest", side: "right", label: "חום", movementLabel: null },
  ]);
});

test("normalizeTrackBodySensations: non-array input yields an empty list", () => {
  assert.deepEqual(normalizeTrackBodySensations(null), []);
  assert.deepEqual(normalizeTrackBodySensations(undefined), []);
});
