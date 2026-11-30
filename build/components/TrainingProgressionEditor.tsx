/**
 * build/components/TrainingProgressionEditor.tsx
 *
 * ARC Feel / ARC Act progressive training task: the one small, shared
 * editor for a track's current training-duration target + its
 * increase/hold progression -- reused by build/ArcEmotionTrackScreen.tsx
 * (the hold-timer target) and build/ArcMotivationTrackScreen.tsx (the
 * action-duration target), both built on the SAME generic
 * arc/progressiveTrainingProgression.ts rule. Mirrors
 * build/ArcAddictionProfileEditorScreen.tsx's own Stepper/ModeChips
 * pattern (that file's own versions are local/unexported, so this is a
 * small, deliberate, presentational-only re-creation, not a second
 * progression RULE).
 */

import { Pressable, Text, View } from "react-native";

import {
  clampTrainingDurationSeconds,
  clampTrainingStepSeconds,
  type TrainingProgression,
  type TrainingProgressionMode,
} from "../../arc/progressiveTrainingProgression.ts";
import { arcAddictionStyles as styles } from "../../live/components/arcAddictionStyles.ts";

export function SecondsStepper({ value, onChange, byAmount = 5 }: { value: number; onChange: (value: number) => void; byAmount?: number }) {
  return (
    <View style={[styles.row, { justifyContent: "flex-start" }]}>
      <Pressable accessibilityLabel="הוספה" style={styles.chip} onPress={() => onChange(clampTrainingDurationSeconds(value + byAmount))}>
        <Text style={styles.chipText}>＋</Text>
      </Pressable>
      <Text style={[styles.body, { minWidth: 70, textAlign: "center", marginBottom: 0 }]}>{`${value} שניות`}</Text>
      <Pressable accessibilityLabel="הפחתה" style={styles.chip} onPress={() => onChange(clampTrainingDurationSeconds(value - byAmount))}>
        <Text style={styles.chipText}>−</Text>
      </Pressable>
    </View>
  );
}

export function TrainingProgressionEditor({
  label,
  currentSeconds,
  progression,
  onCurrentChange,
  onProgressionChange,
}: {
  label: string;
  currentSeconds: number;
  progression: TrainingProgression;
  onCurrentChange: (seconds: number) => void;
  onProgressionChange: (next: TrainingProgression) => void;
}) {
  const modeOptions: { value: TrainingProgressionMode; label: string }[] = [
    { value: "increase", label: "התקדמות הדרגתית" },
    { value: "hold", label: "להישאר באותו יעד" },
  ];
  return (
    <View>
      <Text style={styles.cardRow}>{label}</Text>
      <SecondsStepper value={currentSeconds} onChange={onCurrentChange} />
      <View style={styles.row}>
        {modeOptions.map((option) => (
          <Pressable
            key={option.value}
            style={[styles.chip, progression.mode === option.value && styles.chipSelected]}
            onPress={() => onProgressionChange({ ...progression, mode: option.value })}
          >
            <Text style={[styles.chipText, progression.mode === option.value && styles.chipTextSelected]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      {progression.mode === "increase" && (
        <View>
          <Text style={styles.muted}>בכל אימון שמסתיים במלואו, הזמן הבא יגדל ב:</Text>
          <SecondsStepper value={progression.stepSeconds} byAmount={1} onChange={(seconds) => onProgressionChange({ ...progression, stepSeconds: clampTrainingStepSeconds(seconds) })} />
        </View>
      )}
    </View>
  );
}
