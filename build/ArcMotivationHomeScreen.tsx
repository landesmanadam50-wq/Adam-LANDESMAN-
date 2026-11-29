/**
 * build/ArcMotivationHomeScreen.tsx (route: /arc-motivation)
 *
 * ARC Motivation -- Phase 1: the route's home, mirroring
 * build/ArcEmotionHomeScreen.tsx's own list -> create/select pattern.
 *
 * ARC Act auto-detect (plan section 4): reached by the floating
 * overlay's always-visible green ARC Act button (archi://arc-motivation,
 * no params -- resolution happens here in JS, same pattern every other
 * entry point in this app already uses to resolve "the active task"
 * rather than the native overlay reading task state itself). On focus,
 * if there's a currently active task AND it already has a linked
 * arc/taskLinkedAction.ts "motivation_track", this screen immediately
 * redirects to that track's own screen instead of showing the plain
 * list -- "the app will identify the current task and directly offer
 * the linked motivation track." No active task, or no link yet, falls
 * through to the ordinary list (pick an existing track or create a new
 * one).
 */

import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";

import { findActiveTask } from "../arc/tasks.ts";
import { loadTasks } from "../data/storage.ts";
import type { MotivationTrack } from "../arc/motivationTrack.ts";
import { deleteMotivationTrack, loadMotivationTracks } from "../data/motivationTrackStorage.ts";
import { arcAddictionStyles as styles } from "../live/components/arcAddictionStyles.ts";

export default function ArcMotivationHomeScreen() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const forwardedTaskId = typeof taskId === "string" && taskId.length > 0 ? taskId : null;
  const [tracks, setTracks] = useState<MotivationTrack[] | null>(null);
  const [resolvedTaskId, setResolvedTaskId] = useState<string | null>(forwardedTaskId);

  const reload = useCallback(() => {
    // Resolve the active task ONLY when the caller didn't already know
    // one (a param means an explicit, already-correct context, e.g. a
    // task-linked-action route with no track picked yet) -- never
    // overriding an explicit taskId with a different auto-detected one.
    const activeTaskLookup = forwardedTaskId ? Promise.resolve(null) : loadTasks().then((tasks) => findActiveTask(tasks));
    Promise.all([loadMotivationTracks(), activeTaskLookup])
      .then(([loaded, activeTask]) => {
        if (activeTask?.linkedAction?.kind === "motivation_track" && activeTask.linkedAction.itemId) {
          router.replace({ pathname: "/arc-motivation/[id]", params: { id: activeTask.linkedAction.itemId, taskId: activeTask.id } });
          return;
        }
        setResolvedTaskId(forwardedTaskId ?? activeTask?.id ?? null);
        setTracks(loaded.filter((track) => !track.archived));
      })
      .catch((error) => {
        console.warn("[ArcMotivationHomeScreen] load failed", error);
        setTracks([]);
      });
  }, [forwardedTaskId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  function openTrack(id: string) {
    const params: Record<string, string> = {};
    if (resolvedTaskId) params.taskId = resolvedTaskId;
    router.push({ pathname: "/arc-motivation/[id]", params: { id, ...params } });
  }

  function confirmDelete(track: MotivationTrack) {
    Alert.alert("מחיקת מסלול", `למחוק את המסלול "${track.name}"?`, [
      { text: "ביטול", style: "cancel" },
      { text: "מחיקה", style: "destructive", onPress: () => void deleteMotivationTrack(track.id).then(reload) },
    ]);
  }

  if (!tracks) return <SafeAreaView style={styles.safeArea} />;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>ARC Motivation</Text>
        <Text style={styles.subtitle}>חיזוק מוטיבציה ומסוגלות לפעול -- מסלולים אישיים</Text>

        {tracks.length === 0 && <Text style={styles.body}>עדיין אין מסלול מוטיבציה. צור מסלול לפעילות שתרצה לחזק (למשל פעילות גופנית, למידה, עבודה).</Text>}

        {tracks.map((track) => (
          <View key={track.id} style={styles.card}>
            <Text style={styles.cardTitle}>{track.name}</Text>
            {track.linkedTaskIds.length > 0 && <Text style={styles.cardRow}>{`מקושר ל-${track.linkedTaskIds.length} משימות`}</Text>}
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
          <Text style={styles.secondaryButtonText}>+ מסלול מוטיבציה חדש</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
