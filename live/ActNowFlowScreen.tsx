import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  advanceActNowSession,
  completeActNowSession,
  createActNowSession,
  resolveBodyLanguageOptionRegionKeys,
  resolveEligibleBodyLanguageOptions,
  resolveEncodingImageryMantra,
  selectBodyLanguageOption,
  setDesiredSuccessText,
  setFeelingSelection,
  setFirstActionText,
  setHeardSoundText,
  toggleContractionRegion,
} from "../arc/actNowFlow.ts";
import type { ActNowSessionState, BodyLanguageOptionId } from "../arc/actNowFlow.ts";
import { ACT_NOW_STEP_COPY } from "../arc/actNowCopy.ts";
import { SUPPORTIVE_FEELINGS, resolveEncodingSpreadMantra, resolveSupportiveFeelingLabel } from "../arc/supportiveFeelingCatalog.ts";
import { applyActNowSnapshotToSession, captureActNowSnapshot, findActNowSnapshotById, generateActNowSnapshotId } from "../arc/actNowSaving.ts";
import type { ActNowSnapshot } from "../arc/actNowSaving.ts";
import { createActNowSmallActionTimerRun, finishActNowSmallActionTimerRunEarly, getActNowSmallActionTimerStatus } from "../arc/actNowSmallActionTimer.ts";
import type { ActNowSmallActionTimerRun } from "../arc/actNowSmallActionTimer.ts";
import { getTask, loadActNowSnapshots, loadActNowSmallActionTimerRun, saveActNowSmallActionTimerRun, clearActNowSmallActionTimerRun, upsertActNowSnapshotEntry, upsertTask } from "../data/storage.ts";
import ArcBodyMantraCircle from "./components/ArcBodyMantraCircle.tsx";
import ActNowBodyLanguagePicker from "./components/ActNowBodyLanguagePicker.tsx";
import BodyMapMagnifier from "./components/BodyMapMagnifier.tsx";

/**
 * live/ActNowFlowScreen.tsx (route /act-now)
 *
 * ARCHI -- Unified ARC Simplification, Stage 3: the new "קשה לפעול"
 * (Act Now) flow -- ONE small, purely linear 11-step engine (Stage 2's
 * own arc/actNowFlow.ts) replacing ARC Emotion/Motivation/Feel/Act/
 * Success/Behaviour/Memory/Perspective and the old multi-branch engine,
 * for the single purpose of "help the user act despite difficulty."
 *
 * Reuses existing shared infrastructure exactly as-is, never a second,
 * parallel implementation:
 *  - live/components/ArcBodyMantraCircle.tsx for every mantra/body page
 *    (cut_thought/widen_field/sound_awareness/acceptance/regulation/
 *    encoding) -- the SAME component ARC Addiction/BeliefArc/ThoughtArc
 *    already use, completely untouched.
 *  - live/components/BodyMapMagnifier.tsx for dwell_in_sensation's own
 *    contraction marking -- the same marking surface
 *    ArcAddictionArcRunner.tsx's own "body_mark" step already uses, as
 *    its own standalone (non-circle) step, same convention as that
 *    runner's own circle/non-circle step split.
 *  - live/components/ActNowBodyLanguagePicker.tsx for choose_body_language
 *    (a genuine SELECTION screen, never a circle stage, same convention
 *    the old engine's own "focus_color" step already used).
 *
 * Simplification decision made here (Stage 3, consistent with Stage 2's
 * own already-built arc/actNowCopy.ts/arc/supportiveFeelingCatalog.ts):
 * the mantra shown INSIDE the circle is the trainee's own chosen
 * supportive-feeling mantra, prominent and CONSISTENT across every
 * mantra page (cut_thought through regulation) -- never a different,
 * step-specific mantra text per page. Each step's own distinct framing
 * ("תשומת לב לנקודה", "הרחבת שדה הראייה", etc., from ACT_NOW_STEP_COPY)
 * renders as a plain supporting line BELOW the circle instead
 * (ArcBodyMantraCircle's own `belowCircleLines` prop) -- this is the
 * plan's own "minimum choices, minimum complexity" principle applied to
 * the mantra itself, and matches exactly what Stage 2's copy table was
 * already built to provide (instruction/question only, never a mantra).
 * Region-specific "פתח קצת את X" instructions during acceptance/
 * regulation/encoding are NOT written here at all -- they're already
 * produced automatically by ArcBodyMantraCircle's own existing
 * resolveMovementInstructionsForStage call, driven purely by the
 * `openingRegions` this screen passes in.
 */

const SMALL_ACTION_DURATION_MINUTES = 5;

type ScreenPhase = "loading" | "confirm_resume" | "flow" | "small_action_timer";
type EncodingPhase = "spreading" | "imagery";

