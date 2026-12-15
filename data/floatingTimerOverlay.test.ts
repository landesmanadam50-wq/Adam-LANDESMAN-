import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/floatingTimerOverlay.test.ts
 *
 * Floating task timer task: source-text regression guard for the JS <->
 * native bridge -- like data/taskAlarm.ts, this depends on a native
 * module and isn't executed directly with node --test (requireNativeModule
 * throws outside a real Android build). The one real piece of logic it
 * depends on (arc/floatingTimerOverlayPayload.ts's resolveFloatingTimerOverlayPayload)
 * has its own genuine unit tests.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/floatingTimerOverlay.ts");
const appJson = JSON.parse(readSource("app.json"));
const packageJson = JSON.parse(readSource("package.json"));

test("every exported function is non-throwing -- a missing/failed native module must never block the regular in-app timer", () => {
  for (const fnName of ["hasFloatingOverlayPermissionAsync", "requestFloatingOverlayPermissionAsync", "showFloatingTimerOverlay", "updateFloatingTimerOverlay", "hideFloatingTimerOverlay"]) {
    const fnIndex = module_.indexOf(`export async function ${fnName}`);
    assert.ok(fnIndex !== -1, `${fnName} must be exported`);
    const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
    assert.ok(fnBody.includes("try {") && fnBody.includes("catch"), `${fnName} must swallow native errors, never throw`);
  }
});

test("Automatic Preference Learning task: setSupportiveActionTimer/clearSupportiveActionTimer are their own, separate interface members from setTertiaryTimer/clearTertiaryTimer -- never a reused name -- and syncFloatingSupportiveActionTimer is exported, non-throwing, and respects the trainee's own floating-overlay preference, same as syncFloatingTertiaryTimer", () => {
  assert.ok(module_.includes("setSupportiveActionTimer?(label: string, endsAtMs: number, paused: boolean): void;"));
  assert.ok(module_.includes("clearSupportiveActionTimer?(): void;"));
  const fnIndex = module_.indexOf("export async function syncFloatingSupportiveActionTimer(");
  assert.ok(fnIndex !== -1);
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes("if (!getNativeModule()) return;"));
  assert.ok(fnBody.includes("const preferences = await loadFloatingTimerOverlayPreferences();"));
  assert.ok(fnBody.includes("!(await hasFloatingOverlayPermissionAsync())"));
  assert.ok(fnBody.includes("applySupportiveActionTimer(next);"));
  assert.ok(!fnBody.includes("currentTertiaryTimer"), "must track its own, separate in-memory current-value field -- never reusing the tertiary row's own");
});

test("applySupportiveActionTimer swallows a native-call failure the same way applyTertiaryTimer does, never throwing out of the sync function", () => {
  const fnIndex = module_.indexOf("function applySupportiveActionTimer(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}", fnIndex));
  assert.ok(fnBody.includes("try {"));
  assert.ok(fnBody.includes("native.setSupportiveActionTimer?.(timer.label, timer.endsAtMs, timer.paused);"));
  assert.ok(fnBody.includes("native.clearSupportiveActionTimer?.();"));
  assert.ok(fnBody.includes("} catch {"));
});

test("the native module is only ever resolved on Android, and a resolution failure (module missing/unregistered) is cached as null rather than retried on every call", () => {
  const fnIndex = module_.indexOf("function getNativeModule()");
  const fnBody = module_.slice(fnIndex, fnIndex + 600);
  assert.ok(fnBody.includes('Platform.OS !== "android"'));
  assert.ok(fnBody.includes('requireNativeModule("FloatingTimerOverlay")'));
});

test("show/update both read the overlay-enabled preference fresh and delegate the actual show-vs-hide-the-view decision to the native side, never deciding it in JS", () => {
  assert.ok(module_.includes("await loadFloatingTimerOverlayPreferences()"));
  assert.ok(module_.includes("const payload = resolveFloatingTimerOverlayPayload(run, task, preferences.enabled, stageProgress, Date.now(), nextScheduledTask);"));
  assert.ok(module_.includes("native.show(payload);"));
  assert.ok(module_.includes("native.update(payload);"));
});

// --- ARCHI -- Home-Screen Widget Sync task ---

test("showFloatingTimerOverlay/updateFloatingTimerOverlay/showIdleFloatingOverlayPanel all additionally push the SAME payload just given to the cube into the home-screen widget -- never a second, independently-built payload, and never a new/parallel call site added anywhere else", () => {
  assert.ok(module_.includes('import { updateHomeScreenWidget } from "./emotionalCheckInWidget.ts";'));
  const occurrences = module_.split("await updateHomeScreenWidget(payload)").length - 1;
  assert.equal(occurrences, 3, "exactly showFloatingTimerOverlay, updateFloatingTimerOverlay, and showIdleFloatingOverlayPanel must each push to the widget");
});

// --- Lock-Screen Timer, Next-Task Schedule and Smart Alarm Conflict Management task ---

test("show/update both accept an optional nextScheduledTask parameter, defaulting to null -- every pre-existing call site that doesn't pass it keeps working unchanged", () => {
  assert.match(module_, /export async function showFloatingTimerOverlay\(\s*run: TaskTimerRun,\s*task: Task,\s*stageProgress: TaskStageProgress \| null = null,\s*nextScheduledTask: NextScheduledTaskForOverlay \| null = null\s*\)/);
  assert.match(module_, /export async function updateFloatingTimerOverlay\(\s*run: TaskTimerRun,\s*task: Task,\s*stageProgress: TaskStageProgress \| null = null,\s*nextScheduledTask: NextScheduledTaskForOverlay \| null = null\s*\)/);
});

test("hideFloatingTimerOverlay stops the whole native service, never just the overlay view alone (the ongoing notification must disappear with it)", () => {
  const fnIndex = module_.indexOf("export async function hideFloatingTimerOverlay");
  assert.ok(module_.slice(fnIndex, fnIndex + 200).includes("getNativeModule()?.hide()"));
});

test("app.json declares SYSTEM_ALERT_WINDOW and FOREGROUND_SERVICE_SPECIAL_USE, the two Android permissions the overlay/ongoing-notification service needs", () => {
  const permissions: string[] = appJson.expo.android.permissions;
  assert.ok(permissions.includes("android.permission.SYSTEM_ALERT_WINDOW"));
  assert.ok(permissions.includes("android.permission.FOREGROUND_SERVICE_SPECIAL_USE"));
});

test("expo-modules-core is a direct, top-level dependency -- required for the local floating-timer-overlay Expo Module's own JS binding to resolve under both Metro and tsc", () => {
  assert.ok(packageJson.dependencies["expo-modules-core"]);
});

// --- modules/floating-timer-overlay: the local native Expo Module ----

const moduleConfig = JSON.parse(readSource("modules/floating-timer-overlay/expo-module.config.json"));
const moduleManifest = readSource("modules/floating-timer-overlay/android/src/main/AndroidManifest.xml");
const moduleKt = readSource("modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay/FloatingTimerOverlayModule.kt");
const serviceKt = readSource("modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay/OverlayService.kt");

test("the local module is android-only and declares exactly the one module class expo-modules-autolinking needs to find", () => {
  assert.deepEqual(moduleConfig.platforms, ["android"]);
  assert.deepEqual(moduleConfig.android.modules, ["expo.modules.floatingtimeroverlay.FloatingTimerOverlayModule"]);
});

test("the JS-facing module name matches what data/floatingTimerOverlay.ts's requireNativeModule call looks up, and exposes exactly the permission/show/update/hide surface that bridge depends on", () => {
  assert.ok(moduleKt.includes('Name("FloatingTimerOverlay")'));
  for (const fn of ['Function("hasOverlayPermission")', 'Function("requestOverlayPermission")', 'Function("show")', 'Function("update")', 'Function("hide")']) {
    assert.ok(moduleKt.includes(fn), `missing native function: ${fn}`);
  }
});

test("requirement 2: SYSTEM_ALERT_WINDOW has no runtime grant dialog of its own -- hasOverlayPermission reads Settings.canDrawOverlays directly, and requestOverlayPermission's only recourse is opening the OS settings screen for it", () => {
  assert.ok(moduleKt.includes("Settings.canDrawOverlays(context)"));
  assert.ok(moduleKt.includes("Settings.ACTION_MANAGE_OVERLAY_PERMISSION"));
});

test("requirements 1+3: the hosting service is declared with a foreground-service type (Android 14+ requires one), using the generic 'special use' type with its own required subtype property -- never left undeclared, and never the mismatched type that broke the task-alarm's own foreground service earlier in this project", () => {
  assert.ok(moduleManifest.includes('android:name=".OverlayService"'));
  assert.ok(moduleManifest.includes('android:foregroundServiceType="specialUse"'));
  assert.ok(moduleManifest.includes('android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"'));
});

