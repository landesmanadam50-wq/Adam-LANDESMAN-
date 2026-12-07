/**
 * data/arcAddictionUrgeHandoff.ts
 *
 * Part E: the single AsyncStorage slot carrying the result of a
 * completed/skipped ARC Urge capability or self-acceptance sub-exercise
 * back from app/arc-addiction/urge-capability.tsx /
 * urge-acceptance.tsx to live/ArcAddictionSessionScreen.tsx --
 * written by live/ActNowFlowScreen.tsx's own
 * finishArcUrgeCapabilityFlow/finishArcUrgeAcceptanceFlow right before
 * router.replace("/arc-addiction/session"), read once (and cleared) by
 * ArcAddictionSessionScreen's own focus effect -- same single-slot
 * load/save/clear shape as data/storage.ts's own
 * loadActNowSmallActionTimerRun/saveX/clearX trio.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

export interface AddictionUrgeHandoff {
  kind: "capability" | "acceptance";
  /** true when the trainee tapped the flow's own "exit anytime" affordance instead of completing it -- ArcAddictionSessionScreen dispatches ARC_SKIP rather than ARC_COMPLETE for this run. */
  skipped: boolean;
  /**
   * Self-acceptance track only: the self-criticism feeling named at
   * unpleasant_feeling_name (if any) -- merged into the episode's own
   * acceptanceReactions on return, the closest equivalent this
   * structurally different engine has to the old mini-ARC's own
   * "name_reaction" step. Always null for the capability track (no
   * equivalent concept there).
   */
  reaction: string | null;
  completedAt: string;
}

const ARC_ADDICTION_URGE_HANDOFF_KEY = "archi.arcAddictionUrgeHandoff.v1";

export async function loadArcAddictionUrgeHandoff(): Promise<AddictionUrgeHandoff | null> {
  const raw = await AsyncStorage.getItem(ARC_ADDICTION_URGE_HANDOFF_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AddictionUrgeHandoff;
  } catch (error) {
    console.warn("[arcAddictionUrgeHandoff] Stored AddictionUrgeHandoff is not valid JSON -- treating as none, rather than crashing.", error);
    return null;
  }
}

export async function saveArcAddictionUrgeHandoff(handoff: AddictionUrgeHandoff): Promise<void> {
  await AsyncStorage.setItem(ARC_ADDICTION_URGE_HANDOFF_KEY, JSON.stringify(handoff));
}

export async function clearArcAddictionUrgeHandoff(): Promise<void> {
  await AsyncStorage.removeItem(ARC_ADDICTION_URGE_HANDOFF_KEY);
}
