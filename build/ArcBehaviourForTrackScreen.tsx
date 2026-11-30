/**
 * build/ArcBehaviourForTrackScreen.tsx (route: /arc-gym/for-track/[trackKind]/[trackId])
 *
 * ARC Emotion / ARC Motivation Phase 2 task: lets a personal track
 * (EmotionTrack or MotivationTrack) list, pick, and create its own ARC
 * Behaviour practice (ArcGymSituation) WITHOUT the trainee ever leaving
 * the track to navigate to ARC GYM/Manifest manually -- the user's own
 * explicit requirement. Two entry points into a single, SHARED next
 * step (never two parallel situation-creation flows):
 *
 *  - "בחירת התנהגות קיימת מהמניפסט": picks any existing FutureBehavior
 *    from ANY PurposeManifest (resolveArcGymBehaviorOptions -- the
 *    EXACT same list build/ArcGymScreen.tsx's own top-level picker
 *    shows, never a second, independently-filtered list), then
 *    navigates into the EXISTING build/ArcGymSituationEditorScreen.tsx
 *    to create the situation, tagged for this track.
 *  - "הגדרת התנהגות חדשה": a short inline form (description + reason)
 *    that writes the new behavior into this track's own, lazily-created
 *    dedicated PurposeManifest (arc/purposeManifest.ts's own
 *    setManifestBehavior/findEmptyBehaviorSlotIndex, the SAME mechanism
 *    ARC GYM's own Manifest already uses -- never a second, invented
 *    "behavior" entity) -- then navigates into the SAME situation
 *    editor as the first path, with the newly written behaviorId.
 *
 * Both paths end at the identical next screen, tagged via
 * ownerTrackKind/ownerTrackId -- "create ... and link ... ARC Behaviour
 * exercises" never duplicates ARC GYM's own creation mechanism.
 *
 * Existing track-owned situations (listArcGymSituationsForTrack) are
 * listed above both entry points, each opening the EXISTING
 * build/ArcGymSituationScreen.tsx detail/practice screen verbatim --
 * "edit and practice the situations from within the personal track."
 */

import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import { findEmptyBehaviorSlotIndex, generatePurposeManifestId, createEmptyPurposeManifest, setManifestBehavior } from "../arc/purposeManifest.ts";
import type { PurposeManifest } from "../arc/purposeManifest.ts";
import { listArcGymSituationsForTrack, resolveArcGymBehaviorOptions } from "../arc/arcGym.ts";
import type { ArcGymBehaviorOption, ArcGymSituation } from "../arc/arcGym.ts";
import { loadArcGymSituations, loadPurposeManifests, upsertPurposeManifest } from "../data/storage.ts";
import { getEmotionTrack, upsertEmotionTrack } from "../data/emotionTrackStorage.ts";
import { getMotivationTrack, upsertMotivationTrack } from "../data/motivationTrackStorage.ts";
import { arcAddictionStyles as styles } from "../live/components/arcAddictionStyles.ts";

type TrackKind = "emotion" | "motivation";

/** Loads/saves ownedManifestId generically across EmotionTrack and MotivationTrack -- the one place this screen depends on which track kind it's showing, so every other function below stays kind-agnostic. */
async function loadOwnedManifestId(trackKind: TrackKind, trackId: string): Promise<string | null> {
  if (trackKind === "emotion") return (await getEmotionTrack(trackId))?.ownedManifestId ?? null;
  return (await getMotivationTrack(trackId))?.ownedManifestId ?? null;
}

async function saveOwnedManifestId(trackKind: TrackKind, trackId: string, manifestId: string): Promise<void> {
  if (trackKind === "emotion") {
    const track = await getEmotionTrack(trackId);
    if (track) await upsertEmotionTrack({ ...track, ownedManifestId: manifestId, updatedAt: new Date().toISOString() });
  } else {
    const track = await getMotivationTrack(trackId);
    if (track) await upsertMotivationTrack({ ...track, ownedManifestId: manifestId, updatedAt: new Date().toISOString() });
  }
}

/**
 * Resolves (creating if necessary) a manifest slot for a brand-new
 * behavior description, writes it in, and persists both the manifest
 * and -- only when a NEW manifest was created -- the track's own
 * ownedManifestId pointer. Returns the new behavior's own
 * (manifestId, behaviorId) pair for the caller to navigate with.
 */
async function defineNewBehaviorForTrack(trackKind: TrackKind, trackId: string, description: string, reason: string): Promise<{ manifestId: string; behaviorId: string }> {
  const now = new Date().toISOString();
  const manifests = await loadPurposeManifests();
  const ownedManifestId = await loadOwnedManifestId(trackKind, trackId);
  const owned = ownedManifestId ? manifests.find((m) => m.id === ownedManifestId) ?? null : null;
  const slotIndex = owned ? findEmptyBehaviorSlotIndex(owned) : null;

  let manifest: PurposeManifest;
  let isNewManifest = false;
  if (owned && slotIndex !== null) {
    manifest = owned;
  } else {
    manifest = createEmptyPurposeManifest(generatePurposeManifestId(), now);
    manifest = trackKind === "emotion" ? { ...manifest, ownerEmotionTrackId: trackId } : { ...manifest, ownerMotivationTrackId: trackId };
    isNewManifest = true;
  }

  const index = (slotIndex ?? 0) as 0 | 1 | 2;
  const behaviorId = manifest.behaviors[index].id;
  const updatedManifest = setManifestBehavior(manifest, index, description, reason, now);
  await upsertPurposeManifest(updatedManifest);
  if (isNewManifest) await saveOwnedManifestId(trackKind, trackId, updatedManifest.id);

  return { manifestId: updatedManifest.id, behaviorId };
}

