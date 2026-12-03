import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/needArcButtonRemoval.test.ts
 *
 * Need ARC Expansion task, Stage 4: a dedicated regression guard for
 * the combined "🧠 מחשבה / דחף" (thought/urge) button's removal from
 * its 3 live call sites (live/components/HomeCubes.tsx,
 * data/proactiveSupportNotification.ts, live/ActiveTaskScreen.tsx),
 * mirroring this repo's own live/miniArcRemoval.test.ts convention.
 * ARC Urge itself stays fully independent -- its other, untouched
 * entry points (the floating overlay's own ARC Urge pill, ARC
 * Addiction's whole module) must be unaffected; this file asserts
 * their continued presence as a regression guard that this cleanup
 * never touched them.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const homeCubes = readSource("live/components/HomeCubes.tsx");
const proactiveSupport = readSource("data/proactiveSupportNotification.ts");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const routing = readSource("data/emotionalCheckInRouting.ts");
const overlayKt = readSource(
  "modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay/OverlayService.kt"
);

test("live/components/HomeCubes.tsx: no call into handleEmotionalCheckInChoice('urge') or any 'מחשבה / דחף' label remains", () => {
  assert.ok(!homeCubes.includes('handleEmotionalCheckInChoice("urge")'));
  assert.ok(!homeCubes.includes("מחשבה / דחף"));
  assert.ok(!homeCubes.includes("handleEmotionalCheckInChoice"), "the import itself must be gone, since its only remaining caller was removed");
});

test("data/proactiveSupportNotification.ts: the ACTION_URGE notification action is gone -- exactly one action ('Need ARC') remains", () => {
  assert.ok(!proactiveSupport.includes("ACTION_URGE"));
  assert.ok(!proactiveSupport.includes('handleEmotionalCheckInChoice("urge"'));
  const fnIndex = proactiveSupport.indexOf("export async function displayProactiveSupportNotification");
  const actionsIndex = proactiveSupport.indexOf("actions: [", fnIndex);
  const actionsBody = proactiveSupport.slice(actionsIndex, proactiveSupport.indexOf("],", actionsIndex));
  assert.ok(actionsBody.includes('{ title: "Need ARC", pressAction: { id: ACTION_ACT_NOW } }'));
});

test("live/ActiveTaskScreen.tsx: handleContinuationArc no longer takes an 'urge' track, calls no openUrgeArc, and the continuation-loop chip for it is gone", () => {
  assert.ok(!activeTaskScreen.includes("openUrgeArc"));
  assert.ok(!activeTaskScreen.includes('handleContinuationArc("urge")'));
  assert.ok(!activeTaskScreen.includes("מחשבה / דחף"));
  const fnIndex = activeTaskScreen.indexOf("async function handleContinuationArc(");
  assert.ok(fnIndex !== -1);
  const fnSignatureLine = activeTaskScreen.slice(fnIndex, activeTaskScreen.indexOf("\n", fnIndex));
  assert.ok(fnSignatureLine.includes("handleContinuationArc()"), "the function must no longer take a track parameter, since only one track is left");
});

test("data/emotionalCheckInRouting.ts: openUrgeArc and resolveHomeCheckInTaskId are both fully removed, and EmotionalCheckInChoice is narrowed to its one remaining member", () => {
  assert.ok(!routing.includes("export async function openUrgeArc("));
  assert.ok(!routing.includes("export async function resolveHomeCheckInTaskId("));
  assert.ok(routing.includes('export type EmotionalCheckInChoice = "next_task";'));
});

test("regression guard: the kept floating-overlay ARC Urge pill and its deep link into ARC Addiction are UNCHANGED by this cleanup", () => {
  assert.ok(overlayKt.includes("urgeArcButtonTextView"));
  assert.ok(overlayKt.includes("fun openArcAddictionUrge("));
  assert.ok(overlayKt.includes('Uri.parse("archi://arc-addiction'));
});
