import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

/**
 * build/ArcGymScreen.tsx (route /arc-gym)
 *
 * Unified ARC Simplification: ARC GYM is now a trimmed hub listing only
 * the surviving sub-features (ARC Focus, ARC Decision, ARC Writing, and
 * the saved Focus-exercise list) -- ARC Behaviour/Memory/Result/
 * Perspective/Goal and their own screens/links are removed.
 */
export default function ArcGymScreen() {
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
});
