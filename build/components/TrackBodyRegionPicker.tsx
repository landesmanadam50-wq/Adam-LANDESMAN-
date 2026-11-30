/**
 * build/components/TrackBodyRegionPicker.tsx
 *
 * ARC Emotion / ARC Motivation personal-track settings task,
 * requirement 1: lets a trainee mark, per interfering emotion/difficulty
 * type, its own contraction and heaviness/closedness body regions, and at
 * the track level, the positive emotion's own supportive/opening regions
 * -- reusing the EXACT SAME body-animation infrastructure the live ARC
 * engine and ARC Addiction's own profile editor already use
 * (live/components/BodyMapMagnifier.tsx wrapping BodySilhouetteMap, and
 * the pure region-selection functions in arc/bodyScanSelection.ts), never
 * a new picker component or a second coordinate system.
 *
 * Colors mirror live/NewArcLiveScreen.tsx's own body_scan_contraction/
 * body_scan_heaviness/body_scan_closedness/body_scan_opening_region
 * screens verbatim (those constants are private to that file, so the
 * same literal hex values are repeated here -- a color choice, not
 * duplicated logic).
 */

import { Text, View } from "react-native";

import {
  resolveBodyScanContractionState,
  resolveBodyScanHeavinessState,
  resolveBodyScanOpeningRole,
  toggleBodyScanClosedness,
  toggleBodyScanContraction,
  toggleBodyScanHeaviness,
  cycleSupportiveOnlyOpening,
} from "../../arc/bodyScanSelection.ts";
import type { BodyScanContractionSelection, BodyScanHeavinessSelection, BodyScanOpeningSelection } from "../../arc/bodyScanSelection.ts";
import BodyMapMagnifier from "../../live/components/BodyMapMagnifier.tsx";
import { arcAddictionStyles as styles } from "../../live/components/arcAddictionStyles.ts";

const CONTRACTION_SELECTED_COLOR = "#D32F2F";
const HEAVINESS_CLOSEDNESS_SELECTED_COLOR = "#1A237E";
const OPENING_SUPPORTIVE_SELECTED_COLOR = "#1565C0";

export function InterfererBodyRegionPicker({
  contractionRegions,
  heavinessRegions,
  onContractionChange,
  onHeavinessChange,
}: {
  contractionRegions: BodyScanContractionSelection[];
  heavinessRegions: BodyScanHeavinessSelection[];
  onContractionChange: (next: BodyScanContractionSelection[]) => void;
  onHeavinessChange: (next: BodyScanHeavinessSelection[]) => void;
}) {
  return (
    <View>
      <Text style={styles.cardRow}>איפה בגוף מורגש הכיווץ?</Text>
      <BodyMapMagnifier
        selectedColor={CONTRACTION_SELECTED_COLOR}
        isSelected={(region, side) => resolveBodyScanContractionState(contractionRegions, region, side) === "contraction"}
        onToggle={(region, side) => onContractionChange(toggleBodyScanContraction(contractionRegions, region, side))}
      />
      <Text style={styles.cardRow}>איפה מורגשת כבדות?</Text>
      <BodyMapMagnifier
        selectedColor={HEAVINESS_CLOSEDNESS_SELECTED_COLOR}
        isSelected={(region, side) => {
          const current = resolveBodyScanHeavinessState(heavinessRegions, region, side);
          return current === "heaviness" || current === "heaviness_and_closedness";
        }}
        onToggle={(region, side) => onHeavinessChange(toggleBodyScanHeaviness(heavinessRegions, region, side))}
      />
      <Text style={styles.cardRow}>איפה מורגשת סגירות?</Text>
      <BodyMapMagnifier
        selectedColor={HEAVINESS_CLOSEDNESS_SELECTED_COLOR}
        isSelected={(region, side) => {
          const current = resolveBodyScanHeavinessState(heavinessRegions, region, side);
          return current === "closedness" || current === "heaviness_and_closedness";
        }}
        onToggle={(region, side) => onHeavinessChange(toggleBodyScanClosedness(heavinessRegions, region, side))}
      />
    </View>
  );
}

/**
 * Track-level, tied to the positive emotion -- no preceding contraction
 * step exists here (unlike the live engine's own body_scan_opening_region,
 * which only offers Blue to regions NOT already Red/Green from an earlier
 * screen), so this always passes an empty contractionSelections array
 * into cycleSupportiveOnlyOpening -- the exact precedent
 * arc/bodyScanSelection.ts already defines for a standalone Blue-only
 * picker with no contraction data of its own (Shortened ARC's own
 * supportive_area_select screen uses the same call shape).
 */
export function SupportiveOpeningRegionPicker({
  openingRegions,
  onChange,
}: {
  openingRegions: BodyScanOpeningSelection[];
  onChange: (next: BodyScanOpeningSelection[]) => void;
}) {
  return (
    <View>
      <Text style={styles.cardRow}>אזורי תמיכה בגוף הקשורים לרגש החיובי</Text>
      <BodyMapMagnifier
        selectedColor={OPENING_SUPPORTIVE_SELECTED_COLOR}
        isSelected={(region, side) => resolveBodyScanOpeningRole(openingRegions, region, side) === "opening_and_supportive"}
        onToggle={(region, side) => onChange(cycleSupportiveOnlyOpening([], openingRegions, region, side))}
      />
    </View>
  );
}
