/**
 * live/ArcFeelTrainingScreen.tsx (route: /arc-emotion/feel-training/[trackId])
 *
 * ARC Feel progressive training task ("turn ARCHI... into a system
 * that gradually trains emotional... capabilities"): reached from
 * live/NewArcLiveScreen.tsx's own returnToTask() ONLY when the session
 * was linked to an EmotionTrack that actually has a supportive posture
 * defined (track.supportiveOpeningRegions) -- never forced otherwise.
 * Sequence: hold the supportive body language (a growing-over-time
 * timer, built on arc/taskTimer.ts's own pause/resume-free math, same
 * as ARC Addiction's wait timer in spirit but a completely separate,
 * dedicated storage slot -- data/storage.ts's ArcFeelHoldTimerRun) ->
 * an optional supportive action -> a gratitude step reusing
 * arc/postActionCompletion.ts's own "gratitude" stage copy unchanged ->
 * the SAME final return-to-task destination (replan/morning
 * flow/standalone/task) live/NewArcLiveScreen.tsx's own returnToTask
 * would have gone to, carried here as this screen's own route params.
 *
 * Never forces holding an uncomfortable posture or performing an
 * unneeded supportive action: "סיים מוקדם" always ends the hold
 * early (no growth applied that round, exactly mirroring ARC
 * Addiction's own "not meeting a target simply leaves it where it
 * was"), and the supportive-action step is skipped entirely when the
 * track never defined one.
 */
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import type { EmotionTrack } from "../arc/emotionTrack.ts";
import { loadEmotionTracks, upsertEmotionTrack } from "../data/emotionTrackStorage.ts";
import { resolveBodyScanOpeningRole } from "../arc/bodyScanSelection.ts";
import { computeNextDurationTarget } from "../arc/progressiveTrainingProgression.ts";
import { createTaskTimerRun, finishTaskTimerRunEarly, generateTaskTimerRunId, getTaskTimerStatus, shortenTaskTimerRun } from "../arc/taskTimer.ts";
import type { TaskTimerRun } from "../arc/taskTimer.ts";
import { clearArcFeelHoldTimerRun, loadArcFeelHoldTimerRun, loadArcResultExercises, saveArcFeelHoldTimerRun } from "../data/storage.ts";
import { hasLinkedArcResult } from "../arc/arcResult.ts";
import { createEmptyPostActionCompletionState, getPostActionCompletionCopy } from "../arc/postActionCompletion.ts";
import type { PostActionCompletionState } from "../arc/postActionCompletion.ts";
import BodySilhouetteMap from "./components/BodySilhouetteMap.tsx";
import { arcAddictionStyles as styles } from "./components/arcAddictionStyles.ts";

type FeelTrainingStep = "hold" | "action" | "gratitude";

