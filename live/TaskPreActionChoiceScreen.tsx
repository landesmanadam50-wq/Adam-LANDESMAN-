/**
 * live/TaskPreActionChoiceScreen.tsx (route /task-pre-action-choice)
 *
 * EntryUpgrade task: the new proactive "מה אתה מרגיש כרגע?" chooser --
 * reached only from the (now-generalized) pre-task notification
 * (data/needArcPreTaskNotification.ts), never inserted into any
 * existing manual entry point (live/ActiveTaskScreen.tsx's own ARC Act
 * button, Home's generic ARC Urge button, build/ArcAddictionHomeScreen.tsx's
 * own "מרגיש דחף עכשיו" quick-start all stay completely unchanged).
 *
 * Three choices, matching the user's own spec exactly:
 *  - "קשה לי להתחיל לפעול" -> ARC Act (/act-now?taskId=X), unchanged.
 *  - "יש לי דחף חזק לעשות משהו אחר" -> AddictionProfilePicker (the
 *    trainee's own personal urge tracks), full sequence (no skip --
 *    this is a direct entry, never routed through ARC Act first).
 *  - "אני מוכן להתחיל" -> straight to the task screen.
 *
 * `needArcAlertClear` mirrors app/act-now.tsx's own existing param --
 * set only by the floating overlay's own dedicated pre-task-alert row
 * (OverlayService.kt's openNeedArcAlert, now pointed at this route
 * instead of /act-now directly) -- clears the persisted alert state
 * and cancels the backup notification once, so the alert never
 * reappears for this task occurrence.
 */

import { useEffect, useState } from "react";
import { SafeAreaView, StyleSheet, Text, View, Pressable } from "react-native";
import { useLocalSearchParams, router } from "expo-router";

import { getTask } from "../data/storage.ts";
import type { Task } from "../arc/tasks.ts";
import { clearNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";
import AddictionProfilePicker from "./components/AddictionProfilePicker.tsx";

type ChoiceBranch = "none" | "urge";

export default function TaskPreActionChoiceScreen() {
  const { taskId, needArcAlertClear } = useLocalSearchParams<{ taskId?: string; needArcAlertClear?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [branch, setBranch] = useState<ChoiceBranch>("none");

  useEffect(() => {
    if (needArcAlertClear) void clearNeedArcPreTaskAlert();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; a stable route param.
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!taskId) return;
    void getTask(taskId).then((loaded) => {
      if (!cancelled) setTask(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  function goToArcAct() {
    if (taskId) router.push({ pathname: "/act-now", params: { taskId } });
  }

  function goToTask() {
    if (taskId) router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.centered}>
        <Text style={styles.title}>{task?.title ?? "המשימה שלך"}</Text>
        <Text style={styles.prompt}>מה אתה מרגיש כרגע?</Text>

        {branch === "urge" ? (
          <AddictionProfilePicker returnToTaskId={taskId ?? null} />
        ) : (
          <>
            <Pressable style={styles.primaryButton} onPress={goToArcAct}>
              <Text style={styles.primaryButtonText}>קשה לי להתחיל לפעול</Text>
            </Pressable>
            <Pressable style={styles.primaryButton} onPress={() => setBranch("urge")}>
              <Text style={styles.primaryButtonText}>יש לי דחף חזק לעשות משהו אחר</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={goToTask}>
              <Text style={styles.secondaryButtonText}>אני מוכן להתחיל</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  title: { fontSize: 18, fontWeight: "700", textAlign: "center", color: "#222" },
  prompt: { fontSize: 20, fontWeight: "700", textAlign: "center", color: "#111" },
  primaryButton: { width: "100%", backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 24, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondaryButton: { width: "100%", borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 24, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 16 },
});
