package expo.modules.daymatekeyboard

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.view.ViewTreeObserver
import android.view.WindowManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

class DayMateKeyboardModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DayMateKeyboard")
    View(KeyboardInsetsView::class) {
      Events("onKeyboardInsetChange")
    }
  }
}

/** Measures the part of this frame covered by its own window's keyboard. */
class KeyboardInsetsView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onKeyboardInsetChange by EventDispatcher()
  private val layoutListener = ViewTreeObserver.OnGlobalLayoutListener { reportInset() }
  private val location = IntArray(2)
  private val visibleFrame = Rect()
  private var lastInset = -1

  init {
    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      // Read root insets rather than the possibly consumed child insets.
      post { reportInset() }
      insets
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    lastInset = -1
    viewTreeObserver.addOnGlobalLayoutListener(layoutListener)
    ViewCompat.requestApplyInsets(this)
    post { reportInset() }
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnGlobalLayoutListener(layoutListener)
    super.onDetachedFromWindow()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    post { reportInset() }
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    reportInset()
  }

  private fun reportInset() {
    if (!isAttachedToWindow || height <= 0) return
    val insets = ViewCompat.getRootWindowInsets(this)
    var overlap = 0
    if (hasWindowFocus() && insets?.isVisible(WindowInsetsCompat.Type.ime()) == true) {
      getLocationOnScreen(location)
      val keyboardTop = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        windowManager.currentWindowMetrics.bounds.bottom - insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      } else {
        getWindowVisibleDisplayFrame(visibleFrame)
        visibleFrame.bottom
      }
      overlap = (location[1] + height - keyboardTop).coerceIn(0, height)
    }
    if (overlap == lastInset) return
    lastInset = overlap
    onKeyboardInsetChange(mapOf("height" to overlap / resources.displayMetrics.density))
  }
}
