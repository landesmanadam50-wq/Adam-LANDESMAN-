/**
 * live/ArcActTrainingScreen.tsx (route: /arc-motivation/act-training/[trackId])
 *
 * ARC Act progressive training task: reached from
 * live/NewArcLiveScreen.tsx's own returnToTask() ONLY when the session
 * was linked to a MotivationTrack that actually has a trained action
 * defined (track.actActionText) -- never forced otherwise. Sequence: a
 * growing-over-time timer for performing the action (same
 * arc/taskTimer.ts math as ARC Feel's hold timer, its own dedicated
 * ArcActTimerRun storage slot) -> a gratitude step
 * (arc/postActionCompletion.ts's "gratitude" stage, unchanged) -> a
 * 3-way choice (another ARC exercise / a break / continue the task),
 * the last of which is genuinely new ground: offering to resume the
 * main TaskTimerRun if one is already active, or start it fresh
 * otherwise, rather than silently clobbering it.
 */
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import type { MotivationTrack } from "../arc/motivationTrack.ts";
import { loadMotivationTracks, upsertMotivationTrack } from "../data/motivationTrackStorage.ts";
import { computeNextDurationTarget } from "../arc/progressiveTrainingProgression.ts";
import { createTaskTimerRun, generateTaskTimerRunId, getTaskTimerStatus, shortenTaskTimerRun } from "../arc/taskTimer.ts";
import type { TaskTimerRun } from "../arc/taskTimer.ts";
import { clearArcActTimerRun, loadArcActTimerRun, loadTaskTimerRun, saveArcActTimerRun } from "../data/storage.ts";
import { createEmptyPostActionCompletionState, getPostActionCompletionCopy } from "../arc/postActionCompletion.ts";
import type { PostActionCompletionState } from "../arc/postActionCompletion.ts";
import { arcAddictionStyles as styles } from "./components/arcAddictionStyles.ts";

type ActTrainingStep = "perform" | "gratitude" | "choosing";

export default function ArcActTrainingScreen() {
  const { trackId, taskId } = useLocalSearchParams<{ trackId: string; taskId: string }>();

  const [track, setTrack] = useState<MotivationTrack | null>(null);
  const [run, setRun] = useState<TaskTimerRun | null>(null);
  const [step, setStep] = useState<ActTrainingStep>("perform");
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [completion, setCompletion] = useState<PostActionCompletionState>(createEmptyPostActionCompletionState());
  const [activeTaskRun, setActiveTaskRun] = useState<TaskTimerRun | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      loadMotivationTracks().then((tracks) => {
        const found = tracks.find((candidate) => candidate.id === trackId) ?? null;
        setTrack(found);
        if (!found) router.replace("/");
      });
      loadArcActTimerRun().then((existing) => {
        setRun(existing && existing.taskId === trackId && existing.completedAt === null ? existing : null);
      });
    }, [trackId])
  );

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  async function startPerforming(track_: MotivationTrack) {
    const now = new Date().toISOString();
    const freshRun = createTaskTimerRun(track_.id, generateTaskTimerRunId(), track_.actCurrentDurationSeconds / 60, now);
    await saveArcActTimerRun(freshRun);
    setRun(freshRun);
  }

  async function finishPerforming(track_: MotivationTrack, completedInFull: boolean) {
    await clearArcActTimerRun();
    setRun(null);
    const nextDuration = computeNextDurationTarget(track_.actCurrentDurationSeconds, track_.actProgression, completedInFull);
    const updated = { ...track_, actCurrentDurationSeconds: nextDuration };
    setTrack(updated);
    await upsertMotivationTrack(updated);
    setStep("gratitude");
  }

  function shortenPerforming() {
    if (!run) return;
    const shortened = shortenTaskTimerRun(run, Math.max(5 / 60, (run.durationMinutes * 60 - 5) / 60));
    setRun(shortened);
    void saveArcActTimerRun(shortened);
  }

  async function beginChoosing() {
    setStep("choosing");
    const existing = await loadTaskTimerRun();
    setActiveTaskRun(existing && existing.completedAt === null ? existing : null);
  }

  function chooseAnotherArcExercise() {
    router.replace("/arc-motivation");
  }

  function chooseBreak() {
    router.replace("/");
  }

  function continueThisTask() {
    router.replace({ pathname: "/tasks/[id]", params: { id: taskId, autoStart: "1" } });
  }

  function resumeOtherActiveTask(otherTaskId: string) {
    router.replace({ pathname: "/tasks/[id]", params: { id: otherTaskId } });
  }

  if (!track) {
    return <SafeAreaView style={styles.safeArea} />;
  }

  if (step === "perform") {
    if (!run) {
      return (
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>אימון הדרגתי -- ARC Act</Text>
            <Text style={styles.body}>{`עכשיו מבצעים: ${track.actActionText}, למשך ${track.actCurrentDurationSeconds} שניות.`}</Text>
            <Pressable style={styles.button} onPress={() => void startPerforming(track)}>
              <Text style={styles.buttonText}>התחלת הביצוע</Text>
            </Pressable>
            <Pressable style={styles.linkButton} onPress={() => void beginChoosing()}>
              <Text style={styles.linkButtonText}>דילוג על שלב זה</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      );
    }
    const status = getTaskTimerStatus(run, nowTick);
    if (status.complete) void finishPerforming(track, true);
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{track.actActionText}</Text>
          <Text style={[styles.title, { textAlign: "center" }]}>{Math.ceil(status.remainingSeconds)}</Text>
          <Pressable style={styles.secondaryButton} onPress={shortenPerforming}>
            <Text style={styles.secondaryButtonText}>קיצור הזמן הזה</Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={() => void finishPerforming(track, false)}>
            <Text style={styles.linkButtonText}>סיום מוקדם</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (step === "gratitude") {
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
          <Pressable style={styles.button} onPress={() => void beginChoosing()}>
            <Text style={styles.buttonText}>{copy.buttonLabel}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // step === "choosing"
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>מה הלאה?</Text>
        <Pressable style={styles.button} onPress={chooseAnotherArcExercise}>
          <Text style={styles.buttonText}>תרגיל ARC נוסף</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={chooseBreak}>
          <Text style={styles.buttonText}>לצאת להפסקה</Text>
        </Pressable>
        {activeTaskRun === undefined ? null : activeTaskRun && activeTaskRun.taskId !== taskId ? (
          <>
            <Pressable style={styles.button} onPress={() => resumeOtherActiveTask(activeTaskRun.taskId)}>
              <Text style={styles.buttonText}>להמשיך את הטיימר הפעיל (משימה אחרת)</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={continueThisTask}>
              <Text style={styles.secondaryButtonText}>להתחיל טיימר חדש למשימה הזו</Text>
            </Pressable>
          </>
        ) : activeTaskRun && activeTaskRun.taskId === taskId ? (
          <Pressable style={styles.button} onPress={continueThisTask}>
            <Text style={styles.buttonText}>להמשיך את הטיימר הפעיל במשימה</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.button} onPress={continueThisTask}>
            <Text style={styles.buttonText}>להמשיך במשימה</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