test("requirement 7: the countdown is derived every tick from an absolute anchor (now + remainingSeconds at the moment JS called in), never an independently-incrementing local counter", () => {
  assert.ok(serviceKt.includes("anchorEpochMs = System.currentTimeMillis()"));
  assert.ok(serviceKt.includes("val elapsedSeconds = (System.currentTimeMillis() - anchorEpochMs) / 1000.0"));
});

test("requirement 7 (never duplicate floating windows): the overlay view is only ever added if one isn't already attached", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, fnIndex + 200);
  assert.ok(fnBody.includes("if (overlayContainer != null) return"));
});

test("requirement 2 (a denied/revoked overlay permission must never block the regular timer, even mid-drag): ensureOverlayAdded's own addView call is wrapped in try/catch, same as every other WindowManager call", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("try {"));
  assert.ok(fnBody.includes("wm.addView(container, params)"));
  assert.ok(fnBody.includes("} catch (_: Exception) {"));
});

test("the overlay's own drag-vs-tap gesture distinguishes a real drag from a plain tap by a pixel threshold, and a plain tap opens Task LIVE via the app's own 'archi' deep-link scheme (never an event the JS side would need to stay alive to receive)", () => {
  assert.ok(serviceKt.includes("DRAG_CLICK_THRESHOLD_PX"));
  assert.ok(serviceKt.includes('Uri.parse("archi://tasks/$taskId")'));
});

test("the ongoing notification channel is silent (no sound, no vibration) and marked onlyAlertOnce -- updating it every second must never itself buzz or ding", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureNotificationChannel()");
  const fnBody = serviceKt.slice(fnIndex, fnIndex + 550);
  assert.ok(fnBody.includes("channel.setSound(null, null)"));
  assert.ok(fnBody.includes("channel.enableVibration(false)"));
  assert.ok(serviceKt.includes(".setOnlyAlertOnce(true)"));
});

// --- Floating ARC button task, superseded by ARCHI -- Consolidated
// Implementation Request, Part 11 ("Remove standalone ARC button" from
// the expanded cube): the small "ARC" quick-button next to the timer is
// gone -- the mood row (😟/🙂/😄) and task-specific entry points (e.g.
// openTaskLive()) already cover ARC access, so no redundant standalone
// button is needed any more. openArcForTask() itself is deliberately
// kept, unremoved, below -- never wired to any tap target any more,
// same "never delete, just stop reaching it" convention this app's own
// ARC step ids already use. -----------------------------------------

test("test 1: the complete-stage button lives inside the new pillRow, itself a single child of the ONE container view added to WindowManager as a single unit -- dragging moves everything together, never independently-positioned views; the old 'ARC' quick-button is gone from this row", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("LinearLayout(this)"));
  assert.ok(fnBody.includes("addView(completeView)"));
  assert.ok(!fnBody.includes("addView(arcView)"), "Part 11: the standalone ARC button is no longer added to the current-task row");
  assert.ok(fnBody.includes("wm.addView(container, params)"), "exactly one WindowManager.addView call for the whole unit");
  assert.ok(fnBody.includes("attachDragAndTapHandling(\n        container,"), "the touch listener (drag) is attached to the CONTAINER, not to any child separately");
});

test("openArcForTask() is kept, unremoved, but no longer wired to any view or tap target -- Part 11's own 'never delete, just stop reaching it' convention", () => {
  assert.ok(serviceKt.includes('Uri.parse("archi://tasks/$taskId?needArc=1")'));
  const fnIndex = serviceKt.indexOf("private fun openArcForTask()");
  assert.ok(fnIndex !== -1);
  assert.ok(!serviceKt.includes("val arcView = TextView"), "the ARC button's own TextView is gone");
  assert.ok(!serviceKt.includes("downOnArcButton"), "no tap-dispatch state for it survives either");
});

test("a tap anywhere on the container besides the collapse/complete/mood/urge/next-task/insight regions still opens Task LIVE, exactly as before this task -- removing the ARC button never left it unreachable instead", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("} else {\n            openTaskLive()"));
});

test("the overlay container and its children are cleared together on removal -- never a half-removed state where one child survives", () => {
  const fnIndex = serviceKt.indexOf("private fun removeOverlayIfAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("windowManager?.removeView(container)"));
  assert.ok(fnBody.includes("overlayContainer = null"));
  assert.ok(fnBody.includes("completeButtonView = null"));
  assert.ok(!fnBody.includes("arcButtonView"), "Part 11: the ARC button's own field was removed along with the button itself");
});

// --- Unified Task Stages task: ✓ button + next-action text on the native overlay ---

test("FloatingTimerOverlayPayload carries the three new stage-aware fields -- actionTitle, nextActionTitle (nullable), showCompleteButton", () => {
  assert.ok(moduleKt.includes("val actionTitle: String = \"\""));
  assert.ok(moduleKt.includes("val nextActionTitle: String? = null"));
  assert.ok(moduleKt.includes("val showCompleteButton: Boolean = false"));
});

test("startOverlayService forwards all three new fields as extras to OverlayService", () => {
  const fnIndex = moduleKt.indexOf("private fun startOverlayService");
  const fnBody = moduleKt.slice(fnIndex, moduleKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_ACTION_TITLE, payload.actionTitle)"));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_NEXT_ACTION_TITLE, payload.nextActionTitle)"));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_SHOW_COMPLETE_BUTTON, payload.showCompleteButton)"));
});

test("the overlay's own ✓ button is its own distinct child view, visible only when showCompleteButton is true -- GONE otherwise, so a legacy task's overlay is visually unchanged", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('text = "✓"'));
  assert.ok(fnBody.includes("visibility = if (showCompleteButton) View.VISIBLE else View.GONE"));
  assert.ok(fnBody.includes("addView(completeView)"));
});

test("renderNow toggles the ✓ button's visibility and recomputes the main pill button's own text on every tick/update -- never only set once at creation", () => {
  const fnIndex = serviceKt.indexOf("private fun renderNow()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("completeButtonView?.visibility = if (showCompleteButton) View.VISIBLE else View.GONE"));
  assert.ok(fnBody.includes("mainButtonView?.text = mainButtonSummaryText(remaining, isIdle)"));
});

test("a tap inside the ✓ button's own bounds calls completeStageForTask, hit-tested the exact same way the ARC button already is -- never a competing touch listener on the button itself", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("downOnCompleteButton = isPointInsideView(view, completeView, event.x, event.y)"));
  assert.ok(fnBody.includes("completeStageForTask()"));
});

test("completeStageForTask deep-links with completeStage=1 and is debounced the same way openArcForTask is, at the native source", () => {
  const fnIndex = serviceKt.indexOf("private fun completeStageForTask()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('Uri.parse("archi://tasks/$taskId?completeStage=1")'));
  assert.ok(fnBody.includes("if (now - lastCompleteStageAtMs < COMPLETE_STAGE_DEBOUNCE_MS) return"));
  assert.ok(fnBody.includes("lastCompleteStageAtMs = now"));
});

test("the notification's own content title stays the plain task name, unchanged -- only the overlay's own prominent text becomes the current action", () => {
  const fnIndex = serviceKt.indexOf("private fun buildNotification(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('if (title.isNotEmpty()) title else "ARCHI"'));
  assert.ok(!fnBody.includes("actionTitle"));
});

// --- Floating Timer Position, Touch Accessibility, Position Persistence fix ---
//
// Root cause: the saved (x, y) was restored, and updated while
// dragging, with NO bounds check against the actual screen at all --
// clampToSafeArea is the one new choke point both paths now funnel
// through. None of this can run under `node --test` (it's real
// WindowManager/Android geometry), so these are source-text regression
// guards, same convention as every other test in this file; the actual
// on-device behavior (does a drag near an edge really stay visible,
// does a rotation really re-clamp) needs a physical/emulated Android
// device and is called out as such in the final report.

test("required test 3 (automatically correcting invalid positions): clampToSafeArea pins (x, y) to the CURRENT safe area -- the screen bounds with the status bar/nav bar/display cutout insets excluded, API 30+ via WindowManager's own currentWindowMetrics, with a legacy fallback below that", () => {
  const fnIndex = serviceKt.indexOf("private fun clampToSafeArea(");
  assert.ok(fnIndex >= 0, "a single clamping helper must exist");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("computeSafeAreaBounds()"));
  assert.ok(fnBody.includes("x.coerceIn(safe.left, maxX)"));
  assert.ok(fnBody.includes("y.coerceIn(safe.top, maxY)"));

  const boundsFnIndex = serviceKt.indexOf("private fun computeSafeAreaBounds(");
  const boundsFnBody = serviceKt.slice(boundsFnIndex, serviceKt.indexOf("\n  }", boundsFnIndex));
  assert.ok(boundsFnBody.includes("Build.VERSION_CODES.R"));
  assert.ok(boundsFnBody.includes("wm.currentWindowMetrics"));
  assert.ok(boundsFnBody.includes("WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars() or WindowInsets.Type.displayCutout()"));
  assert.ok(boundsFnBody.includes("display.getSize(size)"), "a legacy (pre-API-30) fallback must still exist, never a hard requirement on R+");
});

test("required test 2 (restoring a valid saved position) + required test 1 (saving after dragging): the saved x/y is still read from the SAME SharedPreferences keys, so an already-valid position restores EXACTLY as before this fix -- the fix only changes what happens to an INVALID one", () => {
  assert.ok(serviceKt.includes('private const val PREF_X = "overlay_x"'));
  assert.ok(serviceKt.includes('private const val PREF_Y = "overlay_y"'));
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("val savedX = prefs.getInt(PREF_X, 0)"));
  assert.ok(fnBody.includes("val savedY = prefs.getInt(PREF_Y, 200)"));
});

