import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/timerCollisionAudit.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8, section
 * J/15: "no collisions between the different timers" -- a cheap,
 * durable guard that every timer kind now running concurrently in this
 * app (the main task timer, Need ARC's own small-action timer, Need
 * ARC's own dwelling timer, ARC Behaviour's own imagery timer, and ARC
 * Addiction's own wait timer) is backed by a textually distinct storage
 * key, so an accidental copy-paste duplicate key can never silently
 * make two unrelated timers share one slot. ARC Addiction's own
 * secondary overlay line has no AsyncStorage key of its own at all
 * (confirmed by direct inspection: it's purely native/in-memory, driven
 * one-shot by Intent extras) -- not a gap, just a different design, so
 * it's excluded from the key list below rather than invented.
 *
 * Also guards the new tertiary-slot Kotlin constants/fields against
 * being accidentally reused from the pre-existing secondary slot
 * (OverlayService.kt), since the two independent lines sharing a single
 * backing field would be exactly the kind of silent collision this test
 * exists to catch.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const storage = readSource("data/storage.ts");
const overlayService = readSource("modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay/OverlayService.kt");

test("every concurrent timer kind's own AsyncStorage key is a distinct literal", () => {
  const keys = [
    'const TASK_TIMER_RUN_KEY = "archi.taskTimerRun.v1";',
    'const ACT_NOW_SMALL_ACTION_TIMER_KEY = "archi.actNowSmallActionTimer.v1";',
    'const ACT_NOW_DWELL_TIMER_KEY = "archi.actNowDwellTimerRun.v1";',
    'const ARC_BEHAVIOUR_IMAGERY_TIMER_KEY = "archi.arcBehaviourImageryTimerRun.v1";',
    'const FEEL_SUPPORTIVE_ACTION_TIMER_KEY = "archi.feelSupportiveActionTimerRun.v1";',
  ];
  for (const line of keys) {
    assert.ok(storage.includes(line), `expected to find exactly this key declaration: ${line}`);
  }
  const literalValues = keys.map((line) => /"([^"]+)"/.exec(line)![1]);
  assert.equal(new Set(literalValues).size, literalValues.length, "every timer's own storage key literal must be textually distinct -- found a duplicate");
});

test("ARC Addiction's own secondary overlay line has no AsyncStorage-backed key (confirmed native/in-memory only, not a gap)", () => {
  assert.ok(!storage.includes("AddictionWaitRound"), "if this ever changes (a real RN-level storage key is added for the wait round), this test's own premise needs revisiting, not just widening");
});

test("OverlayService.kt's new tertiary-slot constants/fields are textually distinct from the pre-existing secondary-slot ones, never a reused name", () => {
  const secondaryTokens = [
    "ACTION_SET_SECONDARY",
    "ACTION_CLEAR_SECONDARY",
    "EXTRA_SECONDARY_LABEL",
    "EXTRA_SECONDARY_ENDS_AT_MS",
    "secondaryLabel",
    "secondaryEndsAtMs",
    "secondaryTextView",
    "secondaryTickRunnable",
    "SECONDARY_BACKGROUND",
  ];
  const tertiaryTokens = [
    "ACTION_SET_TERTIARY",
    "ACTION_CLEAR_TERTIARY",
    "EXTRA_TERTIARY_LABEL",
    "EXTRA_TERTIARY_ENDS_AT_MS",
    "tertiaryLabel",
    "tertiaryEndsAtMs",
    "tertiaryTextView",
    "tertiaryTickRunnable",
    "TERTIARY_BACKGROUND",
  ];
  for (const token of secondaryTokens) assert.ok(overlayService.includes(token), `expected the pre-existing secondary-slot token ${token} to still be present, unchanged`);
  for (const token of tertiaryTokens) assert.ok(overlayService.includes(token), `expected the new tertiary-slot token ${token} to exist`);
  // Every tertiary token must be a genuinely distinct identifier, never literally the same string as any secondary one.
  for (const token of tertiaryTokens) assert.ok(!secondaryTokens.includes(token), `tertiary token ${token} must not reuse a secondary-slot name verbatim`);
});

test("the tertiary slot's own background color is a distinct literal from the secondary slot's and the pill's two side buttons' own -- Floating Overlay Restructure task, Stage 5: ACT_NOW_BACKGROUND/URGE_ARC_BACKGROUND are gone along with the buttons they styled, replaced by QUICK_ACTION_BACKGROUND ('+ הוסף מידע')/ARC_DIFFICULTY_CHOICE_BACKGROUND ('יש קושי')", () => {
  const colorAssignIndex = overlayService.indexOf('private const val TERTIARY_BACKGROUND = "');
  assert.ok(colorAssignIndex !== -1);
  const tertiaryColor = /TERTIARY_BACKGROUND = "([^"]+)"/.exec(overlayService.slice(colorAssignIndex, colorAssignIndex + 80))![1];
  const secondaryColor = /SECONDARY_BACKGROUND = "([^"]+)"/.exec(overlayService)![1];
  const addInfoColor = /QUICK_ACTION_BACKGROUND = "([^"]+)"/.exec(overlayService)![1];
  const difficultyColor = /ARC_DIFFICULTY_CHOICE_BACKGROUND = "([^"]+)"/.exec(overlayService)![1];
  const colors = [tertiaryColor, secondaryColor, addInfoColor, difficultyColor];
  assert.equal(new Set(colors).size, colors.length, "the 4 always-visible-while-collapsed rows must each have a visually distinct background color");
});

test("the pill's two side buttons carry the literal Hebrew labels '+ הוסף מידע' and 'יש קושי' -- Floating Overlay Restructure task, Stage 5: the former 'ARC Act'/'ARC Urge' literal labels are gone along with those buttons", () => {
  assert.ok(overlayService.includes('text = "+ הוסף מידע"'));
  assert.ok(overlayService.includes('text = "יש קושי"'));
  assert.ok(!overlayService.includes('text = "ARC Act"'));
  assert.ok(!overlayService.includes('text = "ARC Urge"'));
});

