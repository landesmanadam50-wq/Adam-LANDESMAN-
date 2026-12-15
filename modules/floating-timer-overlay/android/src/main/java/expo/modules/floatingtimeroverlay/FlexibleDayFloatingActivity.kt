package expo.modules.floatingtimeroverlay

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference

/**
 * Floating Overlay Restructure task, safety rollback #2 (trainee
 * reproduced a cube freeze + a phone-wide "buttons don't respond"
 * glitch TWICE, tied to embedding a live ReactSurface directly inside
 * OverlayService's own WindowManager overlay window -- not
 * diagnosable further without real-device logs this environment has
 * no access to; the trainee's own explicit choice, offered that exact
 * trade-off, was to switch to this far more standard mechanism):
 *
 * A real Activity, Dialog-themed (see Theme.FlexibleDayFloating in
 * res/values/styles.xml) so it LOOKS like a floating box over whatever
 * app the trainee was using, hosting the Flexible Day surface via the
 * EXACT SAME ReactActivity/ReactActivityDelegate pipeline MainActivity
 * itself uses for the whole rest of the app -- the single most
 * well-tested way to show RN content on Android in this project, since
 * it's literally how the app already launches every single time. No
 * manual WindowManager flags, no manual ReactSurface creation/
 * lifecycle, no second JS instance -- same already-running ReactHost.
 *
 * Declared in THIS module's own AndroidManifest.xml (never the app's
 * top-level one under android/app, which `expo prebuild` can
 * regenerate and so can never safely hold hand-written native
 * customization -- the same reason OverlayService itself lives here
 * and not there) with a unique taskAffinity + excludeFromRecents, so
 * it always opens as its own small, separate, non-cluttering task on
 * top of whichever app the trainee was using, and singleTask
 * launchMode so repeated taps on the pill's main button never stack
 * more than one instance.
 */
class FlexibleDayFloatingActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    // A large-but-not-edge-to-edge box, leaving a visible margin on
    // every side so the app underneath still visibly reads as "still
    // there, just covered for a moment" -- the whole point of a
    // floating-feeling screen rather than an ordinary full navigation.
    val metrics = resources.displayMetrics
    window?.setLayout((metrics.widthPixels * 0.94).toInt(), (metrics.heightPixels * 0.88).toInt())
    instanceRef = WeakReference(this)
  }

  override fun onDestroy() {
    if (instanceRef?.get() === this) instanceRef = null
    super.onDestroy()
  }

  /**
   * Returns the name of the main component registered from JavaScript.
   * The SAME "FlexibleDayFloatingRoot" AppRegistry name the project's
   * own index.js already registers (originally for the now-abandoned
   * embedded-ReactSurface path) -- reused as-is, since it is already
   * exactly the right, host-agnostic Flexible Day wrapper component;
   * only FlexibleDayFloatingRoot.tsx's own "כווץ" handler changes (see
   * its own doc), never this registration.
   */
  override fun getMainComponentName(): String = "FlexibleDayFloatingRoot"

  /**
   * A plain DefaultReactActivityDelegate -- NOT wrapped in Expo's own
   * ReactActivityDelegateWrapper the way MainActivity.kt is. That
   * wrapper lives in the top-level `expo` npm package's own Android
   * project, which itself depends on THIS module (to autolink/register
   * it) -- a compile dependency the other way around (this module on
   * `:expo`) is a genuine Gradle circular dependency, confirmed by a
   * failed build attempt. FlexibleDayFloatingView never needs an
   * Activity-result/permission-result hook from any OTHER Expo module
   * (camera, image picker, etc.), so this plain delegate -- the exact
   * same one a non-Expo React Native app's own MainActivity would use
   * -- is both sufficient and the only option that avoids the cycle.
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  companion object {
    private var instanceRef: WeakReference<FlexibleDayFloatingActivity>? = null

    /**
     * Called from FloatingTimerOverlayModule's finishFlexibleDayFloatingActivity()
     * bridge -- the embedded Flexible Day surface's own "כווץ" button
     * has no other way to close this Activity (it is a separate
     * AppRegistry root, not part of expo-router's own navigator, so
     * `router.back()` doesn't apply here). A no-op if nothing is
     * currently showing (e.g. the trainee already pressed the device
     * back button, or the Activity was never opened).
     */
    fun finishIfShowing() {
      instanceRef?.get()?.finish()
    }
  }
}