test("required test 3 + requirement 2's 'after an automatic correction, save the corrected position': ensureOverlayAdded measures the container BEFORE attaching it, clamps the restored position against that real size, and persists the correction immediately -- but ONLY when the clamp actually changed something, so a still-valid saved position is never rewritten unnecessarily", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  const measureIndex = fnBody.indexOf("container.measure(");
  const addViewIndex = fnBody.indexOf("wm.addView(container, params)");
  assert.ok(measureIndex >= 0 && measureIndex < addViewIndex, "the container must be measured BEFORE it's added to WindowManager, so the very first frame already shows the clamped position");
  assert.ok(fnBody.includes("clampToSafeArea(savedX, savedY, container.measuredWidth, container.measuredHeight)"));
  assert.ok(fnBody.includes("if (clampedX != savedX || clampedY != savedY) {"), "the correction must only be persisted when it actually changed something");
  assert.ok(fnBody.includes("prefs.edit().putInt(PREF_X, clampedX).putInt(PREF_Y, clampedY).apply()"));
});

test("required test 4 (keeping the timer and ARC button together): the clamp applies to ONE container's params -- the pre-existing single-view/single-LayoutParams design (test 1 above) is completely unchanged, so clamping can never desynchronize the timer and the ARC button", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("val (clampedX, clampedY) = clampToSafeArea(savedX, savedY, container.measuredWidth, container.measuredHeight)"));
  assert.ok(fnBody.includes("params.x = clampedX"));
  assert.ok(fnBody.includes("params.y = clampedY"));
  assert.ok(fnBody.includes("wm.addView(container, params)"), "still exactly one addView call for the whole unit, clamped params included");
});

test("required test 5 (preserving click functionality after restoration) + requirement 1.4 (never restore an unpressable position): the restored position is ALWAYS inside the safe area before the overlay is ever shown -- there is no code path that sets params.x/params.y to the raw, unclamped saved value", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(!/params\.x = savedX/.test(fnBody));
  assert.ok(!/params\.y = savedY/.test(fnBody));
  assert.ok(fnBody.includes("params.x = clampedX"));
  assert.ok(fnBody.includes("params.y = clampedY"));
});

test("required test 6 (Android screen boundaries) + requirement 1.5 (timer and ARC button stay one draggable unit): dragging clamps the LIVE position on every ACTION_MOVE, against the same container, so it can never be dragged off-screen/under the status bar/behind the nav bar in the first place", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  const moveIndex = fnBody.indexOf("MotionEvent.ACTION_MOVE -> {");
  const moveBody = fnBody.slice(moveIndex, fnBody.indexOf("MotionEvent.ACTION_UP", moveIndex));
  assert.ok(moveBody.includes("clampToSafeArea(initialX + dx, initialY + dy, view.width, view.height)"));
  assert.ok(moveBody.includes("params.x = clampedX"));
  assert.ok(moveBody.includes("params.y = clampedY"));
  // Dragging must still only move the ONE shared container/params -- never separate per-child positioning.
  assert.ok(moveBody.includes("wm.updateViewLayout(view, params)"));
});

test("required test 6 continued + requirement 2 ('the position must persist after closing and reopening'): because the drag position is already clamped on every move, whatever ACTION_UP saves to SharedPreferences is already guaranteed valid -- the save logic itself is untouched by this fix", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  const upIndex = fnBody.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = fnBody.slice(upIndex, fnBody.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  assert.ok(upBody.includes(".putInt(PREF_X, params.x)"));
  assert.ok(upBody.includes(".putInt(PREF_Y, params.y)"));
});

test("required test 3 continued + Android Recovery (screen rotation/display-size change): a configuration change re-clamps the CURRENTLY showing overlay's position (not just the next restore) and persists the correction, since the service is never restarted just for a rotation", () => {
  const fnIndex = serviceKt.indexOf("override fun onConfigurationChanged(");
  assert.ok(fnIndex >= 0, "a configuration-change handler must exist for in-place rotation/display-size recovery");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("clampToSafeArea(params.x, params.y, container.width, container.height)"));
  assert.ok(fnBody.includes("wm.updateViewLayout(container, params)"));
  assert.ok(fnBody.includes(".putInt(PREF_X, clampedX)"));
  assert.ok(fnBody.includes(".putInt(PREF_Y, clampedY)"));
  assert.ok(fnBody.includes("val container = overlayContainer ?: return"), "must no-op safely when no overlay is currently showing, never crash");
});

test("required test 9 (preserving the active task context) + required test 10 (no unintended changes to existing task functionality): tap routing/hit-testing and the deep-link URIs are completely untouched by this fix -- only position math changed. Part 11 note: the ARC-button-specific hit-testing/debounce this test used to also check is gone along with the button itself (see the 'Floating ARC button task, superseded' tests above).", () => {
  assert.ok(serviceKt.includes("downOnCompleteButton = isPointInsideView(view, completeView, event.x, event.y)"));
  assert.ok(serviceKt.includes('Uri.parse("archi://tasks/$taskId")'));
  assert.ok(serviceKt.includes("taskId = intent.getStringExtra(EXTRA_TASK_ID) ?: taskId"), "taskId is still carried across every onStartCommand call, untouched by the position fix");
});

test("required test 8 (correct timer behavior at 0:00): currentRemainingSeconds/startTicking/overlayGlyph are completely untouched by this fix -- the countdown still freezes at 0:00 (never negative, never resumes ticking) showing the ✓ glyph, and the overlay stays attached/clickable since removeOverlayIfAdded is never called just because the timer reached zero", () => {
  assert.ok(serviceKt.includes("return (anchorRemainingSeconds - elapsedSeconds).coerceAtLeast(0.0)"));
  assert.ok(serviceKt.includes('if (remaining <= 0.0) return "✓"'));
  const startTickingIndex = serviceKt.indexOf("private fun startTicking()");
  const startTickingBody = serviceKt.slice(startTickingIndex, serviceKt.indexOf("\n  }", startTickingIndex));
  assert.ok(startTickingBody.includes("if (currentRemainingSeconds() > 0.0) {"), "ticking stops once the timer hits zero, but nothing here ever detaches the overlay itself");
  assert.ok(!startTickingBody.includes("removeOverlayIfAdded()"), "reaching 0:00 must only stop the tick loop, never detach/hide the overlay itself");
});

test("avoids unintended changes to the ongoing notification and the stage ✓ button -- both still wired exactly as before this fix", () => {
  assert.ok(serviceKt.includes(".setOnlyAlertOnce(true)"));
  assert.ok(serviceKt.includes("completeButtonView?.visibility = if (showCompleteButton) View.VISIBLE else View.GONE"));
});

// --- Lock-Screen Timer, Next-Task Schedule and Smart Alarm Conflict Management task ---

// --- ARCHI -- Home-Screen Widget Sync task, section 4 ---

test("FloatingTimerOverlayPayload carries nextScheduledTaskIsOverdue, forwarded as an extra to OverlayService and read back into its own field", () => {
  assert.ok(moduleKt.includes("val nextScheduledTaskIsOverdue: Boolean = false"));
  const fnIndex = moduleKt.indexOf("private fun startOverlayService");
  const fnBody = moduleKt.slice(fnIndex, moduleKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_NEXT_SCHEDULED_TASK_IS_OVERDUE, payload.nextScheduledTaskIsOverdue)"));
  assert.ok(serviceKt.includes("nextScheduledTaskIsOverdue = intent.getBooleanExtra(EXTRA_NEXT_SCHEDULED_TASK_IS_OVERDUE, false)"));
});

