import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import {
  completeArcBehaviourSession,
  createArcBehaviourSession,
  resolveArcBehaviourImageryPrompt,
  startArcBehaviourSession,
} from "../arc/arcBehaviourSession.ts";
import type { ArcBehaviourSession } from "../arc/arcBehaviourSession.ts";
import {
  createArcBehaviourImageryTimerRun,
  finishArcBehaviourImageryTimerRunEarly,
  getArcBehaviourImageryTimerStatus,
  pauseArcBehaviourImageryTimerRun,
  resumeArcBehaviourImageryTimerRun,
} from "../arc/arcBehaviourImageryTimer.ts";
import type { ArcBehaviourImageryTimerRun } from "../arc/arcBehaviourImageryTimer.ts";
import type { SupportiveExperienceContext } from "../arc/supportiveExperienceContext.ts";
import {
  clearArcBehaviourImageryTimerRun,
  clearArcBehaviourSession,
  clearSupportiveExperienceContext,
  getTask,
  loadArcBehaviourImageryTimerRun,
  loadArcBehaviourSession,
  loadArcEnjoyPreferences,
  loadSupportiveExperienceContext,
  saveArcBehaviourImageryTimerRun,
  saveArcBehaviourSession,
  saveArcEnjoyPreferences,
} from "../data/storage.ts";
import { syncFloatingTertiaryTimer } from "../data/floatingTimerOverlay.ts";
// ARC Enjoy task, section 1/7: the generic, session-level "I liked this exercise" toggle -- category "exercise_session", fixed id "arc_behaviour". Placed inline on the imagery phase itself (this flow has NO stable finish screen -- finishImageryStep() completes and navigates away in one synchronous call), as an always-visible icon that ONLY records a like, never navigates/completes the session.
import { isLiked, toggleLike } from "../arc/arcEnjoyPreferences.ts";
import type { ArcEnjoyPreference } from "../arc/arcEnjoyPreferences.ts";
import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx";

const IMAGERY_TIMER_DURATION_OPTIONS_MINUTES = [2, 5, 10];

type ScreenPhase = "loading" | "missing_fields" | "choice" | "imagery";

/**
 * live/ArcBehaviourLiveScreen.tsx (route /tasks/[id]/arc-behaviour)
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6: the new
 * interactive exercise for a task with actionTriggerText/
 * actionReactionText set -- shows the trigger, then the same
 * "Need ARC"/"מעולה 😊" choice ARC Focus's own check-in uses (see
 * live/components/NeedArcOrGreatPathChoice.tsx). "מעולה" opens the
 * shared great-path feeling+body-language picker
 * (live/GreatPathFeelingAndBodyLanguageScreen.tsx); "Need ARC" opens
 * the unified Act Now flow with `returnTo: "arc_behaviour"`. Both paths
 * converge back onto THIS screen once a matching
 * arc/supportiveExperienceContext.ts record exists, at which point it
 * renders the imagery/rehearsal step instead of the choice buttons.
 */
