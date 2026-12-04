import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { PositiveMemoryFeelingEntry } from "../../arc/positiveMemory.ts";

/**
 * live/components/PositiveFeelingMultiSelect.tsx
 *
 * ARC Routine task, section 3 / Stage 2: the reusable multi-select +
 * custom-text-append chip grid, extracted verbatim out of
 * build/PositiveMemoryWizardScreen.tsx's own `FeelingSelectStep`
 * (toggle a suggested feeling on/off, or type and add a custom one --
 * both coexist and stack in the same `selectedFeelings` list). Pulled
 * out so `live/SessionReflectionScreen.tsx`'s own new post-completion
 * "positive emotions" section can reuse the EXACT same behavior,
 * never a second, independently-written chip grid.
 *
 * Deliberately scoped to ONLY the chip grid + custom-text row --
 * `FeelingSelectStep`'s own question text, its optional skip link
 * (shown only for the success flow), and its "המשך" button all stay
 * in the CALLER (their exact wording
 * is asserted directly against build/PositiveMemoryWizardScreen.tsx's
 * own source by build/positiveMemoryScreens.test.ts, so moving them
 * into this shared file would break that screen's own, unrelated
 * tests) -- this component owns only the selection mechanic itself.
 */
export interface PositiveFeelingMultiSelectProps {
  selectedFeelings: PositiveMemoryFeelingEntry[];
  onChange: (feelings: PositiveMemoryFeelingEntry[]) => void;
  options: readonly string[];
}

export default function PositiveFeelingMultiSelect({ selectedFeelings, onChange, options }: PositiveFeelingMultiSelectProps) {
  const [customText, setCustomText] = useState("");

  function isSelected(feeling: string) {
    return selectedFeelings.some((entry) => entry.feeling === feeling);
  }

  function toggle(feeling: string) {
    if (isSelected(feeling)) {
      onChange(selectedFeelings.filter((entry) => entry.feeling !== feeling));
      return;
    }
    onChange([...selectedFeelings, { feeling, moment: "", intensity: null }]);
  }

  function addCustom() {
    const trimmed = customText.trim();
    if (!trimmed || isSelected(trimmed)) return;
    onChange([...selectedFeelings, { feeling: trimmed, moment: "", intensity: null }]);
    setCustomText("");
  }

  return (
    <View>
      <View style={styles.chipRow}>
        {options.map((feeling) => (
          <Pressable key={feeling} style={[styles.chip, isSelected(feeling) && styles.chipActive]} onPress={() => toggle(feeling)}>
            <Text style={[styles.chipText, isSelected(feeling) && styles.chipTextActive]}>{feeling}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.customFeelingRow}>
        <TextInput style={styles.customFeelingInput} value={customText} onChangeText={setCustomText} textAlign="right" placeholder="תחושה אחרת..." />
        <Pressable style={styles.smallButton} onPress={addCustom}>
          <Text style={styles.smallButtonText}>הוסף</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderWidth: 1, borderColor: "#D98324", borderRadius: 10, padding: 12, marginBottom: 8 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chipActive: { backgroundColor: "#D98324" },
  chipText: { color: "#D98324", fontSize: 14, textAlign: "right" },
  chipTextActive: { color: "#fff" },
  customFeelingRow: { flexDirection: "row-reverse", gap: 8, marginTop: 8 },
  customFeelingInput: { flex: 1, borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, textAlign: "right" },
  smallButton: { borderWidth: 1, borderColor: "#D98324", borderRadius: 8, paddingHorizontal: 14, justifyContent: "center" },
  smallButtonText: { color: "#D98324", fontSize: 14 },
});