test("section 4 (never display a past task as upcoming without indicating it is overdue): nextScheduledTaskSummaryLine, the main pill button's own idle-state text, and the lock-screen notification line all flag an overdue next task distinctly, never silently showing it as plain upcoming", () => {
  const summaryFnIndex = serviceKt.indexOf("private fun nextScheduledTaskSummaryLine(");
  const summaryFnBody = serviceKt.slice(summaryFnIndex, serviceKt.indexOf("\n  }", summaryFnIndex));
  assert.ok(summaryFnBody.includes('if (nextScheduledTaskIsOverdue) parts.add("⚠ באיחור")'));

  const mainButtonFnIndex = serviceKt.indexOf("private fun mainButtonSummaryText(");
  const mainButtonFnBody = serviceKt.slice(mainButtonFnIndex, serviceKt.indexOf("\n  }", mainButtonFnIndex));
  assert.ok(mainButtonFnBody.includes('if (nextScheduledTaskIsOverdue) return "⚠ $nextTitle"'));

  const lineFnIndex = serviceKt.indexOf("private fun nextScheduledTaskLine(");
  const lineFnBody = serviceKt.slice(lineFnIndex, serviceKt.indexOf("\n  }", lineFnIndex));
  assert.ok(lineFnBody.includes('if (nextScheduledTaskIsOverdue) "$base ⚠ באיחור" else base'));
});

test("FloatingTimerOverlayPayload carries the new resting/nextScheduledTaskTitle/nextScheduledTaskTime fields, forwarded as extras to OverlayService", () => {
  assert.ok(moduleKt.includes("val resting: Boolean = false"));
  assert.ok(moduleKt.includes("val nextScheduledTaskTitle: String? = null"));
  assert.ok(moduleKt.includes("val nextScheduledTaskTime: String? = null"));
  const fnIndex = moduleKt.indexOf("private fun startOverlayService");
  const fnBody = moduleKt.slice(fnIndex, moduleKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_RESTING, payload.resting)"));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_NEXT_SCHEDULED_TASK_TITLE, payload.nextScheduledTaskTitle)"));
  assert.ok(fnBody.includes("putExtra(OverlayService.EXTRA_NEXT_SCHEDULED_TASK_TIME, payload.nextScheduledTaskTime)"));
});

test("onStartCommand reads the three new extras into their own instance fields, distinct from the pre-existing stage-related EXTRA_NEXT_ACTION_TITLE", () => {
  const fnIndex = serviceKt.indexOf("override fun onStartCommand(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n    return START_NOT_STICKY", fnIndex));
  assert.ok(fnBody.includes("resting = intent.getBooleanExtra(EXTRA_RESTING, resting)"));
  assert.ok(fnBody.includes("nextScheduledTaskTitle = intent.getStringExtra(EXTRA_NEXT_SCHEDULED_TASK_TITLE)"));
  assert.ok(fnBody.includes("nextScheduledTaskTime = intent.getStringExtra(EXTRA_NEXT_SCHEDULED_TASK_TIME)"));
});

