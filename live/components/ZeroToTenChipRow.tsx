import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

/**
 * live/components/ZeroToTenChipRow.tsx
 *
 * ARCHI -- Adaptive ARC Method & Action Readiness task: a single,
 * shared 0-10 rating row, extracted from the exact chip-row markup
 * live/NewArcLiveScreen.tsx's own "action_readiness_check" case already
 * hand-rolls three times (unpleasant intensity / action readiness / time
 * available) -- same colors, same layout, so every new rating screen
 * this task adds (Mechanism 1's embedded check, Mechanism 2's dedicated
 * screen and its own conditional arousal question, the arousal-
 * classification question) renders identically to that existing
 * precedent without a fourth, fifth, sixth... copy-paste of the same
 * JSX. Purely presentational -- no session awareness, no business
 * logic, no dependency on NewArcLiveScreen.tsx's own giant StyleSheet
 * (a small local one below duplicates just the 4 rules it needs).
 *
 * Retrofitting this component onto the 3 pre-existing hand-rolled rows
 * ("action_readiness_check," "time_available_check," "sensation_effect_check")
 * is intentionally left as its own separate, final, mechanical commit --
 * see the Adaptive ARC Method plan's own "Shared ZeroToTenChipRow"
 * section.
 */
export interface ZeroToTenChipRowProps {
  value: number | null;
  onChange: (value: number) => void;
  /** Distinguishes React keys when more than one row renders on the same screen (e.g. Mechanism 2's two sequential questions) -- mirrors the existing "unpleasant-${value}"/"readiness-${value}" convention. */
  keyPrefix: string;
}

const RATING_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function ZeroToTenChipRow({ value, onChange, keyPrefix }: ZeroToTenChipRowProps) {
  return (
    <View style={styles.chipRow}>
      {RATING_VALUES.map((candidate) => (
        <Pressable key={`${keyPrefix}-${candidate}`} style={[styles.optionRow, value === candidate && styles.chipSelected]} onPress={() => onChange(candidate)}>
          <Text style={[styles.optionText, value === candidate && styles.chipTextSelected]}>{candidate}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 12 },
  optionRow: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 10, padding: 14, alignItems: "flex-end" },
  chipSelected: { backgroundColor: "#0a7ea4" },
  optionText: { color: "#0a7ea4", fontSize: 15, fontWeight: "600" },
  chipTextSelected: { color: "#fff" },
});
