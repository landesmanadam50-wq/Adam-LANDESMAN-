/**
 * build/ArcEmotionTrackScreen.tsx (route: /arc-emotion/[id], id === "new" for a fresh draft)
 *
 * ARC Emotion -- Phase 1: a single screen that both edits a personal
 * emotion track (name, target positive emotion, mantras, supportive
 * sensations, interfering emotions, and -- the "Personal mode" manual
 * editor from the plan's step-customization requirement -- each
 * optional step's on/off preference) and offers the track's own
 * two-option entry: "משהו מפריע לי" (pick an interfering emotion -> the
 * EXISTING "פחות טוב" mechanism, via openFullArc) and "אני רוצה לחזק
 * רגש חיובי" (-> the EXISTING "סבבה" mechanism, via openShortenedArc).
 * No new regulation engine -- both buttons call the exact same
 * data/emotionalCheckInRouting.ts functions every other ARC entry point
 * already uses, now carrying this track's own emotionTrackId/
 * emotionInterfererId.
 *
 * Body-sensation entry here is a simple free-text label (region/side
 * left unset) -- a deliberate Phase 1 simplification; the data model
 * (arc/trackBodySensation.ts) already supports a full body-map region,
 * so a richer picker can be added later without any storage change.
 */

import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import type { EmotionTrack, InterferingEmotionConfig } from "../arc/emotionTrack.ts";
import {
  createEmotionTrack,
  createInterferingEmotion,
  generateEmotionTrackId,
  updateEmotionTrack,
  validateEmotionTrack,
} from "../arc/emotionTrack.ts";
import { getEmotionTrack, upsertEmotionTrack } from "../data/emotionTrackStorage.ts";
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
import { SecondsStepper, TrainingProgressionEditor } from "./components/TrainingProgressionEditor.tsx";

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