test("requirement 1: statusWord reports 'הסתיים'/'מנוחה'/'מושהה'/'פעיל' with the ended state taking priority, resting distinct from paused", () => {
  const fnIndex = serviceKt.indexOf("private fun statusWord(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('if (remaining <= 0.0) return "הסתיים"'));
  assert.ok(fnBody.includes('if (resting) return "מנוחה"'));
  assert.ok(fnBody.includes('if (paused) return "מושהה"'));
  assert.ok(fnBody.includes('return "פעיל"'));
});

test("ARCHI -- Unified Floating Overlay & Mini ARC Improvements task: statusWord reports a dedicated idle word ('ממתין'), checked FIRST -- before ended/resting/paused -- so an idle panel (taskId empty) never reports a stale/zero countdown as 'the task just finished'", () => {
  const fnIndex = serviceKt.indexOf("private fun statusWord(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  const idleIndex = fnBody.indexOf('if (taskId.isEmpty()) return "ממתין"');
  const endedIndex = fnBody.indexOf('if (remaining <= 0.0) return "הסתיים"');
  assert.ok(idleIndex !== -1 && endedIndex !== -1 && idleIndex < endedIndex, "the idle check must come before the ended check");
});

test("ARCHI -- Unified Floating Overlay & Mini ARC Improvements task: buildNotification opens plain Home (archi://) while idle instead of a task deep link that no longer points anywhere, and omits the ' · נותרו ...' remaining-time suffix entirely while idle -- never a stale/meaningless countdown in the collapsed text", () => {
  const fnIndex = serviceKt.indexOf("private fun buildNotification(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('val openUri = if (taskId.isEmpty()) "archi://" else "archi://tasks/$taskId"'));
});

test("requirement 1: the next-scheduled-task line is omitted entirely when there is no next task, never an invented empty state", () => {
  const fnIndex = serviceKt.indexOf("private fun nextScheduledTaskLine(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("val nextTitle = nextScheduledTaskTitle ?: return null"));
  assert.ok(fnBody.includes('"המשימה הבאה: $nextTitle — $nextTime"'));
});

test("requirement 1: buildNotification sets VISIBILITY_PUBLIC (the closest supported lock-screen behavior) and attaches the next-task line via BigTextStyle only when one exists, never replacing the existing contentIntent/channel/ongoing wiring", () => {
  const fnIndex = serviceKt.indexOf("private fun buildNotification(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes(".setVisibility(Notification.VISIBILITY_PUBLIC)"));
  assert.ok(fnBody.includes("val status = statusWord(currentRemainingSeconds())"));
  assert.ok(fnBody.includes('val collapsedText = if (taskId.isEmpty()) status else "$status · נותרו $remainingText"'));
  assert.ok(fnBody.includes("if (nextLine != null) {"));
  assert.ok(fnBody.includes("builder.setStyle(Notification.BigTextStyle().bigText(\"$collapsedText\\n$nextLine\"))"));
  assert.ok(fnBody.includes(".setOngoing(true)"), "the pre-existing ongoing/contentIntent/channel wiring is still present, untouched");
  assert.ok(fnBody.includes(".setContentIntent(pendingIntent)"));
});

// --- ARCHI -- Unified Floating Overlay & Mini ARC Improvements task ---

test("nextScheduledTaskSummaryLine shows the required empty-state text when nothing is scheduled, and otherwise joins title/time/duration (each independently optional) rather than assuming all three are always present", () => {
  const fnIndex = serviceKt.indexOf("private fun nextScheduledTaskSummaryLine(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('val nextTitle = nextScheduledTaskTitle ?: return "אין משימה נוספת מתוכננת"'));
  assert.ok(fnBody.includes("nextScheduledTaskTime?.let { parts.add(it) }"));
  assert.ok(fnBody.includes("nextScheduledTaskDurationMinutes?.let { parts.add(\"$it דק'\") }"));
  assert.ok(fnBody.includes('return "המשימה הבאה: " + parts.joinToString(" · ")'));
});

test("isPointInsideView walks up from the target to the root view, summing each ancestor's own left/top -- the one generic hit-test every button now shares, correct regardless of how deeply nested a row is -- and treats a GONE/INVISIBLE view as never hit", () => {
  const fnIndex = serviceKt.indexOf("private fun isPointInsideView(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (target.visibility != View.VISIBLE) return false"));
  assert.ok(fnBody.includes("left += current.left"));
  assert.ok(fnBody.includes("top += current.top"));
  assert.ok(fnBody.includes("current = current.parent as? View ?: return false"));
  assert.ok(fnBody.includes("return x >= left && x <= left + target.width && y >= top && y <= top + target.height"));
});

test("openCheckIn itself is kept fully intact (same debounce, same archi://check-in?choice=... deep link + shared dispatcher the Android widget and Home screen cubes already use) even though this task removes its last two overlay callers ('😄'->next_task, '🧠'->urge) -- never a second decision layer, never deleted, same 'remove the button, keep the handler' convention already used for openArcForTask when the old standalone ARC button was removed", () => {
  const fnIndex = serviceKt.indexOf("private fun openCheckIn(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (now - lastMoodTapAtMs < MOOD_TAP_DEBOUNCE_MS) return"));
  assert.ok(fnBody.includes("lastMoodTapAtMs = now"));
  assert.ok(fnBody.includes('Uri.parse("archi://check-in?choice=$choice")'));
  const upIndex = serviceKt.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = serviceKt.slice(upIndex, serviceKt.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  assert.ok(!upBody.includes('openCheckIn("full_arc")'), "full_arc is no longer dispatched from the mood row -- openArcFeel supersedes it");
  assert.ok(!upBody.includes('openCheckIn("shortened_arc")'), "shortened_arc is no longer dispatched from the mood row -- openArcFeel supersedes it");
  assert.ok(!upBody.includes('openCheckIn("next_task")'), "the 😄 button and its dispatch branch are removed entirely -- next_task resolution stays reachable only from other entry points (Home cubes, the Android widget), not from this overlay any more");
  assert.ok(!upBody.includes('openCheckIn("urge")'), "the 🧠 button and its dispatch branch are removed entirely -- the combined thought/urge shortcut stays reachable only from other entry points, not from this overlay any more");
});

// --- ARCHI -- Collapsible and Expandable Modes task ---

test("Floating Overlay Restructure task, Stage 5: pillRow's own visibility is set BEFORE the container is measured/clamped -- the very first frame's touchable window size already reflects whichever mode this trainee was last in, never measured against the wrong (e.g. full) size while only the pill will actually show; restoring into an already-expanded state also creates the Flexible Day surface before measuring", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  const visibilityIndex = fnBody.indexOf("pillRow.visibility = if (collapsed) View.VISIBLE else View.GONE");
  const measureIndex = fnBody.indexOf("container.measure(");
  assert.ok(visibilityIndex !== -1 && measureIndex !== -1 && visibilityIndex < measureIndex, "visibility must be set before measure()");
  const ensureSurfaceIndex = fnBody.indexOf("ensureFlexibleDaySurfaceCreated(container)");
  assert.ok(ensureSurfaceIndex !== -1 && ensureSurfaceIndex < measureIndex, "restoring into an already-expanded state must create the Flexible Day surface before measuring too");
});

test("scenario: collapsed defaults to true ('Collapsed mode (default)'), loaded once in onCreate from the SAME SharedPreferences the overlay's position already persists through -- never re-read on every onStartCommand, so an in-session toggle is never silently reverted by a stale value", () => {
  assert.ok(serviceKt.includes('private const val PREF_COLLAPSED = "overlay_collapsed"'));
  const fnIndex = serviceKt.indexOf("override fun onCreate()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("collapsed = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(PREF_COLLAPSED, true)"));
  assert.ok(!serviceKt.slice(serviceKt.indexOf("override fun onStartCommand("), serviceKt.indexOf("\n    return START_NOT_STICKY")).includes("PREF_COLLAPSED"), "onStartCommand must never re-read the collapsed pref -- onCreate is the only read site");
});

test("the main pill button shows the remaining timer + current/next task info while a task is active, and the next scheduled task's own NAME (or the plain app-name fallback when nothing is scheduled) while idle -- reusing the SAME data source the embedded Flexible Day surface already shows, never a second/duplicate countdown or schedule lookup", () => {
  const fnIndex = serviceKt.indexOf("private fun mainButtonSummaryText(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!isIdle) {"));
  assert.ok(fnBody.includes('val nextTitle = nextScheduledTaskTitle ?: return "ARCHI"'));
  assert.ok(fnBody.includes('if (nextScheduledTaskIsOverdue) return "⚠ $nextTitle"'));
});

test("renderNow() recomputes the main button's own text on every render, same as everything else -- a tick/update call never resets or overrides the collapsed/expanded CHOICE itself (only setCollapsed does), so the pill and the Flexible Day surface can never silently flip back on their own", () => {
  const fnIndex = serviceKt.indexOf("private fun renderNow()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("mainButtonView?.text = mainButtonSummaryText(remaining, isIdle)"));
  assert.ok(!fnBody.includes("collapsed ="), "renderNow must never itself assign to the collapsed field");
  assert.ok(!fnBody.includes("pillRowView?.visibility") && !fnBody.includes("flexibleDaySurfaceContainer?.visibility"), "renderNow must never touch pill/Flexible-Day-surface visibility -- that's setCollapsed's own job alone");
});

test("setCollapsed never touches the task timer/session state -- it is purely a view-visibility + window-size + persisted-preference concern. Collapsing/expanding must never pause, reset or interrupt the task timer", () => {
  const fnIndex = serviceKt.indexOf("private fun setCollapsed(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  for (const forbidden of ["taskId =", "anchorEpochMs =", "anchorRemainingSeconds =", "paused =", "stopTicking()", "startTicking()", "archi://"]) {
    assert.ok(!fnBody.includes(forbidden), `setCollapsed must never touch ${forbidden}`);
  }
  assert.ok(fnBody.includes("if (collapsed == value) return"), "a redundant toggle (already in that state) must be a safe no-op");
  assert.ok(fnBody.includes("collapsed = value"));
  assert.ok(fnBody.includes("getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(PREF_COLLAPSED, value).apply()"));
});

test("setCollapsed toggles the pillRow/Flexible-Day-surface visibilities, then RE-MEASURES and RE-CLAMPS the container's position against its new size before calling wm.updateViewLayout -- so expanding near a screen edge (where the tiny pill fit but the full surface wouldn't) can never leave part of it off-screen or under the status/nav bar", () => {
  const fnIndex = serviceKt.indexOf("private fun setCollapsed(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("pillRowView?.visibility = if (collapsed) View.VISIBLE else View.GONE"));
  assert.ok(fnBody.includes("flexibleDaySurfaceContainer?.visibility = View.VISIBLE"));
  const visibilityIndex = fnBody.indexOf("pillRowView?.visibility");
  const measureIndex = fnBody.indexOf("container.measure(");
  const clampIndex = fnBody.indexOf("clampToSafeArea(params.x, params.y, container.measuredWidth, container.measuredHeight)");
  const updateLayoutIndex = fnBody.indexOf("wm.updateViewLayout(container, params)");
  assert.ok(visibilityIndex < measureIndex && measureIndex < clampIndex && clampIndex < updateLayoutIndex, "visibility must change, then re-measure, then re-clamp, then actually resize the window, strictly in that order");
  assert.ok(fnBody.includes(".putInt(PREF_X, clampedX)") && fnBody.includes(".putInt(PREF_Y, clampedY)"), "the corrected position is persisted immediately, same convention as every other position correction in this file");
});

test("bug fix (trainee report: the floating pill disappears after a while): setCollapsed's collapse branch fully stops/detaches the embedded Flexible Day ReactSurface via removeFlexibleDaySurfaceIfAdded() instead of merely hiding it, so the overlay Service keeps no live RN surface mounted while idle/collapsed -- ensureFlexibleDaySurfaceCreated() already recreates it fresh on the next expand", () => {
  const fnIndex = serviceKt.indexOf("private fun setCollapsed(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("removeFlexibleDaySurfaceIfAdded()"), "setCollapsed must call removeFlexibleDaySurfaceIfAdded() when collapsing, not just hide the container");
  assert.ok(!fnBody.includes("flexibleDaySurfaceContainer?.visibility = View.GONE"), "collapsing must fully tear down the surface, not just hide it with GONE");
  const removeFnIndex = serviceKt.indexOf("private fun removeFlexibleDaySurfaceIfAdded()");
  assert.ok(removeFnIndex !== -1);
  const removeFnBody = serviceKt.slice(removeFnIndex, serviceKt.indexOf("\n  }", removeFnIndex));
  assert.ok(removeFnBody.includes("surface.stop()") && removeFnBody.includes("surface.detach()"), "removeFlexibleDaySurfaceIfAdded must genuinely stop and detach the ReactSurface");
  assert.ok(removeFnBody.includes("flexibleDaySurface = null") && removeFnBody.includes("flexibleDaySurfaceContainer = null"), "fields must be nulled so ensureFlexibleDaySurfaceCreated's own null-check recreates a fresh surface on the next expand");
});

test("every new pill-row view field (pillRowView, mainButtonView, addInfoButtonView, arcDifficultyButtonView) is nulled out on removal and in the ensureOverlayAdded catch block, same as every pre-existing view field", () => {
  const removeFnIndex = serviceKt.indexOf("private fun removeOverlayIfAdded()");
  const removeFnBody = serviceKt.slice(removeFnIndex, serviceKt.indexOf("\n  }", removeFnIndex));
  for (const field of ["pillRowView", "mainButtonView", "addInfoButtonView", "arcDifficultyButtonView"]) {
    assert.ok(removeFnBody.includes(`${field} = null`), `removeOverlayIfAdded must null out ${field}`);
  }
  const ensureFnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const ensureFnBody = serviceKt.slice(ensureFnIndex, serviceKt.indexOf("\n  }", ensureFnIndex));
  const catchIndex = ensureFnBody.indexOf("} catch (_: Exception) {");
  const catchBody = ensureFnBody.slice(catchIndex);
  for (const field of ["pillRowView", "mainButtonView", "addInfoButtonView", "arcDifficultyButtonView"]) {
    assert.ok(catchBody.includes(`${field} = null`), `the catch block must null out ${field} too`);
  }
});

test("critical requirement: the overlay's own WindowManager flags (FLAG_NOT_TOUCH_MODAL, FLAG_NOT_FOCUSABLE, both unconditional/always-on) and WRAP_CONTENT sizing are unchanged by this task -- a touch outside the panel's own visible bounds (the whole point of collapsing to 'minimal screen space') must still pass through to whatever app is underneath, exactly as it already did before collapsing existed", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("WindowManager.LayoutParams.WRAP_CONTENT"));
  // Bug fix (trainee report: expanding froze the cube/stopped it
  // responding to drag, it wouldn't come back even after toggling the
  // overlay off and on, and a phone-wide "buttons don't respond" glitch
  // appeared at the same moment): FLAG_NOT_FOCUSABLE briefly became
  // conditional (dropped while expanded, to let the embedded Flexible
  // Day surface take window focus) -- a TYPE_APPLICATION_OVERLAY window
  // taking input focus away from the foreground app is a known source
  // of exactly this kind of system-wide input wedge, and the flag was
  // never actually required for tapping the surface's own buttons
  // (Android only ties it to key/IME focus, never touch delivery inside
  // the window's own bounds). It is now unconditional again, always on.
  assert.ok(fnBody.includes("val baseFlags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE"));
  assert.ok(fnBody.includes("val initialFlags = baseFlags"));
});

test("bug fix (trainee report: expanding the Flexible Day surface froze the cube and caused a phone-wide button-unresponsiveness glitch): setCollapsed() no longer toggles FLAG_NOT_FOCUSABLE at all -- the window stays non-focusable in both states -- but still schedules a delayed re-measure/re-layout on expand, same as the restore-into-already-expanded path (ensureOverlayAdded), both via the shared scheduleFlexibleDaySurfaceRelayout()", () => {
  const setCollapsedIndex = serviceKt.indexOf("private fun setCollapsed(value: Boolean) {");
  assert.ok(setCollapsedIndex !== -1);
  const setCollapsedBody = serviceKt.slice(setCollapsedIndex, serviceKt.indexOf("\n  }", setCollapsedIndex));
  assert.ok(!setCollapsedBody.includes("params.flags"), "setCollapsed must never assign to params.flags -- FLAG_NOT_FOCUSABLE (and every other flag) stays set unconditionally from window creation, never toggled here");
  assert.ok(setCollapsedBody.includes("if (!collapsed) scheduleFlexibleDaySurfaceRelayout()"));

  const relayoutFnIndex = serviceKt.indexOf("private fun scheduleFlexibleDaySurfaceRelayout() {");
  assert.ok(relayoutFnIndex !== -1, "scheduleFlexibleDaySurfaceRelayout must exist as its own function, shared by setCollapsed and ensureOverlayAdded");
  const relayoutFnBody = serviceKt.slice(relayoutFnIndex, serviceKt.indexOf("\n  }", relayoutFnIndex));
  assert.ok(relayoutFnBody.includes("handler.postDelayed({"));
  assert.ok(relayoutFnBody.includes("if (collapsed) return@postDelayed"), "must bail out if collapsed again before the delayed callback fires");
  assert.ok(relayoutFnBody.includes("liveWm.updateViewLayout(liveContainer, liveParams)"));

  const ensureFnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const ensureFnBody = serviceKt.slice(ensureFnIndex, serviceKt.indexOf("\n  }", ensureFnIndex));
  assert.ok(
    ensureFnBody.includes("if (!collapsed) scheduleFlexibleDaySurfaceRelayout()"),
    "restoring directly into the already-expanded state must also schedule the relayout, not just a fresh expand"
  );
});

test("bug fix (trainee report: \"זה לא מופיע לי הטיימר הצף אחרי שאני לוחץ על הכפתור\" -- the whole overlay went blank instead of showing the Flexible Day surface): ensureFlexibleDaySurfaceCreated reports success/failure instead of failing silently, and every caller falls back to the collapsed pill instead of leaving nothing visible", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureFlexibleDaySurfaceCreated(container: LinearLayout): Boolean {");
  assert.ok(fnIndex !== -1, "ensureFlexibleDaySurfaceCreated must return Boolean, not Unit");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("return try {"), "must wrap the risky ReactHost/createSurface/start() calls so an exception here can never crash this Service");
  assert.ok(fnBody.includes("} catch (error: Exception) {"));
  assert.ok(fnBody.includes("Log.e(TAG,"), "failures must be logged for diagnosis");
  assert.ok(/if \(app !is ReactApplication\) \{\s*Log\.e\(TAG,.*\)\s*return false\s*\}/.test(fnBody));
  assert.ok(/if \(reactHost == null\) \{\s*Log\.e\(TAG,.*\)\s*return false\s*\}/.test(fnBody));

  const setCollapsedIndex = serviceKt.indexOf("private fun setCollapsed(value: Boolean) {");
  const setCollapsedBody = serviceKt.slice(setCollapsedIndex, serviceKt.indexOf("\n  }", setCollapsedIndex));
  assert.match(
    setCollapsedBody,
    /if \(!ensureFlexibleDaySurfaceCreated\(container\)\) \{\s*collapsed = true[\s\S]{0,300}?Toast\.makeText\(this, "[^"]+", Toast\.LENGTH_SHORT\)\.show\(\)\s*return\s*\}/,
    "setCollapsed must revert collapsed back to true and keep the pill visible if the surface can't be created, never leave the window blank"
  );

  const ensureOverlayAddedIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const ensureOverlayAddedBody = serviceKt.slice(ensureOverlayAddedIndex, serviceKt.indexOf("\n  }", ensureOverlayAddedIndex));
  assert.match(
    ensureOverlayAddedBody,
    /if \(ensureFlexibleDaySurfaceCreated\(container\)\) \{\s*flexibleDaySurfaceContainer\?\.visibility = View\.VISIBLE\s*\} else \{\s*collapsed = true[\s\S]{0,200}?pillRow\.visibility = View\.VISIBLE\s*\}/,
    "restoring directly into the expanded state must fall back to collapsed+visible pillRow the same way, before the window's own focusability flags are computed from `collapsed`"
  );
});

test("Floating Overlay Restructure task, Stage 5: the mood row's buttons, ARC Feel/ARC Act/ARC Urge pills, and the dedicated next-task-action/insight rows are all gone -- replaced by the 3-button pill (main/add-info/arc-difficulty)", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes('text = "😟 פחות טוב"'), "the old mood-row 'פחות טוב' button text is gone");
  assert.ok(!fnBody.includes('text = "🙂 סבבה"'), "the old mood-row 'סבבה' button text is gone");
  assert.ok(!fnBody.includes('text = "😄 ישר למשימה"'), "the old mood-row 'ישר למשימה' button text is gone");
  assert.ok(!fnBody.includes('text = "🧠 מחשבה / דחף"'), "the old urge-row button text is gone");
  assert.ok(
    !fnBody.includes("arcFeelButtonView") && !fnBody.includes("arcActButtonView") && !fnBody.includes("urgeArcButtonView") && !fnBody.includes("actNowButtonView"),
    "ARC Feel/ARC Act/ARC Urge/Need-ARC's own separate button fields are all gone -- 'יש קושי' (arcDifficultyButtonView) replaces every one of them"
  );
  assert.ok(!fnBody.includes('text = "עבור למשימה הבאה"'), "the dedicated next-task-action row is gone -- the next task's name now lives in mainButtonView's own text");
  assert.ok(fnBody.includes('text = "יש קושי"'));
  assert.ok(fnBody.includes('text = "+ הוסף מידע"'));
});

test("every remaining view field is nulled out on removal (removeOverlayIfAdded) -- never a stale/dangling reference left behind after a permission revoke mid-setup or a legitimate teardown; the removed mood/urge/ARC-Feel/ARC-Act/next-task/insight fields are gone from both reset blocks too, since the fields themselves no longer exist", () => {
  const removeFnIndex = serviceKt.indexOf("private fun removeOverlayIfAdded()");
  const removeFnBody = serviceKt.slice(removeFnIndex, serviceKt.indexOf("\n  }", removeFnIndex));
  for (const field of ["completeButtonView", "pillRowView", "mainButtonView", "addInfoButtonView", "arcDifficultyButtonView", "secondaryTextView", "tertiaryTextView"]) {
    assert.ok(removeFnBody.includes(`${field} = null`), `removeOverlayIfAdded must null out ${field}`);
  }
  for (const removed of ["moodDirectToTaskView", "urgeView", "arcFeelButtonView", "arcActButtonView", "arcToggleButtonView", "arcSubMenuRowView", "currentTaskRowView", "nextTaskInfoView", "nextTaskActionView", "insightView", "actNowButtonView", "needArcAlertView", "urgeArcButtonView"]) {
    assert.ok(!removeFnBody.includes(`${removed} = null`), `the removed field ${removed} must never be referenced again`);
  }
});

// --- ARC Feel/Act/Urge-Only Floating Overlay task: the old combined "מחשבה / דחף" shortcut row is gone ---

test("the floating cube's expanded panel no longer has a '🧠 מחשבה / דחף' row, moodRow, or urgeRow -- all three are removed entirely, superseded by the always-visible ARC Feel/ARC Act/ARC Urge pills", () => {
  const fnIndex = serviceKt.indexOf("private fun ensureOverlayAdded()");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(!fnBody.includes('text = "🧠 מחשבה / דחף"'));
  const expandedIndex = fnBody.indexOf("val expandedContent = LinearLayout(this).apply {");
  const expandedBody = fnBody.slice(expandedIndex, fnBody.indexOf("\n      }", expandedIndex));
  assert.ok(!expandedBody.includes("addView(moodRow)"));
  assert.ok(!expandedBody.includes("addView(urgeRow)"));
});

test("'🧠 מחשבה / דחף''s own hit-test/dispatch state (downOnUrge, urgeView) is removed entirely from attachDragAndTapHandling, along with the 😄 button's (downOnMoodDirect, moodDirectView) -- its underlying shortcut (openCheckIn(\"urge\")) is untouched and stays reachable from the Home screen's own button and the Android widget, just no longer dispatched from this overlay", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(!/downOnUrge\b/.test(fnBody), "downOnUrgeArc, for the unrelated ARC Urge pill, must stay");
  assert.ok(!/\burgeView\b/.test(fnBody));
  assert.ok(!fnBody.includes("downOnMoodDirect"));
  assert.ok(!fnBody.includes("moodDirectView"));
  const upIndex = fnBody.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = fnBody.slice(upIndex, fnBody.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  assert.ok(!upBody.includes('openCheckIn("urge")'));
  assert.ok(!upBody.includes('openCheckIn("next_task")'));
});

test("attachDragAndTapHandling's own function signature matches its call site exactly -- no leftover moodDirectView/urgeView parameters now that the call site no longer passes them", () => {
  const sigIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const sigBody = serviceKt.slice(sigIndex, serviceKt.indexOf(") {", sigIndex));
  assert.ok(!sigBody.includes("moodDirectView: View"));
  assert.ok(!sigBody.includes("urgeView: View"));
  const callIndex = serviceKt.indexOf("attachDragAndTapHandling(\n");
  const callBody = serviceKt.slice(callIndex, serviceKt.indexOf(")", serviceKt.indexOf("params", callIndex)));
  assert.ok(!callBody.includes("moodDirectTextView"));
  assert.ok(!callBody.includes("urgeTextView"));
});

// ---------------------------------------------------------------------------
// ARC Unified Simplification task, Stage 4: ARC Feel/ARC Act (their tracks
// deleted in Stage 2) and the "ARC" submenu toggle/arcSubMenuRow that used
// to reveal them alongside ARC Urge are gone entirely -- a single button no
// longer earns that toggle's complexity. In their place, ONE new
// always-visible pillRow sibling, actNowButtonView ("Need ARC"), opening
// the new unified arc/actNowFlow.ts flow -- this section covers the new
// structure/dispatch on top of everything the sections above already verify
// unchanged.
// ---------------------------------------------------------------------------

test("pillRow holds mainButtonTextView, addInfoButtonTextView, arcDifficultyButtonTextView and completeView -- ARC Feel/ARC Act/ARC Urge and the ARC submenu toggle are gone entirely, never relocated into a sibling row", () => {
  const rowIndex = serviceKt.indexOf("val pillRow = LinearLayout(this).apply {");
  const rowBody = serviceKt.slice(rowIndex, serviceKt.indexOf("\n      }", rowIndex));
  assert.ok(rowBody.includes("addView(mainButtonTextView)"));
  assert.ok(rowBody.includes("addView(addInfoButtonTextView)"));
  assert.ok(rowBody.includes("addView(arcDifficultyButtonTextView)"));
  assert.ok(rowBody.includes("addView(completeView)"));
  assert.ok(!rowBody.includes("addView(arcFeelButtonTextView)"));
  assert.ok(!rowBody.includes("addView(arcActButtonTextView)"));
  assert.ok(!rowBody.includes("addView(arcToggleButtonTextView)"));
  assert.ok(!rowBody.includes("addView(urgeArcButtonTextView)"));
  assert.ok(!rowBody.includes("addView(actNowButtonTextView)"));
});

test("there is no arcSubMenuRow or expandedContent sibling anymore -- the container holds pillRow, secondaryView, tertiaryView and the two supportive-action views, with no submenu/expanded-panel concept left to toggle", () => {
  assert.ok(!serviceKt.includes("arcSubMenuRow"), "arcSubMenuRow must not exist anywhere in the file");
  assert.ok(!serviceKt.includes("val expandedContent ="), "expandedContent is never constructed any more (a historical doc-comment mention is fine) -- the embedded Flexible Day surface replaces it");
  const containerIndex = serviceKt.indexOf("val container = LinearLayout(this).apply {");
  const containerBody = serviceKt.slice(containerIndex, serviceKt.indexOf("\n      }", containerIndex));
  assert.ok(containerBody.includes("addView(pillRow)"));
  assert.ok(containerBody.includes("addView(secondaryView)"));
  assert.ok(containerBody.includes("addView(tertiaryView)"));
  assert.ok(containerBody.includes("addView(tertiarySupportiveActionPauseResumeTextView)"));
  assert.ok(containerBody.includes("addView(tertiarySupportiveActionFinishTextView)"));
  assert.ok(serviceKt.includes("wm.addView(container, params)"), "still exactly one WindowManager.addView call for the whole unit");
});

test("attachDragAndTapHandling's mainButtonView/addInfoButtonView/arcDifficultyButtonView parameters replace the old urgeArcButtonView/actNowButtonView/arcFeelButtonView/arcActButtonView/arcToggleButtonView params entirely", () => {
  const sigIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const sigBody = serviceKt.slice(sigIndex, serviceKt.indexOf(") {", sigIndex));
  assert.ok(sigBody.includes("mainButtonView: View,"));
  assert.ok(sigBody.includes("addInfoButtonView: View,"));
  assert.ok(sigBody.includes("arcDifficultyButtonView: View,"));
  assert.ok(!sigBody.includes("urgeArcButtonView:") && !sigBody.includes("actNowButtonView:") && !sigBody.includes("arcFeelButtonView:") && !sigBody.includes("arcActButtonView:") && !sigBody.includes("arcToggleButtonView:"));
  const callIndex = serviceKt.indexOf("attachDragAndTapHandling(\n");
  const callBody = serviceKt.slice(callIndex, serviceKt.indexOf("params", callIndex) + 20);
  assert.ok(callBody.includes("mainButtonTextView,"));
  assert.ok(callBody.includes("addInfoButtonTextView,"));
  assert.ok(callBody.includes("arcDifficultyButtonTextView,"));
  assert.ok(!callBody.includes("urgeArcButtonTextView,") && !callBody.includes("actNowButtonTextView,"));
});

test("downOnMainButton, downOnAddInfoChoice and downOnArcDifficultyChoice are each hit-tested at ACTION_DOWN against their own view", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("var downOnMainButton = false"));
  assert.ok(fnBody.includes("downOnMainButton = isPointInsideView(view, mainButtonView, event.x, event.y)"));
  assert.ok(fnBody.includes("downOnAddInfoChoice = isPointInsideView(view, addInfoButtonView, event.x, event.y)"));
  assert.ok(fnBody.includes("downOnArcDifficultyChoice = isPointInsideView(view, arcDifficultyButtonView, event.x, event.y)"));
  assert.ok(!fnBody.includes("downOnArcFeel") && !fnBody.includes("downOnArcAct") && !fnBody.includes("downOnArcToggle") && !fnBody.includes("downOnActNow") && !fnBody.includes("downOnUrgeArc"));
});

test("tapping mainButtonView, addInfoButtonView or arcDifficultyButtonView each performs its own action directly -- no ARC menu to close afterward, since the submenu concept no longer exists", () => {
  const fnIndex = serviceKt.indexOf("private fun attachDragAndTapHandling(");
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }\n", fnIndex));
  const upIndex = fnBody.indexOf("MotionEvent.ACTION_UP -> {");
  const upBody = fnBody.slice(upIndex, fnBody.indexOf("MotionEvent.ACTION_CANCEL", upIndex));
  for (const [openCall, branch] of [
    ["setCollapsed(false)", "downOnMainButton"],
    ["openAddInfoChoice()", "downOnAddInfoChoice"],
    ["openArcDifficultyChoice()", "downOnArcDifficultyChoice"],
  ] as const) {
    const branchIndex = upBody.indexOf(`} else if (${branch}) {`);
    assert.ok(branchIndex !== -1, `${branch} branch must exist`);
    const nextBranchIndex = upBody.indexOf("} else if (", branchIndex + 10);
    const branchBody = upBody.slice(branchIndex, nextBranchIndex === -1 ? upBody.length : nextBranchIndex);
    assert.ok(branchBody.includes(openCall), `${branch} must call ${openCall}`);
    assert.ok(!branchBody.includes("setArcMenuExpanded"), `${branch} must never reference the removed ARC menu`);
  }
});

