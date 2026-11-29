/**
 * data/emotionTrackStorage.ts
 *
 * AsyncStorage persistence for ARC Emotion's personal tracks. Kept in
 * its own module, same conventions as data/arcAddictionStorage.ts:
 * `archi.<name>.v1` keys, defensive JSON parse that never crashes,
 * normalization on every load.
 *
 *   archi.emotionTracks.v1 -- EmotionTrack[]
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { EmotionTrack } from "../arc/emotionTrack.ts";
import { deleteEmotionTrackFromList, normalizeEmotionTrack, upsertEmotionTrackInList } from "../arc/emotionTrack.ts";

export const EMOTION_TRACKS_KEY = "archi.emotionTracks.v1";

async function readJson(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`[emotionTrackStorage] ${key} is not valid JSON -- ignoring it rather than crashing.`, error);
    return null;
  }
}

export async function loadEmotionTracks(): Promise<EmotionTrack[]> {
  const parsed = await readJson(EMOTION_TRACKS_KEY);
  return Array.isArray(parsed) ? parsed.map((entry) => normalizeEmotionTrack(entry as EmotionTrack)) : [];
}

async function saveEmotionTracks(tracks: EmotionTrack[]): Promise<void> {
  await AsyncStorage.setItem(EMOTION_TRACKS_KEY, JSON.stringify(tracks));
}

export async function getEmotionTrack(id: string): Promise<EmotionTrack | null> {
  const tracks = await loadEmotionTracks();
  return tracks.find((track) => track.id === id) ?? null;
}

export async function upsertEmotionTrack(track: EmotionTrack): Promise<void> {
  const tracks = await loadEmotionTracks();
  await saveEmotionTracks(upsertEmotionTrackInList(tracks, track));
}

/** Deleting a track never destroys anything the user documented beyond itself -- there is no separate history record tied to it in Phase 1. */
export async function deleteEmotionTrack(id: string): Promise<void> {
  const tracks = await loadEmotionTracks();
  await saveEmotionTracks(deleteEmotionTrackFromList(tracks, id));
}
