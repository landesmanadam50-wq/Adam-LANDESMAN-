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
 * "קשה לי להתחיל" is a Stage-2 compile-safety placeholder only -- the
 * real Act Now flow doesn't exist until Stage 3 -- so it just returns
 * to Task LIVE (this screen is always reached via router.push from
 * live/ActiveTaskScreen.tsx's performStart(), so there is always a
 * screen to go back to) rather than starting anything.
 */
export default function ArcFocusCheckInScreen({ id, arcFocusPracticeId }: { id: string; arcFocusPracticeId: string }) {
  function chooseReady() {
    const returnToTaskId = id === STANDALONE_ARC_TASK_ID ? null : id;
    handleArcFocusCheckInChoice("direct", { arcFocusPracticeId, returnToTaskId });
  }

  // TODO(Stage 3): replace with the real Act Now flow once it exists.
  function chooseHardToStart() {
    router.back();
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
