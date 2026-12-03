import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { handleArcFocusCheckInChoice } from "../data/emotionalCheckInRouting.ts";
import { STANDALONE_ARC_TASK_ID } from "../arc/newArcLiveTypes.ts";
import { clearSupportiveExperienceContext, loadSupportiveExperienceContext } from "../data/storage.ts";
import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx";

/**
 * live/ArcFocusCheckInScreen.tsx (route /tasks/[id]/arc-focus/check-in)
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 5: the old
 * old 2-button check-in becomes the spec's own
 * 2-choice start screen -- "Need ARC" opens the unified Act Now flow
 * (live/ActNowFlowScreen.tsx via /act-now), now with a return-context
 * (`returnTo: "arc_focus"`) so completing it hands the trainee back
 * into THIS exact practice instead of today's one-way dead end; "מעולה
 * 😊" opens the new great-path feeling+body-language picker
 * (live/GreatPathFeelingAndBodyLanguageScreen.tsx via /great-path-choice)
 * instead of going straight into the exercise as the old "אני מוכן" did.
 *
 * Resumption rule: before rendering either button, checks for an
 * already-saved arc/supportiveExperienceContext.ts record whose origin
 * matches THIS exact practice -- set either by a completed great-path
 * pick or by a completed Need ARC hand-off, both of which (see their
 * own call sites) re-tag the context to this practice's own id before
 * anything could navigate back here. If found, skips straight through
 * to handleArcFocusCheckInChoice with no re-asking; never reads a
 * context from an unrelated origin.
 */
export default function ArcFocusCheckInScreen({ id, arcFocusPracticeId }: { id: string; arcFocusPracticeId: string }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const context = await loadSupportiveExperienceContext();
      if (!cancelled && context && context.origin.kind === "arc_focus" && context.origin.practiceId === arcFocusPracticeId) {
        chooseReady();
        return;
      }
      // No match for THIS practice -- a genuinely fresh start of this
      // check-in, so any unrelated stale context left over from an
      // earlier, different exercise is cleared here rather than left to
      // linger (section 8's "never leak stale data" rule).
      if (!cancelled) {
        await clearSupportiveExperienceContext();
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; arcFocusPracticeId is a stable route param.
  }, []);

  function chooseReady() {
    const returnToTaskId = id === STANDALONE_ARC_TASK_ID ? null : id;
    handleArcFocusCheckInChoice({ arcFocusPracticeId, returnToTaskId });
  }

  function chooseNeedArc() {
    const taskId = id === STANDALONE_ARC_TASK_ID ? null : id;
    router.push(taskId ? { pathname: "/act-now", params: { taskId, returnTo: "arc_focus", arcFocusPracticeId } } : { pathname: "/act-now", params: { returnTo: "arc_focus", arcFocusPracticeId } });
  }

  function chooseGreatPath() {
    router.push({ pathname: "/great-path-choice", params: { origin: "arc_focus", arcFocusPracticeId, taskId: id } });
  }

  if (!ready) {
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
        <Text style={styles.title}>🎯 ARC Focus</Text>
        <NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flex: 1, padding: 24, justifyContent: "center", alignItems: "center", gap: 20 },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  hint: { fontSize: 14, color: "#666" },
});
