/**
 * arc/arcRoutineBodyScanCycle.ts
 *
 * ARC Routine task, section 8 ("body scan"): "gradually shift
 * attention across body regions... keep the point and circle...
 * duration must be adjustable." A curated, head-to-toe 10-region
 * list (a deliberately smaller, coarser set than arc/bodyScanRegions.ts's
 * own full 26-region catalog, since this scan is a passive, gradual
 * attention sweep -- not an interactive per-region selection step) --
 * the caller divides the trainee's own adjustable total duration
 * (arc/adjustableTimerDuration.ts) evenly across these 10 regions and
 * feeds the CURRENT one, at any elapsed moment, into
 * live/components/ArcBodyMantraCircle.tsx's existing `closureRegions`
 * prop -- the exact SAME static, blue, zero-movement rendering path
 * every other closure-region highlight already uses
 * (arc/arcBodyMantraCircleLogic.ts's resolveBodyMantraShapeAppearance),
 * so this never needs its own new color/movement logic at all.
 *
 * Pure, no React, no timers of its own -- the caller (Stage 3's
 * live/ArcRoutineFlowScreen.tsx) owns the actual clock tick; this
 * module only ever answers "given this many elapsed seconds, which
 * region is current."
 */

import type { RegionSideKey } from "./arcBodyMantraCircleLogic.ts";
import { isBodyScanRegionPaired } from "./bodyScanRegions.ts";
import type { BodyScanRegion } from "./bodyScanRegions.ts";

export const ARC_ROUTINE_BODY_SCAN_REGIONS: readonly BodyScanRegion[] = [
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
];

/** Divides the trainee's own adjustable total duration evenly across every region in the curated list above. */
export function resolveArcRoutineBodyScanStepDurationSeconds(totalMinutes: number): number {
  return (totalMinutes * 60) / ARC_ROUTINE_BODY_SCAN_REGIONS.length;
}

/** A paired region (arc/bodyScanRegions.ts's own isBodyScanRegionPaired) highlights BOTH sides at once -- the scan sweeps through the region as a whole, never asking the trainee to separately attend to one side before the other. A midline region resolves to its single, side-less key. */
function resolveRegionSideKeys(region: BodyScanRegion): RegionSideKey[] {
  if (isBodyScanRegionPaired(region)) return [{ region, side: "left" }, { region, side: "right" }];
  return [{ region, side: null }];
}

/**
 * The region(s) current attention should rest on at `elapsedSeconds`
 * into a scan of `totalMinutes`. Clamped to the LAST region once the
 * whole duration has elapsed (never wraps past the end, and never
 * throws on a zero/negative duration -- both safely resolve to the
 * first region instead of dividing by zero).
 */
export function resolveArcRoutineBodyScanRegionAtElapsed(elapsedSeconds: number, totalMinutes: number): RegionSideKey[] {
  const stepDurationSeconds = resolveArcRoutineBodyScanStepDurationSeconds(totalMinutes);
  if (!(stepDurationSeconds > 0)) return resolveRegionSideKeys(ARC_ROUTINE_BODY_SCAN_REGIONS[0]);
  const index = Math.min(ARC_ROUTINE_BODY_SCAN_REGIONS.length - 1, Math.max(0, Math.floor(elapsedSeconds / stepDurationSeconds)));
  return resolveRegionSideKeys(ARC_ROUTINE_BODY_SCAN_REGIONS[index]);
}
