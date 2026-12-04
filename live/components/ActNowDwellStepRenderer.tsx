import { Pressable, Text, View, StyleSheet } from "react-native";

import type { BodyScanContractionSelection } from "../../arc/bodyScanSelection.ts";
import type { BodyScanSide } from "../../arc/bodyScanSelection.ts";
import type { BodyScanRegion } from "../../arc/bodyScanRegions.ts";
import { getActNowDwellTimerStatus } from "../../arc/actNowDwellTimer.ts";
import type { ActNowDwellTimerRun } from "../../arc/actNowDwellTimer.ts";
import BodyMapMagnifier from "./BodyMapMagnifier.tsx";
import TimerDurationStepper from "./TimerDurationStepper.tsx";

/**
 * live/components/ActNowDwellStepRenderer.tsx
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3: a
 * pure extraction of live/ActNowFlowScreen.tsx's own former
 * renderDwellInSensation() -- byte-for-byte the same JSX/logic, just
 * taking everything it used to read/call off the screen's own closure
 * as explicit props instead. Exists so a later stage's ARC Behaviour
 * builder/playback screen can render the EXACT same dwell_in_sensation
 * UI Need ARC already has, without duplicating this logic.
 */
export interface ActNowDwellStepRendererProps {
  instruction: string;
  contractionRegions: BodyScanContractionSelection[];
  onToggleContractionRegion: (region: BodyScanRegion, side: BodyScanSide) => void;
  dwellTimerRun: ActNowDwellTimerRun | null;
  now: number;
  dwellDurationMinutes: number;
  onIncrementDwellDuration: () => void;
  onDecrementDwellDuration: () => void;
  onStartDwellTimer: () => void;
  onPauseDwellTimer: () => void;
  onResumeDwellTimer: () => void;
  /** The ONE way out of this step -- both the ordinary "המשך" button and the explicit "דלג לשלב הבא" skip call this directly (they are the same action; the timer is purely a pacing aid, never a gate). */
  onAdvance: () => void;
}

export default function ActNowDwellStepRenderer({
  instruction,
  contractionRegions,
  onToggleContractionRegion,
  dwellTimerRun,
  now,
  dwellDurationMinutes,
  onIncrementDwellDuration,
  onDecrementDwellDuration,
  onStartDwellTimer,
  onPauseDwellTimer,
  onResumeDwellTimer,
  onAdvance,
}: ActNowDwellStepRendererProps) {
  const dwellStatus = dwellTimerRun ? getActNowDwellTimerStatus(dwellTimerRun, now) : null;
  return (
    <View style={styles.stepBlock}>
      <Text style={styles.prompt}>{instruction}</Text>
      <Text style={styles.hint}>אפשר לסמן אזורים מכווצים, או להמשיך בלי לסמן.</Text>
      <BodyMapMagnifier
        selectedColor="#D32F2F"
        isSelected={(region, side) => contractionRegions.some((entry) => entry.region === region && entry.side === side)}
        onToggle={onToggleContractionRegion}
      />
      {!dwellTimerRun && (
        <TimerDurationStepper minutes={dwellDurationMinutes} onIncrement={onIncrementDwellDuration} onDecrement={onDecrementDwellDuration} onStart={onStartDwellTimer} />
      )}
      {dwellTimerRun && dwellStatus && (
        <View style={styles.stepBlock}>
          <Text style={styles.hint}>{dwellStatus.paused ? "הטיימר מושהה" : `נותרו ${Math.max(0, Math.ceil(dwellStatus.remainingSeconds / 60))} דקות`}</Text>
          <View style={styles.row}>
            {dwellStatus.paused ? (
              <Pressable style={styles.secondaryButton} onPress={onResumeDwellTimer}>
                <Text style={styles.secondaryButtonText}>המשך טיימר</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.secondaryButton} onPress={onPauseDwellTimer}>
                <Text style={styles.secondaryButtonText}>השהה</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      <View style={styles.row}>
        <Pressable style={styles.primaryButton} onPress={onAdvance}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
        {dwellTimerRun && (
          <Pressable style={styles.secondaryButton} onPress={onAdvance}>
            <Text style={styles.secondaryButtonText}>דלג לשלב הבא</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stepBlock: { width: "100%", alignItems: "center", gap: 14 },
  prompt: { fontSize: 17, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 13, color: "#666", textAlign: "center" },
  row: { flexDirection: "row-reverse", gap: 14 },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
});
