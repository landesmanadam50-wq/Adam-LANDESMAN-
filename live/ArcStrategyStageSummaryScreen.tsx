import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { completeArcStrategyStage, resolveArcStrategyStageDisplayStatus, type ArcStrategy, type ArcStrategyStage, type ArcStrategyStageSummary } from "../arc/arcStrategy.ts";
import { resolveArcStrategyStageProgress, type ArcStrategyTodoCompletion, type ArcStrategyTodoItem } from "../arc/arcStrategyTodo.ts";
import { createArcLearningInsight, generateArcLearningInsightId } from "../arc/arcLearningInsight.ts";
import {
  getArcStrategy,
  loadArcStrategyStages,
  loadArcStrategyTodoCompletions,
  loadArcStrategyTodoItems,
  upsertArcLearningInsightEntry,
  upsertArcStrategyStage,
} from "../data/storage.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";

const STATUS_LABELS: Record<string, string> = { future: "עתידי", active: "פעיל", overdue: "חלף הזמן", completed: "הושלם" };

/**
 * live/ArcStrategyStageSummaryScreen.tsx (route
 * /arc-strategy/[id]/stage-summary?stageId=...)
 *
 * ARC Strategy task, Stage 12 ("when a stage ends, offer an OPTIONAL
 * -- never blocking -- summary screen"): reachable any time from the
 * strategy edit screen or the diagram, NEVER forced -- a stage that
 * ended with its summary never filled in just keeps showing as
 * "overdue" (arc/arcStrategy.ts's own resolveArcStrategyStageDisplayStatus),
 * never silently promoted to "completed." Saving the free-text fields
 * here never marks the stage complete by itself -- only the explicit
 * "סמן כהושלם" action does, via the SAME completeArcStrategyStage
 * every other completion toggle in this feature already uses.
 *
 * "Save insight to ARC Learning" is itself fully optional and reuses
 * the EXISTING capture path verbatim (createArcLearningInsight +
 * upsertArcLearningInsightEntry, the same two calls
 * build/ArcLearningTopicDetailScreen.tsx's own "הפוך לתובנה" button
 * already uses) -- no new field added to ArcLearningInsight, and the
 * resulting insight is a perfectly ordinary, freestanding one with no
 * back-reference to this stage (consistent with the plan's own "no new
 * field on ArcLearningInsight -- it stays freestanding exactly as
 * today").
 */
