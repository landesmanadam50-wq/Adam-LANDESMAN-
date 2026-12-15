package expo.modules.floatingtimeroverlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Point
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface

/**
 * Floating task timer task, requirements 1+3+7: ONE foreground service
 * for the entire lifetime of an active task timer, hosting both the
 * draggable floating overlay (WindowManager) and the required ongoing
 * notification (the service's own foreground notification -- Android
 * requires a foreground service to show one, so this never needs a
 * second, separate notification object).
 *
 * Floating ARC button task: the overlay itself is a single LinearLayout
 * container holding two children -- the timer text and a small "ARC"
 * button -- added to WindowManager as ONE view with ONE set of
 * LayoutParams, so dragging either child moves both together. Only the
 * container has a touch listener; a tap (never a drag) is routed to
 * either child by hit-testing the ARC button's own bounds.
 *
 * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task: the
 * container is now a VERTICAL stack of rows -- the mood row (😟/🙂/😄,
 * the 3rd hidden whenever a task is active/paused), the pre-existing
 * current-task row above (hidden entirely while idle), the next-task
 * section ("המשימה הבאה" + "עבור למשימה הבאה", or the required empty
 * state), and "💡 הוסף תובנה" -- still ONE view, ONE set of
 * LayoutParams, ONE touch listener; see isPointInsideView()'s own doc
 * for why hit-testing had to become nesting-aware once rows were
 * introduced. "No current task at all" (idle) is represented the same
 * way it already was for openTaskLive()/openArcForTask()/
 * completeStageForTask() above: an empty taskId -- never a second
 * "is this idle" signal.
 *
 * The displayed countdown is derived every tick from an absolute
 * "end-of-remaining-time" anchor computed once per show()/update() call
 * (ANCHOR = now + remainingSeconds, i.e. System.currentTimeMillis() at
 * the moment JS called this, plus the remaining duration it reported) --
 * never an independently-incrementing local counter. This is what keeps
 * the countdown correct across app switches without needing JS to stay
 * alive and tick every second (requirement 7: "להשתמש בזמן הסיום ובמצב
 * הטיימר השמור כמקור האמת"). Pausing freezes the shown value (JS passes
 * paused=true with the already-frozen remainingSeconds); resuming simply
 * computes a fresh anchor from whatever remainingSeconds JS reports at
 * that moment -- exactly mirroring arc/taskTimer.ts's own
 * accumulatedPauseSeconds model one level up, without this service
 * needing to know anything about pause history itself.
 *
 * Floating Timer Position/Touch Accessibility fix: the root cause of
 * "the overlay reappears somewhere unclickable" was that the saved
 * (x, y) was restored, and updated while dragging, with NO bounds
 * check at all -- WindowManager with Gravity.TOP|START places the
 * view's top-left corner at exactly (x, y), and FLAG_LAYOUT_NO_LIMITS
 * lets it go fully off-screen, under the status bar, or behind the
 * nav bar with no clipping/adjustment of its own. A position saved on
 * one screen size/orientation/density can easily be invalid after a
 * rotation, a display-size change, or just a drag that went too close
 * to an edge. clampToSafeArea below is the one place both restore and
 * drag funnel through, so a position can never be SET (interactively
 * or on restore) outside the current touchable area in the first
 * place -- "move to the nearest valid position" is simply "clamp".
 */
class OverlayService : Service() {
  companion object {
    private const val TAG = "OverlayService"
    const val ACTION_SHOW = "show"
    const val ACTION_UPDATE = "update"
    // ARC Addiction: an INDEPENDENT second line (the urge waiting timer).
    // It has its own commands and state and never reads or writes any of
    // the task timer's fields below, so the two timers can never pause,
    // reset or overwrite each other.
    const val ACTION_SET_SECONDARY = "setSecondary"
    const val ACTION_CLEAR_SECONDARY = "clearSecondary"
    const val EXTRA_SECONDARY_LABEL = "secondaryLabel"
    const val EXTRA_SECONDARY_ENDS_AT_MS = "secondaryEndsAtMs"
    // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: a
    // THIRD independent line -- the Need ARC flow's own short-action
    // timer, or ARC Behaviour's own imagery/rehearsal timer (never both
    // at once -- each flow clears its own kind before starting a new
    // one, so one shared slot is enough). Exactly the same independent-
    // line discipline as ACTION_SET_SECONDARY above: never reads or
    // writes the task timer's or the secondary line's own fields.
    const val ACTION_SET_TERTIARY = "setTertiary"
    const val ACTION_CLEAR_TERTIARY = "clearTertiary"
    const val EXTRA_TERTIARY_LABEL = "tertiaryLabel"
    const val EXTRA_TERTIARY_ENDS_AT_MS = "tertiaryEndsAtMs"
    // Automatic Preference Learning task: ARC Feel's own supportive-
    // action timer -- reuses this SAME tertiary slot (mutually
    // exclusive with Need ARC's small-action timer and ARC Behaviour's
    // imagery timer by the same "a trainee is only ever in one flow at
    // a time" convention already documented above: tertiaryLabel/
    // tertiaryEndsAtMs/tertiaryTextView/tertiaryTickRunnable are all
    // reused directly, never a second, duplicated label/timer slot),
    // but through its own, separate command pair -- never literally
    // ACTION_SET_TERTIARY -- since this kind is additionally
    // interactive (pause/resume + finish-early) where the plain
    // tertiary kind never is.
    const val ACTION_SET_SUPPORTIVE_ACTION = "setSupportiveAction"
    const val ACTION_CLEAR_SUPPORTIVE_ACTION = "clearSupportiveAction"
    // Floating Overlay Restructure task, Stage 4: a real React Native
    // surface -- bound to the app's OWN already-running ReactHost (this
    // Service runs in the same process as MainActivity; never a second
    // JS instance), rendering a SECOND AppRegistry root
    // ("FlexibleDayFloatingRoot", registered in the project's own
    // index.js, separate from expo-router's own "main" root) -- attached
    // directly inside this Service's existing WindowManager window.
    // ACTION_EXPAND is also reachable from JS (FloatingTimerOverlayModule's
    // own expandFlexibleDay()), but Stage 5's pill button calls
    // expandFlexibleDaySurface() directly (no Intent round-trip needed,
    // same process) -- ACTION_COLLAPSE is the one JS inside the embedded
    // surface itself actually needs (its own "כווץ" button has no other
    // way to reach this Service).
    const val ACTION_EXPAND_FLEXIBLE_DAY = "expandFlexibleDay"
    const val ACTION_COLLAPSE_FLEXIBLE_DAY = "collapseFlexibleDay"
    const val EXTRA_SUPPORTIVE_ACTION_LABEL = "supportiveActionLabel"
    const val EXTRA_SUPPORTIVE_ACTION_ENDS_AT_MS = "supportiveActionEndsAtMs"
    const val EXTRA_SUPPORTIVE_ACTION_PAUSED = "supportiveActionPaused"
    const val EXTRA_TASK_ID = "taskId"
    const val EXTRA_TITLE = "title"
    const val EXTRA_REMAINING_SECONDS = "remainingSeconds"
    const val EXTRA_PAUSED = "paused"
    const val EXTRA_OVERLAY_ENABLED = "overlayEnabled"
    // Unified Task Stages task.
    const val EXTRA_ACTION_TITLE = "actionTitle"
    const val EXTRA_NEXT_ACTION_TITLE = "nextActionTitle"
    const val EXTRA_SHOW_COMPLETE_BUTTON = "showCompleteButton"
    // Lock-Screen Timer, Next-Task Schedule and Smart Alarm Conflict
    // Management task, requirement 1: EXTRA_RESTING distinguishes the
    // "I need rest" sub-timer from a plain paused task timer (never
    // confused with EXTRA_PAUSED above). EXTRA_NEXT_SCHEDULED_TASK_*
    // name a DIFFERENT task entirely -- never the same concept as
    // EXTRA_NEXT_ACTION_TITLE above (that one is THIS task's own next
    // STAGE).
    const val EXTRA_RESTING = "resting"
    const val EXTRA_NEXT_SCHEDULED_TASK_TITLE = "nextScheduledTaskTitle"
    const val EXTRA_NEXT_SCHEDULED_TASK_TIME = "nextScheduledTaskTime"
    // ARCHI -- Unified Floating Overlay & Mini ARC Improvements task:
    // the next scheduled task's own planned duration, shown alongside
    // its name/time -- see FloatingTimerOverlayModule.kt's own doc on
    // why this one extra is conditionally omitted rather than always
    // present (unlike every String extra above, which naturally reads
    // back null when absent).
    const val EXTRA_NEXT_SCHEDULED_TASK_DURATION_MINUTES = "nextScheduledTaskDurationMinutes"
    // ARCHI -- Home-Screen Widget Sync task, section 4: whether the next
    // scheduled task's own start time has already passed "now" --
    // computed upstream by data/dailyPlan.ts's own
    // isScheduledPlanEntryOverdue, never re-derived natively (this
    // service has no notion of wall-clock "now" for a task it didn't
    // start itself). Read back via getBooleanExtra (never hasExtra),
    // since the JS side always sends a concrete false when there's no
    // next task, never omits this extra.
    const val EXTRA_NEXT_SCHEDULED_TASK_IS_OVERDUE = "nextScheduledTaskIsOverdue"
    private const val NOTIFICATION_CHANNEL_ID = "archi-task-timer-ongoing"
    private const val NOTIFICATION_ID = 7421
    private const val TICK_INTERVAL_MS = 1000L
    private const val DRAG_CLICK_THRESHOLD_PX = 12
    // Bug fix (trainee report: can't tap the Flexible Day surface's own
    // buttons): the embedded ReactSurface renders asynchronously, so a
    // re-measure/re-layout taken this long after expanding reliably
    // catches its real, now-rendered size -- see setCollapsed()'s own doc.
    private const val FLEXIBLE_DAY_SURFACE_RELAYOUT_DELAY_MS = 300L
    private const val PREFS_NAME = "floating_timer_overlay"
    private const val PREF_X = "overlay_x"
    private const val PREF_Y = "overlay_y"
    // ARCHI -- Collapsible and Expandable Modes task: the overlay's own
    // collapsed-vs-expanded state, persisted the SAME way its position
    // already is (SharedPreferences, read once at service creation,
    // written back on every toggle) -- so a trainee's choice survives
    // exactly like their chosen position does, across app restarts and
    // cold starts. Defaults to true ("Collapsed mode (default)").
    private const val PREF_COLLAPSED = "overlay_collapsed"
    // Floating ARC button task, requirement "יש למנוע פתיחה כפולה של ARC
    // מלחיצות חוזרות": a cheap, UI-independent debounce at the SOURCE of
    // repeated taps -- never relies solely on the JS side's own one-shot
    // guard (live/ActiveTaskScreen.tsx's autoActionConsumed ref), since a
    // cold-started app has no shared state yet to dedupe against.
    private const val ARC_OPEN_DEBOUNCE_MS = 1500L
    // Unified Task Stages task, requirement 4: the SAME debounce
    // protection, at the SAME native source, for the ✓ button -- mirrors
    // the ARC button's own guard exactly, so a rapid double-tap on ✓ can
    // never fire two completeStage deep-links.
    private const val COMPLETE_STAGE_DEBOUNCE_MS = 1500L
    // ARCHI -- Unified Floating Overlay & Mini ARC Improvements task:
    // the SAME source-level debounce discipline as the two constants
    // above, one per new tappable region (the 3-mood row, "עבור
    // למשימה הבאה", and "💡 הוסף תובנה") -- never a shared counter
    // across unrelated actions, so tapping one right after another is
    // never incorrectly suppressed.
    private const val MOOD_TAP_DEBOUNCE_MS = 1500L
    private const val SECONDARY_TAP_DEBOUNCE_MS = 1500L
    private const val SECONDARY_BACKGROUND = "#CC2E7D32"
    // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: the
    // tertiary line's own debounce + a background color distinct from
    // every other row's own (secondary's green, ARC Urge's solid red,
    // "Need ARC"'s blue, the quick-actions' solid green) so the two
    // independent lines can never be visually confused.
    private const val TERTIARY_TAP_DEBOUNCE_MS = 1500L
    private const val TERTIARY_BACKGROUND = "#CC6A1B9A"
    // Automatic Preference Learning task: the two new interactive
    // buttons on the supportive-action row -- same source-level
    // debounce discipline as every other tappable region here, each
    // with its own field (never shared), same as every other button.
    private const val SUPPORTIVE_ACTION_PAUSE_RESUME_DEBOUNCE_MS = 1500L
    private const val SUPPORTIVE_ACTION_FINISH_DEBOUNCE_MS = 1500L
    // Floating Overlay Restructure task, Stage 5: the new 3-button pill's
    // own two side buttons -- both always visible while collapsed (the
    // main button covers the whole "current/next task" surface; these
    // two never carry task-timer state of their own), each its own
    // source-level debounce constant, same 1500ms convention as every
    // other tappable region here. ARC_DIFFICULTY_CHOICE_BACKGROUND reuses
    // the former URGE_ARC_BACKGROUND's exact red hex (a solid, urgent
    // color fits "יש קושי" just as well as it fit the ARC Urge button it
    // replaces).
    private const val ADD_INFO_CHOICE_OPEN_DEBOUNCE_MS = 1500L
    private const val ARC_DIFFICULTY_CHOICE_OPEN_DEBOUNCE_MS = 1500L
    private const val ARC_DIFFICULTY_CHOICE_BACKGROUND = "#FFD32F2F"
    // Section 7's own "רקע ירוק מלא ואחיד" requirement: the ONE shared
    // solid (fully opaque, never translucent like every other row's own
    // #CC... background) green hex -- the SAME value Home's own
    // build/FlexibleDailyScreen.tsx (quickActionButton style) and the
    // widget's own widget_quick_action_background.xml drawable use.
    // Floating Overlay Restructure task, Stage 5: now reused for the
    // single "+ הוסף מידע" pill button, replacing its former four
    // separate quick-action rows (insight/question/task/positive-event).
    private const val QUICK_ACTION_BACKGROUND = "#FF2E7D32"
  }