test("setArcMenuExpanded no longer exists anywhere in the file -- there is nothing left to toggle now that the submenu is gone", () => {
  assert.ok(!serviceKt.includes("setArcMenuExpanded"));
  assert.ok(!serviceKt.includes("arcMenuExpanded"));
});

test("arcToggleButtonView/arcSubMenuRowView/arcFeelButtonView/arcActButtonView/arcSavingView/urgeArcButtonView/actNowButtonView/needArcAlertView no longer exist as fields (a historical mention inside a doc comment is fine, same convention as every other superseded-field comment in this file)", () => {
  for (const removed of ["arcToggleButtonView", "arcSubMenuRowView", "arcFeelButtonView", "arcActButtonView", "arcSavingView", "urgeArcButtonView", "actNowButtonView", "needArcAlertView"]) {
    assert.ok(!serviceKt.includes(`private var ${removed}`), `${removed} must no longer be declared as a field`);
    assert.ok(!serviceKt.includes(`${removed} = null`), `${removed} must never be nulled out anywhere -- it no longer exists`);
  }
});

// ---------------------------------------------------------------------------
// Floating Overlay Restructure task, safety rollback #2: the Flexible Day
// surface now opens as its own real Activity (FlexibleDayFloatingActivity)
// instead of being embedded inside OverlayService's own WindowManager
// window -- a trainee-reproduced cube freeze + phone-wide input glitch, tied
// to that embedding, was unchanged even after removing the window-focus
// toggle that was the leading theory. Not diagnosable further without
// real-device logs this environment has no access to, so the trainee's own
// explicit choice was this far more standard mechanism: the exact same
// ReactActivity/ReactActivityDelegate pipeline MainActivity itself already
// uses for the whole rest of the app.
// ---------------------------------------------------------------------------

