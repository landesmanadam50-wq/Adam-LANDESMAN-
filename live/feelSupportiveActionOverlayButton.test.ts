import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/feelSupportiveActionOverlayButton.test.ts
 *
 * AutoLearn task, Stage 6: source-text regression guard for the floating
 * overlay's new fully-interactive supportive-action row -- a pause/resume
 * toggle and a finish-early control, both reusing the existing tertiary
 * slot's own label/timer fields (mutually exclusive by convention with
 * Need ARC's small-action timer and ARC Behaviour's imagery timer, same
 * precedent already governing that slot), wired through the same
 * tap -> deep-link -> app-performs-the-mutation -> re-sync-overlay pattern
 * every other interactive overlay row already uses. Not callable from a
 * plain `node --test` run (Android service/view code), same convention as
 * live/arcFeelOverlayButton.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const KT_DIR = "modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay";
const service = readSource(`${KT_DIR}/OverlayService.kt`);
const flowScreen = readSource("live/ActNowFlowScreen.tsx");

test("the native command pair (ACTION_SET/CLEAR_SUPPORTIVE_ACTION) and its own extras are distinct from the plain tertiary command pair -- never literally ACTION_SET_TERTIARY, since this kind is additionally interactive", () => {
  assert.ok(service.includes('const val ACTION_SET_SUPPORTIVE_ACTION = "setSupportiveAction"'));
  assert.ok(service.includes('const val ACTION_CLEAR_SUPPORTIVE_ACTION = "clearSupportiveAction"'));
  assert.ok(service.includes('const val EXTRA_SUPPORTIVE_ACTION_LABEL = "supportiveActionLabel"'));
  assert.ok(service.includes('const val EXTRA_SUPPORTIVE_ACTION_ENDS_AT_MS = "supportiveActionEndsAtMs"'));
  assert.ok(service.includes('const val EXTRA_SUPPORTIVE_ACTION_PAUSED = "supportiveActionPaused"'));
});

test("supportiveActionActive/supportiveActionPaused fields exist, and the two new sibling TextViews are created GONE by default -- never visible until the supportive-action kind is active", () => {
  assert.ok(service.includes("private var supportiveActionActive: Boolean = false"));
  assert.ok(service.includes("private var supportiveActionPaused: Boolean = false"));
  assert.ok(service.includes("private var tertiarySupportiveActionPauseResumeView: TextView? = null"));
  assert.ok(service.includes("private var tertiarySupportiveActionFinishView: TextView? = null"));

  const pauseResumeIndex = service.indexOf("val tertiarySupportiveActionPauseResumeTextView = TextView(this).apply {");
  assert.ok(pauseResumeIndex !== -1);
  const pauseResumeBody = service.slice(pauseResumeIndex, pauseResumeIndex + 300);
  assert.ok(pauseResumeBody.includes("visibility = View.GONE"));

  const finishIndex = service.indexOf("val tertiarySupportiveActionFinishTextView = TextView(this).apply {");
  assert.ok(finishIndex !== -1);
  const finishBody = service.slice(finishIndex, finishIndex + 300);
  assert.ok(finishBody.includes('text = "✓ סיימתי"'));
  assert.ok(finishBody.includes("visibility = View.GONE"));

  assert.ok(service.includes("addView(tertiarySupportiveActionPauseResumeTextView)"));
  assert.ok(service.includes("addView(tertiarySupportiveActionFinishTextView)"));
});

test("renderTertiary() shows a static 'מושהה' label while paused (never a live recompute), and toggles both button labels/visibility from supportiveActionActive/supportiveActionPaused -- GONE whenever the tertiary kind in use isn't the supportive action", () => {
  const fnIndex = service.indexOf("private fun renderTertiary()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('view.visibility = View.GONE'));
  assert.ok(fnBody.includes('tertiarySupportiveActionPauseResumeView?.visibility = View.GONE'));
  assert.ok(fnBody.includes('tertiarySupportiveActionFinishView?.visibility = View.GONE'));
  assert.ok(fnBody.includes('if (supportiveActionActive && supportiveActionPaused) {'));
  assert.ok(fnBody.includes('"🎯 $label  · מושהה"'));
  assert.ok(fnBody.includes('if (supportiveActionActive) {'));
  assert.ok(fnBody.includes('text = if (supportiveActionPaused) "▶ המשך" else "⏸ השהה"'));
  assert.ok(fnBody.includes('tertiarySupportiveActionFinishView?.visibility = View.VISIBLE'));
});

test("startTertiaryTicking()'s own recursive scheduling stops while supportiveActionPaused -- the native ticking loop genuinely halts instead of relying solely on a frozen endsAtMs", () => {
  const fnIndex = service.indexOf("private fun startTertiaryTicking()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (tertiaryLabel != null && !supportiveActionPaused && tertiaryRemainingSeconds() > 0.0) handler.postDelayed(this, TICK_INTERVAL_MS)"));
});

