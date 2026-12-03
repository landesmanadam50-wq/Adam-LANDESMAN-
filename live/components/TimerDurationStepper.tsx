import { Pressable, StyleSheet, Text, View } from "react-native";

/**
 * live/components/TimerDurationStepper.tsx
 *
 * ARC Manifest step task, section 4/5: the one shared duration-adjuster
 * UI used identically by the Need ARC flow's short-action timer (new)
 * and its dwelling-stage timer (replacing its old fixed [2,5,10]-minute
 * preset-chip row) -- never a second, duplicated picker. Deliberately a
 * plain, stateless presentational component: the current `minutes`
 * value lives entirely in the caller (so each caller can reset it fresh
 * every time its own phase is entered, never persisting or escalating a
 * duration between practices). Visual styling (chip/button treatment)
 * matches live/ActNowFlowScreen.tsx's own existing conventions.
 */
export interface TimerDurationStepperProps {
  minutes: number;
  onIncrement: () => void;
  onDecrement: () => void;
  onStart: () => void;
}

export default function TimerDurationStepper({ minutes, onIncrement, onDecrement, onStart }: TimerDurationStepperProps) {
  return (
    <View style={styles.stepBlock}>
      <View style={styles.row}>
        <Pressable style={styles.chip} onPress={onDecrement}>
          <Text style={styles.chipText}>−</Text>
        </Pressable>
        <View style={styles.valueBlock}>
          <Text style={styles.valueText}>{`${minutes} דקות`}</Text>
        </View>
        <Pressable style={styles.chip} onPress={onIncrement}>
          <Text style={styles.chipText}>+</Text>
        </Pressable>
      </View>
      <Pressable style={styles.primaryButton} onPress={onStart}>
        <Text style={styles.primaryButtonText}>התחל</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepBlock: { width: "100%", alignItems: "center", gap: 14 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 14 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipText: { fontSize: 18, color: "#333", fontWeight: "600" },
  valueBlock: { minWidth: 90, alignItems: "center" },
  valueText: { fontSize: 17, fontWeight: "600", textAlign: "center", color: "#222" },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
