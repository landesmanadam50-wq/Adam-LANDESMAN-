/**
 * build/ArcMotivationTrackScreen.tsx (route: /arc-motivation/[id], id === "new" for a fresh draft)
 *
 * ARC Motivation -- Phase 1: mirrors build/ArcEmotionTrackScreen.tsx's
 * own edit + two-option-entry pattern. "קשה לי לפעול" (-> the EXISTING
 * "פחות טוב" mechanism, via openFullArc, for accepting the difficulty/
 * regulating/building the capability to act) and "אני רוצה לחזק
 * מוטיבציה" (-> the EXISTING "סבבה" mechanism, via openShortenedArc).
 *
 * taskId (when known -- forwarded from ArcMotivationHomeScreen's own
 * active-task auto-detect, or from a task-linked-action route) offers
 * a one-tap "link this track to the current task" action, writing into
 * arc/motivationTrack.ts's own linkedTaskIds -- the plan's required
 * "linkable from fixed tasks and To-Do items" (the reverse direction --
 * picking a track FROM a task's own editor -- is
 * live/components/TaskLinkedActionPicker.tsx, unchanged by this file).
 */

import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import type { MotivationDifficultyConfig, MotivationTrack } from "../arc/motivationTrack.ts";
import {
  createMotivationDifficulty,
  createMotivationTrack,
  generateMotivationTrackId,
  isTaskLinkedToMotivationTrack,
  linkTaskToMotivationTrack,
  updateMotivationTrack,
  validateMotivationTrack,
} from "../arc/motivationTrack.ts";
import { getMotivationTrack, upsertMotivationTrack } from "../data/motivationTrackStorage.ts";
import type { OptionalStepKey, StepPreferences } from "../arc/stepPreferences.ts";
import { OPTIONAL_STEP_KEYS, resolveStepPreference, setStepPreference } from "../arc/stepPreferences.ts";
import { openFullArc, openShortenedArc } from "../data/emotionalCheckInRouting.ts";
import { listArcGymSituationsForTrack } from "../arc/arcGym.ts";
import type { ArcGymSituation } from "../arc/arcGym.ts";
import { listArcResultExercisesForTrack } from "../arc/arcResult.ts";
import type { ArcResultExercise } from "../arc/arcResult.ts";
import { loadArcGymSituations, loadArcResultExercises } from "../data/storage.ts";
import { arcAddictionStyles as styles } from "../live/components/arcAddictionStyles.ts";
import CollapsibleSection from "./components/CollapsibleSection.tsx";
import { InterfererBodyRegionPicker, SupportiveOpeningRegionPicker } from "./components/TrackBodyRegionPicker.tsx";
import { TrainingProgressionEditor } from "./components/TrainingProgressionEditor.tsx";

const OPTIONAL_STEP_LABELS: Record<OptionalStepKey, string> = {
  thoughtAcceptance: "קבלת מחשבה",
  interpretationAcceptance: "קבלת פרשנות",
  outsideView: "הסתכלות מהצד",
};

