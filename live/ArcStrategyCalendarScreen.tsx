import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { createArcStrategyStage, generateArcStrategyStageId, resolveNextStageOrderForStrategy, type ArcStrategy, type ArcStrategyStage } from "../arc/arcStrategy.ts";
import { ARC_STRATEGY_STAGE_COLOR_PRESETS, DEFAULT_ARC_STRATEGY_STAGE_COLOR } from "../arc/arcStrategyStageColors.ts";
import { resolveArcStrategyStagesForDate } from "../arc/arcStrategyTodo.ts";
import { loadArcStrategies, loadArcStrategyStages, upsertArcStrategyStage } from "../data/storage.ts";
import ArcStrategyMonthCalendar from "./components/ArcStrategyMonthCalendar.tsx";

/**
 * live/ArcStrategyCalendarScreen.tsx (route /arc-strategy/calendar,
 * optional ?strategyId= and ?date= to pre-filter/pre-focus)
 *
 * ARC Strategy task, Stage 8: ONE shared monthly calendar across every
 * strategy, with an optional filter -- the spec's own "when several
 * strategies are active in parallel, allow filtering by strategy"
 * implies one calendar with a filter control, never a separate
 * calendar per strategy (that is the per-strategy DIAGRAM's own job,
 * Stage 9). Reloads on focus straight from data/storage.ts, same
 * no-separate-cache convention as every other ARC Strategy screen.
 */
