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
 * 다른 앱(인강·PDF 등) 위에 크게 떠 있는 미니 스톱워치 카드 (v1.0.4: 2줄 카드로 확대).
 *  · 상단 줄: 상태 점 + 과목명(왼쪽) · 큰 타이머 숫자(오른쪽)
 *  · 하단 줄: [일시정지|재개|시작] · [종료] · [앱] 큼직한 버튼 3개
 *  · [일시정지|재개|시작] 버튼 = 토글, [종료] = 오늘 기록에 저장, [앱] = CPA 6M 앱 열기
 *  · 상단 줄(점·과목·시간)을 짧게 누르면 토글, 끌면 위치 이동 (AppPrefs 에 저장)
 *  · 카드 폭은 화면 폭의 90% (최대 420dp)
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
    private var openView: TextView? = null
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
        val dm = ctx.resources.displayMetrics
        // 화면 폭의 90% (최대 420dp) — 360dp 기기에서도 좌우 여백을 남기고 꽉 차게 보인다
        val cardW = (dm.widthPixels * 0.90f).toInt().coerceAtMost(dp(420))

        val card = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = roundBg(0xF01B1E2A.toInt(), 28, 0x55FFFFFF)
            elevation = dp(10).toFloat()
        }

        // ── 상단 줄: ● 과목 ........................ 큰 시간 ──
        val topRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        dot = View(ctx)
        val dotSize = dp(12)
        topRow.addView(dot, LinearLayout.LayoutParams(dotSize, dotSize).apply { rightMargin = dp(10) })

        subjView = TextView(ctx).apply {
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            includeFontPadding = false
        }
        topRow.addView(subjView)

        topRow.addView(View(ctx), LinearLayout.LayoutParams(0, dp(1), 1f))

        timeView = TextView(ctx).apply {
            textSize = 26f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding(dp(8), 0, 0, 0)
            fontFeatureSettings = "tnum"
            includeFontPadding = false
        }
        topRow.addView(timeView)

        card.addView(
            topRow,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(10)
            }
        )

        // ── 하단 줄: [일시정지/재개/시작] [종료] [앱] ──
        val bottomRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val padH = dp(8)
        val btnH = dp(48)
        val gap = dp(8)

        toggleView = TextView(ctx).apply {
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(padH, 0, padH, 0)
            setOnClickListener { onToggle() }
        }
        bottomRow.addView(
            toggleView,
            LinearLayout.LayoutParams(0, btnH, 1.5f).apply { rightMargin = gap }
        )

        stopView = TextView(ctx).apply {
            text = "종료"
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#FFD9DD"))
            gravity = Gravity.CENTER
            setPadding(padH, 0, padH, 0)
            background = roundBg(0x33FF6B81, 18)
            setOnClickListener { onStop() }
        }
        bottomRow.addView(
            stopView,
            LinearLayout.LayoutParams(0, btnH, 1f).apply { rightMargin = gap }
        )

        openView = TextView(ctx).apply {
            text = "앱"
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#DCE4F2"))
            gravity = Gravity.CENTER
            setPadding(padH, 0, padH, 0)
            background = roundBg(0x22FFFFFF, 18)
            setOnClickListener { onOpenApp() }
        }
        bottomRow.addView(
            openView,
            LinearLayout.LayoutParams(0, btnH, 0.9f)
        )

        card.addView(
            bottomRow,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        )

        val maxX = (dm.widthPixels - cardW).coerceAtLeast(0)
        val params = WindowManager.LayoutParams(
            cardW,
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
            x = (if (prefs.floatX >= 0) prefs.floatX else maxX / 2).coerceIn(0, maxX)
            y = if (prefs.floatY >= 0) prefs.floatY else dp(140)
        }

        card.setOnClickListener { onToggle() }
        card.setOnTouchListener(object : View.OnTouchListener {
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
                        if (Math.abs(dx) + Math.abs(dy) > dp(8)) moved = true
                        if (moved) {
                            val right = (dm.widthPixels - p.width).coerceAtLeast(0)
                            p.x = (startX + dx.toInt()).coerceIn(0, right)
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
            wm.addView(card, params)
            root = card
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

    /** 알림과 같은 상태를 카드에 반영한다 (초가 바뀔 때만 갱신) */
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
            toggleView?.background = roundBg(0x33FFFFFF, 18)
            toggleView?.setTextColor(Color.WHITE)
        } else {
            toggleView?.background = roundBg(bright, 18)
            toggleView?.setTextColor(Color.parseColor("#11131C"))
        }
        stopView?.visibility = if (st.hasSession) View.VISIBLE else View.GONE
        v.requestLayout()
    }
}
