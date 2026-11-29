/**
 * arc/trackBodySensation.ts
 *
 * The one labeled-body-sensation shape shared by arc/emotionTrack.ts
 * (interfering/supportive sensations) and arc/motivationTrack.ts
 * (hindering/supportive sensations) -- kept in its own tiny module so
 * neither track type depends on the other for a shared shape.
 *
 * Mirrors arc/arcAddiction.ts's AddictionSupportiveSensation shape so
 * every personal-track sensation stays consistent with the existing
 * body-map region/side vocabulary used throughout ARC.
 */

import type { BodyScanRegion } from "./bodyScanRegions.ts";
import { BODY_SCAN_ALL_REGIONS } from "./bodyScanRegions.ts";
import type { BodyScanSide } from "./bodyScanSelection.ts";

export interface TrackBodySensation {
  region: BodyScanRegion | null;
  side: BodyScanSide;
  label: string;
  movementLabel: string | null;
}

function isBodyScanRegion(value: unknown): value is BodyScanRegion {
  return typeof value === "string" && (BODY_SCAN_ALL_REGIONS as string[]).includes(value);
}

function normalizeSide(value: unknown): BodyScanSide {
  return value === "left" || value === "right" ? value : null;
}

export function normalizeTrackBodySensation(raw: unknown): TrackBodySensation | null {
  const value = (raw ?? {}) as Partial<TrackBodySensation>;
  if (typeof value.label !== "string" || value.label.trim().length === 0) return null;
  return {
    region: isBodyScanRegion(value.region) ? value.region : null,
    side: normalizeSide(value.side),
    label: value.label.trim(),
    movementLabel: typeof value.movementLabel === "string" && value.movementLabel.trim().length > 0 ? value.movementLabel.trim() : null,
  };
}

export function normalizeTrackBodySensations(raw: unknown): TrackBodySensation[] {
  return Array.isArray(raw) ? raw.map(normalizeTrackBodySensation).filter((entry): entry is TrackBodySensation => entry !== null) : [];
}
