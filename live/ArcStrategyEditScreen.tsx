import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import {
  completeArcStrategyStage,
  createArcStrategy,
  createArcStrategyStage,
  generateArcStrategyId,
  generateArcStrategyStageId,
  reopenArcStrategyStage,
  reorderArcStrategyStages,
  resolveArcStrategyStageDisplayStatus,
  resolveNextStageOrderForStrategy,
  resolveStagesForStrategy,
  type ArcStrategy,
  type ArcStrategyStage,
} from "../arc/arcStrategy.ts";
import { ARC_STRATEGY_STAGE_COLOR_PRESETS, DEFAULT_ARC_STRATEGY_STAGE_COLOR } from "../arc/arcStrategyStageColors.ts";
import { deleteArcStrategy, deleteArcStrategyStage, getArcStrategy, loadArcStrategyStages, upsertArcStrategy, upsertArcStrategyStage } from "../data/storage.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";

const STATUS_LABELS: Record<string, string> = { future: "עתידי", active: "פעיל", overdue: "חלף הזמן", completed: "הושלם" };

/**
 * live/ArcStrategyEditScreen.tsx (route /arc-strategy/[id]/edit, id ===
 * "new" to create)
 *
 * ARC Strategy task, Stage 5: strategy meta fields + stage add/reorder/
 * delete/color/date-range management -- no linked To-Do items yet
 * (arc/arcStrategyTodo.ts, Stage 6). Mirrors build/TaskEditorScreen.tsx's
 * own "isNew defers persistence until handleSave, otherwise reload on
 * focus straight from storage" convention. A new strategy's draft lives
 * purely in local state until saved -- cancelling (navigating away)
 * creates nothing.
 */
