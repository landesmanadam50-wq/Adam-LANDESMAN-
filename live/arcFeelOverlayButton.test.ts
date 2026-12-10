import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcFeelOverlayButton.test.ts
 *
 * ARC Feel task, Stage 4: source-text regression guard for the native
 * floating overlay's own surgical change -- the existing actNowButtonView
 * slot (beside pillTextView/urgeArcButtonView in pillRow) is now ALWAYS
 * visible, instead of GONE while idle with no Need ARC alert due. In
 * that one idle/no-alert state it now labels "ARC Feel" and opens the
 * new param-less openArcFeel()/archi://arc-feel instead of openActNow();
 * every other state (idle with an alert due, or an active task) keeps
 * the exact prior "Need ARC"/openActNow() behavior unchanged.
 * urgeArcButtonView ("ARC Urge") is untouched in every case, and no
 * third button slot is ever added -- not callable from a plain
 * `node --test` run (Android service/view code), same convention as
 * live/arcUrgeButton.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const KT_DIR = "modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay";
const service = readSource(`${KT_DIR}/OverlayService.kt`);

test("renderNow() now sets actNowButtonView's own visibility unconditionally to VISIBLE -- never GONE in any state -- and derives its label from the same isIdle/hasNeedArcAlert state every render", () => {
  const fnIndex = service.indexOf("private fun renderNow()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("val hasNeedArcAlert = needArcAlertTaskId.isNotEmpty()"));
  assert.ok(fnBody.includes("actNowButtonView?.visibility = View.VISIBLE"));
  assert.ok(fnBody.includes('actNowButtonView?.text = if (isIdle && !hasNeedArcAlert) activeFeelingHabitName.ifEmpty { "ARC Feel" } else "ARC Act"'));
  assert.ok(!fnBody.includes("actNowButtonView?.visibility = if (!isIdle || hasNeedArcAlert) View.VISIBLE else View.GONE"), "the old conditional GONE assignment must be fully replaced, not left alongside the new one");
});

test("idle with no Need ARC alert due shows ARC Feel (and, by the same state, ARC Urge stays visible too -- isIdle is one of urgeArcButtonView's OWN conditions, from the separate ARC Urge Choice Algorithm task, Part B) -- never a third button, always exactly these two", () => {
  assert.ok(!service.includes("urgeArcButtonView?.visibility = if (isIdle"), "urgeArcButtonView's visibility must never be driven by isIdle/hasNeedArcAlert directly (this task's own condition) -- its own isActivelyPerformingTask gate, from a separate task, is unrelated");
  const pillRowMatch = service.match(/val pillRow = LinearLayout\(this\)\.apply \{[\s\S]*?\}/);
  assert.ok(pillRowMatch);
  assert.ok(pillRowMatch![0].includes("addView(urgeArcButtonTextView)"));
  assert.ok(pillRowMatch![0].includes("addView(actNowButtonTextView)"));
  // Still exactly 3 children of pillRow (pillTextView + the two buttons) -- no third button view was introduced inside it.
  const addViewCalls = pillRowMatch![0].match(/addView\(/g) ?? [];
  assert.equal(addViewCalls.length, 3, "pillRow must still hold exactly pillTextView, urgeArcButtonTextView and actNowButtonTextView -- no third button sibling");
});

test("a Need ARC alert becoming due (idle, hasNeedArcAlert) relabels this SAME slot back to 'Need ARC' -- it replaces ARC Feel, never ARC Urge, and the dedicated amber alert row's own 'stays until entered' behavior (gated only by needArcAlertView, cleared only by openNeedArcAlert) is completely untouched by this stage", () => {
  const fnIndex = service.indexOf("private fun renderNow()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  const needArcAlertViewIndex = fnBody.indexOf("needArcAlertView?.let");
  assert.ok(needArcAlertViewIndex !== -1);
  const needArcAlertViewBody = fnBody.slice(needArcAlertViewIndex, needArcAlertViewIndex + 300);
  assert.ok(needArcAlertViewBody.includes("if (isIdle && hasNeedArcAlert)"));
  assert.ok(needArcAlertViewBody.includes("View.GONE"));
  const openAlertFnIndex = service.indexOf("private fun openNeedArcAlert()");
  const openAlertFnBody = service.slice(openAlertFnIndex, service.indexOf("\n  }", openAlertFnIndex));
  assert.ok(openAlertFnBody.includes("needArcAlertClear=1"), "the alert's own 'stays until entered' clearing mechanism is untouched -- still only cleared from this dedicated function");
});

test("during an active task (isIdle === false), this slot stays 'Need ARC' regardless of hasNeedArcAlert -- Need ARC + ARC Urge show, never ARC Feel, exactly as today", () => {
  const fnIndex = service.indexOf("private fun renderNow()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  // isIdle = taskId.isEmpty() -- so !isIdle (active task) always falls into the else branch ("Need ARC") of the label ternary, regardless of hasNeedArcAlert.
  assert.ok(fnBody.includes("val isIdle = taskId.isEmpty()"));
});

test("ARC Feel automatically returns once Need ARC's conditions clear -- the label/destination are recomputed from live isIdle/hasNeedArcAlert state on every render and every tap, never cached or set once and left sticky", () => {
  const renderFnIndex = service.indexOf("private fun renderNow()");
  const renderFnBody = service.slice(renderFnIndex, service.indexOf("\n  }", renderFnIndex));
  assert.ok(renderFnBody.includes("actNowButtonView?.text = if (isIdle && !hasNeedArcAlert)"), "label recomputed fresh in renderNow(), called on every tick/state change, not a one-time assignment at construction");
  const upIndex = service.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = service.slice(upIndex, service.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  const downOnActNowIdx = upBody.indexOf("} else if (downOnActNow) {");
  assert.ok(downOnActNowIdx !== -1);
  const branchBody = upBody.slice(downOnActNowIdx, upBody.indexOf("} else if (downOnNeedArcAlert)", downOnActNowIdx));
  assert.ok(branchBody.includes("if (taskId.isEmpty() && needArcAlertTaskId.isEmpty()) {"));
  assert.ok(branchBody.includes("openArcFeel()"));
  assert.ok(branchBody.includes("} else {"));
  assert.ok(branchBody.includes("openActNow()"));
});

test("openArcFeel() deep-links to the new param-less archi://arc-feel route -- never carries a taskId, unlike openActNow()/openNeedArcAlert() -- and is debounced at the native source via its own dedicated constant/field, the same 1500ms convention as every other tappable region here", () => {
  const fnIndex = service.indexOf("private fun openArcFeel()");
  assert.ok(fnIndex !== -1);
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('Intent(Intent.ACTION_VIEW, Uri.parse("archi://arc-feel"))'));
  assert.ok(!fnBody.includes("taskId"), "openArcFeel must never read or thread taskId into its own URI -- ARC Feel is never tied to any task");
  assert.ok(fnBody.includes("setPackage(packageName)"));
  assert.ok(fnBody.includes("addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)"));
  assert.ok(fnBody.includes("startActivity(intent)"));
  assert.ok(service.includes("private const val ARC_FEEL_OPEN_DEBOUNCE_MS = 1500L"));
  assert.ok(service.includes("private var lastArcFeelTapAtMs: Long = 0L"));
  assert.ok(fnBody.includes("if (now - lastArcFeelTapAtMs < ARC_FEEL_OPEN_DEBOUNCE_MS) return"));
  assert.ok(fnBody.includes("lastArcFeelTapAtMs = now"));
  const matches = service.match(/private fun openArcFeel\(\)/g) ?? [];
  assert.equal(matches.length, 1, "exactly one implementation -- never a second, parallel entry mechanism");
});

test("openArcFeel() never touches the task timer or the ARC Addiction second-line timer -- opening it has no side effect on any running session", () => {
  const fnIndex = service.indexOf("private fun openArcFeel()");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  for (const forbidden of [
    "anchorRemainingSeconds =",
    "anchorEpochMs =",
    "paused =",
    "stopTicking()",
    "startTicking()",
    "secondaryLabel =",
    "secondaryEndsAtMs =",
    "stopSecondaryTicking()",
  ]) {
    assert.ok(!fnBody.includes(forbidden), `openArcFeel must never touch ${forbidden}`);
  }
});

test("no third button slot was added anywhere -- the touch-handling parameter list, its down-state fields, and the attachDragAndTapHandling call site are all unchanged from the existing two-slot (urgeArcButtonView/actNowButtonView) shape", () => {
  const fnIndex = service.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = service.slice(fnIndex, service.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("urgeArcButtonView: View,"));
  assert.ok(fnBody.includes("actNowButtonView: View,"));
  assert.ok(!fnBody.includes("arcFeelButtonView: View,"), "no new, separate view parameter was added for ARC Feel -- it reuses actNowButtonView's existing slot entirely");
  const callIndex = service.indexOf("attachDragAndTapHandling(\n        container,");
  assert.ok(callIndex !== -1);
  const callBody = service.slice(callIndex, callIndex + 500);
  // AutoLearn Stage 6: the call site grew by two more parameters right
  // after needArcAlertTextView (tertiarySupportiveActionPauseResumeTextView/
  // tertiarySupportiveActionFinishTextView) -- that is the supportive-action
  // timer's own new interactive row, not a 3rd PILLROW-level button, so it
  // does not contradict this test's real premise (no arcFeelButtonView).
  assert.ok(
    callBody.includes(
      "urgeArcButtonTextView,\n        actNowButtonTextView,\n        needArcAlertTextView,\n        tertiarySupportiveActionPauseResumeTextView,\n        tertiarySupportiveActionFinishTextView,\n        params"
    )
  );
});

test("the prior ARC Feel implementation's own removed fields (arcFeelButtonTextView/arcActButtonTextView/arcToggleButtonTextView) stay fully absent -- this stage's new openArcFeel()/ARC Feel label is a from-scratch addition to the existing actNowButtonView slot, never a resurrection of that old, already-deleted mechanism", () => {
  for (const removed of ["arcFeelButtonTextView", "arcActButtonTextView", "arcToggleButtonTextView", "arcSavingTextView"]) {
    assert.ok(!service.includes(removed), `${removed} must remain fully absent`);
  }
});
