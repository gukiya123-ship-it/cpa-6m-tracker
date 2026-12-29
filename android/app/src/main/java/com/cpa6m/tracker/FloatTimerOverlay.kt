package com.cpa6m.tracker

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/**
 * 다른 앱(인강·PDF 등) 위에 작게 떠 있는 알약형 미니 스톱워치 버튼.
 *  · 알약(과목·시간)을 짧게 누르면 시작/일시정지/재개 토글
 *  · [일시정지|재개|시작] 버튼 = 같은 토글, [종료] = 오늘 기록에 저장, [앱] = CPA 6M 앱 열기
 *  · 몸통을 끌면 위치 이동 (AppPrefs 에 저장)
 *  · SYSTEM_ALERT_WINDOW 권한이 있을 때만 표시된다
 */
class FloatTimerOverlay(
    private val ctx: Context,
    private val onToggle: () -> Unit,
    private val onStop: () -> Unit,
    private val onOpenApp: () -> Unit
) {
    private val wm = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val prefs = AppPrefs(ctx)

    private var root: LinearLayout? = null
    private var lp: WindowManager.LayoutParams? = null
    private var dot: View? = null
    private var subjView: TextView? = null
    private var timeView: TextView? = null
    private var toggleView: TextView? = null
    private var stopView: TextView? = null
    private var shown = false
    private var lastSig = ""

    fun show(show: Boolean) {
        if (show && !Settings.canDrawOverlays(ctx)) {
            show(false)
            return
        }
        if (show == shown) return
        if (show) addView() else removeView()
    }

    fun hide() = show(false)

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), ctx.resources.displayMetrics).toInt()

    private fun roundBg(color: Int, radiusDp: Int = 24, strokeColor: Int = 0): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(color)
            if (strokeColor != 0) setStroke(dp(1), strokeColor)
        }

    @SuppressLint("ClickableViewAccessibility")
    private fun addView() {
        if (root != null) return
        val pill = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(6), dp(6), dp(6))
            background = roundBg(0xF01B1E2A.toInt(), 26, 0x55FFFFFF)
            elevation = dp(8).toFloat()
        }

        dot = View(ctx)
        val dotSize = dp(8)
        pill.addView(dot, LinearLayout.LayoutParams(dotSize, dotSize).apply { rightMargin = dp(6) })

        subjView = TextView(ctx).apply {
            textSize = 12f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }
        pill.addView(subjView)

        timeView = TextView(ctx).apply {
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding(dp(6), 0, dp(8), 0)
            fontFeatureSettings = "tnum"
        }
        pill.addView(timeView)

        val padH = dp(7)
        val padV = dp(4)
        toggleView = TextView(ctx).apply {
            textSize = 11.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding(padH, padV, padH, padV)
            setOnClickListener { onToggle() }
        }
        pill.addView(toggleView)

        stopView = TextView(ctx).apply {
            text = "종료"
            textSize = 11.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#FFB4BC"))
            setPadding(padH, padV, dp(4), padV)
            setOnClickListener { onStop() }
        }
        pill.addView(stopView)

        val openView = TextView(ctx).apply {
            text = "앱"
            textSize = 11.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#C9D2E3"))
            setPadding(dp(5), padV, dp(4), padV)
            setOnClickListener { onOpenApp() }
        }
        pill.addView(openView)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            else
                @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = if (prefs.floatX >= 0) prefs.floatX else dp(10)
            y = if (prefs.floatY >= 0) prefs.floatY else dp(140)
        }

        pill.setOnClickListener { onToggle() }
        pill.setOnTouchListener(object : View.OnTouchListener {
            private var downRawX = 0f
            private var downRawY = 0f
            private var startX = 0
            private var startY = 0
            private var moved = false

            override fun onTouch(v: View, ev: MotionEvent): Boolean {
                val p = lp ?: return false
                when (ev.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        downRawX = ev.rawX
                        downRawY = ev.rawY
                        startX = p.x
                        startY = p.y
                        moved = false
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = ev.rawX - downRawX
                        val dy = ev.rawY - downRawY
                        if (Math.abs(dx) + Math.abs(dy) > dp(6)) moved = true
                        if (moved) {
                            p.x = (startX + dx.toInt()).coerceAtLeast(0)
                            p.y = (startY + dy.toInt()).coerceAtLeast(0)
                            try {
                                wm.updateViewLayout(v, p)
                            } catch (_: Exception) {
                            }
                        }
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        if (moved) {
                            prefs.floatX = p.x
                            prefs.floatY = p.y
                        } else if (ev.actionMasked == MotionEvent.ACTION_UP) {
                            v.performClick()
                        }
                        return true
                    }
                }
                return true
            }
        })

        try {
            wm.addView(pill, params)
            root = pill
            lp = params
            shown = true
            lastSig = ""
        } catch (e: Exception) {
            root = null
            lp = null
            shown = false
        }
    }

    private fun removeView() {
        val v = root ?: return
        try {
            wm.removeView(v)
        } catch (_: Exception) {
        }
        root = null
        lp = null
        shown = false
        lastSig = ""
    }

    /** 알림과 같은 상태를 알약에 반영한다 (초가 바뀔 때만 갱신) */
    fun update(st: TimerStatus, now: Long = System.currentTimeMillis()) {
        val v = root ?: return
        val elapsed = st.elapsedAt(now)
        val sig = st.running.toString() + "|" + st.subject + "|" + st.hasSession + "|" + (elapsed / 1000)
        if (sig == lastSig) return
        lastSig = sig

        val bright = FocusWatchService.subjectColorBright(st.subject)
        dot?.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(bright)
        }
        subjView?.text = FocusWatchService.subjectShort(st.subject)
        subjView?.setTextColor(bright)
        timeView?.text = FocusWatchService.fmtHMS(elapsed)
        toggleView?.text = when {
            st.running -> "일시정지"
            st.hasSession -> "재개"
            else -> "시작"
        }
        if (st.running) {
            toggleView?.background = roundBg(0x33FFFFFF, 14)
            toggleView?.setTextColor(Color.WHITE)
        } else {
            toggleView?.background = roundBg(bright, 14)
            toggleView?.setTextColor(Color.parseColor("#11131C"))
        }
        stopView?.visibility = if (st.hasSession) View.VISIBLE else View.GONE
        v.requestLayout()
    }
}