export default function ActNowFlowScreen({ taskId = null }: { taskId?: string | null }) {
  const [phase, setPhase] = useState<ScreenPhase>("loading");
  const [session, setSession] = useState<ActNowSessionState | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<ActNowSnapshot | null>(null);
  const [encodingPhase, setEncodingPhase] = useState<EncodingPhase>("spreading");
  const [timerRun, setTimerRun] = useState<ActNowSmallActionTimerRun | null>(null);
  const [now, setNow] = useState(Date.now());
  const encodingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existingRun = await loadActNowSmallActionTimerRun();
      if (!cancelled && existingRun && existingRun.taskId === taskId && existingRun.completedAt === null) {
        setTimerRun(existingRun);
        setPhase("small_action_timer");
        return;
      }
      if (taskId) {
        const task = await getTask(taskId);
        if (!cancelled && task?.savedActNowExerciseId) {
          const snapshots = await loadActNowSnapshots();
          const snapshot = findActNowSnapshotById(snapshots, task.savedActNowExerciseId);
          if (snapshot) {
            setSavedSnapshot(snapshot);
            setPhase("confirm_resume");
            return;
          }
        }
      }
      if (!cancelled) {
        setSession(createActNowSession(taskId, new Date().toISOString()));
        setPhase("flow");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; taskId is a stable route param.
  }, []);

  useEffect(() => {
    if (phase !== "small_action_timer" || !timerRun || timerRun.completedAt !== null) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [phase, timerRun]);

  useEffect(() => {
    return () => {
      if (encodingTimeoutRef.current) clearTimeout(encodingTimeoutRef.current);
    };
  }, []);

  function updateSession(mutator: (current: ActNowSessionState) => ActNowSessionState) {
    setSession((current) => (current ? mutator(current) : current));
  }

  function resumeFromSnapshot() {
    if (!savedSnapshot) return;
    const fresh = createActNowSession(taskId, new Date().toISOString());
    setSession({ ...applyActNowSnapshotToSession(fresh, savedSnapshot), currentStep: "cut_thought" });
    setPhase("flow");
  }

  function editFromSnapshot() {
    if (!savedSnapshot) return;
    const fresh = createActNowSession(taskId, new Date().toISOString());
    setSession(applyActNowSnapshotToSession(fresh, savedSnapshot));
    setPhase("flow");
  }

  function startFreshIgnoringSnapshot() {
    setSession(createActNowSession(taskId, new Date().toISOString()));
    setPhase("flow");
  }

  async function finishFlowAndStartTimer() {
    if (!session) return;
    const nowIso = new Date().toISOString();
    const completed = completeActNowSession(session, nowIso);
    setSession(completed);

    const existingId = taskId ? (await getTask(taskId))?.savedActNowExerciseId ?? null : null;
    const existingSnapshotList = await loadActNowSnapshots();
    const existing = existingId ? findActNowSnapshotById(existingSnapshotList, existingId) : null;
    const freshCapture = captureActNowSnapshot(completed, existing?.id ?? generateActNowSnapshotId(), nowIso);
    const snapshot = existing ? { ...freshCapture, createdAt: existing.createdAt } : freshCapture;
    await upsertActNowSnapshotEntry(snapshot);
    if (taskId) {
      const task = await getTask(taskId);
      if (task) await upsertTask({ ...task, savedActNowExerciseId: snapshot.id });
    }

    const run = createActNowSmallActionTimerRun(taskId, SMALL_ACTION_DURATION_MINUTES, nowIso);
    await saveActNowSmallActionTimerRun(run);
    setTimerRun(run);
    setPhase("small_action_timer");
  }

  async function finishSmallActionTimerEarly() {
    if (!timerRun) return;
    const finished = finishActNowSmallActionTimerRunEarly(timerRun, new Date().toISOString());
    setTimerRun(finished);
    await clearActNowSmallActionTimerRun();
  }

  function returnToTaskOrBack() {
    if (taskId) router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
    else router.back();
  }

  function restartFlow() {
    setEncodingPhase("spreading");
    setSession(createActNowSession(taskId, new Date().toISOString()));
    setPhase("flow");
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

  if (phase === "confirm_resume") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>קשה לפעול</Text>
          <Text style={styles.prompt}>זה מה שהגדרת בפעם הקודמת</Text>
          <View style={styles.row}>
            <Pressable style={styles.primaryButton} onPress={resumeFromSnapshot}>
              <Text style={styles.primaryButtonText}>המשך</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={editFromSnapshot}>
              <Text style={styles.secondaryButtonText}>ערוך</Text>
            </Pressable>
          </View>
          <Pressable style={styles.linkButton} onPress={startFreshIgnoringSnapshot}>
            <Text style={styles.linkButtonText}>התחל מההתחלה</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "small_action_timer" && timerRun) {
    const status = getActNowSmallActionTimerStatus(timerRun, now);
    const finished = timerRun.completedAt !== null || status.complete;
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>הפעולה הראשונה</Text>
          {!finished && <Text style={styles.prompt}>{`נותרו ${Math.max(0, Math.ceil(status.remainingSeconds / 60))} דקות`}</Text>}
          {!finished && (
            <Pressable style={styles.primaryButton} onPress={() => void finishSmallActionTimerEarly()}>
              <Text style={styles.primaryButtonText}>סיימתי</Text>
            </Pressable>
          )}
          {finished && (
            <View style={styles.row}>
              <Pressable style={styles.primaryButton} onPress={returnToTaskOrBack}>
                <Text style={styles.primaryButtonText}>המשך למשימה</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={restartFlow}>
                <Text style={styles.secondaryButtonText}>קשה לפעול</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return null;

  const copy = ACT_NOW_STEP_COPY[session.currentStep];

  function renderGoalFeeling() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <View style={styles.chipRow}>
          {SUPPORTIVE_FEELINGS.map((entry) => {
            const selected = session!.selectedFeeling === entry.key;
            return (
              <Pressable key={entry.key} style={[styles.chip, selected && styles.chipSelected]} onPress={() => updateSession((current) => setFeelingSelection(current, entry.key, null))}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="רגש אחר (רשות)"
          value={session!.selectedFeeling ? "" : session!.customFeelingText ?? ""}
          onChangeText={(text) => updateSession((current) => setFeelingSelection(current, null, text))}
          textAlign="right"
        />
        <Pressable
          style={[styles.primaryButton, !session!.resolvedFeelingMantra && styles.primaryButtonDisabled]}
          disabled={!session!.resolvedFeelingMantra}
          onPress={() => updateSession((current) => advanceActNowSession(current))}
        >
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderGoalFirstAction() {
    const value = session!.firstActionText;
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <TextInput style={styles.textInput} placeholder="לדוגמה: לקום ולפתוח את הספר" value={value} onChangeText={(text) => updateSession((current) => setFirstActionText(current, text))} textAlign="right" />
        <Pressable style={[styles.primaryButton, !value.trim() && styles.primaryButtonDisabled]} disabled={!value.trim()} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderGoalDesiredSuccess() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <Text style={styles.hint}>{copy.instruction}</Text>
        <TextInput
          style={styles.textInput}
          placeholder="לדוגמה: לסיים פרק אחד"
          value={session!.desiredSuccessText ?? ""}
          onChangeText={(text) => updateSession((current) => setDesiredSuccessText(current, text))}
          textAlign="right"
        />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderDwellInSensation() {
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.instruction}</Text>
        <Text style={styles.hint}>אפשר לסמן אזורים מכווצים, או להמשיך בלי לסמן.</Text>
        <BodyMapMagnifier
          selectedColor="#D32F2F"
          isSelected={(region, side) => session!.contractionRegions.some((entry) => entry.region === region && entry.side === side)}
          onToggle={(region, side) => updateSession((current) => toggleContractionRegion(current, region, side))}
        />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderChooseBodyLanguage() {
    const eligible = resolveEligibleBodyLanguageOptions(session!.contractionRegions);
    const selectedOptionId = resolveSelectedBodyLanguageOptionId(session!);
    function handleSelect(optionId: BodyLanguageOptionId) {
      updateSession((current) => selectBodyLanguageOption(current, optionId));
    }
    return (
      <View style={styles.stepBlock}>
        <Text style={styles.prompt}>{copy.question}</Text>
        <ActNowBodyLanguagePicker eligibleOptions={eligible} selectedOptionId={selectedOptionId} onSelect={handleSelect} />
        <Pressable style={styles.primaryButton} onPress={() => updateSession((current) => advanceActNowSession(current))}>
          <Text style={styles.primaryButtonText}>המשך</Text>
        </Pressable>
      </View>
    );
  }

  function renderCircleStep() {
    const feelingLabel = resolveSupportiveFeelingLabel(session!.selectedFeeling, session!.customFeelingText);
    if (session!.currentStep === "encoding") {
      const mantra = encodingPhase === "spreading" ? resolveEncodingSpreadMantra(feelingLabel) : resolveEncodingImageryMantra(session!.firstActionText, session!.desiredSuccessText);
      function handleAdvance() {
        if (encodingPhase === "spreading") {
          setEncodingPhase("imagery");
          encodingTimeoutRef.current = setTimeout(() => void finishFlowAndStartTimer(), 2000);
          return;
        }
        if (encodingTimeoutRef.current) clearTimeout(encodingTimeoutRef.current);
        void finishFlowAndStartTimer();
      }
      return (
        <View style={styles.circleWrap}>
          <ArcBodyMantraCircle
            stage="encoding"
            mantra={mantra}
            presenceColor="#00B0FF"
            contractionRegions={[]}
            closureRegions={[]}
            openingRegions={session!.openingRegions}
            onAdvance={handleAdvance}
          />
        </View>
      );
    }

    const stageMap: Record<string, { stage: Parameters<typeof ArcBodyMantraCircle>[0]["stage"]; contraction: boolean }> = {
      cut_thought: { stage: "center_attention", contraction: false },
      widen_field: { stage: "visual_field", contraction: false },
      sound_awareness: { stage: "sound_awareness", contraction: false },
      acceptance: { stage: "acceptance_part_two", contraction: true },
      regulation: { stage: "regulation", contraction: false },
    };
    const mapping = stageMap[session!.currentStep];
    if (!mapping) return null;
    const showArrows = session!.currentStep === "widen_field" || session!.currentStep === "sound_awareness";

    return (
      <View style={styles.circleWrap}>
        {showArrows && (
          <View style={styles.arrowsLayer} pointerEvents="none">
            <Text style={[styles.arrow, styles.arrowUp]}>↑</Text>
            <Text style={[styles.arrow, styles.arrowDown]}>↓</Text>
            <Text style={[styles.arrow, styles.arrowLeft]}>←</Text>
            <Text style={[styles.arrow, styles.arrowRight]}>→</Text>
          </View>
        )}
        <ArcBodyMantraCircle
          stage={mapping.stage}
          mantra={session!.resolvedFeelingMantra}
          belowCircleLines={copy.instruction ? [copy.instruction] : []}
          presenceColor="#00B0FF"
          contractionRegions={mapping.contraction ? session!.contractionRegions : []}
          closureRegions={[]}
          openingRegions={session!.openingRegions}
          onAdvance={() => updateSession((current) => advanceActNowSession(current))}
        />
        {session!.currentStep === "sound_awareness" && (
          <TextInput
            style={styles.textInput}
            placeholder={copy.question}
            value={session!.heardSoundText ?? ""}
            onChangeText={(text) => updateSession((current) => setHeardSoundText(current, text))}
            textAlign="right"
          />
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>קשה לפעול</Text>
        {session.currentStep === "goal_feeling" && renderGoalFeeling()}
        {session.currentStep === "goal_first_action" && renderGoalFirstAction()}
        {session.currentStep === "goal_desired_success" && renderGoalDesiredSuccess()}
        {session.currentStep === "dwell_in_sensation" && renderDwellInSensation()}
        {session.currentStep === "choose_body_language" && renderChooseBodyLanguage()}
        {["cut_thought", "widen_field", "sound_awareness", "acceptance", "regulation", "encoding"].includes(session.currentStep) && renderCircleStep()}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Re-derives which body-language option (if any) produced the
 * session's CURRENT openingRegions -- there is no separate
 * selectedBodyLanguageOptionId field on ActNowSessionState itself
 * (selectBodyLanguageOption's own doc: it replaces openingRegions
 * wholesale, exactly matching one option's own region keys), so this
 * is the one place that reconstructs "which chip should show
 * selected," purely for re-rendering this step after navigating away
 * and back within the same session.
 */
function resolveSelectedBodyLanguageOptionId(session: ActNowSessionState): BodyLanguageOptionId | null {
  if (session.openingRegions.length === 0) return null;
  const match = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((option) => {
    const keys = resolveBodyLanguageOptionRegionKeys(option.id);
    if (keys.length !== session.openingRegions.length) return false;
    return keys.every((key) => session.openingRegions.some((entry) => entry.region === key.region && entry.side === key.side));
  });
  return match?.id ?? null;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  scrollContent: { flexGrow: 1, padding: 20, alignItems: "center", gap: 16 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  prompt: { fontSize: 17, fontWeight: "600", textAlign: "center", color: "#222" },
  hint: { fontSize: 13, color: "#666", textAlign: "center" },
  stepBlock: { width: "100%", alignItems: "center", gap: 14 },
  row: { flexDirection: "row-reverse", gap: 14 },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#ccc", borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 },
  chipSelected: { borderColor: "#00B0FF", backgroundColor: "#E1F5FE" },
  chipText: { fontSize: 14, color: "#333", fontWeight: "600" },
  chipTextSelected: { color: "#00698C" },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  primaryButton: { backgroundColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  primaryButtonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  secondaryButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 15 },
  linkButton: { paddingVertical: 10 },
  linkButtonText: { color: "#666", fontSize: 13 },
  circleWrap: { width: "100%", alignItems: "center", gap: 10 },
  arrowsLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  arrow: { position: "absolute", fontSize: 28, color: "#00B0FF", opacity: 0.6 },
  arrowUp: { top: "6%" },
  arrowDown: { bottom: "6%" },
  arrowLeft: { left: "6%" },
  arrowRight: { right: "6%" },
});
