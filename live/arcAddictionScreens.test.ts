/**
 * Source-text wiring checks for the ARC Addiction screens (React
 * Native components are not rendered under node --test in this repo).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function path(rel: string): string {
  return fileURLToPath(new URL(`../${rel}`, import.meta.url));
}
function read(rel: string): string {
  return readFileSync(path(rel), "utf8");
}

const layout = read("app/_layout.tsx");
const session = read("live/ArcAddictionSessionScreen.tsx");
const home = read("build/ArcAddictionHomeScreen.tsx");
const editor = read("build/ArcAddictionProfileEditorScreen.tsx");
const progress = read("live/ArcAddictionProgressScreen.tsx");
const memory = read("live/components/ArcAddictionSuccessMemory.tsx");
const flexibleDaily = read("build/FlexibleDailyScreen.tsx");
const stats = read("arc/arcAddictionStats.ts");
const actNowFlowScreen = read("live/ActNowFlowScreen.tsx");

test("routes exist and are registered in the root Stack", () => {
  for (const file of [
    "app/arc-addiction/index.tsx",
    "app/arc-addiction/session.tsx",
    "app/arc-addiction/profile/[id].tsx",
    "app/arc-addiction/progress/[id].tsx",
    "app/arc-addiction/urge-capability.tsx",
    "app/arc-addiction/urge-acceptance.tsx",
  ]) {
    assert.ok(existsSync(path(file)), file);
  }
  for (const name of [
    "arc-addiction/index",
    "arc-addiction/profile/[id]",
    "arc-addiction/session",
    "arc-addiction/progress/[id]",
    "arc-addiction/urge-capability",
    "arc-addiction/urge-acceptance",
  ]) {
    assert.ok(layout.includes(`<Stack.Screen name="${name}"`), name);
  }
  assert.ok(!existsSync(path("live/components/ArcAddictionArcRunner.tsx")), "Part E: the old step-engine runner must be gone, replaced by the shared Need ARC / ARC Feel engine");
});

test("ARC Addiction is listed among the ARC route cards on the home screen", () => {
  assert.match(flexibleDaily, /router\.push\("\/arc-addiction"\)/);
  assert.match(flexibleDaily, /ARC Addiction — מסוגלות, זמן וקבלה/);
});

test("home: one-tap quick start per saved profile, active session resume, conflict instead of a duplicate session", () => {
  assert.match(home, /מרגיש דחף עכשיו/);
  assert.match(home, /startAddictionSession\(profileId, taskId, \{ replaceExisting \}\)/);
  assert.match(home, /result\.status === "conflict"/);
  assert.match(home, /המשך התרגול הפעיל/);
  assert.match(home, /ARC_ADDICTION_DISCLAIMER/);
  assert.match(home, /returnToTaskId/);
});

test("profile editor: all profile fields, user-chosen initial wait (default 1), harm flag, editable pace", () => {
  for (const field of ["urgeSensation", "urgeBodyAreas", "mayCauseBodilyHarm", "waitTargetMinutes", "waitProgression", "durationProgression", "behaviorDurationTargetMinutes", "supportiveSensations"]) {
    assert.ok(editor.includes(field), field);
  }
  assert.match(editor, /initialWaitMinutes: DEFAULT_INITIAL_WAIT_MINUTES/);
  assert.match(editor, /להישאר באותו יעד/);
  assert.match(editor, /validateAddictionProfile\(profile\)/);
});

test("session screen: every change goes through the serialized session service", () => {
  assert.match(session, /dispatchAddictionEvent\(event\)/);
  assert.match(session, /subscribeAddictionSession\(/);
  assert.match(session, /loadCurrentAddictionSession\(\)/);
  assert.ok(!session.includes("AsyncStorage"), "the screen never writes storage directly");
});

test("session screen: the exact decision question with כן / לא, and the intensity question", () => {
  assert.match(session, /ARC_ADDICTION_DECISION_QUESTION/);
  assert.match(session, /choice: "not_act", episodeId/);
  assert.match(session, /choice: "act", episodeId/);
  assert.match(session, /ARC_ADDICTION_INTENSITY_QUESTION/);
  assert.match(session, /resolveIntensityChoices\(route\)/);
});

test("session screen: skip / end early / acted / end practice are always reachable", () => {
  assert.match(session, /type: "END_WAIT_EARLY"/);
  assert.match(session, /type: "ACTED"/);
  assert.match(session, /type: "END_SESSION"/);
  assert.match(session, /type: "SKIP_TO_WAIT"/);
  assert.match(session, /type: "ARC_SKIP"/);
});

test("session screen: the wait is wall-clock based and reaching zero advances once", () => {
  assert.match(session, /getWaitRemainingSeconds\(activeWait, new Date\(now\)\.toISOString\(\)\)/);
  assert.match(session, /elapsedDispatchedFor\.current === activeWait\.endsAt/);
  assert.match(session, /type: "WAIT_ELAPSED"/);
});

test("harmful behaviors: no stopwatch offered, retrospective logging only", () => {
  const behavior = session.slice(session.indexOf('case "behavior_log"'), session.indexOf('case "closing"'));
  assert.match(behavior, /\{!session!\.mayCauseBodilyHarm && \(/);
  assert.ok(behavior.indexOf("START_STOPWATCH") > behavior.indexOf("!session!.mayCauseBodilyHarm && ("));
  assert.match(behavior, /BEHAVIOR_LOG_HARM_NOTE/);
  assert.match(behavior, /durationMinutes: null/);
});

test("closing: progress shown without reset; success memory offered only after choosing not to act", () => {
  const closing = session.slice(session.indexOf('case "closing"'));
  assert.match(closing, /PROGRESS_NOT_RESET_NOTE/);
  assert.match(closing, /outcome === "resisted" && <ArcAddictionSuccessMemoryControls/);
  assert.match(closing, /type: "MEMORY_SAVED"/);
});

test("Task LIVE: a session started from a task returns to it; the wait screen can go back while the timer keeps running", () => {
  assert.match(session, /router\.replace\(\{ pathname: "\/tasks\/\[id\]", params: \{ id: taskId \} \}\)/);
  assert.match(session, /חזרה למשימה \(הטיימר ממשיך\)/);
});

test("success memory: saved once (ref guard), and offered in later efficacy ARCs via the shared selection history -- the closing-stage 'save a success moment' usage stays completely untouched by Part E", () => {
  assert.match(memory, /if \(savingRef\.current\) return;/);
  assert.match(memory, /upsertPositiveMemoryEntry\(memory\)/);
  assert.match(memory, /recordPositiveMemorySelection\(history, picked\.id, "arc_addiction", profileId/);
});

test("progress screen: every requested metric and pace control", () => {
  for (const label of ["זמן ההמתנה לפני ההתנהגות", "משך ההתנהגות בפועל", "תדירות ההתנהגות", "עוצמת הדחף", "תחושת המסוגלות", "קבלה עצמית", "פעמים שבחרת שלא לפעול", "היסטוריית תרגולים"]) {
    assert.ok(progress.includes(label), label);
  }
  assert.match(progress, /להישאר באותו יעד/);
  assert.match(progress, /להקטין את היעד בדקה/);
  assert.match(progress, /PROGRESS_NOT_RESET_NOTE/);
});

test("review fix: WAIT_ELAPSED is never dropped by the busy guard", () => {
  assert.match(session, /event\.type !== "ARC_UPDATE" && event\.type !== "WAIT_ELAPSED"/);
});

// --- Part E: the efficacy_arc/acceptance_arc stages now hand off to the shared Need ARC / ARC Feel engine ---

test("the old successMemory/Runner wiring is fully gone -- no ArcAddictionArcRunner import, no useAddictionSuccessMemory call, no ARC_UPDATE-persist debounce machinery at this call site", () => {
  assert.ok(!session.includes("ArcAddictionArcRunner"));
  assert.ok(!session.includes("useAddictionSuccessMemory"));
  assert.ok(!session.includes("ARC_PERSIST_DEBOUNCE_MS"));
  assert.ok(!session.includes("pendingArcRef"));
});

test("resolveUrgeTaskPhase is imported from the shared arc/arcUrgeCapability.ts module, never re-derived locally -- the ARC Urge Choice Algorithm task moved it there so Need ARC's own mid-flow hand-off can share the exact same implementation", () => {
  assert.ok(session.includes('import { resolveUrgeTaskPhase } from "../arc/arcUrgeCapability.ts";'));
  assert.ok(!session.includes("async function resolveUrgeTaskPhase"));
});

test("the hand-off slot is read (and cleared) once per regained focus, in the SAME useFocusEffect as reload() -- exactly the moment the capability/acceptance route may have just written one", () => {
  const focusEffectIndex = session.indexOf("useFocusEffect(");
  const focusEffectBody = session.slice(focusEffectIndex, session.indexOf("return subscribeAddictionSession", focusEffectIndex));
  assert.ok(focusEffectBody.includes("reload();"));
  assert.ok(focusEffectBody.includes("void loadArcAddictionUrgeHandoff().then(async (handoff) => {"));
  assert.ok(focusEffectBody.includes("await clearArcAddictionUrgeHandoff();"));
  assert.ok(focusEffectBody.includes("setUrgeHandoff(handoff);"));
});

test("every bridging-state piece resets together whenever session.arc.startedAt changes to a genuinely new value -- never carried forward from a previous round (e.g. a fresh 'extra_arc' efficacy round after a prior one already completed)", () => {
  const effectIndex = session.indexOf("const startedAt = session?.arc?.startedAt ?? null;");
  const effectBody = session.slice(effectIndex, effectIndex + 400);
  assert.ok(effectBody.includes("if (startedAt === arcStartedAtRef.current) return;"));
  assert.ok(effectBody.includes("arcStartedAtRef.current = startedAt;"));
  assert.ok(effectBody.includes("setUrgeHandoff(null);"));
  assert.ok(effectBody.includes("setUrgeRatingDraft(null);"));
  assert.ok(effectBody.includes("setAcceptanceBeforeDraft(null);"));
  assert.ok(effectBody.includes("setUrgeRoutePushedKey(null);"));
});

test("entering efficacy_arc auto-pushes to app/arc-addiction/urge-capability.tsx exactly once per arc (guarded by urgeRoutePushedKey), passing the resolved taskPhase as a param (and, EntryUpgrade task, skipCompetingUrgeGate when the session itself carries it), and never pushes again while a handoff is already pending", () => {
  const effectIndex = session.indexOf('if (!session || session.stage !== "efficacy_arc" || !session.arc || urgeHandoff) return;');
  const effectBody = session.slice(effectIndex, effectIndex + 900);
  assert.ok(effectBody.includes("const key = `efficacy:${session.arc.startedAt}`;"));
  assert.ok(effectBody.includes("if (urgeRoutePushedKey === key) return;"));
  assert.ok(effectBody.includes("setUrgeRoutePushedKey(key);"));
  assert.ok(effectBody.includes("void resolveUrgeTaskPhase(session.returnToTaskId).then((taskPhase) => {"));
  assert.ok(effectBody.includes('pathname: "/arc-addiction/urge-capability",'));
  assert.ok(effectBody.includes('params: session.skipCompetingUrgeGate ? { taskPhase, skipCompetingUrgeGate: "true" } : { taskPhase },'));
});

test("a skipped hand-off dispatches ARC_SKIP immediately, with no rating asked at all -- mirrors the old Runner's own skip, which never asked for one either", () => {
  const effectIndex = session.indexOf("if (!urgeHandoff?.skipped) return;");
  const effectBody = session.slice(effectIndex, effectIndex + 150);
  assert.ok(effectBody.includes("setUrgeHandoff(null);"));
  assert.ok(effectBody.includes('void send({ type: "ARC_SKIP" });'));
});

test("completeUrgeHandoff synthesizes the completed AddictionArcState via createAddictionArcState + setArcRating (never a hand-built object literal), efficacyRating for the capability track, acceptanceBefore+acceptanceAfter+reactions for the acceptance track, then dispatches ARC_COMPLETE", () => {
  const fnIndex = session.indexOf("async function completeUrgeHandoff()");
  const fnBody = session.slice(fnIndex, session.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('let completedArc = createAddictionArcState(session.arc.kind, profile, session.arc.startedAt);'));
  assert.ok(fnBody.includes('if (session.arc.kind === "efficacy") {'));
  assert.ok(fnBody.includes('completedArc = setArcRating(completedArc, "efficacyRating", urgeRatingDraft);'));
  assert.ok(fnBody.includes('completedArc = setArcRating(completedArc, "acceptanceBefore", acceptanceBeforeDraft);'));
  assert.ok(fnBody.includes('completedArc = setArcRating(completedArc, "acceptanceAfter", urgeRatingDraft);'));
  assert.ok(fnBody.includes("completedArc = { ...completedArc, reactions: urgeHandoff.reaction ? [urgeHandoff.reaction] : [] };"));
  assert.ok(fnBody.includes('await send({ type: "ARC_COMPLETE", arc: completedArc });'));
});

test("efficacy_arc renders the bridging efficacyRating interstitial once a real (non-skipped) capability hand-off is read back, otherwise a brief transition placeholder while the push resolves -- reusing ArcAddictionRatingRow, never a hand-rolled rating control", () => {
  const caseIndex = session.indexOf('case "efficacy_arc":');
  const caseBody = session.slice(caseIndex, session.indexOf('case "acceptance_arc"', caseIndex));
  assert.ok(caseBody.includes('if (urgeHandoff && urgeHandoff.kind === "capability" && !urgeHandoff.skipped) {'));
  assert.ok(caseBody.includes('<ArcAddictionRatingRow label="מסוגלות" value={urgeRatingDraft} onChange={setUrgeRatingDraft} />'));
  assert.ok(caseBody.includes("onPress={() => void completeUrgeHandoff()}"));
  assert.ok(caseBody.includes("ממשיכים לתרגיל..."));
});

test("acceptance_arc shows a 'before' rating interstitial BEFORE ever pushing to app/arc-addiction/urge-acceptance.tsx (mirroring intro's own pre-exercise rating), the 'after' rating interstitial once a real hand-off returns, and the ACCEPTANCE_ARC_INTRO notice only on the 'before' screen", () => {
  const caseIndex = session.indexOf('case "acceptance_arc"');
  const caseBody = session.slice(caseIndex, session.indexOf("\n      }\n", caseIndex + 10));
  assert.ok(caseBody.includes('if (urgeHandoff && urgeHandoff.kind === "acceptance" && !urgeHandoff.skipped) {'));
  assert.ok(caseBody.includes('<ArcAddictionRatingRow label="קבלה עצמית" value={urgeRatingDraft} onChange={setUrgeRatingDraft} />'));
  assert.ok(caseBody.includes("{ACCEPTANCE_ARC_INTRO}"));
  assert.ok(caseBody.includes('<ArcAddictionRatingRow label="קבלה עצמית" value={acceptanceBeforeDraft} onChange={setAcceptanceBeforeDraft} />'));
  assert.ok(caseBody.includes('setUrgeRoutePushedKey(`acceptance:${session!.arc!.startedAt}`);'));
  assert.ok(caseBody.includes('router.push("/arc-addiction/urge-acceptance");'));
});

test("Part E, Stage 31: no ARC Manifest surface is ever reachable from the capability track's own hand-off path -- neither finishArcUrgeCapabilityFlow (its exit) nor finishFlow's own capability-track branch (its post-encoding tail) ever mention arc_manifest_choice/chooseArcManifest/proceedPastArcManifest/continuePastFeedback", () => {
  const finishFnIndex = actNowFlowScreen.indexOf("function finishArcUrgeCapabilityFlow()");
  const finishFnBody = actNowFlowScreen.slice(finishFnIndex, actNowFlowScreen.indexOf("\n  }", finishFnIndex));
  for (const term of ["arc_manifest_choice", "chooseArcManifest", "proceedPastArcManifest", "continuePastFeedback"]) {
    assert.ok(!finishFnBody.includes(term), `finishArcUrgeCapabilityFlow must never mention ${term}`);
  }

  const branchIndex = actNowFlowScreen.indexOf('if (mode === "arc_urge_capability") {');
  const branchBody = actNowFlowScreen.slice(branchIndex, actNowFlowScreen.indexOf("// Likes Stage 4 (Persistent Task Identity task", branchIndex));
  for (const term of ["arc_manifest_choice", "chooseArcManifest", "proceedPastArcManifest", "continuePastFeedback"]) {
    assert.ok(!branchBody.includes(term), `finishFlow's own capability-track branch must never mention ${term}`);
  }
});

test("Part E, Stage 31: arc/arcAddictionStats.ts and live/ArcAddictionProgressScreen.tsx never imported arc/arcAddictionArc.ts/AddictionArcState at all -- they read only AddictionEpisode/AddictionArcRound fields (already extracted by recordArcRound), so Part E's trim of AddictionArcState's own extra fields (markedAreas/supportive/stepIndex/...) can never affect what they render", () => {
  assert.ok(!stats.includes("arcAddictionArc"));
  assert.ok(!stats.includes("AddictionArcState"));
  assert.ok(!progress.includes("arcAddictionArc"));
  assert.ok(!progress.includes("AddictionArcState"));
});

test("EntryUpgrade task: hasPausedActNowSession is resolved once the closing stage with a returnToTaskId is shown (never otherwise), via data/storage.ts's own loadPausedActNowSession, deferred a microtask in the no-returnToTaskId branch to avoid a synchronous setState-in-effect", () => {
  assert.ok(session.includes('import { clearPausedActNowSession, loadPausedActNowSession } from "../data/storage.ts";'));
  const effectIndex = session.indexOf('if (session?.stage !== "closing" || !session.returnToTaskId) {');
  assert.ok(effectIndex !== -1);
  const effectBody = session.slice(effectIndex, effectIndex + 400);
  assert.ok(effectBody.includes("queueMicrotask(() => setHasPausedActNowSession(null));"));
  assert.ok(effectBody.includes("const taskId = session.returnToTaskId;"));
  assert.ok(effectBody.includes("void loadPausedActNowSession(taskId).then((paused) => setHasPausedActNowSession(paused !== null));"));
});

test("EntryUpgrade task: goStraightToTask ('מעבר ישיר למשימה') clears any paused ARC Act session for this task (it's stale once the trainee acts directly) before closing exactly as the pre-existing CLOSE path always has", () => {
  const fnIndex = session.indexOf("async function goStraightToTask()");
  assert.ok(fnIndex !== -1);
  const fnBody = session.slice(fnIndex, fnIndex + 250);
  assert.ok(fnBody.includes("if (taskId) await clearPausedActNowSession(taskId);"));
  assert.ok(fnBody.includes('await send({ type: "CLOSE" });'));
});

test("EntryUpgrade task: continueArcAct ('המשך ARC Act') closes the episode via dispatchAddictionEvent directly (never send(), whose own null-result branch would route to the task screen instead), then routes to /act-now with resume=true when a paused session exists, or skipCompetingUrgeGate=true for a fresh session otherwise", () => {
  const fnIndex = session.indexOf("async function continueArcAct()");
  assert.ok(fnIndex !== -1);
  const fnBody = session.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes("const resuming = hasPausedActNowSession === true;"));
  assert.ok(fnBody.includes('const closed = await dispatchAddictionEvent({ type: "CLOSE" });'));
  assert.ok(fnBody.includes("if (closed !== null) return;"));
  assert.ok(fnBody.includes('pathname: "/act-now",'));
  assert.ok(fnBody.includes('params: resuming ? { taskId, resume: "true" } : { taskId, skipCompetingUrgeGate: "true" },'));
});

test("EntryUpgrade task: the closing stage shows the new 2-way task-return choice (מעבר ישיר למשימה / המשך ARC Act) only when returnToTaskId is set -- otherwise the single, unchanged 'סיום' button (Home's generic quick-start, no task to return to)", () => {
  const closingIndex = session.indexOf('case "closing"');
  const closingBody = session.slice(closingIndex, closingIndex + 1650);
  assert.ok(closingBody.includes("session!.returnToTaskId ? ("));
  assert.ok(closingBody.includes("onPress={() => void goStraightToTask()}"));
  assert.ok(closingBody.includes(">מעבר ישיר למשימה</Text>"));
  assert.ok(closingBody.includes("onPress={() => void continueArcAct()}"));
  assert.ok(closingBody.includes(">המשך ARC Act</Text>"));
  assert.ok(closingBody.includes('onPress={() => void send({ type: "CLOSE" })}'));
  assert.ok(closingBody.includes(">סיום</Text>"), "the plain no-task close button must still exist, unchanged, for the else branch");
});
