/**
 * build/ArcEmotionHomeScreen.tsx (route: /arc-emotion)
 *
 * ARC Emotion -- Phase 1: the route's home, mirroring
 * build/ArcAddictionHomeScreen.tsx's own list -> create/select pattern.
 * Lists the user's personal emotion tracks (e.g. calm, confidence,
 * joy); tapping one opens its own two-option entry screen
 * (build/ArcEmotionTrackScreen.tsx). Carries taskId/returnToReplan/
 * morningFlowCheckIn forward as pure navigation hints -- the exact same
 * ones data/emotionalCheckInRouting.ts's openFullArc/openShortenedArc
 * already accept -- so every existing "פחות טוב"/"סבבה" entry point
 * (now redirected here, see that module) still returns to the right
 * place once a track + option is chosen.
 *
 * This screen never starts an ARC session itself -- it only manages
 * tracks and navigates onward; the two-option entry (and so the only
 * place openFullArc/openShortenedArc is actually called) lives on the
 * track screen.
 */

import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import type { EmotionTrack } from "../arc/emotionTrack.ts";
import { deleteEmotionTrack, loadEmotionTracks } from "../data/emotionTrackStorage.ts";
import { arcAddictionStyles as styles } from "../live/components/arcAddictionStyles.ts";

/** Forwarded to /arc-emotion/[id] by every entry point this screen's own rows navigate onward from -- see this screen's own module doc. */
export function forwardedEmotionEntryParams(params: { taskId: string | null; returnToReplan: boolean; morningFlowCheckIn: boolean }): Record<string, string> {
  const out: Record<string, string> = {};
  if (params.taskId) out.taskId = params.taskId;
  if (params.returnToReplan) out.returnToReplan = "1";
  if (params.morningFlowCheckIn) out.morningFlowCheckIn = "1";
  return out;
}

export default function ArcEmotionHomeScreen() {
  const { taskId, returnToReplan, morningFlowCheckIn } = useLocalSearchParams<{ taskId?: string; returnToReplan?: string; morningFlowCheckIn?: string }>();
  const forwardParams = forwardedEmotionEntryParams({
    taskId: typeof taskId === "string" && taskId.length > 0 ? taskId : null,
    returnToReplan: returnToReplan === "1",
    morningFlowCheckIn: morningFlowCheckIn === "1",
  });
  const [tracks, setTracks] = useState<EmotionTrack[] | null>(null);

  const reload = useCallback(() => {
    loadEmotionTracks()
      .then((loaded) => setTracks(loaded.filter((track) => !track.archived)))
      .catch((error) => {
        console.warn("[ArcEmotionHomeScreen] load failed", error);
        setTracks([]);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  function openTrack(id: string) {
    router.push({ pathname: "/arc-emotion/[id]", params: { id, ...forwardParams } });
  }

  function confirmDelete(track: EmotionTrack) {
    Alert.alert("מחיקת מסלול", `למחוק את המסלול "${track.name}"?`, [
      { text: "ביטול", style: "cancel" },
      { text: "מחיקה", style: "destructive", onPress: () => void deleteEmotionTrack(track.id).then(reload) },
    ]);
  }

  if (!tracks) return <SafeAreaView style={styles.safeArea} />;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ARC Emotion</Text>
        <Text style={styles.subtitle}>טיפוח וויסות רגשות -- מסלולים אישיים</Text>

        {tracks.length === 0 && <Text style={styles.body}>עדיין אין מסלול רגשי. צור מסלול לרגש שתרצה לטפח (למשל רוגע, ביטחון עצמי, שמחה).</Text>}

        {tracks.map((track) => (
          <View key={track.id} style={styles.card}>
            <Text style={styles.cardTitle}>{track.name}</Text>
            {!!track.targetPositiveEmotion && <Text style={styles.cardRow}>{`רגש מבוקש: ${track.targetPositiveEmotion}`}</Text>}
            {track.interferingEmotions.length > 0 && <Text style={styles.cardRow}>{`רגשות מפריעים: ${track.interferingEmotions.map((e) => e.label).join(", ")}`}</Text>}
            <View style={[styles.row, { justifyContent: "flex-end", marginTop: 6 }]}>
              <Pressable style={styles.linkButton} onPress={() => confirmDelete(track)}>
                <Text style={[styles.linkButtonText, styles.dangerText]}>מחיקה</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={() => openTrack(track.id)}>
                <Text style={styles.buttonText}>פתיחת מסלול</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <Pressable style={styles.secondaryButton} onPress={() => openTrack("new")}>
          <Text style={styles.secondaryButtonText}>+ מסלול רגשי חדש</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
