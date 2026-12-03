import { Pressable, StyleSheet, Text, View } from "react-native";

/**
 * live/components/NeedArcOrGreatPathChoice.tsx
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: the
 * "Need ARC" / "מעולה 😊" 2-button choice, factored out of
 * live/ArcFocusCheckInScreen.tsx (Stage 5) once live/ArcBehaviourLiveScreen.tsx
 * needed the exact same markup -- the visual shape only; each caller
 * keeps its own navigation logic (different destinations depending on
 * which exercise/task is asking).
 */
export default function NeedArcOrGreatPathChoice({ onChooseNeedArc, onChooseGreatPath }: { onChooseNeedArc: () => void; onChooseGreatPath: () => void }) {
  return (
    <View style={styles.checkInRow}>
      <Pressable style={styles.checkInButton} onPress={onChooseNeedArc}>
        <Text style={styles.checkInLabel}>Need ARC</Text>
      </Pressable>
      <Pressable style={styles.checkInButton} onPress={onChooseGreatPath}>
        <Text style={styles.checkInLabel}>מעולה 😊</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  checkInRow: { flexDirection: "row-reverse", gap: 16 },
  checkInButton: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, alignItems: "center", gap: 6 },
  checkInLabel: { fontSize: 14, color: "#333", fontWeight: "600" },
});