export default function ArcBehaviourForTrackScreen() {
  const { trackKind, trackId } = useLocalSearchParams<{ trackKind: TrackKind; trackId: string }>();

  const [situations, setSituations] = useState<ArcGymSituation[]>([]);
  const [behaviorOptions, setBehaviorOptions] = useState<ArcGymBehaviorOption[]>([]);
  const [mode, setMode] = useState<"list" | "existing" | "new">("list");
  const [newDescription, setNewDescription] = useState("");
  const [newReason, setNewReason] = useState("");
  const [saving, setSaving] = useState(false);

  const reload = useCallback(() => {
    Promise.all([loadArcGymSituations(), loadPurposeManifests()]).then(([allSituations, manifests]) => {
      setSituations(listArcGymSituationsForTrack(allSituations, trackKind, trackId));
      setBehaviorOptions(resolveArcGymBehaviorOptions(manifests));
    });
  }, [trackKind, trackId]);

  useFocusEffect(reload);

  function openSituation(situation: ArcGymSituation) {
    router.push({ pathname: "/arc-gym/situation/[id]", params: { id: situation.id } });
  }

  function pickExistingBehavior(option: ArcGymBehaviorOption) {
    router.push({
      pathname: "/arc-gym/situation/[id]/edit",
      params: { id: "new", behaviorId: option.behaviorId, manifestId: option.manifestId, ownerTrackKind: trackKind, ownerTrackId: trackId },
    });
  }

  async function createNewBehavior() {
    if (!newDescription.trim()) return;
    setSaving(true);
    try {
      const { manifestId, behaviorId } = await defineNewBehaviorForTrack(trackKind, trackId, newDescription, newReason);
      router.push({
        pathname: "/arc-gym/situation/[id]/edit",
        params: { id: "new", behaviorId, manifestId, ownerTrackKind: trackKind, ownerTrackId: trackId },
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>תרגילי ARC Behaviour</Text>

        {situations.length === 0 ? (
          <Text style={styles.body}>עדיין לא נוספו תרגילי ARC Behaviour למסלול הזה.</Text>
        ) : (
          situations.map((situation) => (
            <Pressable key={situation.id} style={styles.card} onPress={() => openSituation(situation)}>
              <Text style={styles.cardTitle}>{situation.behaviorText || "(ללא תיאור)"}</Text>
              <Text style={styles.cardRow}>{situation.situationDescription || "(ללא תיאור סיטואציה)"}</Text>
            </Pressable>
          ))
        )}

        {mode === "list" && (
          <View style={styles.row}>
            <Pressable style={styles.secondaryButton} onPress={() => setMode("existing")}>
              <Text style={styles.secondaryButtonText}>בחירת התנהגות קיימת מהמניפסט</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => setMode("new")}>
              <Text style={styles.secondaryButtonText}>הגדרת התנהגות חדשה</Text>
            </Pressable>
          </View>
        )}

        {mode === "existing" && (
          <>
            <Text style={styles.sectionTitle}>איזו התנהגות מהמניפסט תרצה לתרגל?</Text>
            {behaviorOptions.length === 0 ? (
              <Text style={styles.body}>עדיין לא הגדרת התנהגויות במניפסט שלך.</Text>
            ) : (
              behaviorOptions.map((option) => (
                <Pressable key={`${option.manifestId}-${option.behaviorId}`} style={styles.card} onPress={() => pickExistingBehavior(option)}>
                  <Text style={styles.cardTitle}>{option.text}</Text>
                </Pressable>
              ))
            )}
            <Pressable style={styles.linkButton} onPress={() => setMode("list")}>
              <Text style={styles.linkButtonText}>ביטול</Text>
            </Pressable>
          </>
        )}

        {mode === "new" && (
          <>
            <Text style={styles.sectionTitle}>תאר התנהגות של האדם שאתה רוצה להיות בעתיד</Text>
            <TextInput style={styles.input} value={newDescription} onChangeText={setNewDescription} textAlign="right" multiline placeholder="לדוגמה: להיות אסרטיבי בעבודה" />
            <Text style={styles.sectionTitle}>למה חשוב לך להתנהג כך? (רשות)</Text>
            <TextInput style={styles.input} value={newReason} onChangeText={setNewReason} textAlign="right" multiline />
            <Pressable style={[styles.button, saving && styles.disabled]} disabled={saving} onPress={() => void createNewBehavior()}>
              <Text style={styles.buttonText}>יצירת ההתנהגות והמשך לתרגיל</Text>
            </Pressable>
            <Pressable style={styles.linkButton} onPress={() => setMode("list")}>
              <Text style={styles.linkButtonText}>ביטול</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