test("handleSupportiveActionCommand() sets/clears tertiaryLabel+tertiaryEndsAtMs+supportiveActionActive+supportiveActionPaused from the intent, never leaves an empty foreground service running, and restarts ticking only when not paused", () => {
  const fnIndex = service.indexOf("private fun handleSupportiveActionCommand(intent: Intent)");
  assert.ok(fnIndex !== -1);
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))"));
  assert.ok(fnBody.includes("if (intent.action == ACTION_SET_SUPPORTIVE_ACTION) {"));
  assert.ok(fnBody.includes('tertiaryLabel = intent.getStringExtra(EXTRA_SUPPORTIVE_ACTION_LABEL)'));
  assert.ok(fnBody.includes('tertiaryEndsAtMs = intent.getLongExtra(EXTRA_SUPPORTIVE_ACTION_ENDS_AT_MS, 0L)'));
  assert.ok(fnBody.includes("supportiveActionActive = true"));
  assert.ok(fnBody.includes('supportiveActionPaused = intent.getBooleanExtra(EXTRA_SUPPORTIVE_ACTION_PAUSED, false)'));
  assert.ok(fnBody.includes("supportiveActionActive = false"));
  assert.ok(fnBody.includes("supportiveActionPaused = false"));
  assert.ok(fnBody.includes("stopSelf()"), "must stop itself when nothing else is showing and the supportive action is being cleared/cannot be drawn");
  assert.ok(fnBody.includes("if (tertiaryLabel != null && !supportiveActionPaused && tertiaryRemainingSeconds() > 0.0) startTertiaryTicking()"));
});

test("openArcFeelSupportiveActionPauseResume()/openArcFeelSupportiveActionFinish() each build the exact archi://arc-feel?supportiveActionCommand=... deep link, debounced by their own dedicated last-tap field+constant (never reusing another row's debounce)", () => {
  assert.ok(service.includes("private const val SUPPORTIVE_ACTION_PAUSE_RESUME_DEBOUNCE_MS = 1500L"));
  assert.ok(service.includes("private const val SUPPORTIVE_ACTION_FINISH_DEBOUNCE_MS = 1500L"));
  assert.ok(service.includes("private var lastSupportiveActionPauseResumeTapAtMs: Long = 0L"));
  assert.ok(service.includes("private var lastSupportiveActionFinishTapAtMs: Long = 0L"));

  const pauseResumeIndex = service.indexOf("private fun openArcFeelSupportiveActionPauseResume()");
  const pauseResumeBody = service.slice(pauseResumeIndex, service.indexOf("\n  }\n", pauseResumeIndex));
  assert.ok(pauseResumeBody.includes("if (now - lastSupportiveActionPauseResumeTapAtMs < SUPPORTIVE_ACTION_PAUSE_RESUME_DEBOUNCE_MS) return"));
  assert.ok(pauseResumeBody.includes('val command = if (supportiveActionPaused) "resume" else "pause"'));
  assert.ok(pauseResumeBody.includes('Uri.parse("archi://arc-feel?supportiveActionCommand=$command")'));

  const finishIndex = service.indexOf("private fun openArcFeelSupportiveActionFinish()");
  const finishBody = service.slice(finishIndex, service.indexOf("\n  }\n", finishIndex));
  assert.ok(finishBody.includes("if (now - lastSupportiveActionFinishTapAtMs < SUPPORTIVE_ACTION_FINISH_DEBOUNCE_MS) return"));
  assert.ok(finishBody.includes('Uri.parse("archi://arc-feel?supportiveActionCommand=finish")'));
});