const activityKt = readSource("modules/floating-timer-overlay/android/src/main/java/expo/modules/floatingtimeroverlay/FlexibleDayFloatingActivity.kt");
const stylesXml = readSource("modules/floating-timer-overlay/android/src/main/res/values/styles.xml");

test("FlexibleDayFloatingActivity hosts the SAME 'FlexibleDayFloatingRoot' AppRegistry component as a real Activity, via a plain DefaultReactActivityDelegate (never ReactActivityDelegateWrapper -- that lives in the top-level `expo` package, which itself depends on this module for autolinking, so a dependency the other way around is a genuine Gradle circular dependency)", () => {
  assert.ok(activityKt.includes("class FlexibleDayFloatingActivity : ReactActivity()"));
  assert.ok(activityKt.includes('override fun getMainComponentName(): String = "FlexibleDayFloatingRoot"'));
  assert.ok(activityKt.includes("DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)"));
  assert.ok(!activityKt.includes("import expo.modules.ReactActivityDelegateWrapper"), "must not import the wrapper -- see this test's own name for why");
  assert.ok(!activityKt.includes("ReactActivityDelegateWrapper("), "must never actually construct the wrapper (a historical mention inside a doc comment explaining why it's avoided is fine)");
});

test("FlexibleDayFloatingActivity sizes its own window to a large-but-not-edge-to-edge box on create, and tracks a WeakReference to itself so the native bridge's finishFlexibleDayFloatingActivity() can close it -- the embedded surface's own 'כווץ' button has no expo-router navigator to call router.back() on", () => {
  const onCreateIndex = activityKt.indexOf("override fun onCreate(savedInstanceState: Bundle?) {");
  assert.ok(onCreateIndex !== -1);
  const onCreateBody = activityKt.slice(onCreateIndex, activityKt.indexOf("\n  }", onCreateIndex));
  assert.ok(onCreateBody.includes("window?.setLayout("));
  assert.ok(onCreateBody.includes("instanceRef = WeakReference(this)"));

  const onDestroyIndex = activityKt.indexOf("override fun onDestroy() {");
  assert.ok(onDestroyIndex !== -1);
  const onDestroyBody = activityKt.slice(onDestroyIndex, activityKt.indexOf("\n  }", onDestroyIndex));
  assert.ok(onDestroyBody.includes("instanceRef?.get() === this) instanceRef = null"), "must null out the WeakReference on destroy so finishIfShowing() never holds a stale reference");

  assert.ok(activityKt.includes("fun finishIfShowing() {"));
  assert.ok(activityKt.includes("instanceRef?.get()?.finish()"));
});