  private val handler = Handler(Looper.getMainLooper())
  private var tickRunnable: Runnable? = null

  private var windowManager: WindowManager? = null
  // Floating ARC button task, requirement "הטיימר והכפתור יוכלו לזוז יחד":
  // both the timer text and the ARC button are children of ONE container
  // view, added to WindowManager as a single unit with a single set of
  // LayoutParams -- dragging the container moves both together, with no
  // need to separately synchronize two independent overlay views.
  private var overlayContainer: LinearLayout? = null
  // Unified Task Stages task: timerTextView/nextActionTextView/
  // currentTaskRowView used to render their OWN dedicated row --
  // superseded by the Floating Overlay Restructure task's new main
  // pill button (mainButtonSummaryText() below reuses the SAME
  // underlying computation -- actionTitle/currentRemainingSeconds() --
  // these three fields fed, just composed into one line instead of a
  // separate row). Kept declared, never instantiated any more, same
  // "remove the button, keep the field" convention this file already
  // used for openArcForTask(). completeButtonView stays genuinely
  // live -- see mainButtonView's own doc below.
  private var timerTextView: TextView? = null
  private var nextActionTextView: TextView? = null
  private var completeButtonView: TextView? = null
  private var currentTaskRowView: View? = null
  // Floating Overlay Restructure task, Stage 5: the new 3-button pill's
  // own row and its main button -- replaces pillView (its former
  // "pillSummaryText" logic lives on in mainButtonSummaryText()),
  // urgeArcButtonView/actNowButtonView (both ARC entry points are now
  // reached via arcDifficultyButtonView's own "יש קושי" chooser),
  // needArcAlertView (the alert is now folded into the main button's
  // own idle-state text), and expandedContentView/collapseButtonView
  // (collapsing/expanding now toggles pillRowView against
  // flexibleDaySurfaceContainer directly -- see setCollapsed()).
  private var pillRowView: LinearLayout? = null
  private var mainButtonView: TextView? = null
  private var addInfoButtonView: TextView? = null
  private var arcDifficultyButtonView: TextView? = null
  // Floating Overlay Restructure task, Stage 1/4 (native spike/real
  // wiring): the ReactSurface itself, its wrapper FrameLayout (added as
  // a plain child of overlayContainer, independent of pillRowView's own
  // visibility toggling), and whether it's currently shown -- all torn
  // down together in removeOverlayIfAdded() below, exactly like every
  // other overlayContainer child view. Stage 5 merges the surface's own
  // shown/hidden state into `collapsed` below -- there is no longer a
  // separate flexibleDayExpanded flag.
  private var flexibleDaySurface: ReactSurface? = null
  private var flexibleDaySurfaceContainer: FrameLayout? = null
  private var overlayParams: WindowManager.LayoutParams? = null
  private var lastArcOpenAtMs: Long = 0L
  private var lastCompleteStageAtMs: Long = 0L
  private var lastMoodTapAtMs: Long = 0L
  // Floating Overlay Restructure task, Stage 5: the new 3-button pill's
  // own two side buttons' own debounce state -- same source-level
  // discipline as every other tappable region here.
  private var lastAddInfoChoiceTapAtMs: Long = 0L
  private var lastArcDifficultyChoiceTapAtMs: Long = 0L

  private var taskId: String = ""
  private var title: String = ""
  private var actionTitle: String = ""
  private var nextActionTitle: String? = null
  private var showCompleteButton: Boolean = false
  private var anchorEpochMs: Long = 0L
  private var anchorRemainingSeconds: Double = 0.0
  private var paused: Boolean = false
  private var overlayEnabled: Boolean = true
  private var resting: Boolean = false
  private var nextScheduledTaskTitle: String? = null
  private var nextScheduledTaskTime: String? = null
  private var nextScheduledTaskDurationMinutes: Int? = null
  private var nextScheduledTaskIsOverdue: Boolean = false
  // ARCHI -- Collapsible and Expandable Modes task: loaded once in
  // onCreate (below), BEFORE ensureOverlayAdded ever runs for this
  // service instance -- never re-read from prefs on every
  // onStartCommand, so a trainee's in-session toggle (setCollapsed)
  // is never silently overwritten by the stale value that was true
  // when the service first started. Floating Overlay Restructure task,
  // Stage 5: now also the ONE flag deciding pillRowView vs.
  // flexibleDaySurfaceContainer -- there is no third state.
  private var collapsed: Boolean = true

  // ARC Addiction second line -- see ACTION_SET_SECONDARY.
  private var secondaryLabel: String? = null
  private var secondaryEndsAtMs: Long = 0L
  private var secondaryTextView: TextView? = null
  private var secondaryTickRunnable: Runnable? = null
  private var lastSecondaryTapAtMs: Long = 0L
  // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: third
  // independent line -- see ACTION_SET_TERTIARY.
  private var tertiaryLabel: String? = null
  private var tertiaryEndsAtMs: Long = 0L
  private var tertiaryTextView: TextView? = null
  private var tertiaryTickRunnable: Runnable? = null
  private var lastTertiaryTapAtMs: Long = 0L
  // Automatic Preference Learning task: true only while the CURRENT
  // tertiary payload is the interactive supportive-action kind -- show
  // decides whether the two extra buttons below are visible, and
  // whether renderTertiary()'s/startTertiaryTicking()'s own paused
  // branch applies. supportiveActionPaused is purely a reflection of
  // whatever the JS side last reported (via EXTRA_SUPPORTIVE_ACTION_PAUSED)
  // -- tapping pause/resume here never mutates it directly, only fires
  // a deep link; the app performs the real mutation and re-syncs.
  private var supportiveActionActive: Boolean = false
  private var supportiveActionPaused: Boolean = false
  private var tertiarySupportiveActionPauseResumeView: TextView? = null
  private var tertiarySupportiveActionFinishView: TextView? = null
  private var lastSupportiveActionPauseResumeTapAtMs: Long = 0L
  private var lastSupportiveActionFinishTapAtMs: Long = 0L
  // True once a task/idle payload (ACTION_SHOW/UPDATE) arrived -- a
  // service started ONLY to clear the second line stops itself again.
  private var primaryActive: Boolean = false

  override fun onCreate() {
    super.onCreate()
    collapsed = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(PREF_COLLAPSED, true)
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) return START_NOT_STICKY