export default function ArcStrategyEditScreen({ id }: { id: string }) {
  const isNew = id === "new";
  const [strategyId, setStrategyId] = useState(isNew ? generateArcStrategyId() : id);
  const [name, setName] = useState("");
  const [mainGoal, setMainGoal] = useState("");
  const [goalDescription, setGoalDescription] = useState("");
  const [startDate, setStartDate] = useState(todayLocalDateString());
  const [targetDate, setTargetDate] = useState("");
  const [stages, setStages] = useState<ArcStrategyStage[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [newStageName, setNewStageName] = useState("");
  const [newStagePurpose, setNewStagePurpose] = useState("");
  const [newStageStartDate, setNewStageStartDate] = useState(startDate);
  const [newStageEndDate, setNewStageEndDate] = useState(startDate);
  const [newStageColor, setNewStageColor] = useState<string>(DEFAULT_ARC_STRATEGY_STAGE_COLOR);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (isNew) {
      setLoaded(true);
      return;
    }
    Promise.all([getArcStrategy(id), loadArcStrategyStages()]).then(([existing, allStages]) => {
      if (existing) {
        setStrategyId(existing.id);
        setName(existing.name);
        setMainGoal(existing.mainGoal);
        setGoalDescription(existing.goalDescription);
        setStartDate(existing.startDate);
        setTargetDate(existing.targetDate ?? "");
      }
      setStages(resolveStagesForStrategy(allStages, id));
      setLoaded(true);
    });
  }, [id, isNew]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  async function handleSaveStrategy() {
    if (!name.trim() || !mainGoal.trim()) return;
    const now = new Date().toISOString();
    const existing = await getArcStrategy(strategyId);
    const saved: ArcStrategy = existing
      ? { ...existing, name: name.trim(), mainGoal: mainGoal.trim(), goalDescription: goalDescription.trim(), startDate, targetDate: targetDate.trim() || null, updatedAt: now }
      : createArcStrategy(strategyId, name.trim(), mainGoal.trim(), goalDescription.trim(), startDate, targetDate.trim() || null, now);
    await upsertArcStrategy(saved);
    if (isNew) router.replace(`/arc-strategy/${strategyId}/edit`);
  }

  async function handleAddStage() {
    if (!newStageName.trim()) return;
    const now = new Date().toISOString();
    const order = resolveNextStageOrderForStrategy(stages, strategyId);
    const stage = createArcStrategyStage(generateArcStrategyStageId(), strategyId, newStageName.trim(), newStagePurpose.trim(), newStageStartDate, newStageEndDate, newStageColor, order, now);
    await upsertArcStrategyStage(stage);
    setNewStageName("");
    setNewStagePurpose("");
    reload();
  }

  async function handleUpdateStage(stage: ArcStrategyStage, patch: Partial<ArcStrategyStage>) {
    await upsertArcStrategyStage({ ...stage, ...patch, updatedAt: new Date().toISOString() });
    reload();
  }

  async function handleToggleStageComplete(stage: ArcStrategyStage) {
    const now = new Date().toISOString();
    const updated = stage.completedAt === null ? completeArcStrategyStage(stage, now) : reopenArcStrategyStage(stage, now);
    await upsertArcStrategyStage(updated);
    reload();
  }

  async function handleDeleteStage(stageId: string) {
    await deleteArcStrategyStage(stageId);
    reload();
  }

  async function handleMoveStage(stageId: string, direction: -1 | 1) {
    const ids = stages.map((stage) => stage.id);
    const index = ids.indexOf(stageId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= ids.length) return;
    [ids[index], ids[targetIndex]] = [ids[targetIndex], ids[index]];
    const allStages = await loadArcStrategyStages();
    const reordered = reorderArcStrategyStages(allStages, strategyId, ids, new Date().toISOString());
    await Promise.all(reordered.filter((stage) => stage.strategyId === strategyId).map((stage) => upsertArcStrategyStage(stage)));
    reload();
  }

  async function handleDeleteStrategy() {
    await deleteArcStrategy(strategyId);
    router.back();
  }

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const todayLocal = todayLocalDateString();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{isNew ? "אסטרטגיה חדשה" : "עריכת אסטרטגיה"}</Text>

        <Text style={styles.label}>שם האסטרטגיה</Text>
        <TextInput style={styles.textInput} value={name} onChangeText={setName} placeholder="לדוגמה: פיתוח והשקת ARCHI" />

        <Text style={styles.label}>מטרה מרכזית</Text>
        <TextInput style={styles.textInput} value={mainGoal} onChangeText={setMainGoal} placeholder="מה אני רוצה להשיג?" />

        <Text style={styles.label}>תיאור המטרה</Text>
        <TextInput style={[styles.textInput, styles.multiline]} value={goalDescription} onChangeText={setGoalDescription} multiline placeholder="תיאור מפורט (אופציונלי)" />

        <Text style={styles.label}>תאריך התחלה</Text>
        <TextInput style={styles.textInput} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />

        <Text style={styles.label}>תאריך יעד (אופציונלי)</Text>
        <TextInput style={styles.textInput} value={targetDate} onChangeText={setTargetDate} placeholder="YYYY-MM-DD" />

        <Pressable style={[styles.addButton, (!name.trim() || !mainGoal.trim()) && styles.addButtonDisabled]} disabled={!name.trim() || !mainGoal.trim()} onPress={() => void handleSaveStrategy()}>
          <Text style={styles.addButtonText}>שמירה</Text>
        </Pressable>

        {!isNew && (
          <>
            <Text style={styles.sectionTitle}>שלבים</Text>
            {stages.length === 0 && <Text style={styles.hint}>עדיין לא נוספו שלבים לאסטרטגיה זו.</Text>}
            {stages.map((stage, index) => {
              const status = resolveArcStrategyStageDisplayStatus(stage, todayLocal);
              const editing = editingStageId === stage.id;
              return (
                <View key={stage.id} style={styles.stageCard}>
                  <View style={styles.stageHeaderRow}>
                    <View style={[styles.colorDot, { backgroundColor: stage.color }]} />
                    <View style={styles.stageInfo}>
                      <Text style={styles.stageName}>{stage.name}</Text>
                      <Text style={styles.stageRange}>
                        {stage.startDate} — {stage.endDate} · {STATUS_LABELS[status]}
                      </Text>
                    </View>
                    <View style={styles.moveColumn}>
                      <Pressable style={styles.moveButton} disabled={index === 0} onPress={() => void handleMoveStage(stage.id, -1)}>
                        <Text style={[styles.moveButtonText, index === 0 && styles.moveButtonTextDisabled]}>▲</Text>
                      </Pressable>
                      <Pressable style={styles.moveButton} disabled={index === stages.length - 1} onPress={() => void handleMoveStage(stage.id, 1)}>
                        <Text style={[styles.moveButtonText, index === stages.length - 1 && styles.moveButtonTextDisabled]}>▼</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.stageActions}>
                    <Pressable style={styles.smallButtonSecondary} onPress={() => setEditingStageId(editing ? null : stage.id)}>
                      <Text style={styles.smallButtonSecondaryText}>{editing ? "סגירה" : "עריכה"}</Text>
                    </Pressable>
                    <Pressable style={styles.smallButton} onPress={() => void handleToggleStageComplete(stage)}>
                      <Text style={styles.smallButtonText}>{stage.completedAt === null ? "סמן כהושלם" : "בטל השלמה"}</Text>
                    </Pressable>
                    <Pressable style={styles.smallButtonDanger} onPress={() => void handleDeleteStage(stage.id)}>
                      <Text style={styles.smallButtonDangerText}>מחיקה</Text>
                    </Pressable>
                  </View>

                  {editing && (
                    <View style={styles.stageEditBlock}>
                      <TextInput style={styles.textInput} value={stage.name} onChangeText={(text) => void handleUpdateStage(stage, { name: text })} placeholder="שם השלב" />
                      <TextInput style={styles.textInput} value={stage.purpose} onChangeText={(text) => void handleUpdateStage(stage, { purpose: text })} placeholder="מטרת השלב" />
                      <View style={styles.row}>
                        <TextInput style={[styles.textInput, styles.dateInput]} value={stage.startDate} onChangeText={(text) => void handleUpdateStage(stage, { startDate: text })} placeholder="התחלה" />
                        <TextInput style={[styles.textInput, styles.dateInput]} value={stage.endDate} onChangeText={(text) => void handleUpdateStage(stage, { endDate: text })} placeholder="סיום" />
                      </View>
                      <View style={styles.chipRow}>
                        {Object.entries(ARC_STRATEGY_STAGE_COLOR_PRESETS).map(([word, hex]) => (
                          <Pressable key={word} style={[styles.colorChip, { backgroundColor: hex }, stage.color === hex && styles.colorChipSelected]} onPress={() => void handleUpdateStage(stage, { color: hex })} />
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              );
            })}

            <View style={styles.addStageBlock}>
              <Text style={styles.sectionTitle}>+ שלב חדש</Text>
              <TextInput style={styles.textInput} value={newStageName} onChangeText={setNewStageName} placeholder="שם השלב" />
              <TextInput style={styles.textInput} value={newStagePurpose} onChangeText={setNewStagePurpose} placeholder="מטרת השלב (אופציונלי)" />
              <View style={styles.row}>
                <TextInput style={[styles.textInput, styles.dateInput]} value={newStageStartDate} onChangeText={setNewStageStartDate} placeholder="התחלה (YYYY-MM-DD)" />
                <TextInput style={[styles.textInput, styles.dateInput]} value={newStageEndDate} onChangeText={setNewStageEndDate} placeholder="סיום (YYYY-MM-DD)" />
              </View>
              <View style={styles.chipRow}>
                {Object.entries(ARC_STRATEGY_STAGE_COLOR_PRESETS).map(([word, hex]) => (
                  <Pressable key={word} style={[styles.colorChip, { backgroundColor: hex }, newStageColor === hex && styles.colorChipSelected]} onPress={() => setNewStageColor(hex)} />
                ))}
              </View>
              <Pressable style={[styles.addButton, !newStageName.trim() && styles.addButtonDisabled]} disabled={!newStageName.trim()} onPress={() => void handleAddStage()}>
                <Text style={styles.addButtonText}>הוספת שלב</Text>
              </Pressable>
            </View>

            {!confirmDelete ? (
              <Pressable style={styles.deleteStrategyLink} onPress={() => setConfirmDelete(true)}>
                <Text style={styles.deleteStrategyLinkText}>מחיקת האסטרטגיה</Text>
              </Pressable>
            ) : (
              <View style={styles.confirmDeleteRow}>
                <Text style={styles.confirmDeleteText}>למחוק את האסטרטגיה וכל שלביה? המשימות המקושרות לא יימחקו.</Text>
                <View style={styles.row}>
                  <Pressable style={styles.smallButtonDanger} onPress={() => void handleDeleteStrategy()}>
                    <Text style={styles.smallButtonDangerText}>כן, למחוק</Text>
                  </Pressable>
                  <Pressable style={styles.smallButtonSecondary} onPress={() => setConfirmDelete(false)}>
                    <Text style={styles.smallButtonSecondaryText}>ביטול</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginTop: 20, marginBottom: 10 },
  label: { fontSize: 13, color: "#444", textAlign: "right", marginTop: 10, marginBottom: 4 },
  hint: { fontSize: 14, textAlign: "right", color: "#666", marginBottom: 16 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 15, marginBottom: 8, textAlign: "right" },
  multiline: { minHeight: 70, textAlignVertical: "top" },
  dateInput: { flex: 1 },
  row: { flexDirection: "row-reverse", gap: 8 },
  addButton: { backgroundColor: "#0a7ea4", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 8 },
  addButtonDisabled: { opacity: 0.5 },
  addButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  stageCard: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginBottom: 10 },
  stageHeaderRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  colorDot: { width: 16, height: 16, borderRadius: 8 },
  stageInfo: { flex: 1 },
  stageName: { fontSize: 15, fontWeight: "700", textAlign: "right" },
  stageRange: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 2 },
  moveColumn: { flexDirection: "column" },
  moveButton: { padding: 4 },
  moveButtonText: { fontSize: 14, color: "#0a7ea4" },
  moveButtonTextDisabled: { color: "#ccc" },
  stageActions: { flexDirection: "row-reverse", gap: 8, marginTop: 8 },
  smallButton: { backgroundColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  smallButtonSecondary: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonSecondaryText: { color: "#0a7ea4", fontSize: 12, fontWeight: "600" },
  smallButtonDanger: { borderWidth: 1, borderColor: "#c62828", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonDangerText: { color: "#c62828", fontSize: 12, fontWeight: "600" },
  stageEditBlock: { marginTop: 10, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  colorChip: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "transparent" },
  colorChipSelected: { borderColor: "#000" },
  addStageBlock: { marginTop: 10, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  deleteStrategyLink: { marginTop: 24, alignItems: "flex-end" },
  deleteStrategyLinkText: { color: "#c62828", fontSize: 13 },
  confirmDeleteRow: { marginTop: 24, alignItems: "flex-end", gap: 6 },
  confirmDeleteText: { fontSize: 13, color: "#444", textAlign: "right" },
});
