import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import type { TaskArcBehaviourSettings } from "../arc/taskArcBehaviourSettings.ts";
import { ACT_NOW_BODY_LANGUAGE_OPTIONS } from "../arc/actNowFlow.ts";
import { ABILITY_MANTRA_OPTIONS, resolveAbilityMantraText } from "../arc/abilityMantraCatalog.ts";
import { applyTaskMomentumDraft, createTaskMomentumDraft } from "../arc/taskMomentum.ts";
import type { TaskMomentumDraft } from "../arc/taskMomentum.ts";
import { incrementAdjustableTimerMinutes, decrementAdjustableTimerMinutes } from "../arc/adjustableTimerDuration.ts";
import { NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES, recomputeNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";
import { getTask, resolveOrMigrateTaskArcBehaviourSettings, upsertTaskArcBehaviourSettingsEntry } from "../data/storage.ts";
import ArcAddictionRatingRow from "./components/ArcAddictionRatingRow.tsx";

/**
 * live/TaskMomentumScreen.tsx (route /tasks/[id]/momentum)
 *
 * The task's momentum rating, opened from the separate "⚡ מומנטום"
 * button on each task row in the flexible day and the fixed week.
 * Saves requiredMomentumLevel (+ the ability body language and mantra
 * ARC Act uses with it) on the task identity's settings record.
 *
 * EntryUpgrade task: also edits the pre-task alert's own per-task lead
 * time / disable toggle here -- a genuine settings surface reachable
 * without ever going through ARC Behaviour's own `schedule_prompt`
 * phase, per the user's own explicit request.
 */
export default function TaskMomentumScreen({ taskId }: { taskId: string }) {
  const [task, setTask] = useState<Task | null>(null);
  const [settings, setSettings] = useState<TaskArcBehaviourSettings | null>(null);
  const [draft, setDraft] = useState<TaskMomentumDraft | null>(null);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loadedTask = await getTask(taskId);
      if (cancelled) return;
      if (!loadedTask) {
        setMissing(true);
        return;
      }
      const loadedSettings = await resolveOrMigrateTaskArcBehaviourSettings(loadedTask);
      if (cancelled) return;
      setTask(loadedTask);
      setSettings(loadedSettings);
      setDraft(createTaskMomentumDraft(loadedSettings));
    })();
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  function update(patch: Partial<TaskMomentumDraft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }

  async function handleSave() {
    if (!settings || !draft || saving) return;
    setSaving(true);
    await upsertTaskArcBehaviourSettingsEntry(applyTaskMomentumDraft(settings, draft, new Date().toISOString()));
    await recomputeNeedArcPreTaskAlert(new Date());
    router.back();
  }

  if (missing) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.prompt}>המשימה לא נמצאה</Text>
          <Pressable style={styles.secondaryButton} onPress={() => router.back()}>
            <Text style={styles.secondaryButtonText}>חזרה</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!task || !draft) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>⚡ דירוג מומנטום</Text>
        <Text style={styles.prompt}>{task.title}</Text>

        <Text style={styles.hint}>כמה מומנטום (מסוגלות) נדרש כדי לבצע את המשימה? (0-10)</Text>
        <ArcAddictionRatingRow value={draft.requiredMomentumLevel} onChange={(value) => update({ requiredMomentumLevel: value })} label="מומנטום נדרש" />
        <Text style={styles.hint}>
          {draft.requiredMomentumLevel === null ? "ללא דירוג – ARC Act לא ישאל על מסוגלות" : "ב-ARC Act תתבקש לדרג כמה אתה מרגיש מסוגל מול הרמה הזו"}
        </Text>

        <Text style={styles.hint}>שפת גוף למסוגלות</Text>
        <View style={styles.chipRow}>
          {ACT_NOW_BODY_LANGUAGE_OPTIONS.map((option) => (
            <Pressable
              key={option.id}
              style={[styles.chip, draft.abilityBodyLanguageOptionId === option.id && styles.chipSelected]}
              onPress={() => update({ abilityBodyLanguageOptionId: draft.abilityBodyLanguageOptionId === option.id ? null : option.id })}
            >
              <Text style={styles.chipText}>{option.label}</Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.chip, draft.abilityBodyLanguageOptionId === "custom" && styles.chipSelected]}
            onPress={() => update({ abilityBodyLanguageOptionId: draft.abilityBodyLanguageOptionId === "custom" ? null : "custom" })}
          >
            <Text style={styles.chipText}>אחר</Text>
          </Pressable>
        </View>
        {draft.abilityBodyLanguageOptionId === "custom" && (
          <TextInput
            style={styles.textInput}
            value={draft.customAbilityBodyLanguageText}
            onChangeText={(text) => update({ customAbilityBodyLanguageText: text })}
            textAlign="right"
          />
        )}

        <Text style={styles.hint}>מנטרת מסוגלות</Text>
        <View style={styles.chipRow}>
          {ABILITY_MANTRA_OPTIONS.map((option) => (
            <Pressable
              key={option.id}
              style={[styles.chip, draft.abilityMantraId === option.id && styles.chipSelected]}
              onPress={() => update({ abilityMantraId: draft.abilityMantraId === option.id ? null : option.id })}
            >
              <Text style={styles.chipText}>{resolveAbilityMantraText(option.id, null)}</Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.chip, draft.abilityMantraId === "custom" && styles.chipSelected]}
            onPress={() => update({ abilityMantraId: draft.abilityMantraId === "custom" ? null : "custom" })}
          >
            <Text style={styles.chipText}>אחר</Text>
          </Pressable>
        </View>
        {draft.abilityMantraId === "custom" && (
          <TextInput
            style={styles.textInput}
            value={draft.customAbilityMantraText}
            onChangeText={(text) => update({ customAbilityMantraText: text })}
            textAlign="right"
          />
        )}

        <Text style={styles.hint}>התראה לפני המשימה</Text>
        {draft.needArcPreTaskAlertDisabled ? (
          <Text style={styles.hint}>כבויה למשימה זו</Text>
        ) : (
          <>
            <View style={styles.row}>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => update({ needArcPreTaskMinutesBefore: decrementAdjustableTimerMinutes(draft.needArcPreTaskMinutesBefore ?? NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES) })}
              >
                <Text style={styles.secondaryButtonText}>-</Text>
              </Pressable>
              <Text style={styles.prompt}>{`${draft.needArcPreTaskMinutesBefore ?? NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES} דק'`}</Text>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => update({ needArcPreTaskMinutesBefore: incrementAdjustableTimerMinutes(draft.needArcPreTaskMinutesBefore ?? NEED_ARC_PRE_TASK_DEFAULT_LEAD_MINUTES) })}
              >
                <Text style={styles.secondaryButtonText}>+</Text>
              </Pressable>
            </View>
            <Pressable style={styles.secondaryButton} onPress={() => update({ needArcPreTaskAlertDisabled: true })}>
              <Text style={styles.secondaryButtonText}>כיבוי ההתראה למשימה זו</Text>
            </Pressable>
          </>
        )}
        {draft.needArcPreTaskAlertDisabled && (
          <Pressable style={styles.secondaryButton} onPress={() => update({ needArcPreTaskAlertDisabled: false })}>
            <Text style={styles.secondaryButtonText}>הפעלת ההתראה</Text>
          </Pressable>
        )}

        <Pressable style={[styles.primaryButton, saving && styles.primaryButtonDisabled]} disabled={saving} onPress={() => void handleSave()}>
          <Text style={styles.primaryButtonText}>שמור</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => router.back()}>
          <Text style={styles.secondaryButtonText}>ביטול</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24, gap: 14 },
  row: { flexDirection: "row-reverse", gap: 12, alignItems: "center" },
  centered: { flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 16, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 14, color: "#666", textAlign: "center" },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  primaryButtonDisabled: { opacity: 0.4 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
});
