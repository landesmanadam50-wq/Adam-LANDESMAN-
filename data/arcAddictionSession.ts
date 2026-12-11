/**
 * data/arcAddictionSession.ts
 *
 * The ONE place an ARC Addiction session changes. The screen, the OS
 * notification handler and app-open reconcile all go through
 * dispatchAddictionEvent, which:
 *
 *   1. serializes every change (in-memory queue) – a notification press
 *      racing an in-app tap can never interleave read-modify-write;
 *   2. loads the single-slot session (closing it first if stale);
 *   3. reduces the event with the pure state machine;
 *   4. commits (history + exactly-once progression at closing);
 *   5. syncs side effects from the resulting state – the end-of-wait
 *      alarm, the ongoing countdown notification and the floating
 *      overlay's second line are all DERIVED from the session, so they
 *      can never drift from it or be duplicated;
 *   6. notifies subscribed screens.
 */

import type { Event } from "@notifee/react-native";
import { EventType } from "@notifee/react-native";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AddictionProfile } from "../arc/arcAddiction.ts";
import { createAddictionProfile, generateAddictionEpisodeId } from "../arc/arcAddiction.ts";
import type { AddictionSession, AddictionSessionEvent } from "../arc/arcAddictionFlow.ts";
import { createAddictionSession, getCurrentWaitRound, reconcileAddictionSession, reduceAddictionSession } from "../arc/arcAddictionFlow.ts";
import {
  ARC_ADDICTION_WAIT_END_KIND,
  isArcAddictionNotificationKind,
  isPendingOpenFresh,
  resolveAddictionNotificationAction,
  resolveAddictionNotificationPlan,
  resolveAddictionOverlaySecondary,
} from "../arc/arcAddictionWaitPlan.ts";
import { commitAddictionSession, getAddictionProfile, loadActiveAddictionSessionOrCloseStale, upsertAddictionProfile } from "./arcAddictionStorage.ts";
import { applyArcAddictionNotificationPlan, cancelArcAddictionOngoingNotification, markArcAddictionWaitEndDelivered } from "./arcAddictionWaitNotification.ts";
import { syncFloatingSecondaryTimer } from "./floatingTimerOverlay.ts";

export const ARC_ADDICTION_SESSION_ROUTE = "/arc-addiction/session";
const PENDING_OPEN_KEY = "archi.arcAddictionPendingOpen.v1";

// ---------------------------------------------------------------------------
// Serialization + subscribers
// ---------------------------------------------------------------------------

let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

type Listener = (session: AddictionSession | null) => void;
const listeners = new Set<Listener>();