export default function ArcStrategyCalendarScreen({ initialStrategyId = null, initialFocusDate = null }: { initialStrategyId?: string | null; initialFocusDate?: string | null }) {
  const [strategies, setStrategies] = useState<ArcStrategy[]>([]);
  const [stages, setStages] = useState<ArcStrategyStage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filterStrategyId, setFilterStrategyId] = useState<string | null>(initialStrategyId);

  const [rangeSelectionActive, setRangeSelectionActive] = useState(false);
  const [draftRange, setDraftRange] = useState<{ start: string; end: string } | null>(null);
  const [draftStrategyId, setDraftStrategyId] = useState<string | null>(initialStrategyId);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState<string>(DEFAULT_ARC_STRATEGY_STAGE_COLOR);

  const [selectedDayDetail, setSelectedDayDetail] = useState<string | null>(null);

  const reload = useCallback(() => {
    Promise.all([loadArcStrategies(), loadArcStrategyStages()]).then(([loadedStrategies, loadedStages]) => {
      setStrategies(loadedStrategies);
      setStages(loadedStages);
      setLoaded(true);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const visibleStages = filterStrategyId ? stages.filter((stage) => stage.strategyId === filterStrategyId) : stages;

  function startRangeSelection() {
    setSelectedDayDetail(null);
    setDraftRange(null);
    setDraftStrategyId(filterStrategyId);
    setRangeSelectionActive(true);
  }

  function handleRangeSelected(start: string, end: string) {
    setRangeSelectionActive(false);
    setDraftRange({ start, end });
  }

  async function handleCreateStage() {
    if (!draftRange || !draftStrategyId || !draftName.trim()) return;
    const now = new Date().toISOString();
    const allStages = await loadArcStrategyStages();
    const order = resolveNextStageOrderForStrategy(allStages, draftStrategyId);
    const stage = createArcStrategyStage(generateArcStrategyStageId(), draftStrategyId, draftName.trim(), "", draftRange.start, draftRange.end, draftColor, order, now);
    await upsertArcStrategyStage(stage);
    setDraftRange(null);
    setDraftName("");
    reload();
  }

  function cancelDraft() {
    setRangeSelectionActive(false);
    setDraftRange(null);
    setDraftName("");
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

  const dayDetailStages = selectedDayDetail ? resolveArcStrategyStagesForDate(visibleStages, selectedDayDetail) : [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>הלוח החודשי</Text>

        <View style={styles.chipRow}>
          <Pressable style={[styles.filterChip, filterStrategyId === null && styles.filterChipSelected]} onPress={() => setFilterStrategyId(null)}>
            <Text style={[styles.filterChipText, filterStrategyId === null && styles.filterChipTextSelected]}>הכל</Text>
          </Pressable>
          {strategies.map((strategy) => (
            <Pressable key={strategy.id} style={[styles.filterChip, filterStrategyId === strategy.id && styles.filterChipSelected]} onPress={() => setFilterStrategyId(strategy.id)}>
              <Text style={[styles.filterChipText, filterStrategyId === strategy.id && styles.filterChipTextSelected]}>{strategy.name}</Text>
            </Pressable>
          ))}
        </View>

        <ArcStrategyMonthCalendar
          stages={visibleStages}
          initialFocusDate={initialFocusDate}
          rangeSelectionActive={rangeSelectionActive}
          onRangeSelected={handleRangeSelected}
          onDayPress={(date) => setSelectedDayDetail(date)}
        />

        {!rangeSelectionActive && !draftRange && (
          <Pressable style={styles.addButton} onPress={startRangeSelection}>
            <Text style={styles.addButtonText}>+ סמן טווח לשלב חדש</Text>
          </Pressable>
        )}

        {rangeSelectionActive && (
          <Pressable style={styles.cancelLink} onPress={cancelDraft}>
            <Text style={styles.cancelLinkText}>ביטול בחירת טווח</Text>
          </Pressable>
        )}

        {draftRange && (
          <View style={styles.draftBlock}>
            <Text style={styles.draftRangeText}>
              {draftRange.start} — {draftRange.end}
            </Text>
            {filterStrategyId === null && (
              <>
                <Text style={styles.label}>לאיזו אסטרטגיה?</Text>
                <View style={styles.chipRow}>
                  {strategies.map((strategy) => (
                    <Pressable key={strategy.id} style={[styles.filterChip, draftStrategyId === strategy.id && styles.filterChipSelected]} onPress={() => setDraftStrategyId(strategy.id)}>
                      <Text style={[styles.filterChipText, draftStrategyId === strategy.id && styles.filterChipTextSelected]}>{strategy.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            <TextInput style={styles.textInput} value={draftName} onChangeText={setDraftName} placeholder="שם השלב" />
            <View style={styles.chipRow}>
              {Object.entries(ARC_STRATEGY_STAGE_COLOR_PRESETS).map(([word, hex]) => (
                <Pressable key={word} style={[styles.colorChip, { backgroundColor: hex }, draftColor === hex && styles.colorChipSelected]} onPress={() => setDraftColor(hex)} />
              ))}
            </View>
            <View style={styles.row}>
              <Pressable style={[styles.addButton, (!draftName.trim() || !draftStrategyId) && styles.addButtonDisabled]} disabled={!draftName.trim() || !draftStrategyId} onPress={() => void handleCreateStage()}>
                <Text style={styles.addButtonText}>יצירת שלב</Text>
              </Pressable>
              <Pressable style={styles.cancelLink} onPress={cancelDraft}>
                <Text style={styles.cancelLinkText}>ביטול</Text>
              </Pressable>
            </View>
          </View>
        )}

        {selectedDayDetail && (
          <View style={styles.dayDetailBlock}>
            <Text style={styles.dayDetailTitle}>{selectedDayDetail}</Text>
            {dayDetailStages.length === 0 && <Text style={styles.hint}>אין שלבים בתאריך זה.</Text>}
            {dayDetailStages.map((stage) => {
              const strategy = strategies.find((candidate) => candidate.id === stage.strategyId);
              return (
                <View key={stage.id} style={styles.dayDetailRow}>
                  <View style={[styles.colorDot, { backgroundColor: stage.color }]} />
                  <View style={styles.dayDetailInfo}>
                    <Text style={styles.dayDetailStageName}>{stage.name}</Text>
                    <Text style={styles.dayDetailStrategyName}>{strategy?.name ?? ""}</Text>
                  </View>
                  <Pressable style={styles.smallButton} onPress={() => router.push(`/arc-strategy/${stage.strategyId}/edit`)}>
                    <Text style={styles.smallButtonText}>עריכה</Text>
                  </Pressable>
                </View>
              );
            })}
            <Pressable style={styles.cancelLink} onPress={() => setSelectedDayDetail(null)}>
              <Text style={styles.cancelLinkText}>סגירה</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 16 },
  hint: { fontSize: 14, textAlign: "right", color: "#666", marginBottom: 16 },
  label: { fontSize: 13, color: "#444", textAlign: "right", marginTop: 10, marginBottom: 4 },
  row: { flexDirection: "row-reverse", gap: 8, alignItems: "center" },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  filterChip: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  filterChipSelected: { backgroundColor: "#0a7ea4" },
  filterChipText: { color: "#0a7ea4", fontSize: 13, fontWeight: "600" },
  filterChipTextSelected: { color: "#fff" },
  addButton: { backgroundColor: "#0a7ea4", paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 16 },
  addButtonDisabled: { opacity: 0.5 },
  addButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  cancelLink: { paddingVertical: 10, alignItems: "center" },
  cancelLinkText: { color: "#666", fontSize: 13 },
  draftBlock: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginTop: 16 },
  draftRangeText: { fontSize: 15, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 15, marginBottom: 8, textAlign: "right" },
  colorChip: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "transparent" },
  colorChipSelected: { borderColor: "#000" },
  dayDetailBlock: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, padding: 12, marginTop: 16 },
  dayDetailTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", marginBottom: 8 },
  dayDetailRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: "#f0f0f0", paddingVertical: 8 },
  colorDot: { width: 14, height: 14, borderRadius: 7 },
  dayDetailInfo: { flex: 1 },
  dayDetailStageName: { fontSize: 14, fontWeight: "600", textAlign: "right" },
  dayDetailStrategyName: { fontSize: 12, color: "#666", textAlign: "right" },
  smallButton: { backgroundColor: "#0a7ea4", borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  smallButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
});
