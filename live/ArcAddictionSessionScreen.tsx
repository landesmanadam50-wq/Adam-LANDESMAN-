/**
 * live/ArcAddictionSessionScreen.tsx (route: /arc-addiction/session)
 *
 * ARC Addiction – מסוגלות, זמן וקבלה: renders the ONE active session,
 * whatever stage it is in. Every change goes through
 * data/arcAddictionSession.ts's dispatchAddictionEvent (serialized,
 * persisted, side effects derived), so the screen can be left at any
 * moment and reopened – from the app, from the notification, from the
 * floating overlay – on exactly the same step.
 *
 * The user can always: skip an exercise, end the waiting timer early,
 * document that they acted (also before the wait ended) and go to the
 * self-acceptance ARC, or end the practice.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { AddictionProfile } from "../arc/arcAddiction.ts";
import { BEHAVIOR_DURATION_QUICK_PICKS, resolveIntensityChoices, resolveIntensityRoute } from "../arc/arcAddiction.ts";
import { createAddictionArcState, setArcRating } from "../arc/arcAddictionArc.ts";
import type { AddictionSession, AddictionSessionEvent } from "../arc/arcAddictionFlow.ts";
import { getActiveWaitRound, getCurrentWaitRound, getWaitRemainingSeconds, shouldShowGentleStopHint } from "../arc/arcAddictionFlow.ts";
import { resolveUrgeTaskPhase } from "../arc/arcUrgeCapability.ts";
import {
  ACCEPTANCE_ARC_INTRO,
  ARC_ADDICTION_ANSWER_NO,
  ARC_ADDICTION_ANSWER_YES,
  ARC_ADDICTION_DECISION_QUESTION,
  ARC_ADDICTION_INTENSITY_HINT,
  ARC_ADDICTION_INTENSITY_QUESTION,
  BEHAVIOR_LOG_DURATION_QUESTION,
  BEHAVIOR_LOG_HARM_NOTE,
  BEHAVIOR_LOG_INTRO,
  BEHAVIOR_LOG_STOPWATCH_HINT,
  BEHAVIOR_LOG_TITLE,
  CLOSING_MESSAGES,
  describeDurationTargetChange,
  describeWaitTargetChange,
  GENTLE_STOP_HINT,
  INTENSITY_CHOICE_LABELS,
  INTENSITY_ROUTE_MESSAGES,
  PROGRESS_NOT_RESET_NOTE,
} from "../arc/arcAddictionCopy.ts";
import { formatRemainingTime } from "../arc/actionTimer.ts";
import { getAddictionProfile } from "../data/arcAddictionStorage.ts";
import { dispatchAddictionEvent, loadCurrentAddictionSession, subscribeAddictionSession } from "../data/arcAddictionSession.ts";
import { clearPausedActNowSession, loadPausedActNowSession } from "../data/storage.ts";
import { clearArcAddictionUrgeHandoff, loadArcAddictionUrgeHandoff } from "../data/arcAddictionUrgeHandoff.ts";
import type { AddictionUrgeHandoff } from "../data/arcAddictionUrgeHandoff.ts";
import ArcAddictionRatingRow from "./components/ArcAddictionRatingRow.tsx";
import ArcAddictionSuccessMemoryControls from "./components/ArcAddictionSuccessMemory.tsx";
import { arcAddictionStyles as styles } from "./components/arcAddictionStyles.ts";

export default function ArcAddictionSessionScreen() {
  const [session, setSession] = useState<AddictionSession | null | undefined>(undefined);
  const [profile, setProfile] = useState<AddictionProfile | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [introIntensity, setIntroIntensity] = useState<number | null>(null);
  const [customDuration, setCustomDuration] = useState("");
  const busyRef = useRef(false);
  const elapsedDispatchedFor = useRef<string | null>(null);
  /**
   * Part E: the capability/acceptance sub-exercise now runs entirely on
   * live/ActNowFlowScreen.tsx via app/arc-addiction/urge-capability.tsx/
   * urge-acceptance.tsx -- this screen only pushes to it, then (once
   * the hand-off slot is read back) shows one small bridging rating
   * before synthesizing the completed AddictionArcState for
   * ARC_COMPLETE. urgeHandoff is the consumed-but-not-yet-acted-on
   * hand-off; urgeRatingDraft is the efficacyRating (capability) or
   * acceptanceAfter (acceptance) rating being entered on return;
   * acceptanceBeforeDraft is the acceptance track's own "before" rating,
   * captured before ever pushing away; urgeRoutePushedKey guards
   * against pushing twice for the same arc (`${kind}:${startedAt}`).
   * All four reset together whenever session.arc.startedAt changes to
   * a genuinely new value (see the effect below).
   */
  const [urgeHandoff, setUrgeHandoff] = useState<AddictionUrgeHandoff | null>(null);
  const [urgeRatingDraft, setUrgeRatingDraft] = useState<number | null>(null);
  const [acceptanceBeforeDraft, setAcceptanceBeforeDraft] = useState<number | null>(null);
  const [urgeRoutePushedKey, setUrgeRoutePushedKey] = useState<string | null>(null);
  const arcStartedAtRef = useRef<string | null>(null);
  /**
   * EntryUpgrade task: the "closing" stage's own task-return choice --
   * null while not yet resolved (or no returnToTaskId at all, where the
   * choice never applies); once resolved, true means this episode was
   * reached via the mid-ARC-Act "הדחף עדיין חזק" red button (a paused
   * ARC Act session is waiting under arc/pausedActNowSession.ts), false
   * means it was reached via the chooser's own direct "ARC Urge" pick
   * (nothing paused -- "המשך ARC Act" there starts a fresh, pre-skipped
   * session instead of resuming one).
   */
  const [hasPausedActNowSession, setHasPausedActNowSession] = useState<boolean | null>(null);

  const applySession = useCallback((next: AddictionSession | null) => {
    setSession(next);
  }, []);

  const reload = useCallback(() => {
    loadCurrentAddictionSession()
      .then(async (loaded) => {
        applySession(loaded);
        setProfile(loaded ? await getAddictionProfile(loaded.episode.profileId) : null);
      })
      .catch((error) => {
        console.warn("[ArcAddictionSessionScreen] load failed", error);
        applySession(null);
      });
  }, [applySession]);

  useFocusEffect(
    useCallback(() => {
      reload();
      // Part E: regaining focus is exactly the moment app/arc-addiction/urge-capability.tsx/
      // urge-acceptance.tsx may have just written a hand-off -- read (and clear) it once per return.
      void loadArcAddictionUrgeHandoff().then(async (handoff) => {
        if (!handoff) return;
        await clearArcAddictionUrgeHandoff();
        setUrgeHandoff(handoff);
      });
      return subscribeAddictionSession((next) => applySession(next));
    }, [reload, applySession])
  );

  // 1s tick only while a wait is running; reaching zero advances to the decision once.
  const activeWait = session ? getActiveWaitRound(session) : null;
  useEffect(() => {
    if (!activeWait) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeWait]);

  useEffect(() => {
    if (!activeWait) return;
    if (getWaitRemainingSeconds(activeWait, new Date(now).toISOString()) > 0) return;
    if (elapsedDispatchedFor.current === activeWait.endsAt) return;
    elapsedDispatchedFor.current = activeWait.endsAt;
    void send({ type: "WAIT_ELAPSED" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, activeWait]);

  async function send(event: AddictionSessionEvent): Promise<AddictionSession | null> {
    // WAIT_ELAPSED is idempotent in the reducer, so it is never dropped by the busy guard (a dropped one left the timer at 00:00).
    if (busyRef.current && event.type !== "ARC_UPDATE" && event.type !== "WAIT_ELAPSED") return session ?? null;
    busyRef.current = true;
    try {
      const next = await dispatchAddictionEvent(event);
      if (next === null) {
        leave();
        return null;
      }
      applySession(next);
      if (next.episode.profileId) setProfile(await getAddictionProfile(next.episode.profileId));
      return next;
    } finally {
      busyRef.current = false;
    }
  }

  function leave() {
    const taskId = session?.returnToTaskId ?? null;
    if (taskId) router.replace({ pathname: "/tasks/[id]", params: { id: taskId } });
    else router.replace("/arc-addiction");
  }

  /**
   * EntryUpgrade task: closing stage's "מעבר ישיר למשימה" -- the
   * trainee is ready to act now. Clears any paused ARC Act session for
   * this task first (it's no longer relevant -- acting on the task
   * directly makes it stale), then closes the episode exactly as the
   * pre-existing CLOSE path always has.
   */
  async function goStraightToTask() {
    const taskId = session?.returnToTaskId;
    if (taskId) await clearPausedActNowSession(taskId);
    await send({ type: "CLOSE" });
  }

  /**
   * EntryUpgrade task: closing stage's "המשך ARC Act" -- closes the
   * episode via dispatchAddictionEvent directly (not send(), whose own
   * null-result branch would call leave() and route to the task screen
   * instead), then routes to ARC Act itself: resuming the exact paused
   * session when the red button started this episode, or a fresh
   * session with its own competing-urge mini-sequence pre-skipped when
   * this episode was entered directly from the chooser (spec section 7
   * -- "אין לחייב חזרה על שלבים שבוצעו").
   */
  async function continueArcAct() {
    const taskId = session?.returnToTaskId;
    if (!taskId) return;
    const resuming = hasPausedActNowSession === true;
    const closed = await dispatchAddictionEvent({ type: "CLOSE" });
    if (closed !== null) return;
    router.replace({
      pathname: "/act-now",
      params: resuming ? { taskId, resume: "true" } : { taskId, skipCompetingUrgeGate: "true" },
    });
  }

  // Part E: whenever a genuinely NEW arc begins (including the very first one, or "extra_arc"'s own fresh round), every piece of this screen's own bridging state starts over -- never carried forward from a previous round.
  useEffect(() => {
    const startedAt = session?.arc?.startedAt ?? null;
    if (startedAt === arcStartedAtRef.current) return;
    arcStartedAtRef.current = startedAt;
    setUrgeHandoff(null);
    setUrgeRatingDraft(null);
    setAcceptanceBeforeDraft(null);
    setUrgeRoutePushedKey(null);
  }, [session?.arc?.startedAt]);

  // EntryUpgrade task: resolved once, the moment the closing stage with a returnToTaskId is first shown -- never re-checked while this exact closing screen stays up (CLOSE/the choice handlers below consume it themselves). Deferred a microtask (same react-hooks/set-state-in-effect convention as the efficacy_arc push effect above) since the no-returnToTaskId branch would otherwise call setState synchronously within the effect body.
  useEffect(() => {
    if (session?.stage !== "closing" || !session.returnToTaskId) {
      queueMicrotask(() => setHasPausedActNowSession(null));
      return;
    }
    const taskId = session.returnToTaskId;
    void loadPausedActNowSession(taskId).then((paused) => setHasPausedActNowSession(paused !== null));
  }, [session?.stage, session?.returnToTaskId]);

  // Part E: the capability track's own sub-exercise is never shown an interstitial first -- it pushes the moment its arc exists, exactly once per arc. The setUrgeRoutePushedKey call is deferred one microtask (same react-hooks/set-state-in-effect convention as live/NewArcLiveScreen.tsx's own effects) so it never runs synchronously inside this effect's own commit pass.
  useEffect(() => {
    if (!session || session.stage !== "efficacy_arc" || !session.arc || urgeHandoff) return;
    const key = `efficacy:${session.arc.startedAt}`;
    if (urgeRoutePushedKey === key) return;
    queueMicrotask(() => {
      setUrgeRoutePushedKey(key);
      void resolveUrgeTaskPhase(session.returnToTaskId).then((taskPhase) => {
        // EntryUpgrade task: threads this session's own skipCompetingUrgeGate
        // (set only via the mid-ARC-Act "הדחף עדיין חזק" red button) onto
        // the capability route, read there by ActNowFlowScreen's
        // own same-named prop -- see arc/arcAddictionFlow.ts's doc comment.
        router.push({
          pathname: "/arc-addiction/urge-capability",
          params: session.skipCompetingUrgeGate ? { taskPhase, skipCompetingUrgeGate: "true" } : { taskPhase },
        });
      });
    });
  }, [session, urgeHandoff, urgeRoutePushedKey]);

  // Part E: a skipped hand-off needs no rating at all -- dispatch ARC_SKIP the moment it's read back, same as the old Runner's own "skip" never asking for one.
  useEffect(() => {
    if (!urgeHandoff?.skipped) return;
    queueMicrotask(() => {
      setUrgeHandoff(null);
      void send({ type: "ARC_SKIP" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urgeHandoff]);

  // Part E: the one small bridging rating confirmed -- synthesizes the completed AddictionArcState (createAddictionArcState + setArcRating, never a hand-built object literal) and dispatches ARC_COMPLETE.
  async function completeUrgeHandoff() {
    if (!urgeHandoff || !session?.arc || !profile) return;
    let completedArc = createAddictionArcState(session.arc.kind, profile, session.arc.startedAt);
    if (session.arc.kind === "efficacy") {
      completedArc = setArcRating(completedArc, "efficacyRating", urgeRatingDraft);
    } else {
      completedArc = setArcRating(completedArc, "acceptanceBefore", acceptanceBeforeDraft);
      completedArc = setArcRating(completedArc, "acceptanceAfter", urgeRatingDraft);
      completedArc = { ...completedArc, reactions: urgeHandoff.reaction ? [urgeHandoff.reaction] : [] };
    }
    setUrgeHandoff(null);
    await send({ type: "ARC_COMPLETE", arc: completedArc });
  }

  if (session === undefined) {
    return <SafeAreaView style={styles.safeArea} />;
  }

  if (session === null || !profile) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.title}>אין תרגול פעיל</Text>
          <Text style={styles.subtitle}>אפשר להתחיל תרגול חדש מאחד הפרופילים.</Text>
          <Pressable style={styles.button} onPress={() => router.replace("/arc-addiction")}>
            <Text style={styles.buttonText}>ל־ARC Addiction</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const stage = session.stage;
  const canReportActed = stage === "intro" || stage === "efficacy_arc" || stage === "wait" || stage === "decision" || stage === "intensity";

  function renderStage() {
    switch (stage) {
      case "intro":
        return (
          <View>
            <Text style={styles.title}>{session!.profileName}</Text>
            <Text style={styles.subtitle}>מרגיש דחף? נתחיל ב־ARC קצר למסוגלות לשאת את התחושה, ואחריו זמן המתנה.</Text>
            <Text style={styles.body}>{`מהי עוצמת הדחף כרגע? (לא חובה)`}</Text>
            <ArcAddictionRatingRow label="עוצמת הדחף" value={introIntensity} onChange={setIntroIntensity} />
            <Pressable style={styles.button} onPress={() => void send({ type: "START", initialIntensity: introIntensity })}>
              <Text style={styles.buttonText}>התחל ARC למסוגלות</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => void send({ type: "SKIP_TO_WAIT", initialIntensity: introIntensity })}>
              <Text style={styles.secondaryButtonText}>{`ישר לטיימר ההמתנה (${profile!.waitTargetMinutes} דק')`}</Text>
            </Pressable>
          </View>
        );

      case "efficacy_arc":
        if (!session!.arc) return null;
        // Part E: pushed to app/arc-addiction/urge-capability.tsx the moment this stage/arc is entered (the effect above) -- nothing to show here but a brief transition, UNLESS the trainee has just returned with a real (non-skipped) completion, which needs exactly one bridging rating before ARC_COMPLETE.
        if (urgeHandoff && urgeHandoff.kind === "capability" && !urgeHandoff.skipped) {
          return (
            <View>
              <Text style={styles.title}>תחושת מסוגלות</Text>
              <Text style={styles.body}>כמה אתה מרגיש מסוגל לשאת את התחושה עכשיו?</Text>
              <Text style={styles.muted}>0 = בכלל לא · 10 = מסוגל לגמרי. אפשר לדלג.</Text>
              <ArcAddictionRatingRow label="מסוגלות" value={urgeRatingDraft} onChange={setUrgeRatingDraft} />
              <Pressable style={styles.button} onPress={() => void completeUrgeHandoff()}>
                <Text style={styles.buttonText}>סיום התרגיל</Text>
              </Pressable>
            </View>
          );
        }
        return (
          <View>
            <Text style={styles.title}>ARC למסוגלות</Text>
            <Text style={styles.subtitle}>ממשיכים לתרגיל...</Text>
          </View>
        );

      case "acceptance_arc": {
        if (!session!.arc) return null;
        if (urgeHandoff && urgeHandoff.kind === "acceptance" && !urgeHandoff.skipped) {
          return (
            <View>
              <Text style={styles.title}>קבלה עצמית</Text>
              <Text style={styles.body}>וכמה אתה מקבל את עצמך עכשיו?</Text>
              <Text style={styles.muted}>אפשר לדלג.</Text>
              <ArcAddictionRatingRow label="קבלה עצמית" value={urgeRatingDraft} onChange={setUrgeRatingDraft} />
              <Pressable style={styles.button} onPress={() => void completeUrgeHandoff()}>
                <Text style={styles.buttonText}>סיום התרגיל</Text>
              </Pressable>
            </View>
          );
        }
        // Part E: the acceptance track's own "before" rating is asked HERE, before ever pushing away -- mirrors intro's own pre-exercise rating -- never auto-pushed the way the capability track is.
        if (urgeRoutePushedKey === `acceptance:${session!.arc.startedAt}`) {
          return (
            <View>
              <Text style={styles.title}>ARC לקבלה עצמית</Text>
              <Text style={styles.subtitle}>ממשיכים לתרגיל...</Text>
            </View>
          );
        }
        return (
          <View>
            <Text style={styles.title}>קבלה עצמית</Text>
            <Text style={[styles.noticeCard, styles.body]}>{ACCEPTANCE_ARC_INTRO}</Text>
            <Text style={styles.body}>כמה אתה מקבל את עצמך כרגע?</Text>
            <Text style={styles.muted}>0 = בכלל לא · 10 = לגמרי. אפשר לדלג.</Text>
            <ArcAddictionRatingRow label="קבלה עצמית" value={acceptanceBeforeDraft} onChange={setAcceptanceBeforeDraft} />
            <Pressable
              style={styles.button}
              onPress={() => {
                setUrgeRoutePushedKey(`acceptance:${session!.arc!.startedAt}`);
                router.push("/arc-addiction/urge-acceptance");
              }}
            >
              <Text style={styles.buttonText}>המשך ל־ARC לקבלה עצמית</Text>
            </Pressable>
          </View>
        );
      }

      case "wait": {
        const round = activeWait ?? getCurrentWaitRound(session!);
        const remaining = round ? getWaitRemainingSeconds(round, new Date(now).toISOString()) : 0;
        return (
          <View>
            <Text style={styles.title}>זמן המתנה</Text>
            <Text style={styles.subtitle}>{`יעד נוכחי: ${round?.targetMinutes ?? profile!.waitTargetMinutes} דק'`}</Text>
            <Text style={styles.bigTimer} accessibilityLabel="זמן המתנה שנותר">
              {formatRemainingTime(remaining)}
            </Text>
            <Text style={styles.body}>אפשר להמשיך בפעילות הרגילה ואפילו לצאת מהאפליקציה – בסיום תגיע התראה.</Text>
            {shouldShowGentleStopHint(session!) && <Text style={[styles.noticeCard, styles.muted]}>{GENTLE_STOP_HINT}</Text>}
            {session!.returnToTaskId && (
              <Pressable style={styles.button} onPress={leave}>
                <Text style={styles.buttonText}>חזרה למשימה (הטיימר ממשיך)</Text>
              </Pressable>
            )}
            <Pressable style={styles.secondaryButton} onPress={() => void send({ type: "END_WAIT_EARLY" })}>
              <Text style={styles.secondaryButtonText}>סיום הטיימר לפני הזמן</Text>
            </Pressable>
            {!session!.returnToTaskId && (
              <Pressable style={styles.linkButton} onPress={() => router.replace("/arc-addiction")}>
                <Text style={styles.linkButtonText}>יציאה (הטיימר ממשיך ברקע)</Text>
              </Pressable>
            )}
          </View>
        );
      }

      case "decision":
        return (
          <View>
            <Text style={styles.title}>זמן ההמתנה הסתיים</Text>
            <Text style={styles.primaryLine}>{ARC_ADDICTION_DECISION_QUESTION}</Text>
            <View style={[styles.row, { justifyContent: "center" }]}>
              <Pressable style={[styles.button, { flex: 1 }]} onPress={() => void send({ type: "ANSWER", choice: "not_act", episodeId: session!.episode.id })}>
                <Text style={styles.buttonText}>{ARC_ADDICTION_ANSWER_NO}</Text>
              </Pressable>
              <Pressable style={[styles.secondaryButton, { flex: 1 }]} onPress={() => void send({ type: "ANSWER", choice: "act", episodeId: session!.episode.id })}>
                <Text style={styles.secondaryButtonText}>{ARC_ADDICTION_ANSWER_YES}</Text>
              </Pressable>
            </View>
            <Text style={styles.muted}>שתי התשובות בסדר. הבחירה שלך.</Text>
          </View>
        );

      case "intensity": {
        const route = resolveIntensityRoute(session!.intensityDraft);
        return (
          <View>
            <Text style={styles.title}>בחרת שלא לפעול לפי הדחף</Text>
            <Text style={styles.body}>{ARC_ADDICTION_INTENSITY_QUESTION}</Text>
            <Text style={styles.muted}>{ARC_ADDICTION_INTENSITY_HINT}</Text>
            <ArcAddictionRatingRow label="עוצמת הדחף" value={session!.intensityDraft} allowClear={false} onChange={(value) => void send({ type: "RATE_INTENSITY", intensity: value })} />
            {route && (
              <View>
                <Text style={[styles.noticeCard, styles.body]}>{INTENSITY_ROUTE_MESSAGES[route]}</Text>
                {resolveIntensityChoices(route).map((choice, index) => (
                  <Pressable key={choice} style={index === 0 ? styles.button : styles.secondaryButton} onPress={() => void send({ type: "CHOOSE", choice })}>
                    <Text style={index === 0 ? styles.buttonText : styles.secondaryButtonText}>
                      {choice === "extra_wait" ? `${INTENSITY_CHOICE_LABELS.extra_wait} (${profile!.waitTargetMinutes} דק')` : INTENSITY_CHOICE_LABELS[choice]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {shouldShowGentleStopHint(session!) && <Text style={[styles.noticeCard, styles.muted]}>{GENTLE_STOP_HINT}</Text>}
          </View>
        );
      }

      case "behavior_log": {
        const stopwatchRunning = session!.stopwatchStartedAt !== null;
        const elapsed = stopwatchRunning ? Math.max(0, Math.floor((now - Date.parse(session!.stopwatchStartedAt!)) / 1000)) : 0;
        const parsedCustom = Number(customDuration);
        const customValid = customDuration.trim() !== "" && Number.isFinite(parsedCustom) && parsedCustom >= 0;
        return (
          <View>
            <Text style={styles.title}>{BEHAVIOR_LOG_TITLE}</Text>
            <Text style={styles.body}>{BEHAVIOR_LOG_INTRO}</Text>
            {session!.mayCauseBodilyHarm && <Text style={[styles.noticeCard, styles.muted]}>{BEHAVIOR_LOG_HARM_NOTE}</Text>}
            {profile!.behaviorDurationTargetMinutes !== null && <Text style={styles.muted}>{`יעד עדין למשך: עד ${profile!.behaviorDurationTargetMinutes} דק' – לא דרישה.`}</Text>}
            {stopwatchRunning ? (
              <View>
                <Text style={styles.bigTimer}>{formatRemainingTime(elapsed)}</Text>
                <Pressable style={styles.button} onPress={() => void send({ type: "STOP_STOPWATCH" })}>
                  <Text style={styles.buttonText}>סיימתי</Text>
                </Pressable>
              </View>
            ) : (
              <View>
                <Text style={styles.body}>{BEHAVIOR_LOG_DURATION_QUESTION}</Text>
                <View style={styles.row}>
                  {BEHAVIOR_DURATION_QUICK_PICKS.map((minutes) => (
                    <Pressable key={minutes} style={styles.chip} onPress={() => void send({ type: "LOG_BEHAVIOR", durationMinutes: minutes })}>
                      <Text style={styles.chipText}>{`${minutes} דק'`}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="מספר דקות אחר" value={customDuration} onChangeText={setCustomDuration} />
                <Pressable style={[styles.button, !customValid && styles.disabled]} disabled={!customValid} onPress={() => void send({ type: "LOG_BEHAVIOR", durationMinutes: parsedCustom })}>
                  <Text style={styles.buttonText}>שמירה ומעבר לקבלה עצמית</Text>
                </Pressable>
                <Pressable style={styles.secondaryButton} onPress={() => void send({ type: "LOG_BEHAVIOR", durationMinutes: null })}>
                  <Text style={styles.secondaryButtonText}>בלי לציין משך – לקבלה עצמית</Text>
                </Pressable>
                {!session!.mayCauseBodilyHarm && (
                  <View>
                    <Text style={styles.muted}>{BEHAVIOR_LOG_STOPWATCH_HINT}</Text>
                    <Pressable style={styles.linkButton} onPress={() => void send({ type: "START_STOPWATCH" })}>
                      <Text style={styles.linkButtonText}>הפעלת סטופר</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            )}
          </View>
        );
      }

      case "closing": {
        const episode = session!.episode;
        const outcome = episode.outcome ?? "ended_by_user";
        const durationLine = describeDurationTargetChange(episode.durationTargetBefore, episode.durationTargetAfter);
        return (
          <View>
            <Text style={styles.title}>סיום התרגול</Text>
            <Text style={styles.primaryLine}>{CLOSING_MESSAGES[outcome]}</Text>
            <View style={styles.card}>
              <Text style={styles.cardRow}>{describeWaitTargetChange(episode.waitTargetBefore, episode.waitTargetAfter)}</Text>
              {durationLine && <Text style={styles.cardRow}>{durationLine}</Text>}
              <Text style={styles.muted}>{PROGRESS_NOT_RESET_NOTE}</Text>
            </View>
            {outcome === "resisted" && <ArcAddictionSuccessMemoryControls session={session!} onSaved={(memoryId) => void send({ type: "MEMORY_SAVED", memoryId })} />}
            {session!.returnToTaskId ? (
              <>
                <Pressable style={styles.button} onPress={() => void goStraightToTask()}>
                  <Text style={styles.buttonText}>מעבר ישיר למשימה</Text>
                </Pressable>
                <Pressable style={styles.secondaryButton} onPress={() => void continueArcAct()}>
                  <Text style={styles.secondaryButtonText}>המשך ARC Act</Text>
                </Pressable>
              </>
            ) : (
              <Pressable style={styles.button} onPress={() => void send({ type: "CLOSE" })}>
                <Text style={styles.buttonText}>סיום</Text>
              </Pressable>
            )}
            <Pressable
              style={styles.linkButton}
              onPress={async () => {
                const profileId = session!.episode.profileId;
                const closed = await dispatchAddictionEvent({ type: "CLOSE" });
                if (closed === null) router.replace({ pathname: "/arc-addiction/progress/[id]", params: { id: profileId } });
              }}
            >
              <Text style={styles.linkButtonText}>למסך ההתקדמות</Text>
            </Pressable>
          </View>
        );
      }

      default:
        return null;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {renderStage()}
        {canReportActed && (
          <Pressable style={styles.linkButton} onPress={() => void send({ type: "ACTED" })}>
            <Text style={styles.linkButtonText}>פעלתי לפי הדחף – תיעוד ומעבר לקבלה עצמית</Text>
          </Pressable>
        )}
        {stage !== "closing" && (
          <Pressable style={styles.linkButton} onPress={() => void send({ type: "END_SESSION" })}>
            <Text style={[styles.linkButtonText, styles.dangerText]}>סיום התרגול</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

