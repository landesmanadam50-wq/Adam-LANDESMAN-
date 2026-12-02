import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { getTask } from "../data/storage.ts";

/**
 * live/PostponementEmotionalScreen.tsx (route /tasks/[id]/postpone-emotional)
 *
 * Unified ARC Simplification: the 2-smiley ("❤️ מצב רגשי") check-in is
 * replaced by a single plain "קשה לפעול" button, opening the new
 * unified Act Now flow (/act-now) scoped to this exact task -- `taskId`
 * is passed straight through (never re-resolved), so the exercise and
 * its small-action timer are linked to THIS task.
 *
 * Replaces this flow's own previous direct jump to
 * live/ArcWindowScreen.tsx's generic spontaneous/full/mini chooser --
 * that chooser is still fully intact and reachable from its own
 * existing entry points (a task's OPTIONAL arcWindowMinutesBefore),
 * just no longer what "מצב רגשי" here opens.
 */
export default function PostponementEmotionalScreen({ taskId }: { taskId: string; outcomeId?: string }) {
  const [task, setTask] = useState<Task | null>(null);

  useFocusEffect(
    useCallback(() => {
      getTask(taskId).then(setTask);
    }, [taskId]),
  );

  if (!task) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.taskName}>{task.title}</Text>
        <Text style={styles.title}>איך אתה מרגיש כרגע?</Text>
        <Pressable style={styles.hardToActButton} onPress={() => router.push({ pathname: "/act-now", params: { taskId } })}>
          <Text style={styles.hardToActButtonText}>קשה לפעול</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flex: 1, padding: 24, justifyContent: "center" },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  taskName: { fontSize: 15, textAlign: "right", color: "#666", marginBottom: 6 },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", marginBottom: 20 },
  hardToActButton: { alignItems: "center", borderWidth: 2, borderColor: "#0a7ea4", borderRadius: 14, paddingVertical: 24 },
  hardToActButtonText: { color: "#0a7ea4", fontSize: 16, fontWeight: "700" },
});
