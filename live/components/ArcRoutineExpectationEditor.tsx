import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { Task } from "../../arc/tasks.ts";
import { ACT_NOW_BODY_LANGUAGE_OPTIONS } from "../../arc/arcRoutineFlow.ts";
import type { ArcRoutineTaskExpectation } from "../../arc/arcRoutineFlow.ts";
import { resolveArcRoutineExpectationMantra } from "../../arc/arcRoutineExpectationMantra.ts";
import type { BodyLanguageOptionId } from "../../arc/actNowFlow.ts";
// ARC Enjoy task, section 1/6: this component renders its OWN
// single-select body-language chips (never ActNowBodyLanguagePicker --
// a genuinely different, multi-select component whose prop contract
// doesn't fit this screen's single bodyLanguageOptionId field), so the
// sort-with-boost + per-chip like toggle are wired directly here rather
// than inherited from that component. Owns its own small load/
// increment/save cycle, same self-contained pattern
// ActNowBodyLanguagePicker.tsx uses, so no parent screen needs any new
// code to support this.
import { incrementPreference, isLiked, sortByPreferenceBoost } from "../../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../../arc/arcEnjoyPreferences.ts";
import { loadArcEnjoyPreferences, saveArcEnjoyPreferences } from "../../data/storage.ts";

/**
 * live/components/ArcRoutineExpectationEditor.tsx
 *
 * ARC Routine task, section 5 / Stage 5: the per-task "set a positive
 * expectation" editor -- extracted out of
 * live/ArcRoutineFlowScreen.tsx's own `set_expectations` step so BOTH
 * the in-session flow and the dedicated live/ArcRoutineHomeScreen.tsx
 * (Stage 5) use the IDENTICAL editing surface, never two independently
 * drifting copies.
 *
 * Deliberately a plain, stateless presentational component: the
 * `expectation` value lives entirely in the caller (its own session
 * state, or Stage 5's own local draft state), exactly like
 * live/components/TimerDurationStepper.tsx's own "caller owns the
 * value" convention.
 */
export interface ArcRoutineExpectationEditorProps {
  task: Task;
  expectation: ArcRoutineTaskExpectation;
  onChange: (patch: Partial<Pick<ArcRoutineTaskExpectation, "expectationText" | "feelingText" | "bodyLanguageOptionId" | "mantraText" | "usedSuggestionFromHistory">>) => void;
}

/** The task's own real action text -- same resolution every ARC Routine screen uses (currentAction, falling back to firstAction, falling back to the task's own title). */
export function resolveArcRoutineTaskActionText(task: Task): string {
  return task.currentAction || task.firstAction || task.title;
}

export default function ArcRoutineExpectationEditor({ task, expectation, onChange }: ArcRoutineExpectationEditorProps) {
  const actionText = resolveArcRoutineTaskActionText(task);
  /** ARC Enjoy task, section 1/6: this component's own copy of the one shared preference list -- read for the sort order + the ♡/♥ icon, written on each like tap. */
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
  // A STABLE boost, never a filter -- every option stays available, in
  // its same relative place among other never-liked options, just
  // reordered toward whichever the trainee has liked before.
  const sortedBodyLanguageOptions = sortByPreferenceBoost(ACT_NOW_BODY_LANGUAGE_OPTIONS, prefs, "body_language");

  function selectBodyLanguage(optionId: BodyLanguageOptionId) {
    onChange({ bodyLanguageOptionId: optionId });
  }

  async function likeBodyLanguageOption(optionId: BodyLanguageOptionId) {
    const updated = incrementPreference(prefs, "body_language", optionId, new Date().toISOString());
    setPrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  return (
    <View style={styles.historyBlock}>
      <Text style={styles.taskTitle}>{task.title}</Text>

      <Text style={styles.question}>מה הדבר החיובי שאתה מצפה שיקרה?</Text>
      <TextInput
        style={styles.textInput}
        value={expectation.expectationText}
        onChangeText={(text) => onChange({ expectationText: text, usedSuggestionFromHistory: false })}
        textAlign="right"
        multiline
      />

      <Text style={styles.question}>איזו תחושה חיובית מלווה את הציפייה הזאת?</Text>
      <TextInput style={styles.textInput} value={expectation.feelingText} onChangeText={(text) => onChange({ feelingText: text })} textAlign="right" />

      <Text style={styles.question}>שפת גוף תומכת</Text>
      <View style={styles.chipRow}>
        {sortedBodyLanguageOptions.map((option) => {
          const active = expectation.bodyLanguageOptionId === option.id;
          return (
            <View key={option.id} style={[styles.chip, active && styles.chipActive]}>
              <Pressable style={styles.chipSelectArea} onPress={() => selectBodyLanguage(option.id)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
              {/* ARC Enjoy task, section 1/6: a distinct tap target -- liking never also selects the option. */}
              <Pressable style={styles.chipLikeArea} onPress={() => void likeBodyLanguageOption(option.id)}>
                <Text style={styles.chipLikeIcon}>{isLiked(prefs, "body_language", option.id) ? "♥" : "♡"}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <Text style={styles.question}>מנטרה</Text>
      <TextInput
        style={styles.textInput}
        value={expectation.mantraText || resolveArcRoutineExpectationMantra(actionText, expectation.expectationText)}
        onChangeText={(text) => onChange({ mantraText: text })}
        textAlign="right"
        multiline
      />
    </View>
  );
}

const styles = StyleSheet.create({
  question: { fontSize: 14, fontWeight: "600", textAlign: "right", marginTop: 10, marginBottom: 6 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 15, minHeight: 44 },
  historyBlock: { marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: "#eee" },
  taskTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginBottom: 6 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row-reverse", alignItems: "center", borderWidth: 1, borderColor: "#00B0FF", borderRadius: 10, marginBottom: 8 },
  chipActive: { backgroundColor: "#00B0FF" },
  chipSelectArea: { padding: 10 },
  chipText: { color: "#00B0FF", fontSize: 13, textAlign: "right" },
  chipTextActive: { color: "#fff" },
  chipLikeArea: { paddingVertical: 10, paddingHorizontal: 8 },
  chipLikeIcon: { fontSize: 15, color: "#e0527a" },
});