export default function ArcFeelTrainingScreen() {
  const { trackId, taskId, autoStart, returnToReplan, morningFlowCheckIn } = useLocalSearchParams<{
    trackId: string;
    taskId: string;
    autoStart?: string;
    returnToReplan?: string;
    morningFlowCheckIn?: string;
  }>();

  const [track, setTrack] = useState<EmotionTrack | null>(null);
  const [run, setRun] = useState<TaskTimerRun | null>(null);
  const [step, setStep] = useState<FeelTrainingStep>("hold");
  const [actionStartedAt, setActionStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [completion, setCompletion] = useState<PostActionCompletionState>(createEmptyPostActionCompletionState());

  useFocusEffect(
    useCallback(() => {
      loadEmotionTracks().then((tracks) => {
        const found = tracks.find((candidate) => candidate.id === trackId) ?? null;
        setTrack(found);
        if (!found) void finishReturnToTask();
      });
      loadArcFeelHoldTimerRun().then((existing) => {
        if (existing && existing.taskId === trackId && existing.completedAt === null) {
          setRun(existing);
        } else {
          setRun(null);
        }
      });
    }, [trackId])
  );

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  async function finishReturnToTask() {
    if (returnToReplan === "1") {
      router.replace("/replan-time");
      return;
    }
    if (morningFlowCheckIn === "1") {
      router.replace("/");
      return;
    }
    if (!taskId) {
      router.replace("/");
      return;
    }
    const exercises = await loadArcResultExercises();
    if (hasLinkedArcResult(exercises, taskId)) {
      router.replace({ pathname: "/arc-result-suggestion", params: { taskId, ...(autoStart === "1" ? { autoStart: "1" } : {}) } });
      return;
    }
    router.replace({ pathname: "/tasks/[id]", params: { id: taskId, ...(autoStart === "1" ? { autoStart: "1" } : {}) } });
  }

  async function startHold(track_: EmotionTrack) {
    const now = new Date().toISOString();
    const freshRun = createTaskTimerRun(track_.id, generateTaskTimerRunId(), track_.feelHoldCurrentDurationSeconds / 60, now);
    await saveArcFeelHoldTimerRun(freshRun);
    setRun(freshRun);
  }

  async function finishHold(track_: EmotionTrack, completedInFull: boolean) {
    await clearArcFeelHoldTimerRun();
    setRun(null);
    const nextDuration = computeNextDurationTarget(track_.feelHoldCurrentDurationSeconds, track_.feelHoldProgression, completedInFull);
    const updated = { ...track_, feelHoldCurrentDurationSeconds: nextDuration };
    setTrack(updated);
    await upsertEmotionTrack(updated);
    setStep(track_.feelSupportiveActionText ? "action" : "gratitude");
  }

  function shortenHold(track_: EmotionTrack) {
    if (!run) return;
    const shortened = shortenTaskTimerRun(run, Math.max(5 / 60, (run.durationMinutes * 60 - 5) / 60));
    setRun(shortened);
    void saveArcFeelHoldTimerRun(shortened);
  }

  if (!track) {
    return <SafeAreaView style={styles.safeArea} />;
  }

  if (step === "hold") {
    if (!run) {
      return (
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>אימון הדרגתי -- ARC Feel</Text>
            <Text style={styles.body}>{`עכשיו נחזיק את שפת הגוף התומכת למשך ${track.feelHoldCurrentDurationSeconds} שניות.`}</Text>
            <BodySilhouetteMap
              selectedColor="#1565C0"
              isSelected={(region, side) => resolveBodyScanOpeningRole(track.supportiveOpeningRegions, region, side) === "opening_and_supportive"}
              onToggle={() => {}}
            />
            <Pressable style={styles.button} onPress={() => void startHold(track)}>
              <Text style={styles.buttonText}>התחלת ההחזקה</Text>
            </Pressable>
            <Pressable style={styles.linkButton} onPress={() => setStep(track.feelSupportiveActionText ? "action" : "gratitude")}>
              <Text style={styles.linkButtonText}>דילוג על שלב זה</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      );
    }
    const status = getTaskTimerStatus(run, nowTick);
    if (status.complete) void finishHold(track, true);
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>מחזיקים את שפת הגוף התומכת</Text>
          <BodySilhouetteMap
            selectedColor="#1565C0"
            isSelected={(region, side) => resolveBodyScanOpeningRole(track.supportiveOpeningRegions, region, side) === "opening_and_supportive"}
            onToggle={() => {}}
          />
          <Text style={[styles.title, { textAlign: "center" }]}>{Math.ceil(status.remainingSeconds)}</Text>
          <Pressable style={styles.secondaryButton} onPress={() => shortenHold(track)}>
            <Text style={styles.secondaryButtonText}>קיצור הזמן הזה</Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={() => void finishHold(track, false)}>
            <Text style={styles.linkButtonText}>סיום מוקדם</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (step === "action") {
    if (!actionStartedAt) {
      return (
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>פעולה תומכת</Text>
            <Text style={styles.body}>{track.feelSupportiveActionText}</Text>
            <Pressable style={styles.button} onPress={() => setActionStartedAt(Date.now())}>
              <Text style={styles.buttonText}>התחלה</Text>
            </Pressable>
            <Pressable style={styles.linkButton} onPress={() => setStep("gratitude")}>
              <Text style={styles.linkButtonText}>דילוג -- אין צורך בפעולה הזו כרגע</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      );
    }
    const elapsedSeconds = (nowTick - actionStartedAt) / 1000;
    const remaining = Math.max(0, (track.feelSupportiveActionDurationSeconds ?? 20) - elapsedSeconds);
    if (remaining <= 0) setStep("gratitude");
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{track.feelSupportiveActionText}</Text>
          <Text style={[styles.title, { textAlign: "center" }]}>{Math.ceil(remaining)}</Text>
          <Pressable style={styles.linkButton} onPress={() => setStep("gratitude")}>
            <Text style={styles.linkButtonText}>סיום מוקדם</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // step === "gratitude"
  const copy = getPostActionCompletionCopy("gratitude", completion, null);
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.body}>{copy.body}</Text>
        <TextInput
          style={[styles.input, { minHeight: 80 }]}
          value={completion.gratitudeText ?? ""}
          onChangeText={(text) => setCompletion({ ...completion, gratitudeText: text })}
          textAlign="right"
          multiline
          placeholder="(רשות)"
        />
        <Pressable style={styles.button} onPress={() => void finishReturnToTask()}>
          <Text style={styles.buttonText}>{copy.buttonLabel}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