/** Screens subscribe so a change made by a notification press while the app is open re-renders immediately. */
export function subscribeAddictionSession(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(session: AddictionSession | null): void {
  for (const listener of listeners) {
    try {
      listener(session);
    } catch (error) {
      console.warn("[arcAddictionSession] listener failed", error);
    }
  }
}

/** Everything outside the app that reflects the session: alarm, countdown notification, floating overlay second line. */
export async function syncAddictionSideEffects(session: AddictionSession | null): Promise<void> {
  await applyArcAddictionNotificationPlan(resolveAddictionNotificationPlan(session, Date.now()));
  try {
    await syncFloatingSecondaryTimer(resolveAddictionOverlaySecondary(session));
  } catch (error) {
    console.warn("[arcAddictionSession] overlay sync failed", error);
  }
}

// ---------------------------------------------------------------------------
// Profile resolution
// ---------------------------------------------------------------------------

/** If the profile was deleted mid-session, a stand-in built from the session's own snapshot keeps the session usable. */
async function resolveProfileForSession(session: AddictionSession): Promise<AddictionProfile> {
  const profile = await getAddictionProfile(session.episode.profileId);
  if (profile) return profile;
  const target = getCurrentWaitRound(session)?.targetMinutes ?? session.episode.waitTargetBefore;
  return {
    ...createAddictionProfile(session.episode.profileId, { name: session.profileName, mayCauseBodilyHarm: session.mayCauseBodilyHarm, initialWaitMinutes: target }, session.episode.startedAt),
    id: session.episode.profileId,
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function loadCurrentAddictionSession(): Promise<AddictionSession | null> {
  return serialize(async () => {
    const nowIso = new Date().toISOString();
    const session = await loadActiveAddictionSessionOrCloseStale(nowIso);
    if (!session) {
      await syncAddictionSideEffects(null);
      return null;
    }
    const profile = await resolveProfileForSession(session);
    const reconciled = reconcileAddictionSession(session, profile, nowIso);
    const stored = reconciled === session ? session : await commitAddictionSession(reconciled, nowIso);
    await syncAddictionSideEffects(stored);
    if (stored !== session) emit(stored);
    return stored;
  });
}

export type StartAddictionSessionResult = { status: "started"; session: AddictionSession } | { status: "conflict"; session: AddictionSession } | { status: "missing_profile" };

/**
 * Starts a new session for a profile. If ANY session is already active
 * (same or another profile) nothing is created and the existing one is
 * returned as a conflict – unless `replaceExisting`, in which case the
 * existing one is first ended (keeping everything it recorded).
 */
/**
 * EntryUpgrade task: `skipCompetingUrgeGate` (default `false`, every
 * existing caller unaffected) is threaded straight onto the new
 * session -- see arc/arcAddictionFlow.ts's own AddictionSession.skipCompetingUrgeGate
 * doc comment for the full picture.
 */
export async function startAddictionSession(
  profileId: string,
  returnToTaskId: string | null,
  options: { replaceExisting?: boolean; skipCompetingUrgeGate?: boolean } = {}
): Promise<StartAddictionSessionResult> {
  return serialize(async () => {
    const nowIso = new Date().toISOString();
    const profile = await getAddictionProfile(profileId);
    if (!profile) return { status: "missing_profile" } as const;
    const existing = await loadActiveAddictionSessionOrCloseStale(nowIso);
    if (existing) {
      if (!options.replaceExisting) return { status: "conflict", session: existing } as const;
      const existingProfile = await resolveProfileForSession(existing);
      const ended = reduceAddictionSession(existing, { type: "END_SESSION" }, { now: nowIso, profile: existingProfile });
      const closed = reduceAddictionSession(ended, { type: "CLOSE" }, { now: nowIso, profile: existingProfile });
      await commitAddictionSession(closed, nowIso);
    }
    const session = await commitAddictionSession(
      createAddictionSession(generateAddictionEpisodeId(), profile, returnToTaskId, nowIso, options.skipCompetingUrgeGate ?? false),
      nowIso
    );
    await syncAddictionSideEffects(session);
    emit(session);
    return { status: "started", session } as const;
  });
}

/** Applies one event to the active session. Returns the stored session (null when there is none / it just finished). */
export async function dispatchAddictionEvent(event: AddictionSessionEvent): Promise<AddictionSession | null> {
  return serialize(async () => {
    const nowIso = new Date().toISOString();
    const session = await loadActiveAddictionSessionOrCloseStale(nowIso);
    if (!session) {
      await syncAddictionSideEffects(null);
      emit(null);
      return null;
    }
    const profile = await resolveProfileForSession(session);
    // A wait that ended while nothing was running is advanced first, so the event applies to the real current step.
    const next = reduceAddictionSession(reconcileAddictionSession(session, profile, nowIso), event, { now: nowIso, profile });
    if (next === session) {
      await syncAddictionSideEffects(session);
      return session;
    }
    const stored = await commitAddictionSession(next, nowIso);
    const visible = stored.stage === "done" ? null : stored;
    await syncAddictionSideEffects(visible);
    emit(visible);
    return visible;
  });
}

/**
 * Profile edits made outside a session (editor, progress-screen pace
 * buttons, a supportive sensation pinned by the ARC) go through the same
 * queue and are applied to a FRESHLY loaded profile, so they can never
 * overwrite a target that progression changed meanwhile.
 */
export async function mutateAddictionProfile(id: string, mutate: (fresh: AddictionProfile) => AddictionProfile): Promise<AddictionProfile | null> {
  return serialize(async () => {
    const fresh = await getAddictionProfile(id);
    if (!fresh) return null;
    const next = mutate(fresh);
    if (next !== fresh) await upsertAddictionProfile(next);
    return next;
  });
}

// ---------------------------------------------------------------------------
// Notification routing (called from data/taskAlarm.ts's shared handleTaskAlarmEvent)
// ---------------------------------------------------------------------------

async function markPendingOpen(): Promise<void> {
  await AsyncStorage.setItem(PENDING_OPEN_KEY, String(Date.now()));
}

/** Consumed by app/_layout.tsx on cold start / return to foreground: if a notification press just asked to open the session, navigate there once. */
export async function consumeArcAddictionPendingOpen(): Promise<boolean> {
  const value = await AsyncStorage.getItem(PENDING_OPEN_KEY);
  if (value === null) return false;
  await AsyncStorage.removeItem(PENDING_OPEN_KEY);
  return isPendingOpenFresh(value, Date.now());
}

function openSessionScreen(): void {
  try {
    // navigate (not replace): never destroys the screen the user was on (e.g. Task LIVE), and does not stack a second copy.
    router.navigate(ARC_ADDICTION_SESSION_ROUTE);
  } catch (error) {
    // Cold start: the navigator may not be mounted yet – app/_layout.tsx's pending-open check covers it.
    console.warn("[arcAddictionSession] navigation deferred to app open", error);
  }
}

export function isArcAddictionNotificationEvent(event: Event): boolean {
  return isArcAddictionNotificationKind(event.detail.notification?.data?.kind);
}

export async function handleArcAddictionNotificationEvent(event: Event): Promise<void> {
  const data = event.detail.notification?.data;
  const episodeId = typeof data?.episodeId === "string" ? data.episodeId : undefined;

  if (event.type === EventType.DELIVERED) {
    // The end-of-wait alarm fired: retire the countdown and advance the stored session to the decision
    // (the displayed "כן / לא" notification itself stays – the plan keeps it during the decision step).
    if (data?.kind === ARC_ADDICTION_WAIT_END_KIND) {
      markArcAddictionWaitEndDelivered();
      await cancelArcAddictionOngoingNotification();
      await loadCurrentAddictionSession();
    }
    return;
  }

  if (event.type === EventType.ACTION_PRESS) {
    const mapped = resolveAddictionNotificationAction(event.detail.pressAction?.id);
    // Pending-open first (a cold start may read it while the answer is still being recorded), then the answer, then navigation.
    await markPendingOpen();
    if (mapped) {
      // Record the answer BEFORE navigating, so even if navigation is lost on a cold start the app opens on the right step.
      await dispatchAddictionEvent(mapped.type === "ANSWER" ? { ...mapped, episodeId } : mapped);
    }
    openSessionScreen();
    return;
  }

  if (event.type === EventType.PRESS) {
    await markPendingOpen();
    openSessionScreen();
  }
}
