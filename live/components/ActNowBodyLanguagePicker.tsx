import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { BodyLanguageOption, BodyLanguageOptionId } from "../../arc/actNowFlow.ts";
import { resolveOpeningRegionsForBodyLanguageOptions } from "../../arc/actNowFlow.ts";
import BodyMapMagnifier from "./BodyMapMagnifier.tsx";
// ARC Enjoy task, section 1/6: a small per-chip like toggle, owned
// entirely by this component (loads/saves its own slice of the one
// shared arc/arcEnjoyPreferences.ts list on mount/tap) rather than
// threaded through new props -- this component is reused by more than
// one parent screen (Need ARC's own choose_body_language step, and
// eventually any other body-language picker), so owning the
// persistence here once avoids re-implementing the same load/
// increment/save cycle in every parent. The SORT order itself still
// comes from the caller (eligibleOptions is already sorted by
// sortByPreferenceBoost before it reaches this component) -- liking is
// a separate, additional signal from selection, never confused with it.
import { incrementPreference, isLiked } from "../../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../../arc/arcEnjoyPreferences.ts";
import { loadArcEnjoyPreferences, saveArcEnjoyPreferences } from "../../data/storage.ts";

/**
 * live/components/ActNowBodyLanguagePicker.tsx
 *
 * ARCHI -- Unified ARC Simplification, Stage 3: the "Need ARC" (Act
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
  /** ARC Enjoy task, section 1/6: loaded once on mount -- this component's own copy of the one shared preference list, read for the ♡/♥ icon and written on each like tap. */
  const [prefs, setPrefs] = useState<ArcEnjoyPreference[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setPrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLike(optionId: BodyLanguageOptionId) {
    const updated = incrementPreference(prefs, "body_language", optionId, new Date().toISOString());
    setPrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  return (
    <View style={styles.container}>
      <View style={styles.chipRow}>
        {eligibleOptions.map((option) => {
          const selected = selectedOptionIds.includes(option.id);
          const liked = isLiked(prefs, "body_language", option.id);
          return (
            <View key={option.id} style={[styles.chip, selected && styles.chipSelected]}>
              <Pressable style={styles.chipSelectArea} onPress={() => onToggle(option.id)}>
                <Text style={[styles.chipCheckbox, selected && styles.chipTextSelected]}>{selected ? "☑" : "☐"}</Text>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
              </Pressable>
              {/* ARC Enjoy task, section 1/6: a distinct tap target from the select/deselect area above -- liking never also (de)selects the option, and selecting never affects the like. */}
              <Pressable style={styles.chipLikeArea} onPress={() => void handleLike(option.id)}>
                <Text style={styles.chipLikeIcon}>{liked ? "♥" : "♡"}</Text>
              </Pressable>
            </View>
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
  chip: { flexDirection: "row-reverse", alignItems: "center", borderWidth: 1, borderColor: "#ccc", borderRadius: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipSelectArea: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 16 },
  chipCheckbox: { fontSize: 14, color: "#333" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  chipTextSelected: { color: "#00698C" },
  chipLikeArea: { paddingVertical: 10, paddingHorizontal: 10 },
  chipLikeIcon: { fontSize: 16, color: "#e0527a" },
  hint: { fontSize: 13, color: "#666", textAlign: "center", paddingHorizontal: 20 },
  previewBlock: { width: "100%" },
});
