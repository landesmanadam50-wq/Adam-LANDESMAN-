import { Pressable, StyleSheet, Text, View } from "react-native";

import type { BodyLanguageOption, BodyLanguageOptionId } from "../../arc/actNowFlow.ts";
import { resolveOpeningRegionsForBodyLanguageOptions } from "../../arc/actNowFlow.ts";
import BodyMapMagnifier from "./BodyMapMagnifier.tsx";

/**
 * live/components/ActNowBodyLanguagePicker.tsx
 *
 * ARCHI -- Unified ARC Simplification, Stage 3: the "קשה לפעול" (Act
 * Now) flow's own step 5 ("דמיון ובחירת שפת הגוף") -- a genuine
 * SELECTION screen, never a mantra-circle page (same convention as the
 * old engine's own "focus_color" step), so it sits OUTSIDE
 * ArcBodyMantraCircle entirely. `eligibleOptions` is already filtered
 * by the caller (arc/actNowFlow.ts's own resolveEligibleBodyLanguageOptions)
 * to exclude anything touching an already-marked-contracted region --
 * this component only ever renders what it's given, never re-derives
 * eligibility itself.
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 1: now a
 * genuine MULTI-select (checkbox-style chips, `selectedOptionIds`/
 * `onToggle` instead of the old single-select `selectedOptionId`/
 * `onSelect`) -- the preview below unions every currently-selected
 * option's own region keys via arc/actNowFlow.ts's own
 * resolveOpeningRegionsForBodyLanguageOptions, the SAME union logic
 * `toggleBodyLanguageOption` itself uses, never a second,
 * independently-reimplemented union. Reuses the existing
 * BodyMapMagnifier (the same component ArcAddictionArcRunner already
 * uses for body-region marking) as a read-only preview, never a
 * second, independently-drawn body map.
 */
export interface ActNowBodyLanguagePickerProps {
  eligibleOptions: readonly BodyLanguageOption[];
  selectedOptionIds: readonly BodyLanguageOptionId[];
  onToggle: (optionId: BodyLanguageOptionId) => void;
}

export default function ActNowBodyLanguagePicker({ eligibleOptions, selectedOptionIds, onToggle }: ActNowBodyLanguagePickerProps) {
  const selectedKeys = resolveOpeningRegionsForBodyLanguageOptions(selectedOptionIds);

  return (
    <View style={styles.container}>
      <View style={styles.chipRow}>
        {eligibleOptions.map((option) => {
          const selected = selectedOptionIds.includes(option.id);
          return (
            <Pressable key={option.id} style={[styles.chip, selected && styles.chipSelected]} onPress={() => onToggle(option.id)}>
              <Text style={[styles.chipCheckbox, selected && styles.chipTextSelected]}>{selected ? "☑" : "☐"}</Text>
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {eligibleOptions.length === 0 && <Text style={styles.hint}>כל אפשרויות שפת הגוף כבר מכווצות -- אפשר להמשיך בלי לבחור.</Text>}
      {selectedOptionIds.length > 0 && (
        <View style={styles.previewBlock}>
          <BodyMapMagnifier selectedColor="#00B0FF" isSelected={(region, side) => selectedKeys.some((key) => key.region === region && key.side === side)} onToggle={() => undefined} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", alignItems: "center", gap: 14 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
  chip: { flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipCheckbox: { fontSize: 14, color: "#333" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  chipTextSelected: { color: "#00698C" },
  hint: { fontSize: 13, color: "#666", textAlign: "center", paddingHorizontal: 20 },
  previewBlock: { width: "100%" },
});