test("Floating Overlay Restructure task, Stage 6 (safety rollback #2): the main pill button's tap and the JS-reachable expandFlexibleDay() bridge both route through requestExpandFlexibleDay()'s own collision guard, which now opens FlexibleDayFloatingActivity (a real, Dialog-themed Activity hosting the Flexible Day surface via the standard ReactActivity pipeline) instead of embedding a ReactSurface directly inside this Service's own window at all -- a trainee-reproduced freeze/phone-wide-input-glitch bug tied to that embedding, unchanged even after removing the window-focus toggle that was the leading theory and even after a first rollback to opening the plain app. Still never collides with ARC's own active exercise timer (section 7's own 'אין למנוע מצב שבו שני ממשקים צפים מכסים זה את זה')", () => {
  assert.match(
    overlayService,
    /private fun requestExpandFlexibleDay\(\) \{\s*if \(isArcExerciseTimerActive\(\)\) \{\s*Toast\.makeText\(this, "[^"]+", Toast\.LENGTH_SHORT\)\.show\(\)\s*return\s*\}\s*openFlexibleDayFloatingActivity\(\)\s*\}/,
    "requestExpandFlexibleDay must refuse (toast, no openFlexibleDayFloatingActivity) while an ARC exercise timer is active, and otherwise call openFlexibleDayFloatingActivity()"
  );
  const openActivityIndex = overlayService.indexOf("private fun openFlexibleDayFloatingActivity() {");
  assert.ok(openActivityIndex !== -1, "openFlexibleDayFloatingActivity must exist as its own function");
  const openActivityBody = overlayService.slice(openActivityIndex, overlayService.indexOf("\n  }", openActivityIndex));
  assert.ok(openActivityBody.includes("Intent(this, FlexibleDayFloatingActivity::class.java)"));
  assert.ok(openActivityBody.includes("FLAG_ACTIVITY_NEW_TASK"), "starting an Activity from a Service context requires FLAG_ACTIVITY_NEW_TASK");
  assert.ok(openActivityBody.includes("startActivity(intent)"));
  assert.ok(openActivityBody.includes("openFlexibleDayInApp()"), "must fall back to the plain in-app deep link if the Activity genuinely can't be started, never leave the trainee with no feedback at all");

  const openInAppIndex = overlayService.indexOf("private fun openFlexibleDayInApp() {");
  assert.ok(openInAppIndex !== -1, "openFlexibleDayInApp must still exist as the fallback-of-last-resort");
  const openInAppBody = overlayService.slice(openInAppIndex, overlayService.indexOf("\n  }", openInAppIndex));
  assert.ok(openInAppBody.includes('archi://tasks/$taskId') && openInAppBody.includes('"archi://"'), "openFlexibleDayInApp must deep-link to the current task if any, else plain Home, same convention as every other deep link in this file");
  assert.match(overlayService, /private fun isArcExerciseTimerActive\(\): Boolean = secondaryLabel != null \|\| tertiaryLabel != null/);

  const mainButtonBranchIndex = overlayService.indexOf("downOnMainButton) {");
  assert.ok(mainButtonBranchIndex !== -1, "expected the main button's own tap branch in attachDragAndTapHandling");
  assert.ok(
    overlayService.slice(mainButtonBranchIndex, mainButtonBranchIndex + 400).includes("requestExpandFlexibleDay()"),
    "the main button's own tap handler must call requestExpandFlexibleDay(), never setCollapsed(false) directly"
  );

  const expandCommandIndex = overlayService.indexOf("private fun handleExpandFlexibleDayCommand() {");
  assert.ok(expandCommandIndex !== -1);
  assert.ok(
    overlayService.slice(expandCommandIndex, expandCommandIndex + 260).includes("requestExpandFlexibleDay()"),
    "the JS-reachable expand command must also go through the same guard"
  );

  // Collapsing must never be guarded -- leaving the Flexible Day surface is always allowed.
  assert.match(
    overlayService,
    /private fun handleCollapseFlexibleDayCommand\(\) \{\s*startForeground\(NOTIFICATION_ID, buildNotification\(formatRemaining\(currentRemainingSeconds\(\)\)\)\)\s*setCollapsed\(true\)\s*\}/,
    "collapsing must stay a plain, unguarded setCollapsed(true) call"
  );
});

test("both tertiary-timer RN call sites (Need ARC's small-action timer, ARC Behaviour's imagery timer) clear the tertiary slot on their own finish/leave paths, confirming the 'never concurrent' design relies on each flow clearing its OWN kind, never the other's", () => {
  const actNowFlowScreen = readSource("live/ActNowFlowScreen.tsx");
  const arcBehaviourLiveScreen = readSource("live/ArcBehaviourLiveScreen.tsx");
  assert.ok(actNowFlowScreen.includes("syncFloatingTertiaryTimer(null)"), "ActNowFlowScreen.tsx must clear the tertiary slot somewhere on its own finish/leave path");
  assert.ok(arcBehaviourLiveScreen.includes("syncFloatingTertiaryTimer(null)"), "ArcBehaviourLiveScreen.tsx must clear the tertiary slot on its own finish path");
  // Both screens only ever SET the tertiary slot from their own timer's own start -- never read or clear the OTHER screen's storage key, confirming the two are independent by construction (not by a runtime check neither screen could make anyway).
  assert.ok(!actNowFlowScreen.includes("ArcBehaviourImageryTimerRun"));
  assert.ok(!arcBehaviourLiveScreen.includes("ActNowSmallActionTimerRun"));
});