export default function ArcBehaviourLiveScreen({ taskId }: { taskId: string }) {
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [session, setSession] = useState<ArcBehaviourSession | null>(null);
  const [supportiveContext, setSupportiveContext] = useState<SupportiveExperienceContext | null>(null);
  const [imageryTimerRun, setImageryTimerRun] = useState<ArcBehaviourImageryTimerRun | null>(null);
  const [now, setNow] = useState(Date.now());
  /** ARC Enjoy task, section 1/7: loaded once on mount -- feeds the always-visible "I liked this exercise" icon on the imagery phase (this flow's only real screen state). */
  const [exerciseLikePrefs, setExerciseLikePrefs] = useState<ArcEnjoyPreference[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadArcEnjoyPreferences().then((loaded) => {
      if (!cancelled) setExerciseLikePrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Records a like only -- never navigates, never calls finishImageryStep(), never otherwise affects the session. */
  async function toggleArcBehaviourExerciseLike() {
    const nextLiked = !isLiked(exerciseLikePrefs, "exercise_session", "arc_behaviour");
    const updated = toggleLike(exerciseLikePrefs, "exercise_session", "arc_behaviour", nextLiked, new Date().toISOString());
    setExerciseLikePrefs(updated);
    await saveArcEnjoyPreferences(updated);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const task = await getTask(taskId);
      if (!task || !task.actionTriggerText || !task.actionReactionText) {
        if (!cancelled) setPhase("missing_fields");
        return;
      }

      const existingSession = await loadArcBehaviourSession();
      const resumable = existingSession && existingSession.taskId === taskId && existingSession.completedAt === null ? existingSession : null;
      const resolvedSession = resumable ?? createArcBehaviourSession(taskId, task.actionTriggerText, task.actionReactionText, new Date().toISOString());
      if (!resumable) await saveArcBehaviourSession(resolvedSession);
      if (cancelled) return;
      setSession(resolvedSession);

      const context = await loadSupportiveExperienceContext();
      if (!cancelled && context && context.origin.kind === "arc_behaviour" && context.origin.taskId === taskId) {
        setSupportiveContext(context);
        const existingRun = await loadArcBehaviourImageryTimerRun();
        if (!cancelled && existingRun && existingRun.taskId === taskId && existingRun.completedAt === null) {
          setImageryTimerRun(existingRun);
          void syncFloatingTertiaryTimer({
            label: "דימוי: " + task.actionTriggerText,
            endsAtMs: new Date(existingRun.startedAt).getTime() + existingRun.durationMinutes * 60000,
          });
        }
        if (!cancelled) setPhase("imagery");
        return;
      }
      // No match for THIS task -- a genuinely fresh start of this
      // exercise, so any unrelated stale context left over from an
      // earlier, different exercise is cleared here rather than left to
      // linger (section 8's "never leak stale data" rule).
      if (!cancelled) {
        await clearSupportiveExperienceContext();
        setPhase("choice");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId is a stable route param.
  }, []);

  /** Mirrors live/ActNowFlowScreen.tsx's own timer-ticking convention -- only while the imagery timer is actually running (never while paused/finished). */
  useEffect(() => {
    if (!imageryTimerRun || imageryTimerRun.pausedAt !== null || imageryTimerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [imageryTimerRun]);

  function chooseGreatPath() {
    router.push({ pathname: "/great-path-choice", params: { origin: "arc_behaviour", taskId } });
  }

  function chooseNeedArc() {
    router.push({ pathname: "/act-now", params: { taskId, returnTo: "arc_behaviour" } });
  }

  function startImageryTimer(durationMinutes: number) {
    if (!session) return;
    const startedSession = startArcBehaviourSession(session, new Date().toISOString());
    setSession(startedSession);
    void saveArcBehaviourSession(startedSession);
    const run = createArcBehaviourImageryTimerRun(taskId, durationMinutes, new Date().toISOString());
    setImageryTimerRun(run);
    void saveArcBehaviourImageryTimerRun(run);
    // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8:
    // surfaces this run in the floating overlay's tertiary slot --
    // shared with Need ARC's own small-action timer, since the two are
    // structurally never concurrent (each flow clears its own kind
    // before starting a new one).
    void syncFloatingTertiaryTimer({
      label: "דימוי: " + session.triggerText,
      endsAtMs: new Date(run.startedAt).getTime() + run.durationMinutes * 60000,
    });
  }

  function pauseImageryTimer() {
    if (!imageryTimerRun) return;
    const paused = pauseArcBehaviourImageryTimerRun(imageryTimerRun, new Date().toISOString());
    setImageryTimerRun(paused);
    void saveArcBehaviourImageryTimerRun(paused);
  }

  function resumeImageryTimer() {
    if (!imageryTimerRun) return;
    const resumed = resumeArcBehaviourImageryTimerRun(imageryTimerRun, new Date().toISOString());
    setImageryTimerRun(resumed);
    void saveArcBehaviourImageryTimerRun(resumed);
  }

  /**
   * The ONE way out of the imagery step -- early finish and natural
   * completion both call this, same "the timer is a pacing aid, never
   * a gate" philosophy as arc/actNowDwellTimer.ts's own dwelling step.
   * Clears this session, the shared context, and the timer run
   * together -- explicit end-of-lifecycle, so a later, unrelated
   * exercise never reads stale leftover data (section 8's own "never
   * leak stale data from a previous exercise run" rule).
   */
  async function finishImageryStep() {
    void syncFloatingTertiaryTimer(null);
    if (imageryTimerRun) {
      const finished = finishArcBehaviourImageryTimerRunEarly(imageryTimerRun, new Date().toISOString());
      setImageryTimerRun(finished);
      await clearArcBehaviourImageryTimerRun();
    }
    if (session) await saveArcBehaviourSession(completeArcBehaviourSession(session, new Date().toISOString()));
    await clearArcBehaviourSession();
    await clearSupportiveExperienceContext();
    router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
  }

  if (phase === "loading") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "missing_fields") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.hint}>למשימה הזו אין עדיין טריגר ופעולה מוגדרים.</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.back()}>
            <Text style={styles.primaryButtonText}>חזרה</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return null;

  if (phase === "choice") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>🎯 ARC Behaviour</Text>
          <Text style={styles.prompt}>{session.triggerText}</Text>
          <NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />
        </View>
      </SafeAreaView>
    );
  }

  // phase === "imagery"
  const status = imageryTimerRun ? getArcBehaviourImageryTimerStatus(imageryTimerRun, now) : null;
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>🎯 ARC Behaviour</Text>
        {/* ARC Enjoy task, section 1/7: always-visible, records a like only -- no navigation, never touches finishImageryStep(). */}
        <Pressable onPress={() => void toggleArcBehaviourExerciseLike()}>
          <Text style={styles.hint}>{isLiked(exerciseLikePrefs, "exercise_session", "arc_behaviour") ? "♥ אהבתי את ARC Behaviour" : "♡ אהבתי את ARC Behaviour"}</Text>
        </Pressable>
        <Text style={styles.prompt}>{session.triggerText}</Text>
        <Text style={styles.prompt}>{session.reactionText}</Text>
        <Text style={styles.hint}>{resolveArcBehaviourImageryPrompt(session.triggerText, session.reactionText)}</Text>
        {supportiveContext && (
          <View style={styles.supportiveBanner}>
            {!!supportiveContext.secondPersonFeelingStatement && <Text style={styles.supportiveBannerLine}>{supportiveContext.secondPersonFeelingStatement}</Text>}
            {supportiveContext.bodyLanguageInstructionLines.map((line) => (
              <Text key={line} style={styles.supportiveBannerLine}>
                {line}
              </Text>
            ))}
          </View>
        )}
        {!imageryTimerRun && (
          <View style={styles.chipRow}>
            {IMAGERY_TIMER_DURATION_OPTIONS_MINUTES.map((minutes) => (
              <Pressable key={minutes} style={styles.chip} onPress={() => startImageryTimer(minutes)}>
                <Text style={styles.chipText}>{`${minutes} דקות`}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {imageryTimerRun && status && (
          <View style={styles.centered}>
            <Text style={styles.hint}>{status.paused ? "הטיימר מושהה" : `נותרו ${Math.max(0, Math.ceil(status.remainingSeconds / 60))} דקות`}</Text>
            <View style={styles.row}>
              {!status.complete &&
                (status.paused ? (
                  <Pressable style={styles.secondaryButton} onPress={resumeImageryTimer}>
                    <Text style={styles.secondaryButtonText}>המשך טיימר</Text>
                  </Pressable>
                ) : (
                  <Pressable style={styles.secondaryButton} onPress={pauseImageryTimer}>
                    <Text style={styles.secondaryButtonText}>השהה</Text>
                  </Pressable>
                ))}
              <Pressable style={styles.primaryButton} onPress={() => void finishImageryStep()}>
                <Text style={styles.primaryButtonText}>{status.complete ? "חזרה למשימה" : "סיימתי"}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 24, alignItems: "center", gap: 16 },
  centered: { flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 16, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 14, color: "#666", textAlign: "center" },
  row: { flexDirection: "row-reverse", gap: 12 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
  supportiveBanner: { width: "100%", alignItems: "center", gap: 4, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: "#E1F5FE", borderRadius: 12 },
  supportiveBannerLine: { fontSize: 13, color: "#00698C" },
});
