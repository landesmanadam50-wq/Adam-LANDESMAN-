import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { appendArcGymRehearsalLogEntry } from "../data/storage.ts";
import { createArcGymRehearsalLogEntry } from "../arc/arcGymRehearsal.ts";
import type { ArcGymRehearsalCategory } from "../arc/arcGymRehearsal.ts";

/**
 * build/ArcGymScreen.tsx (route /arc-gym)
 *
 * Unified ARC Simplification: ARC GYM is now a trimmed hub listing only
 * the surviving sub-features (ARC Focus, ARC Decision, ARC Writing, and
 * the saved Focus-exercise list) -- ARC Behaviour/Memory/Result/
 * Perspective/Goal and their own screens/links are removed.
 *
 * MethodUnify task, Stage 24: a new "תרגול" (rehearsal) section --
 * each button opens the exact same shared engine screen the real thing
 * already uses, standalone, never a parallel engine:
 *  - תחושות רגשיות -> /arc-feel (already task-less by design).
 *  - דחפים -> /act-now?mode=arc_urge_capability (MethodUnify Stage 17,
 *    standalone, never ARC Addiction's own separate hand-off route).
 *  - התנהגות, טריגרים ו-ARC Manifest -> plain /act-now (taskId: null,
 *    the same standalone entry Home's own single button used before
 *    Stage 17's two-button redesign) -- ARC Manifest is never a
 *    separate destination of its own (arc/arcManifestStep.ts), so it's
 *    reached naturally as this same session's own tail.
 *  - מסוגלות -> /task-library (Stage 19): the ability track is always
 *    configured per task identity (arc/taskArcBehaviourSettings.ts),
 *    so rehearsing it means picking an existing identity that already
 *    has a profile, never inventing a default one.
 * Each tap also records a lightweight rehearsal-log entry
 * (arc/arcGymRehearsal.ts) before navigating -- fire-and-forget, never
 * blocking the navigation itself.
 */
export default function ArcGymScreen() {
  function openRehearsal(category: ArcGymRehearsalCategory, destination: Parameters<typeof router.push>[0]) {
    void appendArcGymRehearsalLogEntry(createArcGymRehearsalLogEntry(category, new Date().toISOString()));
    router.push(destination);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>🏋️ ARC GYM — חדר הכושר של ARC</Text>
        <Text style={styles.subtitle}>תרגל את הכלים שלך.</Text>

        <Pressable style={styles.arcFocusLinkCard} onPress={() => router.push("/arc-gym/arc-focus")}>
          <Text style={styles.arcFocusLinkText}>🎯 ARC Focus</Text>
        </Pressable>

        <Pressable style={styles.decisionLinkCard} onPress={() => router.push("/arc-gym/decision")}>
          <Text style={styles.decisionLinkText}>🤔 ARC Decision — קבלת החלטות</Text>
        </Pressable>

        <Pressable style={styles.focusExerciseLinkCard} onPress={() => router.push("/arc-gym/focus-exercise")}>
          <Text style={styles.focusExerciseLinkText}>📋 תרגילי Focus שמורים</Text>
        </Pressable>

        <Pressable style={styles.writingLinkCard} onPress={() => router.push("/arc-gym/writing")}>
          <Text style={styles.writingLinkText}>✍️ ARC Writing — כתיבה וספרים</Text>
        </Pressable>

        <Text style={styles.rehearsalSectionTitle}>תרגול</Text>

        <Pressable style={styles.rehearsalCard} onPress={() => openRehearsal("emotional_state", "/arc-feel")}>
          <Text style={styles.rehearsalCardText}>💙 תרגול תחושות רגשיות (ARC Feel)</Text>
        </Pressable>

        <Pressable style={styles.rehearsalCard} onPress={() => openRehearsal("urge", { pathname: "/act-now", params: { mode: "arc_urge_capability" } })}>
          <Text style={styles.rehearsalCardText}>🌊 תרגול דחפים (ARC Urge)</Text>
        </Pressable>

        <Pressable style={styles.rehearsalCard} onPress={() => openRehearsal("behavior", "/act-now")}>
          <Text style={styles.rehearsalCardText}>🎯 תרגול התנהגות, טריגרים ו-ARC Manifest</Text>
        </Pressable>

        <Pressable style={styles.rehearsalCard} onPress={() => openRehearsal("ability", "/task-library")}>
          <Text style={styles.rehearsalCardText}>💪 תרגול מסוגלות (לפי משימה קיימת)</Text>
        </Pressable>

        <Pressable style={styles.rehearsalHistoryLinkRow} onPress={() => router.push("/arc-gym/rehearsal-history")}>
          <Text style={styles.rehearsalHistoryLinkText}>היסטוריית תרגול</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 20 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 6 },
  subtitle: { fontSize: 14, color: "#666", textAlign: "right", marginBottom: 20 },
  arcFocusLinkCard: { borderWidth: 1, borderColor: "#1565C0", borderRadius: 12, padding: 14, alignItems: "flex-end", marginBottom: 12 },
  arcFocusLinkText: { color: "#1565C0", fontSize: 15, fontWeight: "600", textAlign: "right" },
  decisionLinkCard: { borderWidth: 1, borderColor: "#2E7D32", borderRadius: 12, padding: 14, alignItems: "flex-end", marginBottom: 12 },
  decisionLinkText: { color: "#2E7D32", fontSize: 15, fontWeight: "600", textAlign: "right" },
  focusExerciseLinkCard: { borderWidth: 1, borderColor: "#1565C0", borderRadius: 12, padding: 14, alignItems: "flex-end", marginBottom: 12 },
  focusExerciseLinkText: { color: "#1565C0", fontSize: 15, fontWeight: "600", textAlign: "right" },
  writingLinkCard: { borderWidth: 1, borderColor: "#00695C", borderRadius: 12, padding: 14, alignItems: "flex-end", marginBottom: 20 },
  writingLinkText: { color: "#00695C", fontSize: 15, fontWeight: "600", textAlign: "right" },
  rehearsalSectionTitle: { fontSize: 17, fontWeight: "700", textAlign: "right", marginBottom: 10 },
  rehearsalCard: { backgroundColor: "#F5FAFD", borderRadius: 12, padding: 14, alignItems: "flex-end", marginBottom: 10 },
  rehearsalCardText: { color: "#222", fontSize: 14, fontWeight: "600", textAlign: "right" },
  rehearsalHistoryLinkRow: { alignItems: "flex-end", paddingVertical: 8 },
  rehearsalHistoryLinkText: { color: "#1565C0", fontSize: 13, fontWeight: "600" },
});
