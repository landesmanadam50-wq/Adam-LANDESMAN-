import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import { loadArcGymRehearsalLog } from "../data/storage.ts";
import { countArcGymRehearsalsByCategory, sortArcGymRehearsalLogByRecency } from "../arc/arcGymRehearsal.ts";
import type { ArcGymRehearsalCategory, ArcGymRehearsalLogEntry } from "../arc/arcGymRehearsal.ts";

const CATEGORY_LABELS: Record<ArcGymRehearsalCategory, string> = {
  emotional_state: "תחושות רגשיות (ARC Feel)",
  urge: "דחפים (ARC Urge)",
  behavior: "התנהגות, טריגרים ו-ARC Manifest",
  ability: "מסוגלות",
};

const CATEGORY_ORDER: readonly ArcGymRehearsalCategory[] = ["emotional_state", "urge", "behavior", "ability"];

/**
 * build/ArcGymRehearsalHistoryScreen.tsx (route /arc-gym/rehearsal-history)
 *
 * MethodUnify task, Stage 25: shows the Stage 23 rehearsal-log
 * (arc/arcGymRehearsal.ts) -- per-category counts, then the most
 * recent visits. Deliberately shows ONLY rehearsal here, never a
 * second, duplicated "real practice" counter: a real completion is
 * already visible on its own real history screen for every one of
 * these categories (Task LIVE's own history for a real ARC Act run,
 * SessionReflectionScreen for ARC Feel/Urge, etc.) -- this screen's
 * whole point is to distinguish "I only rehearsed this" from that
 * existing, unduplicated real record, not to re-show it.
 */
export default function ArcGymRehearsalHistoryScreen() {
  const [entries, setEntries] = useState<ArcGymRehearsalLogEntry[]>([]);

  const reload = useCallback(() => {
    let cancelled = false;
    loadArcGymRehearsalLog().then((loaded) => {
      if (!cancelled) setEntries(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useFocusEffect(reload);

  const recent = sortArcGymRehearsalLogByRecency(entries).slice(0, 30);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>היסטוריית תרגול</Text>
        <Text style={styles.hint}>כמה פעמים תרגלת כל קטגוריה, מבלי שזו הייתה פעולה אמיתית בפועל.</Text>

        <View style={styles.countsBlock}>
          {CATEGORY_ORDER.map((category) => (
            <View key={category} style={styles.countRow}>
              <Text style={styles.countValue}>{countArcGymRehearsalsByCategory(entries, category)}</Text>
              <Text style={styles.countLabel}>{CATEGORY_LABELS[category]}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.subtitle}>תרגולים אחרונים</Text>
        {recent.length === 0 ? (
          <Text style={styles.emptyText}>עדיין לא תרגלת דרך ARC GYM</Text>
        ) : (
          recent.map((entry) => (
            <View key={entry.id} style={styles.row}>
              <Text style={styles.rowLabel}>{CATEGORY_LABELS[entry.category]}</Text>
              <Text style={styles.rowDate}>{new Date(entry.occurredAt).toLocaleString("he-IL")}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 20 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 6 },
  hint: { fontSize: 13, color: "#666", textAlign: "right", marginBottom: 16 },
  countsBlock: { gap: 8, marginBottom: 20 },
  countRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: "#F5FAFD", borderRadius: 10, padding: 12 },
  countValue: { fontSize: 18, fontWeight: "700", color: "#1565C0", minWidth: 28, textAlign: "center" },
  countLabel: { fontSize: 14, color: "#222", textAlign: "right", flex: 1 },
  subtitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginBottom: 10 },
  emptyText: { fontSize: 13, color: "#888", textAlign: "center", marginTop: 10 },
  row: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#eee", padding: 10, marginBottom: 6 },
  rowLabel: { fontSize: 14, color: "#222", textAlign: "right", fontWeight: "600" },
  rowDate: { fontSize: 12, color: "#888", textAlign: "right", marginTop: 2 },
});