export default function ArcStrategyStageSummaryScreen({ strategyId, stageId }: { strategyId: string; stageId: string }) {
  const [strategy, setStrategy] = useState<ArcStrategy | null>(null);
  const [stage, setStage] = useState<ArcStrategyStage | null>(null);
  const [todoItems, setTodoItems] = useState<ArcStrategyTodoItem[]>([]);
  const [completions, setCompletions] = useState<ArcStrategyTodoCompletion[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [achievedText, setAchievedText] = useState("");
  const [notAchievedText, setNotAchievedText] = useState("");
  const [insightsText, setInsightsText] = useState("");
  const [savedInsightJustNow, setSavedInsightJustNow] = useState(false);

  const reload = useCallback(() => {
    Promise.all([getArcStrategy(strategyId), loadArcStrategyStages(), loadArcStrategyTodoItems(), loadArcStrategyTodoCompletions()]).then(
      ([loadedStrategy, allStages, allTodoItems, allCompletions]) => {
        setStrategy(loadedStrategy);
        const foundStage = allStages.find((candidate) => candidate.id === stageId) ?? null;
        setStage(foundStage);
        setTodoItems(allTodoItems);
        setCompletions(allCompletions);
        if (foundStage?.summary) {
          setAchievedText(foundStage.summary.achievedText);
          setNotAchievedText(foundStage.summary.notAchievedText);
          setInsightsText(foundStage.summary.insightsText);
        }
        setLoaded(true);
      },
    );
  }, [strategyId, stageId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  function buildSummary(): ArcStrategyStageSummary {
    return { achievedText: achievedText.trim(), notAchievedText: notAchievedText.trim(), insightsText: insightsText.trim(), recordedAt: new Date().toISOString() };
  }

  async function handleSaveSummary() {
    if (!stage) return;
    await upsertArcStrategyStage({ ...stage, summary: buildSummary(), updatedAt: new Date().toISOString() });
    reload();
  }

  async function handleMarkComplete() {
    if (!stage) return;
    const now = new Date().toISOString();
    await upsertArcStrategyStage(completeArcStrategyStage(stage, now, buildSummary()));
    reload();
  }

  async function handleSaveInsightToArcLearning() {
    if (!insightsText.trim()) return;
    const now = new Date().toISOString();
    const insight = createArcLearningInsight(generateArcLearningInsightId(), insightsText.trim(), now);
    await upsertArcLearningInsightEntry(insight);
    setSavedInsightJustNow(true);
  }

  if (!loaded || !strategy || !stage) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const status = resolveArcStrategyStageDisplayStatus(stage, todayLocalDateString());
  const progress = resolveArcStrategyStageProgress(stage, todoItems, completions);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>סיכום שלב</Text>
        <Text style={styles.stageName}>{stage.name}</Text>
        <Text style={styles.stageMeta}>
          {strategy.name} · {stage.startDate} — {stage.endDate} · {STATUS_LABELS[status]}
        </Text>

        <View style={styles.progressBlock}>
          <Text style={styles.sectionTitle}>התקדמות</Text>
          <Text style={styles.progressLine}>
            משימות חד-פעמיות: {progress.oneTime.completed} / {progress.oneTime.total} הושלמו
          </Text>
          {progress.recurring.length === 0 && <Text style={styles.hint}>אין משימות קבועות בשלב זה.</Text>}
          {progress.recurring.map((item) => (
            <Text key={item.todoItemId} style={styles.progressLine}>
              {item.name}: בוצעה {item.completionsTotal} פעמים{item.desiredFrequencyPerWeek !== null ? ` (יעד: ${item.desiredFrequencyPerWeek} בשבוע)` : ""}
            </Text>
          ))}
        </View>

        <Text style={styles.label}>מה הושג?</Text>
        <TextInput style={[styles.textInput, styles.multiline]} value={achievedText} onChangeText={setAchievedText} multiline placeholder="מה הצלחת להשיג בשלב הזה?" />

        <Text style={styles.label}>מה לא הושג?</Text>
        <TextInput style={[styles.textInput, styles.multiline]} value={notAchievedText} onChangeText={setNotAchievedText} multiline placeholder="מה נשאר לא גמור או לא הצליח?" />

        <Text style={styles.label}>תובנות</Text>
        <TextInput style={[styles.textInput, styles.multiline]} value={insightsText} onChangeText={setInsightsText} multiline placeholder="מה למדת מהשלב הזה?" />

        <Pressable style={styles.addButton} onPress={() => void handleSaveSummary()}>
          <Text style={styles.addButtonText}>שמירת הסיכום</Text>
        </Pressable>

        {!!insightsText.trim() && (
          <Pressable style={styles.secondaryActionButton} onPress={() => void handleSaveInsightToArcLearning()}>
            <Text style={styles.secondaryActionButtonText}>{savedInsightJustNow ? "התובנה נשמרה ל-ARC Learning ✓" : "שמירת התובנה ל-ARC Learning"}</Text>
          </Pressable>
        )}

        <View style={styles.actionsRow}>
          <Pressable style={styles.secondaryActionButton} onPress={() => router.push(`/arc-strategy/${strategyId}/edit`)}>
            <Text style={styles.secondaryActionButtonText}>הארכת השלב / עריכה</Text>
          </Pressable>
          <Pressable style={styles.secondaryActionButton} onPress={() => router.push(`/arc-strategy/${strategyId}/diagram`)}>
            <Text style={styles.secondaryActionButtonText}>מעבר לדיאגרמה</Text>
          </Pressable>
        </View>

        <Pressable style={styles.completeButton} onPress={() => void handleMarkComplete()}>
          <Text style={styles.completeButtonText}>{stage.completedAt === null ? "סמן שלב כהושלם" : "השלב כבר הושלם"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  stageName: { fontSize: 17, fontWeight: "700", textAlign: "right" },
  stageMeta: { fontSize: 13, color: "#666", textAlign: "right", marginTop: 4, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", marginBottom: 6 },
  progressBlock: { backgroundColor: "#F5FAFD", borderRadius: 10, padding: 12, marginBottom: 16 },
  progressLine: { fontSize: 13, color: "#444", textAlign: "right", marginTop: 2 },
  hint: { fontSize: 13, color: "#777", textAlign: "right" },
  label: { fontSize: 13, color: "#444", textAlign: "right", marginTop: 10, marginBottom: 4 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 15, marginBottom: 8, textAlign: "right" },
  multiline: { minHeight: 70, textAlignVertical: "top" },
  addButton: { backgroundColor: "#0a7ea4", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 8 },
  addButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  secondaryActionButton: { flex: 1, borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 10, paddingVertical: 10, alignItems: "center", marginTop: 10 },
  secondaryActionButtonText: { color: "#0a7ea4", fontWeight: "600", fontSize: 13 },
  actionsRow: { flexDirection: "row-reverse", gap: 8 },
  completeButton: { backgroundColor: "#2E7D32", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 16 },
  completeButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
