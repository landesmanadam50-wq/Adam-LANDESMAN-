import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { resolveArcStrategyStageDisplayStatus, resolveStagesForStrategy, type ArcStrategy, type ArcStrategyStage } from "../arc/arcStrategy.ts";
import { loadArcStrategies, loadArcStrategyStages } from "../data/storage.ts";
import { todayLocalDateString } from "../program/dateUtils.ts";

interface StrategyWithStages {
  strategy: ArcStrategy;
  stages: ArcStrategyStage[];
}

const STATUS_LABELS: Record<string, string> = {
  future: "עתידי",
  active: "פעיל",
  overdue: "חלף הזמן",
  completed: "הושלם",
};

/**
 * live/ArcStrategyHomeScreen.tsx (route /arc-strategy)
 *
 * ARC Strategy task: the main entry point -- create/list/edit multiple
 * strategies in parallel, each with a progress summary (which of its
 * own stages are active now vs future vs overdue vs completed, per
 * arc/arcStrategy.ts's own resolveArcStrategyStageDisplayStatus -- a
 * strategy itself is NEVER shown as "completed," only its stages are,
 * exactly as the spec requires). Entry points from here to the monthly
 * calendar (shared across all strategies) and to each strategy's own
 * stage diagram land once Stage 8/9 build those routes.
 */
export default function ArcStrategyHomeScreen() {
  const [entries, setEntries] = useState<StrategyWithStages[] | null>(null);

  const reload = useCallback(() => {
    Promise.all([loadArcStrategies(), loadArcStrategyStages()]).then(([strategies, stages]) => {
      setEntries(strategies.map((strategy) => ({ strategy, stages: resolveStagesForStrategy(stages, strategy.id) })));
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (!entries) {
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
        <Text style={styles.title}>ARC Strategy</Text>
        <Text style={styles.subtitle}>תכנון אסטרטגי חודשי וארוך טווח</Text>

        <View style={styles.row}>
          <Pressable style={styles.secondaryButton} onPress={() => router.push("/arc-strategy/calendar")}>
            <Text style={styles.secondaryButtonText}>לוח חודשי</Text>
          </Pressable>
        </View>

        {entries.length === 0 && <Text style={styles.hint}>עדיין לא נוצרו אסטרטגיות.</Text>}

        {entries.map(({ strategy, stages }) => {
          const statusCounts: Record<string, number> = { future: 0, active: 0, overdue: 0, completed: 0 };
          for (const stage of stages) statusCounts[resolveArcStrategyStageDisplayStatus(stage, todayLocal)]++;
          const activeStage = stages.find((stage) => resolveArcStrategyStageDisplayStatus(stage, todayLocal) === "active") ?? null;

          return (
            <View key={strategy.id} style={styles.card}>
              <Text style={styles.strategyName}>{strategy.name}</Text>
              <Text style={styles.strategyGoal}>{strategy.mainGoal}</Text>
              {activeStage && (
                <View style={[styles.activeStageBadge, { borderColor: activeStage.color }]}>
                  <View style={[styles.activeStageDot, { backgroundColor: activeStage.color }]} />
                  <Text style={styles.activeStageText}>שלב פעיל: {activeStage.name}</Text>
                </View>
              )}
              <View style={styles.statusRow}>
                {(["active", "future", "overdue", "completed"] as const).map((status) => (
                  <Text key={status} style={styles.statusChip}>
                    {STATUS_LABELS[status]}: {statusCounts[status]}
                  </Text>
                ))}
              </View>
              <View style={styles.cardActions}>
                <Pressable style={styles.smallButton} onPress={() => router.push(`/arc-strategy/${strategy.id}/diagram`)}>
                  <Text style={styles.smallButtonText}>תרשים שלבים</Text>
                </Pressable>
                <Pressable style={styles.smallButtonSecondary} onPress={() => router.push(`/arc-strategy/${strategy.id}/edit`)}>
                  <Text style={styles.smallButtonSecondaryText}>עריכה</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <Pressable style={styles.addButton} onPress={() => router.push("/arc-strategy/new/edit")}>
          <Text style={styles.addButtonText}>+ אסטרטגיה חדשה</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right" },
  subtitle: { fontSize: 13, color: "#666", textAlign: "right", marginBottom: 16 },
  hint: { fontSize: 14, textAlign: "right", color: "#666", marginBottom: 16 },
  row: { flexDirection: "row-reverse", marginBottom: 16 },
  card: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginBottom: 12 },
  strategyName: { fontSize: 16, fontWeight: "700", textAlign: "right" },
  strategyGoal: { fontSize: 13, color: "#666", textAlign: "right", marginTop: 2, marginBottom: 8 },
  activeStageBadge: { flexDirection: "row-reverse", alignItems: "center", borderWidth: 1, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, alignSelf: "flex-end", marginBottom: 8, gap: 6 },
  activeStageDot: { width: 10, height: 10, borderRadius: 5 },
  activeStageText: { fontSize: 13, fontWeight: "600" },
  statusRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10, marginBottom: 10 },
  statusChip: { fontSize: 12, color: "#444" },
  cardActions: { flexDirection: "row-reverse", gap: 8 },
  smallButton: { backgroundColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  smallButtonSecondary: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonSecondaryText: { color: "#0a7ea4", fontSize: 12, fontWeight: "600" },
  secondaryButton: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  secondaryButtonText: { color: "#0a7ea4", fontWeight: "700", fontSize: 14 },
  addButton: { backgroundColor: "#0a7ea4", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 8 },
  addButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