function StepPreferencesEditor({ prefs, onChange }: { prefs: StepPreferences | null; onChange: (next: StepPreferences) => void }) {
  return (
    <View style={styles.row}>
      {OPTIONAL_STEP_KEYS.map((key) => {
        const included = resolveStepPreference(prefs, key);
        return (
          <Pressable key={key} style={[styles.chip, included && styles.chipSelected]} onPress={() => onChange(setStepPreference(prefs, key, !included))}>
            <Text style={[styles.chipText, included && styles.chipTextSelected]}>{OPTIONAL_STEP_LABELS[key]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function ArcMotivationTrackScreen() {
  const { id, taskId } = useLocalSearchParams<{ id: string; taskId?: string }>();
  const isNew = id === "new";
  const resolvedTaskId = typeof taskId === "string" && taskId.length > 0 ? taskId : null;

  const [track, setTrack] = useState<MotivationTrack | null>(null);
  const [newActionDraft, setNewActionDraft] = useState("");
  const [newSupportiveEmotionDraft, setNewSupportiveEmotionDraft] = useState("");
  const [newMantraDraft, setNewMantraDraft] = useState("");
  const [newDifficultyDraft, setNewDifficultyDraft] = useState("");
  const [difficultyChoice, setDifficultyChoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [behaviourSituations, setBehaviourSituations] = useState<ArcGymSituation[]>([]);
  const [successExercises, setSuccessExercises] = useState<ArcResultExercise[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (isNew) {
        setTrack((current) => current ?? createMotivationTrack(generateMotivationTrackId(), { name: "", linkedTaskIds: resolvedTaskId ? [resolvedTaskId] : [] }, new Date().toISOString()));
        return;
      }
      getMotivationTrack(id).then((loaded) => setTrack(loaded));
      Promise.all([loadArcGymSituations(), loadArcResultExercises()]).then(([situations, exercises]) => {
        setBehaviourSituations(listArcGymSituationsForTrack(situations, "motivation", id));
        setSuccessExercises(listArcResultExercisesForTrack(exercises, "motivation", id));
      });
    }, [id, isNew, resolvedTaskId])
  );

  if (!track) return <SafeAreaView style={styles.safeArea} />;

  function patch(fields: Partial<MotivationTrack>) {
    setTrack((current) => (current ? updateMotivationTrack(current, fields, current.updatedAt) : current));
  }

  async function ensureSaved(): Promise<string | null> {
    if (!track) return null;
    const validation = validateMotivationTrack(track);
    if (!validation.valid) {
      Alert.alert("שם חסר", validation.errors[0]);
      return null;
    }
    setSaving(true);
    try {
      await upsertMotivationTrack(track);
      if (isNew) router.replace({ pathname: "/arc-motivation/[id]", params: { id: track.id } });
      return track.id;
    } finally {
      setSaving(false);
    }
  }

  function addAction() {
    const text = newActionDraft.trim();
    if (!text) return;
    patch({ supportiveActions: [...track!.supportiveActions, text] });
    setNewActionDraft("");
  }

  function removeAction(text: string) {
    patch({ supportiveActions: track!.supportiveActions.filter((entry) => entry !== text) });
  }

  function addSupportiveEmotion() {
    const label = newSupportiveEmotionDraft.trim();
    if (!label) return;
    patch({ supportiveEmotionLabels: [...track!.supportiveEmotionLabels, label] });
    setNewSupportiveEmotionDraft("");
  }

  function addMantra() {
    const text = newMantraDraft.trim();
    if (!text) return;
    patch({ mantras: [...track!.mantras, text] });
    setNewMantraDraft("");
  }

  function addDifficulty() {
    const label = newDifficultyDraft.trim();
    if (!label) return;
    const difficulty = createMotivationDifficulty(`${track!.id}-difficulty-${Date.now().toString(36)}`, label);
    patch({ difficulties: [...track!.difficulties, difficulty] });
    setNewDifficultyDraft("");
  }

  function removeDifficulty(difficultyId: string) {
    patch({ difficulties: track!.difficulties.filter((entry) => entry.id !== difficultyId) });
  }

  function updateDifficulty(difficultyId: string, patchFields: Partial<MotivationDifficultyConfig>) {
    patch({ difficulties: track!.difficulties.map((entry) => (entry.id === difficultyId ? { ...entry, ...patchFields } : entry)) });
  }

  async function linkCurrentTask() {
    if (!resolvedTaskId) return;
    patch({ linkedTaskIds: linkTaskToMotivationTrack(track!, resolvedTaskId).linkedTaskIds });
    await ensureSaved();
  }

  async function startHardToAct(difficultyId: string) {
    const savedId = await ensureSaved();
    if (!savedId) return;
    await openFullArc(resolvedTaskId, { motivationTrackId: savedId, motivationDifficultyId: difficultyId });
  }

  async function openBehaviourForTrack() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    router.push({ pathname: "/arc-gym/for-track/[trackKind]/[trackId]", params: { trackKind: "motivation", trackId: savedId } });
  }

  async function createSuccessExercise() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    router.push({ pathname: "/arc-gym/result/[id]/edit", params: { id: "new", ownerTrackKind: "motivation", ownerTrackId: savedId } });
  }

  function openSuccessExercise(exercise: ArcResultExercise) {
    router.push({ pathname: "/arc-gym/result/[id]", params: { id: exercise.id } });
  }

  async function startStrengthenMotivation() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    await openShortenedArc(resolvedTaskId, { motivationTrackId: savedId });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{isNew ? "מסלול מוטיבציה חדש" : track.name || "מסלול מוטיבציה"}</Text>

        <CollapsibleSection title="פרטי המסלול" defaultOpen>
          <TextInput style={styles.input} value={track.name} onChangeText={(text) => patch({ name: text })} textAlign="right" placeholder="שם המסלול, לדוגמה: פעילות גופנית" />
          {!!resolvedTaskId &&
            (isTaskLinkedToMotivationTrack(track, resolvedTaskId) ? (
              <Text style={styles.cardRow}>מסלול זה מקושר למשימה הנוכחית.</Text>
            ) : (
              <Pressable style={styles.linkButton} onPress={() => void linkCurrentTask()}>
                <Text style={styles.linkButtonText}>+ קישור מסלול זה למשימה הנוכחית</Text>
              </Pressable>
            ))}
        </CollapsibleSection>

        <CollapsibleSection title="אימון הדרגתי -- ARC Act">
          <Text style={styles.cardRow}>הפעולה שעליה מתאמנים</Text>
          <TextInput style={styles.input} value={track.actActionText} onChangeText={(text) => patch({ actActionText: text })} textAlign="right" placeholder="למשל: לפתוח את המחשב ולהתחיל לכתוב" />
          <TrainingProgressionEditor
            label="משך ביצוע הפעולה"
            currentSeconds={track.actCurrentDurationSeconds}
            progression={track.actProgression}
            onCurrentChange={(seconds) => patch({ actCurrentDurationSeconds: seconds })}
            onProgressionChange={(next) => patch({ actProgression: next })}
          />
        </CollapsibleSection>

        <CollapsibleSection title="רגש חיובי ותחושות תומכות">
          <Text style={styles.cardRow}>רגשות תומכים</Text>
          <View style={styles.row}>
            {track.supportiveEmotionLabels.map((label) => (
              <Pressable key={label} style={[styles.chip, styles.chipSelected]} onPress={() => patch({ supportiveEmotionLabels: track.supportiveEmotionLabels.filter((entry) => entry !== label) })}>
                <Text style={styles.chipTextSelected}>{`${label} ✕`}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={newSupportiveEmotionDraft}
              onChangeText={setNewSupportiveEmotionDraft}
              textAlign="right"
              placeholder="הוספת רגש תומך, לדוגמה: גאווה"
            />
            <Pressable style={styles.linkButton} onPress={addSupportiveEmotion}>
              <Text style={styles.linkButtonText}>+ הוספה</Text>
            </Pressable>
          </View>
          <SupportiveOpeningRegionPicker openingRegions={track.supportiveOpeningRegions} onChange={(next) => patch({ supportiveOpeningRegions: next })} />
          <Text style={styles.cardRow}>פעולות תומכות</Text>
          <View style={styles.row}>
            {track.supportiveActions.map((action) => (
              <Pressable key={action} style={[styles.chip, styles.chipSelected]} onPress={() => removeAction(action)}>
                <Text style={styles.chipTextSelected}>{`${action} ✕`}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <TextInput style={[styles.input, { flex: 1 }]} value={newActionDraft} onChangeText={setNewActionDraft} textAlign="right" placeholder="הוספת פעולה תומכת" />
            <Pressable style={styles.linkButton} onPress={addAction}>
              <Text style={styles.linkButtonText}>+ הוספה</Text>
            </Pressable>
          </View>
        </CollapsibleSection>

        <CollapsibleSection title="סוגי קושי">
          {track.difficulties.map((difficulty) => (
            <View key={difficulty.id} style={styles.card}>
              <Text style={styles.cardTitle}>{difficulty.label}</Text>
              <InterfererBodyRegionPicker
                contractionRegions={difficulty.contractionRegions}
                heavinessRegions={difficulty.heavinessRegions}
                onContractionChange={(next) => updateDifficulty(difficulty.id, { contractionRegions: next })}
                onHeavinessChange={(next) => updateDifficulty(difficulty.id, { heavinessRegions: next })}
              />
              <StepPreferencesEditor prefs={difficulty.stepPreferences} onChange={(next) => updateDifficulty(difficulty.id, { stepPreferences: next })} />
              <Pressable style={styles.linkButton} onPress={() => removeDifficulty(difficulty.id)}>
                <Text style={[styles.linkButtonText, styles.dangerText]}>הסרת סוג קושי</Text>
              </Pressable>
            </View>
          ))}
          <View style={styles.row}>
            <TextInput style={[styles.input, { flex: 1 }]} value={newDifficultyDraft} onChangeText={setNewDifficultyDraft} textAlign="right" placeholder="הוספת סוג קושי, לדוגמה: קושי להתחיל" />
            <Pressable style={styles.linkButton} onPress={addDifficulty}>
              <Text style={styles.linkButtonText}>+ הוספה</Text>
            </Pressable>
          </View>
        </CollapsibleSection>

        <CollapsibleSection title="מנטרות מותאמות">
          <View style={styles.row}>
            {track.mantras.map((mantra) => (
              <Pressable key={mantra} style={[styles.chip, styles.chipSelected]} onPress={() => patch({ mantras: track.mantras.filter((entry) => entry !== mantra) })}>
                <Text style={styles.chipTextSelected}>{`${mantra} ✕`}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <TextInput style={[styles.input, { flex: 1 }]} value={newMantraDraft} onChangeText={setNewMantraDraft} textAlign="right" placeholder="הוספת מנטרה" />
            <Pressable style={styles.linkButton} onPress={addMantra}>
              <Text style={styles.linkButtonText}>+ הוספה</Text>
            </Pressable>
          </View>
        </CollapsibleSection>

        <CollapsibleSection title="שלבים אופציונליים -- ברירת מחדל למסלול">
          <StepPreferencesEditor prefs={track.stepPreferences} onChange={(next) => patch({ stepPreferences: next })} />
        </CollapsibleSection>

        <Pressable style={[styles.secondaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void ensureSaved()}>
          <Text style={styles.secondaryButtonText}>שמירת המסלול</Text>
        </Pressable>

        <CollapsibleSection title="תרגילי ARC Behaviour">
          {behaviourSituations.length === 0 ? (
            <Text style={styles.body}>עדיין לא נוספו תרגילי ARC Behaviour למסלול הזה.</Text>
          ) : (
            behaviourSituations.map((situation) => (
              <Pressable key={situation.id} style={styles.card} onPress={() => router.push({ pathname: "/arc-gym/situation/[id]", params: { id: situation.id } })}>
                <Text style={styles.cardTitle}>{situation.behaviorText || "(ללא תיאור)"}</Text>
              </Pressable>
            ))
          )}
          <Pressable style={[styles.secondaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void openBehaviourForTrack()}>
            <Text style={styles.secondaryButtonText}>ניהול תרגילי ARC Behaviour</Text>
          </Pressable>
        </CollapsibleSection>

        <CollapsibleSection title="תרגילי ARC Success">
          {successExercises.length === 0 ? (
            <Text style={styles.body}>עדיין לא נוספו תרגילי ARC Success למסלול הזה.</Text>
          ) : (
            successExercises.map((exercise) => (
              <Pressable key={exercise.id} style={styles.card} onPress={() => openSuccessExercise(exercise)}>
                <Text style={styles.cardTitle}>{exercise.focusPoint || "(ללא כותרת)"}</Text>
              </Pressable>
            ))
          )}
          <Pressable style={[styles.secondaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void createSuccessExercise()}>
            <Text style={styles.secondaryButtonText}>+ תרגיל הצלחה חדש</Text>
          </Pressable>
        </CollapsibleSection>

        <Text style={styles.sectionTitle}>תרגול</Text>
        {track.difficulties.length === 0 ? (
          <Text style={styles.body}>הוסף סוג קושי למעלה כדי להתחיל "קשה לי לפעול".</Text>
        ) : difficultyChoice ? (
          <View style={styles.row}>
            {track.difficulties.map((difficulty) => (
              <Pressable key={difficulty.id} style={styles.chip} disabled={saving} onPress={() => void startHardToAct(difficulty.id)}>
                <Text style={styles.chipText}>{difficulty.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Pressable style={[styles.button, saving && styles.disabled]} disabled={saving} onPress={() => setDifficultyChoice(true)}>
            <Text style={styles.buttonText}>קשה לי לפעול</Text>
          </Pressable>
        )}
        <Pressable style={[styles.button, saving && styles.disabled]} disabled={saving} onPress={() => void startStrengthenMotivation()}>
          <Text style={styles.buttonText}>אני רוצה לחזק מוטיבציה</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
