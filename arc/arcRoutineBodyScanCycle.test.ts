import test from "node:test";
import assert from "node:assert/strict";

import {
  ARC_ROUTINE_BODY_SCAN_REGIONS,
  resolveArcRoutineBodyScanRegionAtElapsed,
  resolveArcRoutineBodyScanStepDurationSeconds,
} from "./arcRoutineBodyScanCycle.ts";

test("ARC_ROUTINE_BODY_SCAN_REGIONS has exactly the 10 curated head-to-toe regions, in order", () => {
  assert.deepEqual(ARC_ROUTINE_BODY_SCAN_REGIONS, [
    "scanNeck",
    "scanShoulders",
    "scanChest",
    "upperBack",
    "lowerBack",
    "scanArms",
    "palms",
    "scanAbdomen",
    "thighs",
    "feet",
  ]);
});

test("resolveArcRoutineBodyScanStepDurationSeconds divides the total adjustable duration evenly across all 10 regions", () => {
  assert.equal(resolveArcRoutineBodyScanStepDurationSeconds(5), 30);
  assert.equal(resolveArcRoutineBodyScanStepDurationSeconds(1), 6);
});

test("resolveArcRoutineBodyScanRegionAtElapsed walks forward through the regions as elapsed time increases", () => {
  // 5 minutes total -> 30s per region. scanNeck is a midline region (one side-less key); scanShoulders is paired.
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(0, 5), [{ region: "scanNeck", side: null }]);
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(29, 5), [{ region: "scanNeck", side: null }]);
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(30, 5), [{ region: "scanShoulders", side: "left" }, { region: "scanShoulders", side: "right" }]);
});

test("resolveArcRoutineBodyScanRegionAtElapsed: a midline region resolves to one side-less key", () => {
  // scanChest is the 3rd region (index 2) -- at 5 minutes total, that's [60, 90) seconds.
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(60, 5), [{ region: "scanChest", side: null }]);
});

test("resolveArcRoutineBodyScanRegionAtElapsed clamps to the LAST region once elapsed time exceeds the total duration -- never throws, never wraps", () => {
  const last = resolveArcRoutineBodyScanRegionAtElapsed(10_000, 5);
  assert.deepEqual(last, [{ region: "feet", side: "left" }, { region: "feet", side: "right" }]);
});

test("resolveArcRoutineBodyScanRegionAtElapsed never crashes on a zero or negative total duration -- safely resolves to the first region", () => {
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(0, 0), [{ region: "scanNeck", side: null }]);
  assert.deepEqual(resolveArcRoutineBodyScanRegionAtElapsed(5, -1), [{ region: "scanNeck", side: null }]);
});
