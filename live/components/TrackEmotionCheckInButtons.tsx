import { Pressable, StyleSheet, Text, View } from "react-native";

import type { EmotionTrack } from "../../arc/emotionTrack.ts";
import type { MotivationTrack } from "../../arc/motivationTrack.ts";

/**
 * live/components/TrackEmotionCheckInButtons.tsx
 *
 * ARC Emotion / ARC Motivation personal-track settings task,
 * requirement 4: when an ARC Behaviour situation is linked to a
 * personal track, this REPLACES the generic "פחות טוב/סבבה/מעולה"
 * check-in (live/components/EmotionalCheckInButtons.tsx, which stays
 * completely unchanged and is still used for every non-track-linked
 * situation) with buttons generated from the track's own defined
 * emotions -- e.g. for an "acceptance" track: "אני מרגיש תסכול" / "אני
 * מרגיש אכזבה" / "אני מרגיש אשמה" / "אני רוצה לחזק קבלה."
 *
 * Deliberately generic callback props (onChooseNegative/onChoosePositive),
 * never deciding what the choice means -- live/ArcGymTrainingScreen.tsx
 * is the one place that routes them through
 * data/emotionalCheckInRouting.ts's handleArcGymCheckInChoice with the
 * right trackContext, same separation of concerns EmotionalCheckInButtons
 * itself already follows.
 */
export interface TrackEmotionCheckInButtonsProps {
  emotionTrack?: EmotionTrack | null;
  motivationTrack?: MotivationTrack | null;
  onChooseNegative: (id: string) => void;
  onChoosePositive: () => void;
}

export default function TrackEmotionCheckInButtons({ emotionTrack, motivationTrack, onChooseNegative, onChoosePositive }: TrackEmotionCheckInButtonsProps) {
  const negativeOptions = emotionTrack
    ? emotionTrack.interferingEmotions.map((interferer) => ({ id: interferer.id, label: `אני מרגיש ${interferer.label}` }))
    : motivationTrack
      ? motivationTrack.difficulties.map((difficulty) => ({ id: difficulty.id, label: difficulty.label }))
      : [];
  const positiveLabel = emotionTrack
    ? `אני רוצה לחזק ${emotionTrack.targetPositiveEmotion || "רגש חיובי"}`
    : `אני רוצה לחזק מוטיבציה${motivationTrack?.name ? ` ל${motivationTrack.name}` : ""}`;

  return (
    <View style={styles.column}>
      {negativeOptions.map((option) => (
        <Pressable key={option.id} style={styles.optionButton} onPress={() => onChooseNegative(option.id)}>
          <Text style={styles.optionButtonText}>{option.label}</Text>
        </Pressable>
      ))}
      <Pressable style={[styles.optionButton, styles.positiveButton]} onPress={onChoosePositive}>
        <Text style={[styles.optionButtonText, styles.positiveButtonText]}>{positiveLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 10, marginTop: 10 },
  optionButton: { backgroundColor: "#F5FAFD", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1, borderColor: "#dbe8ef" },
  optionButtonText: { fontSize: 15, color: "#333", textAlign: "right", fontWeight: "600" },
  positiveButton: { backgroundColor: "#E8F5E9", borderColor: "#A5D6A7" },
  positiveButtonText: { color: "#2E7D32" },
});
