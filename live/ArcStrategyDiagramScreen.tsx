import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import {
  createArcStrategyStage,
  generateArcStrategyStageId,
  reorderArcStrategyStages,
  resolveArcStrategyStageDisplayStatus,
  resolveNextStageOrderForStrategy,
  resolveStagesForStrategy,
  type ArcStrategy,
  type ArcStrategyStage,
} from "../arc/arcStrategy.ts";
import { ARC_STRATEGY_STAGE_COLOR_PRESETS, DEFAULT_ARC_STRATEGY_STAGE_COLOR } from "../arc/arcStrategyStageColors.ts";
import {
  createArcStrategyTodoItem,
  generateArcStrategyTodoItemId,
  resolveArcStrategyStageProgress,
  resolveTodoItemsForStage,
  type ArcStrategyTodoCompletion,
  type ArcStrategyTodoItem,
  type ArcStrategyTodoKind,
} from "../arc/arcStrategyTodo.ts";
import { deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";
import { getArcStrategy, loadArcStrategyStages, loadArcStrategyTodoCompletions, loadArcStrategyTodoItems, upsertArcStrategyStage, upsertArcStrategyTodoItem } from "../data/storage.ts";

const STATUS_LABELS: Record<string, string> = { future: "עתידי", active: "פעיל", overdue: "חלף הזמן", completed: "הושלם" };
const TODO_KIND_LABELS: Record<ArcStrategyTodoKind, string> = { recurring: "קבועה", one_time: "חד-פעמית" };

/**
 * live/ArcStrategyDiagramScreen.tsx (route /arc-strategy/[id]/diagram)
 *
 * ARC Strategy task, Stage 9: the per-strategy flowchart -- a plain
 * vertical View stack with a simple "↓" connector between consecutive
 * boxes, deliberately skipping react-native-svg/
 * live/components/ArcInsightRelationshipMap.tsx's own radial-layout
 * technique as unnecessary complexity for a strictly linear sequence
 * (the user's own spec example is itself a plain top-to-bottom chain).
 * Two views (this one and Stage 8's monthly calendar) over the SAME
 * ArcStrategyStage[]/ArcStrategyTodoItem[] data -- reloads on focus
 * straight from data/storage.ts, no separate cache.
 */
export default function ArcStrategyDiagramScreen({ strategyId }: { strategyId: string }) {
  const [strategy, setStrategy] = useState<ArcStrategy | null>(null);
  const [stages, setStages] = useState<ArcStrategyStage[]>([]);
  const [todoItems, setTodoItems] = useState<ArcStrategyTodoItem[]>([]);
  const [completions, setCompletions] = useState<ArcStrategyTodoCompletion[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);

  const [addingStage, setAddingStage] = useState(false);
  const [newStageName, setNewStageName] = useState("");
  const [newStagePurpose, setNewStagePurpose] = useState("");
  const [newStageStartDate, setNewStageStartDate] = useState("");
  const [newStageEndDate, setNewStageEndDate] = useState("");
  const [newStageColor, setNewStageColor] = useState<string>(DEFAULT_ARC_STRATEGY_STAGE_COLOR);

  const [newTodoName, setNewTodoName] = useState("");
  const [newTodoKind, setNewTodoKind] = useState<ArcStrategyTodoKind>("recurring");
  const [newTodoUrgency, setNewTodoUrgency] = useState("5");
  const [newTodoImportance, setNewTodoImportance] = useState("5");
  const [newTodoDurationMinutes, setNewTodoDurationMinutes] = useState("");
  const [newTodoFrequencyPerWeek, setNewTodoFrequencyPerWeek] = useState("");

  const reload = useCallback(() => {
    Promise.all([getArcStrategy(strategyId), loadArcStrategyStages(), loadArcStrategyTodoItems(), loadArcStrategyTodoCompletions()]).then(([loadedStrategy, allStages, allTodoItems, allCompletions]) => {
      setStrategy(loadedStrategy);
      setStages(resolveStagesForStrategy(allStages, strategyId));
      setTodoItems(allTodoItems);
      setCompletions(allCompletions);
      setLoaded(true);
    });
  }, [strategyId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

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

  async function handleAddStage() {
    if (!newStageName.trim() || !newStageStartDate.trim() || !newStageEndDate.trim()) return;
    const now = new Date().toISOString();
    const allStages = await loadArcStrategyStages();
    const order = resolveNextStageOrderForStrategy(allStages, strategyId);
    const stage = createArcStrategyStage(generateArcStrategyStageId(), strategyId, newStageName.trim(), newStagePurpose.trim(), newStageStartDate, newStageEndDate, newStageColor, order, now);
    await upsertArcStrategyStage(stage);
    setAddingStage(false);
    setNewStageName("");
    setNewStagePurpose("");
    setNewStageStartDate("");
    setNewStageEndDate("");
    reload();
  }

  async function handleAddTodoItem(stageId: string) {
    if (!newTodoName.trim() || !strategy) return;
    const now = new Date().toISOString();
    const urgency = Math.min(10, Math.max(1, Number(newTodoUrgency) || 5));
    const importance = Math.min(10, Math.max(1, Number(newTodoImportance) || 5));
    const durationMinutes = newTodoDurationMinutes.trim() ? Number(newTodoDurationMinutes) : null;
    const frequencyPerWeek = newTodoKind === "recurring" && newTodoFrequencyPerWeek.trim() ? Number(newTodoFrequencyPerWeek) : null;
    const item = createArcStrategyTodoItem(generateArcStrategyTodoItemId(), stageId, strategy.id, newTodoName.trim(), newTodoKind, null, urgency, importance, durationMinutes, null, frequencyPerWeek, now);
    await upsertArcStrategyTodoItem(item);
    setNewTodoName("");
    setNewTodoDurationMinutes("");
    setNewTodoFrequencyPerWeek("");
    reload();
  }

  async function handleDeleteTodoItem(itemId: string) {
    await deleteArcStrategyTodoItemCascade(itemId);
    reload();
  }

  if (!loaded || !strategy) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const todayLocal = new Date().toISOString().slice(0, 10);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.goalBox}>
          <Text style={styles.goalTitle}>{strategy.name}</Text>
          <Text style={styles.goalMain}>{strategy.mainGoal}</Text>
          {!!strategy.goalDescription && <Text style={styles.goalDescription}>{strategy.goalDescription}</Text>}
        </View>
        <Text style={styles.connector}>↓</Text>

        {stages.map((stage, index) => {
          const progress = resolveArcStrategyStageProgress(stage, todoItems, completions);
          const status = resolveArcStrategyStageDisplayStatus(stage, todayLocal);
          const expanded = expandedStageId === stage.id;
          const stageTodoItems = resolveTodoItemsForStage(todoItems, stage.id);

          return (
            <View key={stage.id}>
              <View style={[styles.stageBox, { borderColor: stage.color }]}>
                <View style={styles.stageHeaderRow}>
                  <View style={[styles.colorDot, { backgroundColor: stage.color }]} />
                  <View style={styles.stageInfo}>
                    <Text style={styles.stageName}>{stage.name}</Text>
                    {!!stage.purpose && <Text style={styles.stagePurpose}>{stage.purpose}</Text>}
                    <Text style={styles.stageRange}>
                      {stage.startDate} — {stage.endDate} · {STATUS_LABELS[status]}
                    </Text>
                    <Text style={styles.stageProgress}>
                      משימות חד-פעמיות: {progress.oneTime.completed}/{progress.oneTime.total}
                      {progress.recurring.length > 0 ? ` · ${progress.recurring.length} משימות קבועות` : ""}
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
                  <Pressable style={styles.smallButtonSecondary} onPress={() => setExpandedStageId(expanded ? null : stage.id)}>
                    <Text style={styles.smallButtonSecondaryText}>{expanded ? "סגירת משימות" : "עריכה / הוספת משימה"}</Text>
                  </Pressable>
                  <Pressable style={styles.smallButton} onPress={() => router.push(`/arc-strategy/calendar?strategyId=${strategy.id}&date=${stage.startDate}`)}>
                    <Text style={styles.smallButtonText}>📅 לוח חודשי</Text>
                  </Pressable>
                  <Pressable style={styles.smallButtonSecondary} onPress={() => router.push(`/arc-strategy/${strategy.id}/edit`)}>
                    <Text style={styles.smallButtonSecondaryText}>עריכת שלב</Text>
                  </Pressable>
                  <Pressable
                    style={styles.smallButtonSecondary}
                    onPress={() => router.push({ pathname: "/arc-strategy/[id]/stage-summary", params: { id: strategy.id, stageId: stage.id } })}
                  >
                    <Text style={styles.smallButtonSecondaryText}>סיכום שלב</Text>
                  </Pressable>
                </View>

                {expanded && (
                  <View style={styles.todoPanel}>
                    {stageTodoItems.length === 0 && <Text style={styles.hint}>עדיין לא נוספו משימות לשלב זה.</Text>}
                    {stageTodoItems.map((item) => (
                      <View key={item.id} style={styles.todoRow}>
                        <View style={styles.todoInfo}>
                          <Text style={styles.todoName}>
                            {item.name} ({TODO_KIND_LABELS[item.kind]})
                          </Text>
                          <Text style={styles.todoMeta}>
                            דחיפות {item.urgency} · חשיבות {item.importance}
                            {item.estimatedDurationMinutes !== null ? ` · ${item.estimatedDurationMinutes} דק'` : ""}
                          </Text>
                        </View>
                        <Pressable style={styles.smallButtonDanger} onPress={() => void handleDeleteTodoItem(item.id)}>
                          <Text style={styles.smallButtonDangerText}>מחיקה</Text>
                        </Pressable>
                      </View>
                    ))}

                    <View style={styles.addTodoBlock}>
                      <TextInput style={styles.textInput} value={newTodoName} onChangeText={setNewTodoName} placeholder="שם המשימה" />
                      <View style={styles.chipRow}>
                        {(["recurring", "one_time"] as const).map((kind) => (
                          <Pressable key={kind} style={[styles.kindChip, newTodoKind === kind && styles.kindChipSelected]} onPress={() => setNewTodoKind(kind)}>
                            <Text style={[styles.kindChipText, newTodoKind === kind && styles.kindChipTextSelected]}>{TODO_KIND_LABELS[kind]}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <View style={styles.row}>
                        <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoUrgency} onChangeText={setNewTodoUrgency} placeholder="דחיפות" keyboardType="number-pad" />
                        <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoImportance} onChangeText={setNewTodoImportance} placeholder="חשיבות" keyboardType="number-pad" />
                        <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoDurationMinutes} onChangeText={setNewTodoDurationMinutes} placeholder="דק'" keyboardType="number-pad" />
                      </View>
                      {newTodoKind === "recurring" && (
                        <TextInput style={styles.textInput} value={newTodoFrequencyPerWeek} onChangeText={setNewTodoFrequencyPerWeek} placeholder="תדירות רצויה (פעמים בשבוע)" keyboardType="number-pad" />
                      )}
                      <Pressable style={[styles.addButton, !newTodoName.trim() && styles.addButtonDisabled]} disabled={!newTodoName.trim()} onPress={() => void handleAddTodoItem(stage.id)}>
                        <Text style={styles.addButtonText}>הוספה</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
              <Text style={styles.connector}>↓</Text>
            </View>
          );
        })}

        <View style={styles.goalBox}>
          <Text style={styles.goalTitle}>השגת המטרה</Text>
        </View>

        {!addingStage ? (
          <Pressable style={styles.addButton} onPress={() => setAddingStage(true)}>
            <Text style={styles.addButtonText}>+ הוספת שלב</Text>
          </Pressable>
        ) : (
          <View style={styles.addStageBlock}>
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
            <View style={styles.row}>
              <Pressable style={[styles.addButton, !newStageName.trim() && styles.addButtonDisabled]} disabled={!newStageName.trim()} onPress={() => void handleAddStage()}>
                <Text style={styles.addButtonText}>יצירת שלב</Text>
              </Pressable>
              <Pressable style={styles.cancelLink} onPress={() => setAddingStage(false)}>
                <Text style={styles.cancelLinkText}>ביטול</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  hint: { fontSize: 14, textAlign: "right", color: "#666", marginBottom: 12 },
  goalBox: { borderWidth: 2, borderColor: "#222", borderRadius: 10, padding: 14, alignItems: "center" },
  goalTitle: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  goalMain: { fontSize: 14, color: "#444", textAlign: "center", marginTop: 4 },
  goalDescription: { fontSize: 12, color: "#777", textAlign: "center", marginTop: 4 },
  connector: { fontSize: 22, color: "#888", textAlign: "center", marginVertical: 4 },
  stageBox: { borderWidth: 2, borderRadius: 10, padding: 12 },
  stageHeaderRow: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8 },
  colorDot: { width: 14, height: 14, borderRadius: 7, marginTop: 4 },
  stageInfo: { flex: 1 },
  stageName: { fontSize: 16, fontWeight: "700", textAlign: "right" },
  stagePurpose: { fontSize: 13, color: "#555", textAlign: "right", marginTop: 2 },
  stageRange: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 4 },
  stageProgress: { fontSize: 12, color: "#0a7ea4", textAlign: "right", marginTop: 4, fontWeight: "600" },
  moveColumn: { flexDirection: "column" },
  moveButton: { padding: 4 },
  moveButtonText: { fontSize: 14, color: "#0a7ea4" },
  moveButtonTextDisabled: { color: "#ccc" },
  stageActions: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginTop: 10 },
  smallButton: { backgroundColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  smallButtonSecondary: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonSecondaryText: { color: "#0a7ea4", fontSize: 12, fontWeight: "600" },
  smallButtonDanger: { borderWidth: 1, borderColor: "#c62828", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonDangerText: { color: "#c62828", fontSize: 12, fontWeight: "600" },
  todoPanel: { marginTop: 10, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  todoRow: { flexDirection: "row-reverse", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#f0f0f0", paddingVertical: 8, gap: 8 },
  todoInfo: { flex: 1 },
  todoName: { fontSize: 14, fontWeight: "600", textAlign: "right" },
  todoMeta: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 2 },
  addTodoBlock: { marginTop: 10 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 15, marginBottom: 8, textAlign: "right" },
  dateInput: { flex: 1 },
  smallNumberInput: { flex: 1 },
  row: { flexDirection: "row-reverse", gap: 8 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  kindChip: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  kindChipSelected: { backgroundColor: "#0a7ea4" },
  kindChipText: { color: "#0a7ea4", fontSize: 13, fontWeight: "600" },
  kindChipTextSelected: { color: "#fff" },
  colorChip: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "transparent" },
  colorChipSelected: { borderColor: "#000" },
  addButton: { backgroundColor: "#0a7ea4", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 10 },
  addButtonDisabled: { opacity: 0.5 },
  addButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  addStageBlock: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginTop: 10 },
  cancelLink: { paddingVertical: 10, alignItems: "center" },
  cancelLinkText: { color: "#666", fontSize: 13 },
});
