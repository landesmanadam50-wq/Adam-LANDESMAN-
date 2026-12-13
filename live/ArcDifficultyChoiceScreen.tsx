/**
 * live/ArcDifficultyChoiceScreen.tsx (route /arc-difficulty-choice)
 *
 * Floating Overlay Restructure task, Stage 3: the new, standalone 3-way
 * "יש קושי" picker -- the floating overlay's own "יש קושי" button
 * deep-links straight here (never shows its own menu inside the
 * floating window itself, per the spec's section 5). Distinct from the
 * EXISTING, task-SCOPED `live/TaskPreActionChoiceScreen.tsx` (reached
 * only from the proactive pre-task notification, which keeps using it
 * unchanged): this screen is reachable at any time from the persistent
 * overlay, so it resolves "the relevant task" itself -- today's real,
 * resolved plan (data/dailyPlan.ts's resolveTodaysScheduledPlan) ->
 * resolveCurrentTaskState -> resolveMostUrgentScheduledEntry, falling
 * back to no task at all when nothing qualifies -- rather than
 * requiring a pre-known taskId param.
 *
 * - "לפעול" -> ARC Act (/act-now, taskId when one was resolved).
 * - "רגש" -> ARC Feel (/arc-feel) -- task-less; no multi-track picker
 *   exists for Feel today (no "EmotionTrack" model backs one), so none
 *   is built here, per the plan's own explicit scope decision.
 * - "דחף" -> AddictionProfilePicker (the trainee's own personal urge
 *   tracks), shown in place exactly like TaskPreActionChoiceScreen's
 *   own "יש לי דחף חזק" branch already does.
 */

import { useEffect, useState } from "react";
import { SafeAreaView, StyleSheet, Text, View, Pressable } from "react-native";
import { router } from "expo-router";

import { resolveTodaysScheduledPlan } from "../data/dailyPlan.ts";
import { resolveCurrentTaskState, resolveMostUrgentScheduledEntry } from "../arc/dailyPlan.ts";
import AddictionProfilePicker from "./components/AddictionProfilePicker.tsx";

type ChoiceBranch = "none" | "urge";

export default function ArcDifficultyChoiceScreen() {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [branch, setBranch] = useState<ChoiceBranch>("none");

  useEffect(() => {
    let cancelled = false;
    void resolveTodaysScheduledPlan().then((scheduled) => {
      if (cancelled) return;
      const state = resolveCurrentTaskState(scheduled, new Date());
      const entry = resolveMostUrgentScheduledEntry(state);
      setTaskId(entry?.task.id ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function goToArcAct() {
    router.push({ pathname: "/act-now", params: taskId ? { taskId } : {} });
  }

  function goToArcFeel() {
    router.push("/arc-feel");
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.centered}>
        <Text style={styles.prompt}>איזה סוג קושי זה?</Text>

        {branch === "urge" ? (
          <AddictionProfilePicker returnToTaskId={taskId} />
        ) : (
          <>
            <Pressable style={styles.primaryButton} onPress={goToArcAct}>
              <Text style={styles.primaryButtonText}>לפעול</Text>
            </Pressable>
            <Pressable style={styles.primaryButton} onPress={goToArcFeel}>
              <Text style={styles.primaryButtonText}>רגש</Text>
            </Pressable>
            <Pressable style={styles.primaryButton} onPress={() => setBranch("urge")}>
              <Text style={styles.primaryButtonText}>דחף</Text>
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
  prompt: { fontSize: 20, fontWeight: "700", textAlign: "center", color: "#111" },
  primaryButton: { width: "100%", backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 16, paddingHorizontal: 24, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
