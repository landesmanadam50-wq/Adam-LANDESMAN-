/**
 * live/AddInfoChoiceScreen.tsx (route /add-info-choice)
 *
 * Floating Overlay Restructure task, Stage 3: the new, standalone 5-way
 * "+ הוסף מידע" picker -- the floating overlay's own "+ הוסף מידע"
 * button deep-links straight here (never shows its own menu inside the
 * floating window itself, per the spec's section 4). Reuses the 5
 * ALREADY-EXISTING destination screens unchanged (תובנה/שאלה/To-Do/
 * אירוע חיובי/יומן ARCHI), each via its own existing route + its own
 * existing `returnToTaskId` param convention -- `live/components/AddInfoMenu.tsx`
 * (a different, 4-option, in-place modal menu with no Question/Journal
 * option) is a SEPARATE, unrelated existing component, not reused or
 * replaced here.
 */

import { StyleSheet, Text, View, Pressable } from "react-native";
import { useLocalSearchParams, router } from "expo-router";

export default function AddInfoChoiceScreen() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const returnToTaskId = taskId ?? undefined;

  function goToInsight() {
    router.push({ pathname: "/insights/new", params: returnToTaskId ? { returnToTaskId } : {} });
  }

  function goToQuestion() {
    router.push({ pathname: "/questions/new", params: returnToTaskId ? { returnToTaskId } : {} });
  }

  function goToTodoTask() {
    router.push({ pathname: "/tasks/[id]/edit", params: { id: "new", isTodoItem: "1" } });
  }

  function goToPositiveEvent() {
    router.push({ pathname: "/positive-memories/new", params: returnToTaskId ? { returnToTaskId } : {} });
  }

  function goToDiary() {
    router.push({ pathname: "/diary/new", params: returnToTaskId ? { returnToTaskId } : {} });
  }

  return (
    <View style={styles.safeArea}>
      <View style={styles.centered}>
        <Text style={styles.prompt}>איזה סוג מידע להוסיף?</Text>
        <Pressable style={styles.primaryButton} onPress={goToInsight}>
          <Text style={styles.primaryButtonText}>תובנה</Text>
        </Pressable>
        <Pressable style={styles.primaryButton} onPress={goToQuestion}>
          <Text style={styles.primaryButtonText}>שאלה</Text>
        </Pressable>
        <Pressable style={styles.primaryButton} onPress={goToTodoTask}>
          <Text style={styles.primaryButtonText}>משימה ל-To-Do List</Text>
        </Pressable>
        <Pressable style={styles.primaryButton} onPress={goToPositiveEvent}>
          <Text style={styles.primaryButtonText}>אירוע חיובי</Text>
        </Pressable>
        <Pressable style={styles.primaryButton} onPress={goToDiary}>
          <Text style={styles.primaryButtonText}>יומן ARCHI</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  prompt: { fontSize: 20, fontWeight: "700", textAlign: "center", color: "#111", marginBottom: 8 },
  primaryButton: { width: "100%", backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 24, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
