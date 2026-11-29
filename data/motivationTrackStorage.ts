/**
 * data/motivationTrackStorage.ts
 *
 * AsyncStorage persistence for ARC Motivation's personal tracks. Same
 * conventions as data/emotionTrackStorage.ts / data/arcAddictionStorage.ts.
 *
 *   archi.motivationTracks.v1 -- MotivationTrack[]
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MotivationTrack } from "../arc/motivationTrack.ts";
import { deleteMotivationTrackFromList, normalizeMotivationTrack, upsertMotivationTrackInList } from "../arc/motivationTrack.ts";

export const MOTIVATION_TRACKS_KEY = "archi.motivationTracks.v1";

async function readJson(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`[motivationTrackStorage] ${key} is not valid JSON -- ignoring it rather than crashing.`, error);
    return null;
  }
}

export async function loadMotivationTracks(): Promise<MotivationTrack[]> {
  const parsed = await readJson(MOTIVATION_TRACKS_KEY);
  return Array.isArray(parsed) ? parsed.map((entry) => normalizeMotivationTrack(entry as MotivationTrack)) : [];
}

async function saveMotivationTracks(tracks: MotivationTrack[]): Promise<void> {
  await AsyncStorage.setItem(MOTIVATION_TRACKS_KEY, JSON.stringify(tracks));
}

export async function getMotivationTrack(id: string): Promise<MotivationTrack | null> {
  const tracks = await loadMotivationTracks();
  return tracks.find((track) => track.id === id) ?? null;
}

/** All tracks linked to `taskId` -- used by the ARC Act overlay button's auto-detect, and by the task editor's reverse lookup. */
export async function loadMotivationTracksForTask(taskId: string): Promise<MotivationTrack[]> {
  const tracks = await loadMotivationTracks();
  return tracks.filter((track) => track.linkedTaskIds.includes(taskId));
}

export async function upsertMotivationTrack(track: MotivationTrack): Promise<void> {
  const tracks = await loadMotivationTracks();
  await saveMotivationTracks(upsertMotivationTrackInList(tracks, track));
}

/** Deleting a track never destroys anything the user documented beyond itself -- there is no separate history record tied to it in Phase 1. */
export async function deleteMotivationTrack(id: string): Promise<void> {
  const tracks = await loadMotivationTracks();
  await saveMotivationTracks(deleteMotivationTrackFromList(tracks, id));
}
