import { Component, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AppState, BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { getTask } from "../data/storage.ts";
import { clearActNowBlockingAlert, resolveOwedActNowBlockingAlert } from "../data/actNowBlockingAlert.ts";

/**
 * live/ActNowBlockScreen.tsx (route /act-now-block)
 *
 * ARCHI -- Unified ARC Simplification, Stage 4: the full-screen UI
 * data/actNowBlockingAlert.ts's own fullScreenAction opens (even over a
 * locked screen) when the blocking "לפעול עכשיו" alert fires, or that
 * the trainee lands on by tapping the alert notification itself.
 * Modeled on live/TaskAlarmScreen.tsx's own already-proven
 * fullScreenAction pattern, with two additions that screen doesn't
 * need: a hardware-back override (this screen is meant to resist a
 * casual back-press while the alert is still owed -- see the on-screen
 * copy below for the honest limit of what that actually achieves), and
 * an always-rendered emergency-exit button in its own tiny local error
 * boundary, placed BEFORE anything else in the tree so it keeps working
 * even if the rest of this screen's content throws.
 *
 * Platform limitation, stated here exactly as data/actNowBlockingAlert.ts's
 * own module doc states it: Android gives a normal app no way to truly
 * block the home button, recents, or the notification shade. Overriding
 * hardware back only swallows the BACK key specifically, while this
 * screen is focused -- it is not, and is not claimed to be, true OS-
 * level lockout.
 */
function EmergencyExitButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable style={styles.emergencyButton} onPress={onPress}>
      <Text style={styles.emergencyButtonText}>יציאת חירום</Text>
    </Pressable>
  );
}

class EmergencyExitBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default function ActNowBlockScreen({ taskId }: { taskId: string }) {
  const [task, setTask] = useState<Task | null>(null);

  useFocusEffect(
    useCallback(() => {
      getTask(taskId).then(setTask);
    }, [taskId])
  );

  // Swallows the hardware back key while this screen is focused. A
  // casual back-press alone must never silently dismiss an alert that
  // is still owed -- only the explicit "קשה לפעול"/emergency-exit
  // buttons below (via clearActNowBlockingAlert) do that.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => subscription.remove();
  }, []);

  // Re-launch-on-resume guard: if the alert was already resolved
  // elsewhere (e.g. cleared from a notification action added later, or
  // the task was started/completed through a different path) while
  // this screen was backgrounded, close it automatically on return
  // rather than keep nagging for an alert that's no longer owed.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      resolveOwedActNowBlockingAlert().then((owed) => {
        if (!owed || owed.taskId !== taskId) router.back();
      });
    });
    return () => subscription.remove();
  }, [taskId]);

  async function handleActNow() {
    await clearActNowBlockingAlert();
    router.replace({ pathname: "/act-now", params: { taskId } });
  }

  async function handleEmergencyExit() {
    await clearActNowBlockingAlert();
    router.back();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <EmergencyExitBoundary>
        <EmergencyExitButton onPress={handleEmergencyExit} />
      </EmergencyExitBoundary>

      <View style={styles.content}>
        <Text style={styles.title}>לפעול עכשיו</Text>
        <Text style={styles.taskName}>{task?.title ?? ""}</Text>
        <Text style={styles.hint}>אנדרואיד לא מאפשר לאפליקציה לחסום לגמרי את הטלפון -- המסך הזה מתעקש וחוזר, אבל הוא לא נעילה אמיתית של המכשיר.</Text>

        <Pressable style={styles.primaryButton} onPress={handleActNow}>
          <Text style={styles.primaryButtonText}>קשה לפעול</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#111" },
  content: { flex: 1, padding: 28, justifyContent: "center", gap: 14 },
  title: { fontSize: 22, fontWeight: "800", textAlign: "center", color: "#fff", marginBottom: 4 },
  taskName: { fontSize: 26, fontWeight: "700", textAlign: "center", color: "#fff", marginBottom: 20 },
  hint: { fontSize: 13, textAlign: "center", color: "#aaa", marginBottom: 32 },
  primaryButton: { backgroundColor: "#0a7ea4", paddingVertical: 20, borderRadius: 14, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "800", fontSize: 20 },
  emergencyButton: { position: "absolute", top: 12, left: 12, zIndex: 10, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#555" },
  emergencyButtonText: { color: "#999", fontSize: 12 },
});
