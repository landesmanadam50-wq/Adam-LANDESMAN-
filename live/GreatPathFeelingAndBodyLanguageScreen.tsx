import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { ACT_NOW_BODY_LANGUAGE_OPTIONS } from "../arc/actNowFlow.ts";
import type { BodyLanguageOptionId } from "../arc/actNowFlow.ts";
import { SUPPORTIVE_FEELINGS } from "../arc/supportiveFeelingCatalog.ts";
import { createSupportiveExperienceContextFromGreatPathChoice, generateSupportiveExperienceContextId } from "../arc/supportiveExperienceContext.ts";
import type { SupportiveExperienceOrigin } from "../arc/supportiveExperienceContext.ts";
import { clearSupportiveExperienceContext, saveSupportiveExperienceContext } from "../data/storage.ts";
import { handleArcFocusCheckInChoice } from "../data/emotionalCheckInRouting.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";

/**
 * live/GreatPathFeelingAndBodyLanguageScreen.tsx (route /great-path-choice)
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: the
 * "מעולה 😊" path shared between ARC Focus and (Stage 6) ARC Behaviour --
 * pick a positive feeling, then one or more body-language components,
 * without ever running the full Need ARC flow. Reuses
 * live/ActNowFlowScreen.tsx's own goal_feeling chip-row pattern (small
 * local state here, never a full ActNowSessionState -- this screen has
 * no dwelling/contraction step to drive one) and
 * live/components/ActNowBodyLanguagePicker.tsx directly, already
 * multi-select as of Stage 1. Every catalog option is eligible here --
 * there's no contraction state on this path to exclude against.
 *
 * On confirm, builds the ONE shared arc/supportiveExperienceContext.ts
 * record via createSupportiveExperienceContextFromGreatPathChoice (the
 * other of its two producers -- see that module's own doc for why both
 * must agree byte-for-byte with a real Need ARC run's own capture) and
 * routes onward per `origin`.
 */
export default function GreatPathFeelingAndBodyLanguageScreen({
  origin,
  arcFocusPracticeId,
  taskId,
}: {
  origin: "arc_focus" | "arc_behaviour";
  arcFocusPracticeId?: string;
  taskId?: string;
}) {
  const [step, setStep] = useState<"feeling" | "body_language">("feeling");
  const [selectedFeeling, setSelectedFeeling] = useState<string | null>(null);
  const [customFeelingText, setCustomFeelingText] = useState<string>("");
  const [selectedBodyLanguageOptionIds, setSelectedBodyLanguageOptionIds] = useState<BodyLanguageOptionId[]>([]);

  // This screen has no resumption concept of its own (every mount is a
  // fresh pick, driven entirely by local state above) -- so every mount
  // clears any stale SupportiveExperienceContext left over from an
  // unrelated, possibly-abandoned earlier run, before this screen's own
  // confirm() below writes its own fresh one (section 8's "never leak
  // stale data" rule).
  useEffect(() => {
    void clearSupportiveExperienceContext();
  }, []);

  const resolvedMantraReady = !!selectedFeeling || customFeelingText.trim().length > 0;

  function toggleBodyLanguage(optionId: BodyLanguageOptionId) {
    setSelectedBodyLanguageOptionIds((current) => {
      const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
      if (!option) return current;
      if (current.includes(optionId)) return current.filter((id) => id !== optionId);
      // Same "a selection stays purely one arousal framing or the other" rule as arc/actNowFlow.ts's own toggleBodyLanguageOption -- selecting an option of a different framing first drops every currently-selected option of the OTHER framing.
      const isCalming = option.arousalVariant === "calming";
      const survivors = current.filter((id) => {
        const other = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === id);
        return (other?.arousalVariant === "calming") === isCalming;
      });
      return [...survivors, optionId];
    });
  }

  async function confirm() {
    const origin_: SupportiveExperienceOrigin =
      origin === "arc_focus"
        ? { kind: "arc_focus", practiceId: arcFocusPracticeId!, taskId: !taskId || taskId === STANDALONE_ARC_TASK_ID ? null : taskId }
        : { kind: "arc_behaviour", taskId: taskId! };
    const nowIso = new Date().toISOString();
    await saveSupportiveExperienceContext(
      createSupportiveExperienceContextFromGreatPathChoice(origin_, selectedFeeling, customFeelingText.trim() || null, selectedBodyLanguageOptionIds, generateSupportiveExperienceContextId(), nowIso)
    );

    if (origin === "arc_focus") {
      const returnToTaskId = !taskId || taskId === STANDALONE_ARC_TASK_ID ? null : taskId;
      await handleArcFocusCheckInChoice({ arcFocusPracticeId: arcFocusPracticeId!, returnToTaskId });
      return;
    }

    // origin === "arc_behaviour": the saved context's own origin.taskId
    // already matches this exact task (built just above), so
    // ArcBehaviourLiveScreen's own strict origin-match check finds it
    // on remount and renders the imagery step directly.
    router.replace({ pathname: "/tasks/[id]/arc-behaviour", params: { id: taskId! } });
  }

  if (step === "feeling") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.prompt}>איזה רגש חיובי אתה רוצה לחזק?</Text>
          <View style={styles.chipRow}>
            {SUPPORTIVE_FEELINGS.map((entry) => {
              const selected = selectedFeeling === entry.key;
              return (
                <Pressable
                  key={entry.key}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    setSelectedFeeling(entry.key);
                    setCustomFeelingText("");
                  }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            style={styles.textInput}
            placeholder="רגש אחר (רשות)"
            value={selectedFeeling ? "" : customFeelingText}
            onChangeText={(text) => {
              setSelectedFeeling(null);
              setCustomFeelingText(text);
            }}
            textAlign="right"
          />
          <Pressable style={[styles.primaryButton, !resolvedMantraReady && styles.primaryButtonDisabled]} disabled={!resolvedMantraReady} onPress={() => setStep("body_language")}>
            <Text style={styles.primaryButtonText}>המשך</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.prompt}>איך נראית שפת הגוף של אדם שמרגיש ככה?</Text>
        <ActNowBodyLanguagePicker eligibleOptions={ACT_NOW_BODY_LANGUAGE_OPTIONS} selectedOptionIds={selectedBodyLanguageOptionIds} onToggle={toggleBodyLanguage} />
        <Pressable style={styles.primaryButton} onPress={() => void confirm()}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 24, alignItems: "center", gap: 16, justifyContent: "center" },
  prompt: { fontSize: 18, fontWeight: "600", textAlign: "center", color: "#222" },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  chipTextSelected: { color: "#00698C" },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