    if (intent.action == ACTION_SET_SECONDARY || intent.action == ACTION_CLEAR_SECONDARY) {
      handleSecondaryCommand(intent)
      return START_NOT_STICKY
    }
    if (intent.action == ACTION_SET_TERTIARY || intent.action == ACTION_CLEAR_TERTIARY) {
      handleTertiaryCommand(intent)
      return START_NOT_STICKY
    }
    if (intent.action == ACTION_SET_SUPPORTIVE_ACTION || intent.action == ACTION_CLEAR_SUPPORTIVE_ACTION) {
      handleSupportiveActionCommand(intent)
      return START_NOT_STICKY
    }
    if (intent.action == ACTION_EXPAND_FLEXIBLE_DAY) {
      handleExpandFlexibleDayCommand()
      return START_NOT_STICKY
    }
    if (intent.action == ACTION_COLLAPSE_FLEXIBLE_DAY) {
      handleCollapseFlexibleDayCommand()
      return START_NOT_STICKY
    }
    primaryActive = true

    taskId = intent.getStringExtra(EXTRA_TASK_ID) ?: taskId
    title = intent.getStringExtra(EXTRA_TITLE) ?: title
    actionTitle = intent.getStringExtra(EXTRA_ACTION_TITLE) ?: title
    nextActionTitle = intent.getStringExtra(EXTRA_NEXT_ACTION_TITLE)
    showCompleteButton = intent.getBooleanExtra(EXTRA_SHOW_COMPLETE_BUTTON, false)
    anchorRemainingSeconds = intent.getDoubleExtra(EXTRA_REMAINING_SECONDS, anchorRemainingSeconds)
    paused = intent.getBooleanExtra(EXTRA_PAUSED, paused)
    overlayEnabled = intent.getBooleanExtra(EXTRA_OVERLAY_ENABLED, overlayEnabled)
    resting = intent.getBooleanExtra(EXTRA_RESTING, resting)
    nextScheduledTaskTitle = intent.getStringExtra(EXTRA_NEXT_SCHEDULED_TASK_TITLE)
    nextScheduledTaskTime = intent.getStringExtra(EXTRA_NEXT_SCHEDULED_TASK_TIME)
    nextScheduledTaskDurationMinutes = if (intent.hasExtra(EXTRA_NEXT_SCHEDULED_TASK_DURATION_MINUTES)) {
      intent.getIntExtra(EXTRA_NEXT_SCHEDULED_TASK_DURATION_MINUTES, 0)
    } else {
      null
    }
    nextScheduledTaskIsOverdue = intent.getBooleanExtra(EXTRA_NEXT_SCHEDULED_TASK_IS_OVERDUE, false)
    anchorEpochMs = System.currentTimeMillis()

    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))

    if (overlayEnabled && hasOverlayPermission()) {
      ensureOverlayAdded()
    } else {
      removeOverlayIfAdded()
    }

    stopTicking()
    if (!paused) startTicking()
    renderNow()

    return START_NOT_STICKY
  }

  override fun onDestroy() {
    stopTicking()
    stopSecondaryTicking()
    stopTertiaryTicking()
    removeOverlayIfAdded()
    super.onDestroy()
  }

  /**
   * Floating Timer Position/Touch Accessibility fix, Android Recovery
   * requirement: a rotation or a display-size/density change can
   * invalidate an already-showing overlay's position WITHOUT the
   * service restarting at all (onStartCommand never re-runs for this),
   * so the restore-time clamp alone isn't enough -- this re-clamps the
   * CURRENT position the moment the system reports the change, and
   * persists the correction immediately, same as the restore path.
   */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    val container = overlayContainer ?: return
    val params = overlayParams ?: return
    val wm = windowManager ?: return
    val (clampedX, clampedY) = clampToSafeArea(params.x, params.y, container.width, container.height)
    if (clampedX == params.x && clampedY == params.y) return
    params.x = clampedX
    params.y = clampedY
    try {
      wm.updateViewLayout(container, params)
    } catch (_: Exception) {
      return
    }
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putInt(PREF_X, clampedX)
      .putInt(PREF_Y, clampedY)
      .apply()
  }

  // --- ARC Addiction second line ----------------------------------------

  private fun handleSecondaryCommand(intent: Intent) {
    // Started via startForegroundService: startForeground must always run.
    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))
    if (intent.action == ACTION_SET_SECONDARY) {
      secondaryLabel = intent.getStringExtra(EXTRA_SECONDARY_LABEL)
      secondaryEndsAtMs = intent.getLongExtra(EXTRA_SECONDARY_ENDS_AT_MS, 0L)
    } else {
      secondaryLabel = null
      secondaryEndsAtMs = 0L
    }
    stopSecondaryTicking()
    val canDraw = overlayEnabled && hasOverlayPermission()
    if (!primaryActive && tertiaryLabel == null && (secondaryLabel == null || !canDraw)) {
      // Nothing else is showing: this service was only started for the
      // second line, which is being cleared or cannot be drawn -- never
      // leave an empty foreground service running.
      stopSelf()
      return
    }
    if (secondaryLabel != null && canDraw) ensureOverlayAdded()
    // Re-renders the (unchanged) primary state too, so a panel created here
    // shows the correct idle/task rows -- reads the task fields, never writes them.
    renderNow()
    renderSecondary()
    renderTertiary()
    if (secondaryLabel != null && secondaryRemainingSeconds() > 0.0) startSecondaryTicking()
  }

  private fun secondaryRemainingSeconds(): Double {
    return ((secondaryEndsAtMs - System.currentTimeMillis()) / 1000.0).coerceAtLeast(0.0)
  }

  private fun renderSecondary() {
    val view = secondaryTextView ?: return
    val label = secondaryLabel
    if (label == null) {
      view.visibility = View.GONE
      return
    }
    val remaining = secondaryRemainingSeconds()
    view.text = if (remaining > 0.0) "🌱 $label  ⏳ " + formatRemaining(remaining) else "🌱 $label  · זמן ההמתנה הסתיים"
    view.visibility = View.VISIBLE
  }

  private fun startSecondaryTicking() {
    val runnable = object : Runnable {
      override fun run() {
        renderSecondary()
        if (secondaryLabel != null && secondaryRemainingSeconds() > 0.0) handler.postDelayed(this, TICK_INTERVAL_MS)
      }
    }
    secondaryTickRunnable = runnable
    handler.postDelayed(runnable, TICK_INTERVAL_MS)
  }

  private fun stopSecondaryTicking() {
    secondaryTickRunnable?.let { handler.removeCallbacks(it) }
    secondaryTickRunnable = null
  }

  // --- Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8:
  // third independent line (short-action timer OR imagery timer) ------

  private fun handleTertiaryCommand(intent: Intent) {
    // Started via startForegroundService: startForeground must always run.
    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))
    if (intent.action == ACTION_SET_TERTIARY) {
      tertiaryLabel = intent.getStringExtra(EXTRA_TERTIARY_LABEL)
      tertiaryEndsAtMs = intent.getLongExtra(EXTRA_TERTIARY_ENDS_AT_MS, 0L)
    } else {
      tertiaryLabel = null
      tertiaryEndsAtMs = 0L
    }
    stopTertiaryTicking()
    val canDraw = overlayEnabled && hasOverlayPermission()
    if (!primaryActive && secondaryLabel == null && (tertiaryLabel == null || !canDraw)) {
      // Nothing else is showing: this service was only started for the
      // third line, which is being cleared or cannot be drawn -- never
      // leave an empty foreground service running.
      stopSelf()
      return
    }
    if (tertiaryLabel != null && canDraw) ensureOverlayAdded()
    renderNow()
    renderSecondary()
    renderTertiary()
    if (tertiaryLabel != null && tertiaryRemainingSeconds() > 0.0) startTertiaryTicking()
  }

  private fun tertiaryRemainingSeconds(): Double {
    return ((tertiaryEndsAtMs - System.currentTimeMillis()) / 1000.0).coerceAtLeast(0.0)
  }

  private fun renderTertiary() {
    val view = tertiaryTextView ?: return
    val label = tertiaryLabel
    if (label == null) {
      view.visibility = View.GONE
      tertiarySupportiveActionPauseResumeView?.visibility = View.GONE
      tertiarySupportiveActionFinishView?.visibility = View.GONE
      return
    }
    // Automatic Preference Learning task: while paused, the label
    // shows a static "מושהה" string, never a live countdown read off
    // tertiaryRemainingSeconds() -- the native ticking loop itself
    // stops scheduling further ticks while paused (see
    // startTertiaryTicking() below), so recomputing remaining time
    // here would otherwise show a value counting down past a frozen
    // endsAtMs the moment real wall-clock time keeps advancing.
    view.text = if (supportiveActionActive && supportiveActionPaused) {
      "🎯 $label  · מושהה"
    } else {
      val remaining = tertiaryRemainingSeconds()
      if (remaining > 0.0) "🎯 $label  ⏳ " + formatRemaining(remaining) else "🎯 $label  · הזמן הסתיים"
    }
    view.visibility = View.VISIBLE
    if (supportiveActionActive) {
      tertiarySupportiveActionPauseResumeView?.apply {
        text = if (supportiveActionPaused) "▶ המשך" else "⏸ השהה"
        visibility = View.VISIBLE
      }
      tertiarySupportiveActionFinishView?.visibility = View.VISIBLE
    } else {
      tertiarySupportiveActionPauseResumeView?.visibility = View.GONE
      tertiarySupportiveActionFinishView?.visibility = View.GONE
    }
  }

  private fun startTertiaryTicking() {
    val runnable = object : Runnable {
      override fun run() {
        renderTertiary()
        if (tertiaryLabel != null && !supportiveActionPaused && tertiaryRemainingSeconds() > 0.0) handler.postDelayed(this, TICK_INTERVAL_MS)
      }
    }
    tertiaryTickRunnable = runnable
    handler.postDelayed(runnable, TICK_INTERVAL_MS)
  }

  // --- Automatic Preference Learning task: ARC Feel's own supportive-
  // action timer, reusing the tertiary slot's own label/timer fields
  // (see ACTION_SET_SUPPORTIVE_ACTION's own doc above) ------------------

  private fun handleSupportiveActionCommand(intent: Intent) {
    // Started via startForegroundService: startForeground must always run.
    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))
    if (intent.action == ACTION_SET_SUPPORTIVE_ACTION) {
      tertiaryLabel = intent.getStringExtra(EXTRA_SUPPORTIVE_ACTION_LABEL)
      tertiaryEndsAtMs = intent.getLongExtra(EXTRA_SUPPORTIVE_ACTION_ENDS_AT_MS, 0L)
      supportiveActionActive = true
      supportiveActionPaused = intent.getBooleanExtra(EXTRA_SUPPORTIVE_ACTION_PAUSED, false)
    } else {
      tertiaryLabel = null
      tertiaryEndsAtMs = 0L
      supportiveActionActive = false
      supportiveActionPaused = false
    }
    stopTertiaryTicking()
    val canDraw = overlayEnabled && hasOverlayPermission()
    if (!primaryActive && secondaryLabel == null && (tertiaryLabel == null || !canDraw)) {
      // Nothing else is showing: this service was only started for the
      // supportive-action row, which is being cleared or cannot be
      // drawn -- never leave an empty foreground service running.
      stopSelf()
      return
    }
    if (tertiaryLabel != null && canDraw) ensureOverlayAdded()
    renderNow()
    renderSecondary()
    renderTertiary()
    if (tertiaryLabel != null && !supportiveActionPaused && tertiaryRemainingSeconds() > 0.0) startTertiaryTicking()
  }

  /**
   * Floating Overlay Restructure task, Stage 5 (Stage 6 updated the
   * expand side): thin callers of requestExpandFlexibleDay()/
   * setCollapsed() -- the single existing mechanism that already
   * toggles the overlay's own shown content, re-measures and re-clamps
   * the window. Reached both from JS (FloatingTimerOverlayModule's own
   * expandFlexibleDay(), kept for symmetry/testability) and directly
   * from the new main pill button's own touch handler below (no Intent
   * round-trip needed, same process).
   */
  private fun handleExpandFlexibleDayCommand() {
    // Started via startForegroundService: startForeground must always run.
    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))
    requestExpandFlexibleDay()
  }

  /**
   * Floating Overlay Restructure task, Stage 6: the ONE guarded entry
   * point for the main pill button's tap and the JS-reachable
   * expandFlexibleDay() bridge, so the collision rule below can never
   * be bypassed from either direction. Per the plan's own section 7
   * ("אין למנוע מצב שבו שני ממשקים צפים מכסים זה את זה"): while ARC's
   * own exercise timer (the secondary OR tertiary row -- an ARC
   * Addiction waiting timer, or a Need ARC/ARC Behaviour/ARC Feel
   * supportive-action timer) is active, opening anything else on top
   * of it would visually collide with -- and functionally interrupt --
   * whichever exercise is in progress, so this silently refuses (a
   * brief toast, never a crash/no feedback at all) instead.
   *
   * Safety rollback #1 (trainee report, reproduced twice: tapping this
   * button froze the cube so it couldn't be dragged, it then failed to
   * reappear even after toggling the overlay off and on, and a
   * phone-wide "buttons don't respond" glitch appeared at the same
   * moment -- unchanged even after removing the window-focus toggle
   * that was the leading theory, so the real cause is somewhere else
   * in embedding a live ReactSurface inside this Service's window, not
   * diagnosable further without real-device logs this environment has
   * no access to): this stopped calling setCollapsed(false) / embedding
   * the Flexible Day ReactSurface at all for one APK cycle, opening the
   * real app instead. The embedded-surface code
   * (ensureFlexibleDaySurfaceCreated, setCollapsed's own expand branch,
   * etc.) is left in place, unreached, for when the actual cause is
   * found.
   *
   * Safety rollback #2 (the trainee confirmed the freeze/glitch was
   * genuinely gone with rollback #1, but wanted the floating feel
   * back): rather than guess at the embedded-ReactSurface bug a third
   * time with no diagnostics available, the trainee's own explicit
   * choice was to switch to openFlexibleDayFloatingActivity() below --
   * a real Activity, Dialog-themed to look like a floating box, hosting
   * the surface via the SAME standard ReactActivity pipeline
   * MainActivity itself already uses for the whole rest of the app.
   */
  private fun requestExpandFlexibleDay() {
    if (isArcExerciseTimerActive()) {
      Toast.makeText(this, "תרגיל ARC פעיל כרגע", Toast.LENGTH_SHORT).show()
      return
    }
    openFlexibleDayFloatingActivity()
  }

  /** See requestExpandFlexibleDay()'s own "safety rollback #2" doc. Falls back to openFlexibleDayInApp() if the Activity genuinely can't be started (never leaves the trainee with no feedback at all). */
  private fun openFlexibleDayFloatingActivity() {
    val intent = Intent(this, FlexibleDayFloatingActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      openFlexibleDayInApp()
    }
  }

  /** Safety rollback #1's own fallback -- see requestExpandFlexibleDay()'s doc above. Also openFlexibleDayFloatingActivity()'s own last-resort fallback. */
  private fun openFlexibleDayInApp() {
    val openUri = if (taskId.isEmpty()) "archi://" else "archi://tasks/$taskId"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(openUri)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity to resolve to -- nothing more this side can do.
    }
  }

  private fun isArcExerciseTimerActive(): Boolean = secondaryLabel != null || tertiaryLabel != null

  /** The JS-reachable mirror of handleExpandFlexibleDayCommand() above -- the embedded surface's own "כווץ" button has no other way to reach this Service. */
  private fun handleCollapseFlexibleDayCommand() {
    startForeground(NOTIFICATION_ID, buildNotification(formatRemaining(currentRemainingSeconds())))
    setCollapsed(true)
  }

  /**
   * Bug fix (trainee report: "זה לא מופיע לי הטיימר הצף אחרי שאני
   * לוחץ על הכפתור" -- tapping the main pill button made the whole
   * overlay go visually blank instead of showing the Flexible Day
   * surface). Root cause: this function could silently bail out (no
   * ReactApplication/ReactHost, or createSurface()/start() throwing)
   * while its CALLER (setCollapsed) had ALREADY hidden pillRow on the
   * assumption the surface would take its place -- leaving the window
   * with nothing visible in it at all. Now returns whether it actually
   * succeeded, so the caller can revert instead of leaving that broken
   * in-between state, and every risky call is wrapped so a thrown
   * exception here can never crash this Service (which runs in the
   * SAME process as the main app).
   */
  private fun ensureFlexibleDaySurfaceCreated(container: LinearLayout): Boolean {
    if (flexibleDaySurface != null) return true
    return try {
      val app = application
      if (app !is ReactApplication) {
        Log.e(TAG, "ensureFlexibleDaySurfaceCreated: Application is not a ReactApplication")
        return false
      }
      // ReactApplication.reactHost is nullable in its interface declaration
      // even though MainApplication's own override never returns null --
      // this null-check is only to satisfy that nullable interface type,
      // never a sign the host might genuinely be absent while the app runs.
      val reactHost = app.reactHost
      if (reactHost == null) {
        Log.e(TAG, "ensureFlexibleDaySurfaceCreated: ReactHost is null")
        return false
      }
      val surface = reactHost.createSurface(this, "FlexibleDayFloatingRoot", Bundle())
      flexibleDaySurface = surface
      surface.start()
      val frame = FrameLayout(this)
      frame.visibility = View.GONE
      flexibleDaySurfaceContainer = frame
      container.addView(frame)
      surface.view?.let { frame.addView(it) }
      true
    } catch (error: Exception) {
      Log.e(TAG, "ensureFlexibleDaySurfaceCreated failed", error)
      flexibleDaySurface = null
      flexibleDaySurfaceContainer = null
      false
    }
  }

  private fun removeFlexibleDaySurfaceIfAdded() {
    val surface = flexibleDaySurface ?: return
    val view = surface.view
    if (view != null) {
      (view.parent as? ViewGroup)?.removeView(view)
    }
    surface.stop()
    surface.detach()
    flexibleDaySurface = null
    flexibleDaySurfaceContainer = null
  }

  private fun openArcFeelSupportiveActionPauseResume() {
    val now = System.currentTimeMillis()
    if (now - lastSupportiveActionPauseResumeTapAtMs < SUPPORTIVE_ACTION_PAUSE_RESUME_DEBOUNCE_MS) return
    lastSupportiveActionPauseResumeTapAtMs = now
    val command = if (supportiveActionPaused) "resume" else "pause"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://arc-feel?supportiveActionCommand=$command")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity -- nothing more this side can do.
    }
  }

  private fun openArcFeelSupportiveActionFinish() {
    val now = System.currentTimeMillis()
    if (now - lastSupportiveActionFinishTapAtMs < SUPPORTIVE_ACTION_FINISH_DEBOUNCE_MS) return
    lastSupportiveActionFinishTapAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://arc-feel?supportiveActionCommand=finish")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity -- nothing more this side can do.
    }
  }

  private fun stopTertiaryTicking() {
    tertiaryTickRunnable?.let { handler.removeCallbacks(it) }
    tertiaryTickRunnable = null
  }

  private fun openArcAddictionSession() {
    val now = System.currentTimeMillis()
    if (now - lastSecondaryTapAtMs < SECONDARY_TAP_DEBOUNCE_MS) return
    lastSecondaryTapAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://arc-addiction/session")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity -- nothing more this side can do.
    }
  }

  /**
   * Floating Overlay Restructure task, Stage 5: "+ הוסף מידע" -- opens
   * the new standalone 5-way picker (live/AddInfoChoiceScreen.tsx via
   * app/add-info-choice.tsx) directly, never the picker's own menu
   * inside this overlay window (per the spec's own section 4). taskId
   * (when a task is active) is carried the same way every other
   * task-aware deep link here already does, so the picker's own 5
   * destinations can return to it.
   */
  private fun openAddInfoChoice() {
    val now = System.currentTimeMillis()
    if (now - lastAddInfoChoiceTapAtMs < ADD_INFO_CHOICE_OPEN_DEBOUNCE_MS) return
    lastAddInfoChoiceTapAtMs = now
    val uri = if (taskId.isEmpty()) "archi://add-info-choice" else "archi://add-info-choice?taskId=$taskId"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity -- nothing more this side can do.
    }
  }

  /**
   * Floating Overlay Restructure task, Stage 5: "יש קושי" -- opens the
   * new standalone 3-way difficulty picker
   * (live/ArcDifficultyChoiceScreen.tsx via app/arc-difficulty-choice.tsx)
   * directly, same "never show the picker's own menu inside this
   * overlay window" rule as openAddInfoChoice() above. No taskId param:
   * that screen resolves "the relevant task" itself (today's real
   * schedule, not whatever task happens to be active in THIS overlay
   * instance), replacing both the former ARC Urge and ARC Act/Feel
   * pillRow buttons this stage removes.
   */
  private fun openArcDifficultyChoice() {
    val now = System.currentTimeMillis()
    if (now - lastArcDifficultyChoiceTapAtMs < ARC_DIFFICULTY_CHOICE_OPEN_DEBOUNCE_MS) return
    lastArcDifficultyChoiceTapAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://arc-difficulty-choice")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity -- nothing more this side can do.
    }
  }

  private fun hasOverlayPermission(): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) Settings.canDrawOverlays(this) else true
  }

  private fun currentRemainingSeconds(): Double {
    if (paused) return anchorRemainingSeconds
    val elapsedSeconds = (System.currentTimeMillis() - anchorEpochMs) / 1000.0
    return (anchorRemainingSeconds - elapsedSeconds).coerceAtLeast(0.0)
  }

  private fun startTicking() {
    val runnable = object : Runnable {
      override fun run() {
        renderNow()
        if (currentRemainingSeconds() > 0.0) {
          handler.postDelayed(this, TICK_INTERVAL_MS)
        }
      }
    }
    tickRunnable = runnable
    handler.postDelayed(runnable, TICK_INTERVAL_MS)
  }

  private fun stopTicking() {
    tickRunnable?.let { handler.removeCallbacks(it) }
    tickRunnable = null
  }

  private fun renderNow() {
    val remaining = currentRemainingSeconds()
    val text = formatRemaining(remaining)
    val isIdle = taskId.isEmpty()
    completeButtonView?.visibility = if (showCompleteButton) View.VISIBLE else View.GONE
    // Floating Overlay Restructure task, Stage 5: the new main pill
    // button's own text is recomputed on every render, same discipline
    // the former pillView already used -- collapsing/expanding itself
    // never goes through this function (see setCollapsed), so toggling
    // never races with a tick updating the button's content underneath.
    mainButtonView?.text = mainButtonSummaryText(remaining, isIdle)
    updateNotificationText(text)
  }

  /**
   * Floating Overlay Restructure task, Stage 5: the new main pill
   * button's own text -- replaces pillView's former pillSummaryText()
   * (same idle-state logic, byte-for-byte) and the old separate
   * current-task row's own timerTextView, folding BOTH into one line
   * per the spec's own section 1 ("שם המשימה הנוכחית, הטיימר שלה ושם
   * המשימה הבאה") and section 3 (idle: "הזמן שנותר עד המשימה הבאה
   * ושם המשימה הבאה"). Active/paused: actionTitle + glyph + countdown +
   * the next scheduled task's name (when there is one) -- the SAME
   * actionTitle/currentRemainingSeconds() computation the old
   * timerTextView already used, never re-derived. Idle: minutesUntilNextScheduledTask()
   * (a derived, non-ticking computation from nextScheduledTaskTime --
   * never a new timer mechanism) alongside the next task's name, or
   * just its name when minutes-until can't be computed (e.g. an overdue
   * task, where "time remaining" would be meaningless), or the plain
   * app name when nothing is scheduled at all.
   */
  private fun mainButtonSummaryText(remaining: Double, isIdle: Boolean): String {
    if (!isIdle) {
      val base = actionTitle.ifEmpty { title } + "  " + overlayGlyph(remaining) + " " + formatRemaining(remaining)
      return nextScheduledTaskTitle?.let { "$base · הבא: $it" } ?: base
    }
    val nextTitle = nextScheduledTaskTitle ?: return "ARCHI"
    if (nextScheduledTaskIsOverdue) return "⚠ $nextTitle"
    val minutesUntil = minutesUntilNextScheduledTask()
    return if (minutesUntil != null) "⏰ בעוד $minutesUntil דק' · $nextTitle" else "⏰ $nextTitle"
  }

  /**
   * Derives "how many whole minutes from now" out of nextScheduledTaskTime
   * (an "HH:MM" clock-time string, always for later today when
   * nextScheduledTaskIsOverdue is false -- the upstream resolver
   * (data/dailyPlan.ts) never reports a genuinely past time as
   * non-overdue) against the CURRENT wall-clock date/time -- a plain
   * derived computation recomputed fresh on every render/tick, never an
   * independent timer of its own (there is nothing to pause/resume/
   * persist here, unlike anchorEpochMs/anchorRemainingSeconds above).
   * Null when nextScheduledTaskTime is missing/unparseable or the
   * computed target has somehow already passed (never shown as a
   * negative/zero "minutes until").
   */
  private fun minutesUntilNextScheduledTask(): Int? {
    val time = nextScheduledTaskTime ?: return null
    val parts = time.split(":")
    if (parts.size != 2) return null
    val hour = parts[0].toIntOrNull() ?: return null
    val minute = parts[1].toIntOrNull() ?: return null
    val now = java.util.Calendar.getInstance()
    val target = java.util.Calendar.getInstance().apply {
      set(java.util.Calendar.HOUR_OF_DAY, hour)
      set(java.util.Calendar.MINUTE, minute)
      set(java.util.Calendar.SECOND, 0)
      set(java.util.Calendar.MILLISECOND, 0)
    }
    val diffMinutes = Math.ceil((target.timeInMillis - now.timeInMillis) / 60000.0).toInt()
    return if (diffMinutes > 0) diffMinutes else null
  }

  /**
   * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task,
   * sections 2+3: the unified panel's own "next scheduled task" line --
   * name, start time (if known) and planned duration (if known), or
   * the required empty-state text when nothing is scheduled. Shared
   * verbatim between both states (idle and active/paused), so the
   * trainee reads the exact same information regardless of which one
   * is currently showing.
   */
  private fun nextScheduledTaskSummaryLine(): String {
    val nextTitle = nextScheduledTaskTitle ?: return "אין משימה נוספת מתוכננת"
    val parts = mutableListOf(nextTitle)
    nextScheduledTaskTime?.let { parts.add(it) }
    nextScheduledTaskDurationMinutes?.let { parts.add("$it דק'") }
    // ARCHI -- Home-Screen Widget Sync task, section 4: an overdue next
    // task is never shown as a plain upcoming one -- "⚠ באיחור" is
    // appended as its own trailing part, same join convention as every
    // other optional part above, so this line never silently implies
    // the task is still ahead of schedule.
    if (nextScheduledTaskIsOverdue) parts.add("⚠ באיחור")
    return "המשימה הבאה: " + parts.joinToString(" · ")
  }

  private fun overlayGlyph(remaining: Double): String {
    if (remaining <= 0.0) return "✓" // ✓ -- time is up, waiting for the trainee's own next choice.
    return if (paused) "⏸" else "⏱" // ⏸ paused, ⏱ running.
  }

  private fun formatRemaining(remainingSeconds: Double): String {
    val total = Math.ceil(remainingSeconds.coerceAtLeast(0.0)).toInt()
    val minutes = total / 60
    val seconds = total % 60
    return String.format("%d:%02d", minutes, seconds)
  }

  // --- Ongoing notification (requirement 3) -------------------------------

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(NOTIFICATION_CHANNEL_ID) != null) return
    val channel = NotificationChannel(NOTIFICATION_CHANNEL_ID, "טיימר משימה פעיל", NotificationManager.IMPORTANCE_LOW)
    channel.setSound(null, null)
    channel.enableVibration(false)
    manager.createNotificationChannel(channel)
  }

  /**
   * Lock-Screen Timer task, requirement 1: the status word
   * (running/paused/resting), PLUS the next-scheduled-task line, are
   * ADDED to this exact same ongoing notification -- never a second,
   * separate notification/countdown mechanism. `remaining` (not just
   * the pre-formatted `remainingText`) is read fresh here too, purely
   * to decide the "הסתיים" (ended) status word -- the single
   * currentRemainingSeconds() anchor-based read every other display in
   * this service already uses, never a second countdown engine.
   */
  private fun statusWord(remaining: Double): String {
    // ARCHI -- Unified Floating Overlay & Mini ARC Improvements task:
    // the idle state (no current task at all) has no timer to report
    // on -- a dedicated status word, checked first, rather than
    // reporting a stale/zero countdown as "הסתיים" (which specifically
    // means "this task's own timer just finished," not "nothing is
    // running").
    if (taskId.isEmpty()) return "ממתין"
    if (remaining <= 0.0) return "הסתיים"
    if (resting) return "מנוחה"
    if (paused) return "מושהה"
    return "פעיל"
  }

  /** Null when there is nothing else scheduled today -- the notification simply omits this line, same "never invent an empty state" convention as the overlay's own nextActionTextView. */
  private fun nextScheduledTaskLine(): String? {
    val nextTitle = nextScheduledTaskTitle ?: return null
    val nextTime = nextScheduledTaskTime
    val base = if (nextTime != null) "המשימה הבאה: $nextTitle — $nextTime" else "המשימה הבאה: $nextTitle"
    // ARCHI -- Home-Screen Widget Sync task, section 4: the lock-screen
    // notification gets the SAME overdue flag as the overlay's own
    // next-task line -- never a surface that silently stays "on time".
    return if (nextScheduledTaskIsOverdue) "$base ⚠ באיחור" else base
  }

  private fun buildNotification(remainingText: String): Notification {
    ensureNotificationChannel()
    // ARCHI -- Unified Floating Overlay & Mini ARC Improvements task:
    // idle (no taskId at all) opens plain Home instead of a task that
    // doesn't exist -- the one existing deep-link scheme, same as every
    // other idle-state tap below.
    val openUri = if (taskId.isEmpty()) "archi://" else "archi://tasks/$taskId"
    val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(openUri)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    val pendingIntent = PendingIntent.getActivity(
      this,
      0,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, NOTIFICATION_CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val status = statusWord(currentRemainingSeconds())
    val collapsedText = if (taskId.isEmpty()) status else "$status · נותרו $remainingText"
    val nextLine = nextScheduledTaskLine()
    builder
      .setContentTitle(if (title.isNotEmpty()) title else "ARCHI")
      .setContentText(collapsedText)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(pendingIntent)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      // Lock-Screen Timer task, requirement 1 ("show the timer on the
      // lock screen, even before unlocking"): without this, Android's
      // own default (VISIBILITY_PRIVATE) already shows title+text on
      // most lock screens, but a device/user setting that hides
      // notification content on the lock screen would otherwise replace
      // it with a generic "content hidden" placeholder. VISIBILITY_PUBLIC
      // asks for the real content to show regardless -- the closest
      // supported behavior; exactly how a given OEM's lock screen (e.g.
      // Xiaomi/MIUI) actually renders it is outside this app's control,
      // never bypassed or forced past the user's own OS-level choice.
      .setVisibility(Notification.VISIBILITY_PUBLIC)
    if (nextLine != null) {
      builder.setStyle(Notification.BigTextStyle().bigText("$collapsedText\n$nextLine"))
    }
    return builder.build()
  }

  private fun updateNotificationText(remainingText: String) {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    try {
      manager.notify(NOTIFICATION_ID, buildNotification(remainingText))
    } catch (_: Exception) {
      // Best-effort -- the floating overlay (if shown) is still accurate either way.
    }
  }

  // --- Floating overlay (requirements 1+2+7) ------------------------------

  /**
   * Floating Timer Position/Touch Accessibility fix: the touchable
   * screen area, in the SAME coordinate space as WindowManager.LayoutParams.x/y
   * (top-left origin), with the status bar/nav bar/display cutout
   * already excluded. API 30+ asks WindowManager itself (the only
   * fully correct source, since it already matches whatever insets are
   * actually showing right now); below that there's no equivalent
   * query, so this falls back to the legacy display size plus a
   * best-effort status-bar-height resource lookup -- an approximation,
   * but still always SOME margin rather than none, which is what the
   * bug actually was.
   */
  private fun computeSafeAreaBounds(): Rect {
    val wm = windowManager ?: (getSystemService(Context.WINDOW_SERVICE) as WindowManager)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val metrics = wm.currentWindowMetrics
      val bounds = metrics.bounds
      val insets = metrics.windowInsets.getInsetsIgnoringVisibility(
        WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars() or WindowInsets.Type.displayCutout()
      )
      return Rect(
        bounds.left + insets.left,
        bounds.top + insets.top,
        bounds.right - insets.right,
        bounds.bottom - insets.bottom
      )
    }
    @Suppress("DEPRECATION")
    val display = wm.defaultDisplay
    val size = Point()
    @Suppress("DEPRECATION")
    display.getSize(size)
    val statusBarHeight = resources.getIdentifier("status_bar_height", "dimen", "android").let {
      if (it > 0) resources.getDimensionPixelSize(it) else (24 * resources.displayMetrics.density).toInt()
    }
    return Rect(0, statusBarHeight, size.x, size.y)
  }

  /**
   * Clamps a (x, y, width, height) rectangle so it lands ENTIRELY
   * inside the current safe area -- "move to the nearest valid
   * position" is exactly this: the closest point inside the bounds.
   * If the overlay itself is somehow wider/taller than the safe area
   * (shouldn't happen for this small a view, but a tiny/cut-down
   * display is possible), it's pinned to the safe area's own
   * top-left rather than left centered-but-still-overflowing.
   */
  private fun clampToSafeArea(x: Int, y: Int, width: Int, height: Int): Pair<Int, Int> {
    val safe = computeSafeAreaBounds()
    val maxX = (safe.right - width).coerceAtLeast(safe.left)
    val maxY = (safe.bottom - height).coerceAtLeast(safe.top)
    return Pair(x.coerceIn(safe.left, maxX), y.coerceIn(safe.top, maxY))
  }

  private fun ensureOverlayAdded() {
    if (overlayContainer != null) return // Requirement 7: never a second overlay view.
    try {
      val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
      windowManager = wm

      // ARCHI -- Consolidated Implementation Request, Part 11 ("Remove
      // standalone ARC"): the small "ARC" quick-button that used to sit
      // next to the timer inside the expanded cube's current-task row
      // is permanently unreachable -- openArcForTask() itself, and its
      // debounce state, are deliberately kept, unremoved, below -- never
      // wired to any tap target any more, same "never delete, just stop
      // reaching it" convention this app's own ARC step ids already use.
      // ARC Feel/Act/Urge-Only Floating Overlay task: the mood row and
      // urge row were removed the same way; openCheckIn() is kept the
      // same way too, both still fully reachable from every OTHER
      // existing entry point (Home's own cubes, the Android widget) --
      // only ever this overlay's own now-superseded buttons are gone.
      //
      // Unified Task Stages task, requirement 4: the overlay's own ✓
      // "Complete Action" button -- genuinely live, unlike the removed
      // buttons above -- shown only while showCompleteButton is true (a
      // task with a configured, still in-progress stage breakdown), now
      // sitting directly in the new 3-button pill row instead of its
      // own separate current-task row (removed -- see mainButtonView's
      // own doc on where its former text went).
      val completeView = TextView(this).apply {
        text = "✓"
        setBackgroundColor(Color.parseColor("#CCB8860B"))
        setTextColor(Color.WHITE)
        textSize = 14f
        setPadding(18, 10, 18, 10)
        visibility = if (showCompleteButton) View.VISIBLE else View.GONE
      }

      // --- Floating Overlay Restructure task, Stage 5: the new 3-button
      // pill -- "היום הגמיש" (main), "+ הוסף מידע", "יש קושי" -- replaces
      // the former pill/urge/act-now/need-arc-alert/next-task-section/
      // insight/question/arc-gym/positive-event/add-task/collapse rows.
      val mainButtonTextView = TextView(this).apply {
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor("#CC0A7EA4"))
        text = mainButtonSummaryText(currentRemainingSeconds(), taskId.isEmpty())
      }
      val addInfoButtonTextView = TextView(this).apply {
        text = "+ הוסף מידע"
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(QUICK_ACTION_BACKGROUND))
      }
      val arcDifficultyButtonTextView = TextView(this).apply {
        text = "יש קושי"
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(ARC_DIFFICULTY_CHOICE_BACKGROUND))
      }
      val pillRow = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        addView(mainButtonTextView)
        addView(addInfoButtonTextView)
        addView(arcDifficultyButtonTextView)
        addView(completeView)
      }

      // ARC Addiction second line: visible in BOTH collapsed mode and
      // while the Flexible Day surface is open -- it sits outside both,
      // GONE while inactive (preserved byte-for-byte, per the plan's
      // own section 7).
      val secondaryView = TextView(this).apply {
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(SECONDARY_BACKGROUND))
        visibility = View.GONE
      }

      // Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 8: a
      // third independent line -- Need ARC's own short-action timer, or
      // ARC Behaviour's own imagery/rehearsal timer (never both at
      // once) -- same "visible in both collapsed and expanded modes,
      // GONE while inactive" treatment as secondaryView right above,
      // its own distinct color so the two lines can never be confused
      // even if somehow both were ever non-null at once.
      val tertiaryView = TextView(this).apply {
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(TERTIARY_BACKGROUND))
        visibility = View.GONE
      }

      // Automatic Preference Learning task: the two extra, fully
      // interactive buttons for the supportive-action kind of the
      // tertiary row above -- GONE by default, shown only while
      // supportiveActionActive (set by renderTertiary()). Separate
      // sibling views (never sub-views of tertiaryView itself, which
      // stays a plain, non-tappable TextView for Need ARC's/ARC
      // Behaviour's own use of the same slot).
      val tertiarySupportiveActionPauseResumeTextView = TextView(this).apply {
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(TERTIARY_BACKGROUND))
        visibility = View.GONE
      }
      val tertiarySupportiveActionFinishTextView = TextView(this).apply {
        text = "✓ סיימתי"
        setTextColor(Color.WHITE)
        textSize = 12f
        setPadding(14, 8, 14, 8)
        setBackgroundColor(Color.parseColor(TERTIARY_BACKGROUND))
        visibility = View.GONE
      }

      val container = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        addView(pillRow)
        addView(secondaryView)
        addView(tertiaryView)
        addView(tertiarySupportiveActionPauseResumeTextView)
        addView(tertiarySupportiveActionFinishTextView)
      }
      // Floating Overlay Restructure task, Stage 5: exactly one of
      // pillRow / the Flexible Day surface is ever visible -- set
      // BEFORE the container is measured below, so the very first
      // measured/clamped size (and therefore the actual touchable
      // window size) already reflects whichever mode this trainee was
      // last in, never a one-frame flash of the wrong size. The surface
      // itself (flexibleDaySurfaceContainer) isn't created yet at this
      // point -- it's added as a plain child of `container` by
      // ensureFlexibleDaySurfaceCreated() below, only when restoring
      // into the already-expanded state.
      pillRow.visibility = if (collapsed) View.VISIBLE else View.GONE
      if (!collapsed) {
        // Bug fix: if restoring directly into the expanded state fails
        // to actually create the surface, fall back to collapsed (pill
        // visible) rather than starting with nothing shown at all --
        // see ensureFlexibleDaySurfaceCreated()'s own doc.
        if (ensureFlexibleDaySurfaceCreated(container)) {
          flexibleDaySurfaceContainer?.visibility = View.VISIBLE
        } else {
          collapsed = true
          getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(PREF_COLLAPSED, true).apply()
          pillRow.visibility = View.VISIBLE
        }
      }

      val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
      }
      // Bug fix (trainee report: expanding to the Flexible Day surface
      // made the cube freeze/stop responding to drag, the surface then
      // failed to come back even after toggling the overlay off and on,
      // and a phone-wide "buttons don't respond" glitch appeared at the
      // same moment): this window used to clear FLAG_NOT_FOCUSABLE while
      // expanded so the embedded surface could take window/keyboard
      // focus. A TYPE_APPLICATION_OVERLAY window taking input focus away
      // from whatever app is in the foreground is a known source of
      // exactly this kind of system-wide input wedge/freeze, especially
      // right as an async Fabric surface is still starting up. Per
      // Android's own docs, FLAG_NOT_FOCUSABLE only affects key/IME
      // focus, never touch delivery inside the window's own bounds --
      // so it was never actually required for tapping the surface's own
      // buttons, and is now always kept set, unconditionally.
      val baseFlags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
      val initialFlags = baseFlags
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        type,
        initialFlags,
        PixelFormat.TRANSLUCENT
      )
      params.gravity = Gravity.TOP or Gravity.START
      val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val savedX = prefs.getInt(PREF_X, 0)
      val savedY = prefs.getInt(PREF_Y, 200)
      // Floating Timer Position/Touch Accessibility fix, requirements
      // 1.1-1.4 + 2: measure the container's real size BEFORE it's
      // attached to WindowManager (no layout pass needed yet for a
      // WRAP_CONTENT view of plain TextViews), so the restored position
      // is clamped to the CURRENT safe area -- never shown even for one
      // frame at an inaccessible spot -- and the correction (if any) is
      // persisted immediately, so the trainee's own last manually
      // chosen position is only ever adjusted the minimum necessary and
      // that correction sticks (never re-drifts back to the stale,
      // invalid value on the next restore).
      container.measure(
        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED),
        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
      )
      val (clampedX, clampedY) = clampToSafeArea(savedX, savedY, container.measuredWidth, container.measuredHeight)
      params.x = clampedX
      params.y = clampedY
      if (clampedX != savedX || clampedY != savedY) {
        prefs.edit().putInt(PREF_X, clampedX).putInt(PREF_Y, clampedY).apply()
      }

      attachDragAndTapHandling(
        container,
        completeView,
        mainButtonTextView,
        addInfoButtonTextView,
        arcDifficultyButtonTextView,
        secondaryView,
        tertiarySupportiveActionPauseResumeTextView,
        tertiarySupportiveActionFinishTextView,
        params
      )

      wm.addView(container, params)
      overlayContainer = container
      completeButtonView = completeView
      pillRowView = pillRow
      mainButtonView = mainButtonTextView
      addInfoButtonView = addInfoButtonTextView
      arcDifficultyButtonView = arcDifficultyButtonTextView
      secondaryTextView = secondaryView
      tertiaryTextView = tertiaryView
      tertiarySupportiveActionPauseResumeView = tertiarySupportiveActionPauseResumeTextView
      tertiarySupportiveActionFinishView = tertiarySupportiveActionFinishTextView
      overlayParams = params
      renderSecondary()
      renderTertiary()
      // Bug fix: restoring directly into the already-expanded state
      // needs the same delayed re-layout setCollapsed() schedules on a
      // fresh expand -- see scheduleFlexibleDaySurfaceRelayout()'s own doc.
      if (!collapsed) scheduleFlexibleDaySurfaceRelayout()
      // Every other visibility (the ✓ button included) is set by
      // onStartCommand's own unconditional renderNow() call right after
      // this function returns -- never duplicated here. pillRow-vs-
      // flexibleDaySurfaceContainer is the one exception: it was already
      // set ABOVE, before measuring, and renderNow() never touches it
      // again (only setCollapsed does) -- collapsed/expanded is a user
      // choice, never something a tick/update silently reverts.
    } catch (_: Exception) {
      // Requirement 2: a denied/unavailable overlay permission (or any
      // OEM-specific restriction) must never block the regular timer --
      // the ongoing notification above already started successfully and
      // keeps working completely independently of this.
      overlayContainer = null
      secondaryTextView = null
      tertiaryTextView = null
      tertiarySupportiveActionPauseResumeView = null
      tertiarySupportiveActionFinishView = null
      completeButtonView = null
      pillRowView = null
      mainButtonView = null
      addInfoButtonView = null
      arcDifficultyButtonView = null
      overlayParams = null
    }
  }

  /**
   * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task:
   * a tappable child is no longer always a DIRECT child of the
   * container that owns the touch listener -- the unified panel nests
   * rows (moodRow, currentTaskRow, nextTaskSection) inside the outer
   * VERTICAL container -- so `childView.left/top` alone (relative to
   * its own immediate parent) is no longer the same as "relative to
   * the listener's own view," which is what every hit-test below
   * compares against `event.x`/`event.y`. This walks up the view tree
   * from `target` to `root`, summing each ancestor's own left/top, to
   * get a true root-relative rectangle regardless of nesting depth --
   * the exact same hit-testing OUTCOME the pre-existing single-level
   * checks already relied on, just correct now that the tree is
   * deeper. A GONE/INVISIBLE view is never a hit target, matching the
   * pre-existing `completeView.visibility == View.VISIBLE` guard.
   */
  private fun isPointInsideView(root: View, target: View, x: Float, y: Float): Boolean {
    if (target.visibility != View.VISIBLE) return false
    var left = 0
    var top = 0
    var current: View = target
    while (current !== root) {
      left += current.left
      top += current.top
      current = current.parent as? View ?: return false
    }
    return x >= left && x <= left + target.width && y >= top && y <= top + target.height
  }

  /**
   * Floating ARC button task: ONE touch listener on the whole container
   * handles dragging (requirement: "הטיימר והכפתור יוכלו לזוז יחד") --
   * no sub-view ever gets its own competing touch listener, which would
   * otherwise swallow the drag the moment a finger lands on it. Instead,
   * a plain tap (never a drag) is routed by hit-testing each button's
   * own bounds at ACTION_DOWN time, in priority order: ✓ (complete
   * stage), the secondary/tertiary/supportive-action rows (ARC's own
   * exercise timer -- visible in both pillRow/Flexible-Day-surface
   * states), then the new 3-button pill's own main/+add-info/difficulty
   * buttons, and finally -- anywhere else on the container (the
   * Flexible Day surface itself, when expanded, consumes its own
   * touches before they ever reach here) -- Task LIVE (a no-op while
   * idle, since openTaskLive() itself already guards on an empty
   * taskId). Dragging itself works identically regardless of which
   * content is currently showing, since it's still the same one
   * container/one set of LayoutParams either way.
   */
  private fun attachDragAndTapHandling(
    view: View,
    completeView: View,
    mainButtonView: View,
    addInfoButtonView: View,
    arcDifficultyButtonView: View,
    secondaryView: View,
    supportiveActionPauseResumeView: View,
    supportiveActionFinishView: View,
    params: WindowManager.LayoutParams
  ) {
    var initialX = 0
    var initialY = 0
    var initialTouchX = 0f
    var initialTouchY = 0f
    var moved = false
    var downOnCompleteButton = false
    var downOnMainButton = false
    var downOnAddInfoChoice = false
    var downOnArcDifficultyChoice = false
    var downOnSecondary = false
    var downOnSupportiveActionPauseResume = false
    var downOnSupportiveActionFinish = false

    view.setOnTouchListener { _, event ->
      val wm = windowManager ?: return@setOnTouchListener false
      when (event.action) {
        MotionEvent.ACTION_DOWN -> {
          initialX = params.x
          initialY = params.y
          initialTouchX = event.rawX
          initialTouchY = event.rawY
          moved = false
          downOnCompleteButton = isPointInsideView(view, completeView, event.x, event.y)
          downOnMainButton = isPointInsideView(view, mainButtonView, event.x, event.y)
          downOnAddInfoChoice = isPointInsideView(view, addInfoButtonView, event.x, event.y)
          downOnArcDifficultyChoice = isPointInsideView(view, arcDifficultyButtonView, event.x, event.y)
          downOnSecondary = isPointInsideView(view, secondaryView, event.x, event.y)
          downOnSupportiveActionPauseResume = isPointInsideView(view, supportiveActionPauseResumeView, event.x, event.y)
          downOnSupportiveActionFinish = isPointInsideView(view, supportiveActionFinishView, event.x, event.y)
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = (event.rawX - initialTouchX).toInt()
          val dy = (event.rawY - initialTouchY).toInt()
          if (Math.abs(dx) > DRAG_CLICK_THRESHOLD_PX || Math.abs(dy) > DRAG_CLICK_THRESHOLD_PX) moved = true
          // Floating Timer Position/Touch Accessibility fix: clamp the
          // LIVE drag position too, not just the restored one -- the
          // overlay (and both its buttons) can then never be dragged
          // off-screen, under the status bar, or behind the nav bar in
          // the first place, so whatever ACTION_UP saves below is
          // already guaranteed valid.
          val (clampedX, clampedY) = clampToSafeArea(initialX + dx, initialY + dy, view.width, view.height)
          params.x = clampedX
          params.y = clampedY
          try {
            wm.updateViewLayout(view, params)
          } catch (_: Exception) {
            // Requirement 7: a permission revoked mid-drag must never crash the host app.
          }
          true
        }
        MotionEvent.ACTION_UP -> {
          if (moved) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
              .putInt(PREF_X, params.x)
              .putInt(PREF_Y, params.y)
              .apply()
          } else if (downOnSecondary) {
            // ARC Addiction: ARC's own exercise timer -- preserved
            // byte-for-byte, checked before the pill's own buttons.
            openArcAddictionSession()
          } else if (downOnSupportiveActionPauseResume) {
            openArcFeelSupportiveActionPauseResume()
          } else if (downOnSupportiveActionFinish) {
            openArcFeelSupportiveActionFinish()
          } else if (downOnCompleteButton) {
            completeStageForTask()
          } else if (downOnMainButton) {
            // Floating Overlay Restructure task, Stage 5: "היום הגמיש" --
            // opens the embedded Flexible Day surface in place, exactly
            // like tapping the former pill used to expand the old panel.
            // Stage 6: routed through requestExpandFlexibleDay()'s own
            // collision guard, never setCollapsed(false) directly.
            requestExpandFlexibleDay()
          } else if (downOnAddInfoChoice) {
            openAddInfoChoice()
          } else if (downOnArcDifficultyChoice) {
            openArcDifficultyChoice()
          } else {
            openTaskLive()
          }
          true
        }
        MotionEvent.ACTION_CANCEL -> {
          // Robustness: a gesture the system aborts mid-way (e.g. an
          // interrupting system dialog) must never leave the next
          // ACTION_DOWN reading a stale `moved`/button-hit state --
          // ACTION_DOWN already resets all of these itself, but
          // handling CANCEL explicitly (rather than falling through to
          // `else -> false`) means this touch stream is fully consumed,
          // never partially handled by some other listener mid-drag.
          moved = false
          true
        }
        else -> false
      }
    }
  }

  /**
   * ARCHI -- Collapsible and Expandable Modes task: the ONE place that
   * switches between the pill and the full panel. "Collapsing must
   * never pause, reset or interrupt the task timer" -- this function
   * touches ONLY view visibility, the persisted collapsed flag, and the
   * container's own window position/size; it never reads or writes
   * taskId/anchorEpochMs/anchorRemainingSeconds/paused, never calls
   * stopTicking()/startTicking(), and never deep-links anywhere -- the
   * countdown (currentRemainingSeconds, driven by the SAME anchor it
   * always was) keeps advancing in memory and on the pill's own text
   * exactly as if nothing happened.
   *
   * Re-measuring and re-clamping here (not just on the next drag/restore)
   * matters most going collapsed -> expanded: the panel is now much
   * taller, and a position that was perfectly valid for the tiny pill
   * near the edge of the safe area could otherwise push the expanded
   * panel partly off-screen for one frame until something else happened
   * to reposition it.
   */
  private fun setCollapsed(value: Boolean) {
    if (collapsed == value) return
    collapsed = value
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(PREF_COLLAPSED, value).apply()
    pillRowView?.visibility = if (collapsed) View.VISIBLE else View.GONE
    val container = overlayContainer ?: return
    // Floating Overlay Restructure task, Stage 5: expanding now means
    // "show the embedded Flexible Day surface" instead of the former
    // expandedContentView -- lazily created on first expand (idempotent:
    // ensureFlexibleDaySurfaceCreated() is a no-op once already created),
    // same single mechanism the JS-reachable expandFlexibleDay()/
    // collapseFlexibleDay() bridge functions and the main pill button's
    // own tap now both funnel through.
    if (!collapsed) {
      // Bug fix: if the surface genuinely can't be created/started,
      // revert to collapsed instead of leaving the window with nothing
      // visible in it at all (pillRow already hidden above, surface
      // never shown) -- see ensureFlexibleDaySurfaceCreated()'s own doc.
      if (!ensureFlexibleDaySurfaceCreated(container)) {
        collapsed = true
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(PREF_COLLAPSED, true).apply()
        pillRowView?.visibility = View.VISIBLE
        Toast.makeText(this, "לא ניתן לפתוח את היום הגמיש כרגע", Toast.LENGTH_SHORT).show()
        return
      }
      flexibleDaySurfaceContainer?.visibility = View.VISIBLE
    } else {
      // Bug fix (trainee report: the floating pill disappears after a
      // while): previously collapsing only hid the embedded ReactSurface
      // (visibility = GONE) but left it running indefinitely for the rest
      // of the Service's lifetime, even while collapsed back to the pill.
      // Fully stop/detach it instead -- ensureFlexibleDaySurfaceCreated()
      // already recreates it cleanly from scratch on the next expand --
      // to reduce the overlay's standing resource footprint while idle,
      // which is more likely to be tolerated by OEM battery/background
      // management than a Service that keeps a live RN surface mounted
      // and subscribed indefinitely.
      removeFlexibleDaySurfaceIfAdded()
    }
    val params = overlayParams ?: return
    val wm = windowManager ?: return
    // Bug fix (trainee report: expanding froze the cube/stopped it from
    // responding to drag, broke it so it wouldn't come back after
    // toggling the overlay off and on, and triggered a phone-wide
    // "buttons don't respond" glitch at the same moment): this used to
    // clear FLAG_NOT_FOCUSABLE here while expanding and restore it while
    // collapsing, so the embedded Flexible Day surface's window could
    // take input focus. Taking focus away from whatever app is in the
    // foreground is a known source of exactly this kind of system-wide
    // input wedge -- and per Android's own docs FLAG_NOT_FOCUSABLE only
    // ever affects key/IME focus, never touch delivery inside the
    // window's own bounds, so it was never actually needed for tapping
    // the surface's own buttons. The flag is now left untouched here;
    // see ensureOverlayAdded()'s own doc for where it's set, always on.
    container.measure(
      View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED),
      View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
    )
    val (clampedX, clampedY) = clampToSafeArea(params.x, params.y, container.measuredWidth, container.measuredHeight)
    params.x = clampedX
    params.y = clampedY
    try {
      wm.updateViewLayout(container, params)
    } catch (_: Exception) {
      // Requirement 2: a denied/unavailable overlay permission must never crash the host app.
    }
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putInt(PREF_X, clampedX)
      .putInt(PREF_Y, clampedY)
      .apply()
    if (!collapsed) scheduleFlexibleDaySurfaceRelayout()
  }

  /**
   * Bug fix (trainee report: "אני לא יכול ללחוץ על הכפתורים של תכנון
   * הזמן"): the embedded ReactSurface renders its real content
   * asynchronously (createSurface()/start() return before Fabric has
   * actually mounted anything) -- a measure() taken immediately after
   * expanding can capture a too-small size for the window, registering
   * a WINDOW smaller than what later actually paints (FLAG_LAYOUT_NO_LIMITS
   * lets oversized content paint past that registered size, but touch
   * is still delivered only within it, so taps outside the stale small
   * registered area silently do nothing). One short-delayed re-measure/
   * re-layout, called both right after expanding (setCollapsed) and
   * right after restoring directly into an already-expanded state
   * (ensureOverlayAdded), picks up the real, now-rendered size --
   * harmless no-op if nothing changed, and skipped entirely once
   * collapsed again before it fires.
   */
  private fun scheduleFlexibleDaySurfaceRelayout() {
    handler.postDelayed({
      if (collapsed) return@postDelayed
      val liveContainer = overlayContainer ?: return@postDelayed
      val liveParams = overlayParams ?: return@postDelayed
      val liveWm = windowManager ?: return@postDelayed
      liveContainer.measure(
        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED),
        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
      )
      val (reClampedX, reClampedY) = clampToSafeArea(liveParams.x, liveParams.y, liveContainer.measuredWidth, liveContainer.measuredHeight)
      liveParams.x = reClampedX
      liveParams.y = reClampedY
      try {
        liveWm.updateViewLayout(liveContainer, liveParams)
      } catch (_: Exception) {
        // Window no longer attached -- nothing to re-layout.
      }
      getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        .putInt(PREF_X, reClampedX)
        .putInt(PREF_Y, reClampedY)
        .apply()
    }, FLEXIBLE_DAY_SURFACE_RELAYOUT_DELAY_MS)
  }


  private fun openTaskLive() {
    if (taskId.isEmpty()) return
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://tasks/$taskId")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity to resolve to -- nothing more this side can do.
    }
  }

  /**
   * Floating ARC button task: opens the app's own existing spontaneous-
   * ARC flow for the active task, deep-linking into Task LIVE with
   * needArc=1 -- live/ActiveTaskScreen.tsx is what actually pauses the
   * work timer (via its own existing handlePause()) and then forwards to
   * the task's existing ARC chooser (live/ArcWindowScreen.tsx), never
   * duplicated here. The debounce guards the one explicit requirement
   * this native side alone can enforce regardless of JS/app state: never
   * launching two ARC-open intents from two rapid taps.
   */
  private fun openArcForTask() {
    if (taskId.isEmpty()) return
    val now = System.currentTimeMillis()
    if (now - lastArcOpenAtMs < ARC_OPEN_DEBOUNCE_MS) return
    lastArcOpenAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://tasks/$taskId?needArc=1")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity to resolve to -- nothing more this side can do.
    }
  }

  /**
   * Unified Task Stages task, requirement 4: deep-links into Task LIVE
   * with completeStage=1 -- live/ActiveTaskScreen.tsx's own
   * handleCompleteStage (the SAME function the full screen's own ✓
   * button calls) does the actual completion/advance; never duplicated
   * here. Same source-level debounce convention as openArcForTask
   * above, for the same reason: a rapid double-tap must never fire two
   * completeStage deep-links.
   */
  private fun completeStageForTask() {
    if (taskId.isEmpty()) return
    val now = System.currentTimeMillis()
    if (now - lastCompleteStageAtMs < COMPLETE_STAGE_DEBOUNCE_MS) return
    lastCompleteStageAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://tasks/$taskId?completeStage=1")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity to resolve to -- nothing more this side can do.
    }
  }

  /**
   * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task,
   * sections 2+3+5: the mood row's own tap -- reuses the EXACT SAME
   * archi://check-in?choice=... deep link the Android Home Screen
   * Widget's own PendingIntents already use (app/check-in.tsx ->
   * data/emotionalCheckInRouting.ts's shared handleEmotionalCheckInChoice),
   * never a second decision layer: "😟 פחות טוב" -> choice=full_arc (now
   * opens the Mini-vs-Full-ARC choice screen, per that module's own
   * updated branch), "🙂 סבבה" -> choice=shortened_arc (Shortened ARC,
   * directly, unchanged), "😄 ישר למשימה" -> choice=next_task (the
   * existing "מעולה" behavior, relabeled). Available regardless of
   * taskId -- the shared routing module resolves its own target fresh
   * every time, so this never needs to know which state the panel is
   * currently in.
   */
  private fun openCheckIn(choice: String) {
    val now = System.currentTimeMillis()
    if (now - lastMoodTapAtMs < MOOD_TAP_DEBOUNCE_MS) return
    lastMoodTapAtMs = now
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("archi://check-in?choice=$choice")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
      startActivity(intent)
    } catch (_: Exception) {
      // No matching activity to resolve to -- nothing more this side can do.
    }
  }

  /**
   * ARCHI -- Unified Floating Overlay & Mini ARC Improvements task,
   * sections 2+3+4: "עבור למשימה הבאה" -- while a real task session is
   * active (running OR paused), deep-links into Task LIVE with
   * nextTask=1; live/ActiveTaskScreen.tsx's own existing handleNextTask()
   * (the SAME function its own "המשימה הבאה" button already calls) does
   * the actual pause-then-advance, never duplicated here. While idle
   * (no current task at all), there is nothing to advance FROM, so this
   * reuses the exact same choice=next_task deep link as "😄 ישר למשימה"
   * above -- intentionally the same destination, never a second
   * "what's next" decision.
   */

  private fun removeOverlayIfAdded() {
    val container = overlayContainer ?: return
    removeFlexibleDaySurfaceIfAdded()
    try {
      windowManager?.removeView(container)
    } catch (_: Exception) {
      // Already removed/detached -- nothing left to clean up.
    }
    overlayContainer = null
    completeButtonView = null
    pillRowView = null
    mainButtonView = null
    addInfoButtonView = null
    arcDifficultyButtonView = null
    secondaryTextView = null
    tertiaryTextView = null
    tertiarySupportiveActionPauseResumeView = null
    tertiarySupportiveActionFinishView = null
    overlayParams = null
  }
}
