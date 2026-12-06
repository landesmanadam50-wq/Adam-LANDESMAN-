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
import {
  createArcStrategyTodoItem,
  generateArcStrategyTodoItemId,
  resolveArcStrategyTasksOutsideStageRange,
  resolveTodoItemsForStage,
  type ArcStrategyTodoItem,
  type ArcStrategyTodoKind,
} from "../arc/arcStrategyTodo.ts";
import type { Task } from "../arc/tasks.ts";
import { deleteArcStrategyCascade, deleteArcStrategyStageCascade, deleteArcStrategyTodoItemCascade } from "../data/arcStrategy.ts";
import { getArcStrategy, loadArcStrategyStages, loadArcStrategyTodoItems, loadTasks, upsertArcStrategy, upsertArcStrategyStage, upsertArcStrategyTodoItem } from "../data/storage.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";

const STATUS_LABELS: Record<string, string> = { future: "עתידי", active: "פעיל", overdue: "חלף הזמן", completed: "הושלם" };
const TODO_KIND_LABELS: Record<ArcStrategyTodoKind, string> = { recurring: "קבועה", one_time: "חד-פעמית" };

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
  const [todoItems, setTodoItems] = useState<ArcStrategyTodoItem[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // ARC Strategy task, Stage 12: per-stage "tasks fell outside the new
  // date range" warnings -- populated only right after a startDate/
  // endDate edit, cleared by an explicit dismissal or by navigating
  // away/reloading. Never computed proactively for every stage on
  // every reload (that would re-surface a warning the trainee already
  // dismissed for an unrelated reason, e.g. simply reopening this
  // screen later).
  const [outsideRangeWarnings, setOutsideRangeWarnings] = useState<Record<string, Task[]>>({});

  const [newStageName, setNewStageName] = useState("");
  const [newStagePurpose, setNewStagePurpose] = useState("");
  const [newStageStartDate, setNewStageStartDate] = useState(startDate);
  const [newStageEndDate, setNewStageEndDate] = useState(startDate);
  const [newStageColor, setNewStageColor] = useState<string>(DEFAULT_ARC_STRATEGY_STAGE_COLOR);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);

  const [newTodoName, setNewTodoName] = useState("");
  const [newTodoKind, setNewTodoKind] = useState<ArcStrategyTodoKind>("recurring");
  const [newTodoDescription, setNewTodoDescription] = useState("");
  const [newTodoUrgency, setNewTodoUrgency] = useState("5");
  const [newTodoImportance, setNewTodoImportance] = useState("5");
  const [newTodoDurationMinutes, setNewTodoDurationMinutes] = useState("");
  const [newTodoDueDate, setNewTodoDueDate] = useState("");
  const [newTodoFrequencyPerWeek, setNewTodoFrequencyPerWeek] = useState("");

  const reload = useCallback(() => {
    if (isNew) {
      setLoaded(true);
      return;
    }
    Promise.all([getArcStrategy(id), loadArcStrategyStages(), loadArcStrategyTodoItems()]).then(([existing, allStages, allTodoItems]) => {
      if (existing) {
        setStrategyId(existing.id);
        setName(existing.name);
        setMainGoal(existing.mainGoal);
        setGoalDescription(existing.goalDescription);
        setStartDate(existing.startDate);
        setTargetDate(existing.targetDate ?? "");
      }
      setStages(resolveStagesForStrategy(allStages, id));
      setTodoItems(allTodoItems);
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
    const updated = { ...stage, ...patch, updatedAt: new Date().toISOString() };
    await upsertArcStrategyStage(updated);
    // ARC Strategy task, Stage 12 ("adaptive editing"): a date-range
    // edit never automatically moves or alters an already-scheduled
    // task -- it only ever surfaces the choice. Checked for EVERY
    // patch (not just ones that happen to touch startDate/endDate) so
    // a trainee who already has an outside-range task sees the
    // warning the moment they open this stage, not only right after
    // the exact edit that caused it.
    const [allTodoItems, allTasks] = await Promise.all([loadArcStrategyTodoItems(), loadTasks()]);
    const outside = resolveArcStrategyTasksOutsideStageRange(updated, allTodoItems, allTasks);
    setOutsideRangeWarnings((current) => (outside.length > 0 ? { ...current, [stage.id]: outside } : { ...current, [stage.id]: [] }));
    reload();
  }

  function handleDismissOutsideRangeWarning(stageId: string) {
    setOutsideRangeWarnings((current) => ({ ...current, [stageId]: [] }));
  }

  async function handleToggleStageComplete(stage: ArcStrategyStage) {
    const now = new Date().toISOString();
    const updated = stage.completedAt === null ? completeArcStrategyStage(stage, now) : reopenArcStrategyStage(stage, now);
    await upsertArcStrategyStage(updated);
    reload();
  }

  async function handleDeleteStage(stageId: string) {
    await deleteArcStrategyStageCascade(stageId);
    reload();
  }

  /**
   * Likes are never offered here -- the trainee can't yet know whether
   * this helps (same "no like buttons during SELECTION" rule the rest
   * of ARCHI's own learning systems already follow). urgency/importance
   * are clamped to the same 1-10 scale arc/tasks.ts's own
   * Task.todoUrgency/todoImportance use, so a value typed outside that
   * range never silently reaches storage.
   */
  async function handleAddTodoItem(stageId: string) {
    if (!newTodoName.trim()) return;
    const now = new Date().toISOString();
    const urgency = Math.min(10, Math.max(1, Number(newTodoUrgency) || 5));
    const importance = Math.min(10, Math.max(1, Number(newTodoImportance) || 5));
    const durationMinutes = newTodoDurationMinutes.trim() ? Number(newTodoDurationMinutes) : null;
    const frequencyPerWeek = newTodoKind === "recurring" && newTodoFrequencyPerWeek.trim() ? Number(newTodoFrequencyPerWeek) : null;
    const item = createArcStrategyTodoItem(
      generateArcStrategyTodoItemId(),
      stageId,
      strategyId,
      newTodoName.trim(),
      newTodoKind,
      newTodoDescription.trim() || null,
      urgency,
      importance,
      durationMinutes,
      newTodoDueDate.trim() || null,
      frequencyPerWeek,
      now,
    );
    await upsertArcStrategyTodoItem(item);
    setNewTodoName("");
    setNewTodoDescription("");
    setNewTodoDurationMinutes("");
    setNewTodoDueDate("");
    setNewTodoFrequencyPerWeek("");
    reload();
  }

  async function handleDeleteTodoItem(itemId: string) {
    await deleteArcStrategyTodoItemCascade(itemId);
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
    await deleteArcStrategyCascade(strategyId);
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
                    <Pressable
                      style={styles.smallButtonSecondary}
                      onPress={() => router.push({ pathname: "/arc-strategy/[id]/stage-summary", params: { id: strategyId, stageId: stage.id } })}
                    >
                      <Text style={styles.smallButtonSecondaryText}>סיכום שלב</Text>
                    </Pressable>
                    <Pressable style={styles.smallButtonDanger} onPress={() => void handleDeleteStage(stage.id)}>
                      <Text style={styles.smallButtonDangerText}>מחיקה</Text>
                    </Pressable>
                  </View>

                  {/* ARC Strategy task, Stage 12 ("adaptive editing"):
                      never automatic -- a task that fell outside this
                      stage's own (possibly just-edited) date range is
                      only ever surfaced here, as an explicit choice.
                      "השאר כך" merely dismisses the warning (the Task
                      itself was never touched by the edit above);
                      "תזמון מחדש" deep-links into that exact SAME task's
                      own existing editor -- never a second, competing
                      replanning mechanism. */}
                  {(outsideRangeWarnings[stage.id]?.length ?? 0) > 0 && (
                    <View style={styles.outsideRangeWarning}>
                      <Text style={styles.outsideRangeWarningTitle}>משימות מתוזמנות מחוץ לטווח התאריכים של השלב</Text>
                      {outsideRangeWarnings[stage.id]!.map((task) => (
                        <View key={task.id} style={styles.outsideRangeTaskRow}>
                          <Text style={styles.outsideRangeTaskTitle}>
                            {task.title} ({task.scheduledDate})
                          </Text>
                          <Pressable style={styles.smallButtonSecondary} onPress={() => router.push({ pathname: "/tasks/[id]/edit", params: { id: task.id } })}>
                            <Text style={styles.smallButtonSecondaryText}>תזמון מחדש</Text>
                          </Pressable>
                        </View>
                      ))}
                      <Pressable style={styles.smallButtonSecondary} onPress={() => handleDismissOutsideRangeWarning(stage.id)}>
                        <Text style={styles.smallButtonSecondaryText}>השאר כך</Text>
                      </Pressable>
                    </View>
                  )}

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

                      <Text style={styles.todoSectionTitle}>משימות קבועות</Text>
                      {resolveTodoItemsForStage(todoItems, stage.id).filter((item) => item.kind === "recurring").length === 0 && <Text style={styles.hint}>עדיין לא נוספו משימות קבועות.</Text>}
                      {resolveTodoItemsForStage(todoItems, stage.id)
                        .filter((item) => item.kind === "recurring")
                        .map((item) => (
                          <TodoItemRow key={item.id} item={item} onDelete={() => void handleDeleteTodoItem(item.id)} />
                        ))}

                      <Text style={styles.todoSectionTitle}>משימות חד-פעמיות</Text>
                      {resolveTodoItemsForStage(todoItems, stage.id).filter((item) => item.kind === "one_time").length === 0 && <Text style={styles.hint}>עדיין לא נוספו משימות חד-פעמיות.</Text>}
                      {resolveTodoItemsForStage(todoItems, stage.id)
                        .filter((item) => item.kind === "one_time")
                        .map((item) => (
                          <TodoItemRow key={item.id} item={item} onDelete={() => void handleDeleteTodoItem(item.id)} />
                        ))}

                      <View style={styles.addTodoBlock}>
                        <Text style={styles.todoSectionTitle}>+ משימה אסטרטגית</Text>
                        <TextInput style={styles.textInput} value={newTodoName} onChangeText={setNewTodoName} placeholder="שם המשימה" />
                        <View style={styles.chipRow}>
                          {(["recurring", "one_time"] as const).map((kind) => (
                            <Pressable key={kind} style={[styles.kindChip, newTodoKind === kind && styles.kindChipSelected]} onPress={() => setNewTodoKind(kind)}>
                              <Text style={[styles.kindChipText, newTodoKind === kind && styles.kindChipTextSelected]}>{TODO_KIND_LABELS[kind]}</Text>
                            </Pressable>
                          ))}
                        </View>
                        <TextInput style={styles.textInput} value={newTodoDescription} onChangeText={setNewTodoDescription} placeholder="תיאור (אופציונלי)" />
                        <View style={styles.row}>
                          <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoUrgency} onChangeText={setNewTodoUrgency} placeholder="דחיפות 1-10" keyboardType="number-pad" />
                          <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoImportance} onChangeText={setNewTodoImportance} placeholder="חשיבות 1-10" keyboardType="number-pad" />
                          <TextInput style={[styles.textInput, styles.smallNumberInput]} value={newTodoDurationMinutes} onChangeText={setNewTodoDurationMinutes} placeholder="משך (דק')" keyboardType="number-pad" />
                        </View>
                        <TextInput style={styles.textInput} value={newTodoDueDate} onChangeText={setNewTodoDueDate} placeholder="תאריך יעד (אופציונלי, YYYY-MM-DD)" />
                        {newTodoKind === "recurring" && (
                          <TextInput style={styles.textInput} value={newTodoFrequencyPerWeek} onChangeText={setNewTodoFrequencyPerWeek} placeholder="תדירות רצויה (פעמים בשבוע, אופציונלי)" keyboardType="number-pad" />
                        )}
                        <Pressable style={[styles.addButton, !newTodoName.trim() && styles.addButtonDisabled]} disabled={!newTodoName.trim()} onPress={() => void handleAddTodoItem(stage.id)}>
                          <Text style={styles.addButtonText}>הוספה</Text>
                        </Pressable>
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

/**
 * One lightweight To-Do item's own read-only summary row -- never a
 * like/rating affordance (the trainee can't yet know whether this
 * helps, same "no like buttons during selection" rule every other
 * learning system in this app already follows). Deletion (via
 * onDelete, wired to deleteArcStrategyTodoItemCascade) orphans any
 * already-scheduled linked Task's own arcStrategyTodoItemId rather
 * than touching the Task itself -- see data/arcStrategy.ts's own doc.
 */
function TodoItemRow({ item, onDelete }: { item: ArcStrategyTodoItem; onDelete: () => void }) {
  return (
    <View style={styles.todoRow}>
      <View style={styles.todoInfo}>
        <Text style={styles.todoName}>{item.name}</Text>
        <Text style={styles.todoMeta}>
          דחיפות {item.urgency} · חשיבות {item.importance}
          {item.estimatedDurationMinutes !== null ? ` · ${item.estimatedDurationMinutes} דק'` : ""}
          {item.kind === "recurring" && item.desiredFrequencyPerWeek !== null ? ` · ${item.desiredFrequencyPerWeek}x בשבוע` : ""}
        </Text>
        {!!item.description && <Text style={styles.todoDescription}>{item.description}</Text>}
      </View>
      <Pressable style={styles.smallButtonDanger} onPress={onDelete}>
        <Text style={styles.smallButtonDangerText}>מחיקה</Text>
      </Pressable>
    </View>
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
  outsideRangeWarning: { backgroundColor: "#FFF7E6", borderRadius: 8, padding: 10, marginTop: 8, gap: 6 },
  outsideRangeWarningTitle: { fontSize: 13, fontWeight: "700", color: "#a06a00", textAlign: "right" },
  outsideRangeTaskRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  outsideRangeTaskTitle: { fontSize: 13, color: "#444", textAlign: "right", flex: 1 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  colorChip: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "transparent" },
  colorChipSelected: { borderColor: "#000" },
  addStageBlock: { marginTop: 10, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  todoSectionTitle: { fontSize: 13, fontWeight: "700", textAlign: "right", marginTop: 10, marginBottom: 6, color: "#444" },
  todoRow: { flexDirection: "row-reverse", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#f0f0f0", paddingVertical: 8, gap: 8 },
  todoInfo: { flex: 1 },
  todoName: { fontSize: 14, fontWeight: "600", textAlign: "right" },
  todoMeta: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 2 },
  todoDescription: { fontSize: 12, color: "#888", textAlign: "right", marginTop: 2 },
  addTodoBlock: { marginTop: 10, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  smallNumberInput: { flex: 1 },
  kindChip: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  kindChipSelected: { backgroundColor: "#0a7ea4" },
  kindChipText: { color: "#0a7ea4", fontSize: 13, fontWeight: "600" },
  kindChipTextSelected: { color: "#fff" },
  deleteStrategyLink: { marginTop: 24, alignItems: "flex-end" },
  deleteStrategyLinkText: { color: "#c62828", fontSize: 13 },
  confirmDeleteRow: { marginTop: 24, alignItems: "flex-end", gap: 6 },
  confirmDeleteText: { fontSize: 13, color: "#444", textAlign: "right" },
});
