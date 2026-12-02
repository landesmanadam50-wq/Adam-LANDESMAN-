import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { handleArcFocusCheckInChoice } from "../data/emotionalCheckInRouting.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";

/**
 * live/ArcFocusCheckInScreen.tsx (route /tasks/[id]/arc-focus/check-in)
 *
 * Unified ARC Simplification: the 3-emoji check-in is replaced by 2
 * plain-text buttons. "אני מוכן" keeps doing exactly what the old
 * "direct" (third) choice did -- dispatches through
 * data/emotionalCheckInRouting.ts's handleArcFocusCheckInChoice, which
 * goes straight into ARC Focus itself, unaffected by this rewrite.
 * "קשה לי להתחיל" opens the new unified "קשה לפעול" (Act Now) flow
 * (live/ActNowFlowScreen.tsx via the /act-now route), scoped to this
 * exact task when one is real (never the standalone sentinel).
 */
export default function ArcFocusCheckInScreen({ id, arcFocusPracticeId }: { id: string; arcFocusPracticeId: string }) {
  function chooseReady() {
    const returnToTaskId = id === STANDALONE_ARC_TASK_ID ? null : id;
    handleArcFocusCheckInChoice("direct", { arcFocusPracticeId, returnToTaskId });
  }

  function chooseHardToStart() {
    const taskId = id === STANDALONE_ARC_TASK_ID ? null : id;
    router.push(taskId ? { pathname: "/act-now", params: { taskId } } : "/act-now");
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.title}>🎯 ARC Focus</Text>
        <Text style={styles.prompt}>איך אתה מרגיש כרגע?</Text>
        <View style={styles.checkInRow}>
          <Pressable style={styles.checkInButton} onPress={chooseHardToStart}>
            <Text style={styles.checkInLabel}>קשה לי להתחיל</Text>
          </Pressable>
          <Pressable style={styles.checkInButton} onPress={chooseReady}>
            <Text style={styles.checkInLabel}>אני מוכן</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flex: 1, padding: 24, justifyContent: "center", alignItems: "center", gap: 20 },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 18, fontWeight: "600", textAlign: "center", color: "#333" },
  checkInRow: { flexDirection: "row-reverse", gap: 16 },
  checkInButton: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, alignItems: "center", gap: 6 },
  checkInLabel: { fontSize: 14, color: "#333", fontWeight: "600" },
});
