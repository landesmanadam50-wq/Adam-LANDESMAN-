import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { ActNowStepId } from "../../arc/actNowFlow.ts";
import { ARC_BEHAVIOUR_OPTIONAL_STEPS } from "../../arc/actNowFlow.ts";

/**
 * live/components/ArcBehaviourComponentPicker.tsx
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 7: lets
 * the trainee manually choose which of Need ARC's own 4 optional steps
 * to include when hand-assembling a custom exercise, plus a free-text
 * mantra. The 4 mandatory steps (choose_body_language/acceptance/
 * regulation/encoding) are never shown here -- they can't be excluded.
 * "cut_thought" (stop/competing-urge-awareness/imagining-from-outside)
 * is reused completely verbatim as one of these 4 togglable steps,
 * exactly as it already exists in Need ARC's own engine -- no new
 * urge-coping logic is added anywhere by this picker.
 */
export const ARC_BEHAVIOUR_OPTIONAL_STEP_LABELS: Record<ActNowStepId, string> = {
  competing_urge_check: "",
  competing_urge_stop: "",
  competing_urge_awareness: "",
  competing_urge_outside_view: "",
  goal_feeling: "",
  goal_first_action: "",
  goal_desired_success: "",
  cut_thought: "עצירה, מודעות לרצון מתחרה ודמיון מהצד",
  widen_field: "הרחבת שדה המודעות",
  sound_awareness: "מודעות לצלילים",
  dwell_in_sensation: "שהייה",
  choose_body_language: "",
  acceptance: "",
  regulation: "",
  encoding: "",
};

export interface ArcBehaviourComponentPickerProps {
  selectedStepIds: ActNowStepId[];
  onToggleStep: (id: ActNowStepId) => void;
  mantraText: string;
  onMantraTextChange: (text: string) => void;
  onSubmit: () => void;
  submitLabel: string;
}

export default function ArcBehaviourComponentPicker({
  selectedStepIds,
  onToggleStep,
  mantraText,
  onMantraTextChange,
  onSubmit,
  submitLabel,
}: ArcBehaviourComponentPickerProps) {
  return (
    <View style={styles.block}>
      <Text style={styles.sectionTitle}>בחר מרכיבי תרגיל (רשות)</Text>
      {ARC_BEHAVIOUR_OPTIONAL_STEPS.map((stepId) => {
        const selected = selectedStepIds.includes(stepId);
        return (
          <Pressable key={stepId} style={[styles.checkboxRow, selected && styles.checkboxRowSelected]} onPress={() => onToggleStep(stepId)}>
            <Text style={styles.checkboxIcon}>{selected ? "☑" : "☐"}</Text>
            <Text style={styles.checkboxLabel}>{ARC_BEHAVIOUR_OPTIONAL_STEP_LABELS[stepId]}</Text>
          </Pressable>
        );
      })}
      <Text style={styles.sectionTitle}>מנטרה מותאמת (רשות)</Text>
      <TextInput style={styles.textInput} value={mantraText} onChangeText={onMantraTextChange} textAlign="right" placeholder="המנטרה שתרצה לחזור עליה" multiline />
      <Pressable style={styles.primaryButton} onPress={onSubmit}>
        <Text style={styles.primaryButtonText}>{submitLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { width: "100%", gap: 12 },
  sectionTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", marginTop: 8 },
  checkboxRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 10 },
  checkboxRowSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  checkboxIcon: { fontSize: 16, color: "#333" },
  checkboxLabel: { fontSize: 14, color: "#333", textAlign: "right", flex: 1 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15, textAlign: "right", minHeight: 50 },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 8 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