export default function ArcEmotionTrackScreen() {
  const { id, taskId, returnToReplan, morningFlowCheckIn } = useLocalSearchParams<{
    id: string;
    taskId?: string;
    returnToReplan?: string;
    morningFlowCheckIn?: string;
  }>();
  const isNew = id === "new";
  const navHints = {
    taskId: typeof taskId === "string" && taskId.length > 0 ? taskId : null,
    returnToReplan: returnToReplan === "1",
    morningFlowCheckIn: morningFlowCheckIn === "1",
  };

  const [track, setTrack] = useState<EmotionTrack | null>(null);
  const [newMantraDraft, setNewMantraDraft] = useState("");
  const [newInterfererDraft, setNewInterfererDraft] = useState("");
  const [interfererChoice, setInterfererChoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [behaviourSituations, setBehaviourSituations] = useState<ArcGymSituation[]>([]);
  const [successExercises, setSuccessExercises] = useState<ArcResultExercise[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (isNew) {
        setTrack((current) => current ?? createEmotionTrack(generateEmotionTrackId(), { name: "" }, new Date().toISOString()));
        return;
      }
      getEmotionTrack(id).then((loaded) => setTrack(loaded));
      Promise.all([loadArcGymSituations(), loadArcResultExercises()]).then(([situations, exercises]) => {
        setBehaviourSituations(listArcGymSituationsForTrack(situations, "emotion", id));
        setSuccessExercises(listArcResultExercisesForTrack(exercises, "emotion", id));
      });
    }, [id, isNew])
  );

  if (!track) return <SafeAreaView style={styles.safeArea} />;

  function patch(fields: Partial<EmotionTrack>) {
    setTrack((current) => (current ? updateEmotionTrack(current, fields, current.updatedAt) : current));
  }

  async function ensureSaved(): Promise<string | null> {
    if (!track) return null;
    const validation = validateEmotionTrack(track);
    if (!validation.valid) {
      Alert.alert("שם חסר", validation.errors[0]);
      return null;
    }
    setSaving(true);
    try {
      await upsertEmotionTrack(track);
      if (isNew) router.replace({ pathname: "/arc-emotion/[id]", params: { id: track.id } });
      return track.id;
    } finally {
      setSaving(false);
    }
  }

  function addMantra() {
    const text = newMantraDraft.trim();
    if (!text) return;
    patch({ customMantras: [...track!.customMantras, text] });
    setNewMantraDraft("");
  }

  function removeMantra(text: string) {
    patch({ customMantras: track!.customMantras.filter((entry) => entry !== text) });
  }

  function addInterferer() {
    const label = newInterfererDraft.trim();
    if (!label) return;
    const interferer = createInterferingEmotion(`${track!.id}-interferer-${Date.now().toString(36)}`, label);
    patch({ interferingEmotions: [...track!.interferingEmotions, interferer] });
    setNewInterfererDraft("");
  }

  function removeInterferer(interfererId: string) {
    patch({ interferingEmotions: track!.interferingEmotions.filter((entry) => entry.id !== interfererId) });
  }

  function updateInterferer(interfererId: string, patchFields: Partial<InterferingEmotionConfig>) {
    patch({ interferingEmotions: track!.interferingEmotions.map((entry) => (entry.id === interfererId ? { ...entry, ...patchFields } : entry)) });
  }

  async function startSomethingBothersMe(interfererId: string) {
    const savedId = await ensureSaved();
    if (!savedId) return;
    await openFullArc(navHints.taskId, {
      emotionTrackId: savedId,
      emotionInterfererId: interfererId,
      returnToReplan: navHints.returnToReplan,
      morningFlowCheckIn: navHints.morningFlowCheckIn,
    });
  }

  async function openBehaviourForTrack() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    router.push({ pathname: "/arc-gym/for-track/[trackKind]/[trackId]", params: { trackKind: "emotion", trackId: savedId } });
  }

  async function createSuccessExercise() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    router.push({ pathname: "/arc-gym/result/[id]/edit", params: { id: "new", ownerTrackKind: "emotion", ownerTrackId: savedId } });
  }

  function openSuccessExercise(exercise: ArcResultExercise) {
    router.push({ pathname: "/arc-gym/result/[id]", params: { id: exercise.id } });
  }

  async function startStrengthenPositive() {
    const savedId = await ensureSaved();
    if (!savedId) return;
    await openShortenedArc(navHints.taskId, {
      emotionTrackId: savedId,
      returnToReplan: navHints.returnToReplan,
      morningFlowCheckIn: navHints.morningFlowCheckIn,
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{isNew ? "מסלול רגשי חדש" : track.name || "מסלול רגשי"}</Text>

        <CollapsibleSection title="פרטי המסלול" defaultOpen>
          <TextInput style={styles.input} value={track.name} onChangeText={(text) => patch({ name: text })} textAlign="right" placeholder="שם המסלול, לדוגמה: רוגע" />
        </CollapsibleSection>

        <CollapsibleSection title="רגש חיובי ותחושות תומכות">
          <TextInput
            style={styles.input}
            value={track.targetPositiveEmotion}
            onChangeText={(text) => patch({ targetPositiveEmotion: text })}
            textAlign="right"
            placeholder="הרגש החיובי שרוצים לטפח, לדוגמה: רוגע"
          />
          <SupportiveOpeningRegionPicker openingRegions={track.supportiveOpeningRegions} onChange={(next) => patch({ supportiveOpeningRegions: next })} />
        </CollapsibleSection>

        <CollapsibleSection title="אימון הדרגתי -- ARC Feel">
          <TrainingProgressionEditor
            label="משך החזקת שפת הגוף התומכת"
            currentSeconds={track.feelHoldCurrentDurationSeconds}
            progression={track.feelHoldProgression}
            onCurrentChange={(seconds) => patch({ feelHoldCurrentDurationSeconds: seconds })}
            onProgressionChange={(next) => patch({ feelHoldProgression: next })}
          />
          <Text style={styles.cardRow}>פעולה תומכת (לא חובה)</Text>
          <TextInput
            style={styles.input}
            value={track.feelSupportiveActionText ?? ""}
            onChangeText={(text) => patch({ feelSupportiveActionText: text.trim().length > 0 ? text : null, feelSupportiveActionDurationSeconds: text.trim().length > 0 ? track.feelSupportiveActionDurationSeconds ?? 20 : null })}
            textAlign="right"
            placeholder="למשל: לצאת להליכה קצרה"
          />
          {!!track.feelSupportiveActionText && (
            <View>
              <Text style={styles.cardRow}>משך הפעולה התומכת</Text>
              <SecondsStepper value={track.feelSupportiveActionDurationSeconds ?? 20} onChange={(seconds) => patch({ feelSupportiveActionDurationSeconds: seconds })} />
            </View>
          )}
        </CollapsibleSection>

        <CollapsibleSection title="רגשות מפריעים">
          {track.interferingEmotions.map((interferer) => (
            <View key={interferer.id} style={styles.card}>
              <Text style={styles.cardTitle}>{interferer.label}</Text>
              <InterfererBodyRegionPicker
                contractionRegions={interferer.contractionRegions}
                heavinessRegions={interferer.heavinessRegions}
                onContractionChange={(next) => updateInterferer(interferer.id, { contractionRegions: next })}
                onHeavinessChange={(next) => updateInterferer(interferer.id, { heavinessRegions: next })}
              />
              <StepPreferencesEditor prefs={interferer.stepPreferences} onChange={(next) => updateInterferer(interferer.id, { stepPreferences: next })} />
              <Pressable style={styles.linkButton} onPress={() => removeInterferer(interferer.id)}>
                <Text style={[styles.linkButtonText, styles.dangerText]}>הסרת רגש מפריע</Text>
              </Pressable>
            </View>
          ))}
          <View style={styles.row}>
            <TextInput style={[styles.input, { flex: 1 }]} value={newInterfererDraft} onChangeText={setNewInterfererDraft} textAlign="right" placeholder="הוספת רגש מפריע, לדוגמה: חרדה" />
            <Pressable style={styles.linkButton} onPress={addInterferer}>
              <Text style={styles.linkButtonText}>+ הוספה</Text>
            </Pressable>
          </View>
        </CollapsibleSection>

        <CollapsibleSection title="מנטרות מותאמות">
          <View style={styles.row}>
            {track.customMantras.map((mantra) => (
              <Pressable key={mantra} style={[styles.chip, styles.chipSelected]} onPress={() => removeMantra(mantra)}>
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
        {track.interferingEmotions.length === 0 ? (
          <Text style={styles.body}>הוסף רגש מפריע למעלה כדי להתחיל "משהו מפריע לי".</Text>
        ) : interfererChoice ? (
          <View style={styles.row}>
            {track.interferingEmotions.map((interferer) => (
              <Pressable key={interferer.id} style={styles.chip} disabled={saving} onPress={() => void startSomethingBothersMe(interferer.id)}>
                <Text style={styles.chipText}>{interferer.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Pressable style={[styles.button, saving && styles.disabled]} disabled={saving} onPress={() => setInterfererChoice(true)}>
            <Text style={styles.buttonText}>משהו מפריע לי</Text>
          </Pressable>
        )}
        <Pressable style={[styles.button, saving && styles.disabled]} disabled={saving} onPress={() => void startStrengthenPositive()}>
          <Text style={styles.buttonText}>אני רוצה לחזק רגש חיובי</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
