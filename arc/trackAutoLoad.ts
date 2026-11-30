/**
 * arc/trackAutoLoad.ts
 *
 * ARC Emotion / ARC Motivation personal-track settings task,
 * requirement 2 ("auto-load everything at practice entry"): a pure,
 * storage-free, React-free resolver -- same split as arc/emotionTrack.ts/
 * arc/motivationTrack.ts -- that turns a chosen EmotionTrack+interferer
 * (or MotivationTrack+difficulty) into the exact fields a fresh
 * NewArcLiveSessionState should be pre-filled with: the body regions,
 * the positive emotion, and a chosen custom mantra.
 *
 * Pulled out of live/NewArcLiveScreen.tsx's own session-building code so
 * it can be unit-tested directly (track definition -> resolved fields)
 * without a React render harness -- the screen itself only ever calls
 * this one function and spreads its result onto the session, never
 * duplicating the resolution logic.
 *
 * Reuses the EXACT SAME override fields a manual free-text supportive-
 * feeling pick already writes (setCustomSupportiveFeelingOverride,
 * arc/newArcLiveSteps.ts) -- no new session fields exist for this.
 */

import type { BodyScanContractionSelection, BodyScanHeavinessSelection, BodyScanOpeningSelection } from "./bodyScanSelection.ts";
import type { EmotionTrack } from "./emotionTrack.ts";
import type { MotivationTrack } from "./motivationTrack.ts";

export interface TrackAutoLoadResult {
  contractionRegions: BodyScanContractionSelection[];
  heavinessRegions: BodyScanHeavinessSelection[];
  openingRegions: BodyScanOpeningSelection[];
  /** "" when neither track ever defined a positive/supportive emotion -- the caller must leave selectedSupportiveFeeling/customSupportiveFeelingText untouched in that case, never inventing one. */
  positiveEmotionText: string;
  mantraText: string;
}

/**
 * `emotionTrack`/`motivationTrack` are the already-looked-up records (or
 * null if this session isn't track-linked at all, or the track was
 * deleted in the meantime -- same "never invent data for a vanished
 * record" convention every other ARC entry point already follows).
 * `emotionInterfererId`/`motivationDifficultyId` select which
 * interferer's/difficulty's own body regions to use; null (the
 * "strengthen positive" side) resolves only the track-level supportive
 * regions, never contraction/heaviness data that belongs to a specific
 * negative emotion.
 */
export function resolveTrackAutoLoad(
  emotionTrack: EmotionTrack | null,
  emotionInterfererId: string | null,
  motivationTrack: MotivationTrack | null,
  motivationDifficultyId: string | null
): TrackAutoLoadResult {
  const emotionInterferer = emotionTrack && emotionInterfererId ? emotionTrack.interferingEmotions.find((entry) => entry.id === emotionInterfererId) ?? null : null;
  const motivationDifficulty = motivationTrack && motivationDifficultyId ? motivationTrack.difficulties.find((entry) => entry.id === motivationDifficultyId) ?? null : null;
  return {
    contractionRegions: emotionInterferer?.contractionRegions ?? motivationDifficulty?.contractionRegions ?? [],
    heavinessRegions: emotionInterferer?.heavinessRegions ?? motivationDifficulty?.heavinessRegions ?? [],
    openingRegions: emotionTrack?.supportiveOpeningRegions ?? motivationTrack?.supportiveOpeningRegions ?? [],
    // Emotion tracks carry a single free-text targetPositiveEmotion;
    // motivation tracks model the same idea as a list
    // (supportiveEmotionLabels) -- its first entry plays the same role
    // here, never inventing a positive emotion that was never defined.
    positiveEmotionText: (emotionTrack?.targetPositiveEmotion || motivationTrack?.supportiveEmotionLabels[0] || "").trim(),
    mantraText: emotionTrack?.customMantras[0] ?? motivationTrack?.mantras[0] ?? "",
  };
}