test("the module's own AndroidManifest.xml declares FlexibleDayFloatingActivity with a Dialog theme, a unique taskAffinity (so FLAG_ACTIVITY_NEW_TASK always starts a fresh task on top of whichever app was in the foreground, never merging into MainActivity's own), excludeFromRecents, singleTask launchMode, and exported=false (only ever started from this app's own process)", () => {
  const manifestIndex = moduleManifest.indexOf('android:name=".FlexibleDayFloatingActivity"');
  assert.ok(manifestIndex !== -1);
  const activityTag = moduleManifest.slice(moduleManifest.lastIndexOf("<activity", manifestIndex), moduleManifest.indexOf("/>", manifestIndex) + 2);
  assert.ok(activityTag.includes('android:theme="@style/Theme.FlexibleDayFloating"'));
  assert.ok(activityTag.includes('android:exported="false"'));
  assert.ok(activityTag.includes('android:excludeFromRecents="true"'));
  assert.ok(activityTag.includes('android:launchMode="singleTask"'));
  assert.ok(activityTag.includes('android:taskAffinity='));
});

test("Theme.FlexibleDayFloating only ever references @android: platform resources -- never anything from the consuming app's own res/ (e.g. @color/colorPrimary), since a library module's resources must resolve standalone", () => {
  assert.ok(stylesXml.includes('<style name="Theme.FlexibleDayFloating"'));
  assert.ok(stylesXml.includes('android:windowIsFloating'));
  assert.ok(!/item name="(?!android:)/.test(stylesXml), "every <item> must be an android: platform attribute, never an app-specific one");
});

test("requestExpandFlexibleDay()'s openFlexibleDayFloatingActivity() launches FlexibleDayFloatingActivity directly by class reference (never a archi:// Intent, which would depend on the app's own manifest intent-filter) and falls back to openFlexibleDayInApp() if startActivity itself throws", () => {
  const fnIndex = serviceKt.indexOf("private fun openFlexibleDayFloatingActivity() {");
  assert.ok(fnIndex !== -1);
  const fnBody = serviceKt.slice(fnIndex, serviceKt.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("Intent(this, FlexibleDayFloatingActivity::class.java)"));
  assert.ok(fnBody.includes("addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)"));
  assert.match(fnBody, /catch \(_: Exception\) \{\s*openFlexibleDayInApp\(\)\s*\}/);
});

test("the native module exposes finishFlexibleDayFloatingActivity(), calling FlexibleDayFloatingActivity's own companion finishIfShowing(), and data/floatingTimerOverlay.ts's closeFlexibleDayFloatingActivity() wrapper calls it through the same non-throwing convention as every other overlay call there", () => {
  assert.ok(moduleKt.includes('Function("finishFlexibleDayFloatingActivity") {'));
  const fnIndex = moduleKt.indexOf('Function("finishFlexibleDayFloatingActivity") {');
  const fnBody = moduleKt.slice(fnIndex, moduleKt.indexOf("\n    }", fnIndex));
  assert.ok(fnBody.includes("FlexibleDayFloatingActivity.finishIfShowing()"));

  assert.ok(module_.includes("finishFlexibleDayFloatingActivity?(): void;"));
  const wrapperIndex = module_.indexOf("export async function closeFlexibleDayFloatingActivity()");
  assert.ok(wrapperIndex !== -1);
  const wrapperBody = module_.slice(wrapperIndex, module_.indexOf("\n}", wrapperIndex));
  assert.ok(wrapperBody.includes("getNativeModule()?.finishFlexibleDayFloatingActivity?.()"));
  assert.ok(wrapperBody.includes("try {") && wrapperBody.includes("catch"));
});