test("attachDragAndTapHandling's own parameter list carries supportiveActionPauseResumeView/supportiveActionFinishView, both hit-tested at ACTION_DOWN and both branches checked BEFORE the main pill button's own dispatch -- Floating Overlay Restructure task, Stage 5: the collapsed->expand fallback itself was replaced by the explicit downOnMainButton branch, but the same early-tier ordering holds", () => {
  const fnIndex = service.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("supportiveActionPauseResumeView: View,\n    supportiveActionFinishView: View,\n    params: WindowManager.LayoutParams"));
  assert.ok(fnBody.includes("var downOnSupportiveActionPauseResume = false"));
  assert.ok(fnBody.includes("var downOnSupportiveActionFinish = false"));
  assert.ok(fnBody.includes("downOnSupportiveActionPauseResume = isPointInsideView(view, supportiveActionPauseResumeView, event.x, event.y)"));
  assert.ok(fnBody.includes("downOnSupportiveActionFinish = isPointInsideView(view, supportiveActionFinishView, event.x, event.y)"));

  const upIndex = fnBody.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = fnBody.slice(upIndex, fnBody.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  const secondaryIdx = upBody.indexOf("} else if (downOnSecondary) {");
  const pauseResumeIdx = upBody.indexOf("} else if (downOnSupportiveActionPauseResume) {");
  const finishIdx = upBody.indexOf("} else if (downOnSupportiveActionFinish) {");
  const mainButtonIdx = upBody.indexOf("} else if (downOnMainButton) {");
  assert.ok(secondaryIdx !== -1 && pauseResumeIdx !== -1 && finishIdx !== -1 && mainButtonIdx !== -1);
  assert.ok(secondaryIdx < pauseResumeIdx && pauseResumeIdx < finishIdx && finishIdx < mainButtonIdx);
  assert.ok(upBody.includes("openArcFeelSupportiveActionPauseResume()"));
  assert.ok(upBody.includes("openArcFeelSupportiveActionFinish()"));
});

test("the call site threads tertiarySupportiveActionPauseResumeTextView/tertiarySupportiveActionFinishTextView through attachDragAndTapHandling and assigns the resulting fields, and both are nulled out in both the permission-denied cleanup and removeOverlayIfAdded() -- same convention as every other optional row", () => {
  const callIndex = service.indexOf("attachDragAndTapHandling(\n        container,");
  assert.ok(callIndex !== -1);
  const callBody = service.slice(callIndex, callIndex + 500);
  assert.ok(
    callBody.includes(
      "secondaryView,\n        tertiarySupportiveActionPauseResumeTextView,\n        tertiarySupportiveActionFinishTextView,\n        params"
    )
  );
  assert.ok(service.includes("tertiarySupportiveActionPauseResumeView = tertiarySupportiveActionPauseResumeTextView"));
  assert.ok(service.includes("tertiarySupportiveActionFinishView = tertiarySupportiveActionFinishTextView"));

  const nullPauseResumeOccurrences = [...service.matchAll(/tertiarySupportiveActionPauseResumeView = null/g)];
  const nullFinishOccurrences = [...service.matchAll(/tertiarySupportiveActionFinishView = null/g)];
  assert.equal(nullPauseResumeOccurrences.length, 2, "must be nulled out in both the permission-denied-fallback cleanup and removeOverlayIfAdded");
  assert.equal(nullFinishOccurrences.length, 2, "must be nulled out in both the permission-denied-fallback cleanup and removeOverlayIfAdded");
});

test("JS side: ActNowFlowScreen.tsx accepts the optional supportiveActionCommand prop and watches it with a ref-guarded effect keyed on [supportiveActionCommand, supportiveActionTimerRun] -- the run dependency is what lets a cold-started resume still apply a command once the run actually loads", () => {
  assert.ok(flowScreen.includes('supportiveActionCommand?: "pause" | "resume" | "finish" | null;'));
  assert.ok(flowScreen.includes("supportiveActionCommand = null,"));
  assert.ok(flowScreen.includes("const appliedSupportiveActionCommandRef = useRef<string | null>(null);"));

  const effectIndex = flowScreen.indexOf("if (!supportiveActionCommand || !supportiveActionTimerRun) return;");
  assert.ok(effectIndex !== -1);
  const effectBody = flowScreen.slice(effectIndex, flowScreen.indexOf("}, [supportiveActionCommand, supportiveActionTimerRun]);", effectIndex) + 60);
  assert.ok(effectBody.includes('if (appliedSupportiveActionCommandRef.current === supportiveActionCommand) return;'));
  assert.ok(effectBody.includes('appliedSupportiveActionCommandRef.current = supportiveActionCommand;'));
  assert.ok(effectBody.includes('if (supportiveActionCommand === "pause") pauseFeelSupportiveAction();'));
  assert.ok(effectBody.includes('else if (supportiveActionCommand === "resume") resumeFeelSupportiveAction();'));
  assert.ok(effectBody.includes('else if (supportiveActionCommand === "finish") void finishFeelSupportiveActionEarly();'));

  assert.ok(flowScreen.includes("appliedSupportiveActionCommandRef.current = null;"), "resetPerPracticeState() must reset the ref, same convention as every other per-practice guard ref");
});
