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
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/**
 * 다른 앱(인강·PDF 등) 위에 작게 떠 있는 원형 플로팅 미니 스톱워치 버튼 (v1.0.6: 44dp 원형).
 *  · 평소(대기·측정·일시정지) 크기는 항상 44dp × 44dp 원형 — 앱 안 '감시' 버튼과 같은 크기
 *  · 반투명 어두운 원형 배경 + 얇은 테두리, 가운데에 과목 약칭 2글자(감사·원가·잼관·중급·공부)
 *  · 측정 중이면 과목 색 테두리(2dp)와 은은한 과목 색 배경, 일시정지면 흐린 테두리·흐린 글자
 *  · 짧게 누르면 옆에 작은 컨트롤([일시정지|재개|시작] · [종료] · [앱] + 시간)을 펼치고, 다시 누르면 접는다
 *  · 끌면 위치 이동, 놓으면 가까운 화면 가장자리(왼쪽/오른쪽)로 스냅 (AppPrefs 에 저장)
 *  · SYSTEM_ALERT_WINDOW 권한이 있을 때만 표시된다
 */
class FloatTimerOverlay(
    private val ctx: Context,
    private val onToggle: () -> Unit,
    private val onStop: () -> Unit,
    private val onOpenApp: () -> Unit
) {
    private companion object {
        const val BTN_DP = 44
        const val POPUP_W_DP = 176
        const val POPUP_H_DP = 86
        const val POPUP_GAP_DP = 8
    }

    private val wm = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val prefs = AppPrefs(ctx)

    private var root: FrameLayout? = null
    private var label: TextView? = null
    private var lp: WindowManager.LayoutParams? = null
    private var shown = false
    private var lastSig = ""

    // 펼친 컨트롤 팝업 (별도 오버레이 창)
    private var popup: LinearLayout? = null
    private var popupLp: WindowManager.LayoutParams? = null
    private var popupSubject: TextView? = null
    private var popupTime: TextView? = null
    private var popupToggle: TextView? = null
    private var popupStop: TextView? = null
    private var popupOpen: TextView? = null
    private var popupShown = false
    private var lastStatus: TimerStatus? = null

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

    private fun roundBg(color: Int, radiusDp: Int, strokeColor: Int = 0, strokeDp: Int = 1): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(color)
            if (strokeColor != 0) setStroke(dp(strokeDp), strokeColor)
        }

    private fun circleBg(color: Int, strokeColor: Int, strokeDp: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(color)
            setStroke(dp(strokeDp), strokeColor)
        }

    /** 어두운 기본 배경(0x1B1E2A)에 과목 색을 살짝 섞는다 */
    private fun tintedDark(bright: Int, amount: Float = 0.24f, alpha: Int = 0xD9): Int {
        val r = (Color.red(bright) * amount + 0x1B * (1 - amount)).toInt().coerceIn(0, 255)
        val g = (Color.green(bright) * amount + 0x1E * (1 - amount)).toInt().coerceIn(0, 255)
        val b = (Color.blue(bright) * amount + 0x2A * (1 - amount)).toInt().coerceIn(0, 255)
        return Color.argb(alpha, r, g, b)
    }

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else
            @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

    @SuppressLint("ClickableViewAccessibility")
    private fun addView() {
        if (root != null) return
        val dm = ctx.resources.displayMetrics
        val size = dp(BTN_DP)

        val btn = TextView(ctx).apply {
            textSize = 11f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            includeFontPadding = false
            background = circleBg(0xD91B1E2A.toInt(), 0x66FFFFFF, 1)
            elevation = dp(6).toFloat()
            alpha = 0.94f
        }
        label = btn

        val container = FrameLayout(ctx).apply {
            addView(btn, FrameLayout.LayoutParams(size, size))
        }

        val maxX = (dm.widthPixels - size).coerceAtLeast(0)
        val maxY = (dm.heightPixels - size).coerceAtLeast(0)
        // 저장된 X좌표(이전 버전의 가운데 위치 포함)는 가까운 좌/우 가장자리로 스냅, 없으면 오른쪽 가장자리 기본
        val startX = if (prefs.floatX >= 0) {
            if (prefs.floatX + size / 2 < dm.widthPixels / 2) 0 else maxX
        } else maxX
        val startY = if (prefs.floatY >= 0) prefs.floatY.coerceIn(0, maxY)
        else (dm.heightPixels * 0.45f).toInt().coerceIn(0, maxY)

        val params = WindowManager.LayoutParams(
            size,
            size,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = startX
            y = startY
        }

        container.setOnClickListener { togglePopup() }
        container.setOnTouchListener(object : View.OnTouchListener {
            private var downRawX = 0f
            private var downRawY = 0f
            private var dragStartX = 0
            private var dragStartY = 0
            private var moved = false

            override fun onTouch(v: View, ev: MotionEvent): Boolean {
                val p = lp ?: return false
                when (ev.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        downRawX = ev.rawX
                        downRawY = ev.rawY
                        dragStartX = p.x
                        dragStartY = p.y
                        moved = false
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = ev.rawX - downRawX
                        val dy = ev.rawY - downRawY
                        if (!moved && Math.abs(dx) + Math.abs(dy) > dp(8)) {
                            moved = true
                            closePopup()
                        }
                        if (moved) {
                            val right = (dm.widthPixels - p.width).coerceAtLeast(0)
                            val bottom = (dm.heightPixels - p.height).coerceAtLeast(0)
                            p.x = (dragStartX + dx.toInt()).coerceIn(0, right)
                            p.y = (dragStartY + dy.toInt()).coerceIn(0, bottom)
                            try {
                                wm.updateViewLayout(v, p)
                            } catch (_: Exception) {
                            }
                        }
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        if (moved) {
                            // 화면 가장자리 스냅 (왼쪽/오른쪽)
                            val right = (dm.widthPixels - p.width).coerceAtLeast(0)
                            val bottom = (dm.heightPixels - p.height).coerceAtLeast(0)
                            p.x = if (p.x + p.width / 2 < dm.widthPixels / 2) 0 else right
                            p.y = p.y.coerceIn(0, bottom)
                            try {
                                wm.updateViewLayout(v, p)
                            } catch (_: Exception) {
                            }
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
            wm.addView(container, params)
            root = container
            lp = params
            shown = true
            lastSig = ""
        } catch (e: Exception) {
            root = null
            lp = null
            shown = false
            closePopup()
        }
    }

    private fun removeView() {
        closePopup()
        val v = root ?: return
        try {
            wm.removeView(v)
        } catch (_: Exception) {
        }
        root = null
        label = null
        lp = null
        shown = false
        lastSig = ""
    }

    /* ---------- 펼친 컨트롤 팝업 ---------- */

    private fun togglePopup() {
        if (popupShown) closePopup() else openPopup()
    }

    private fun openPopup() {
        if (popup != null) return
        val p = lp ?: return
        val dm = ctx.resources.displayMetrics
        val popupW = dp(POPUP_W_DP)
        val popupH = dp(POPUP_H_DP)
        val gap = dp(POPUP_GAP_DP)
        val size = dp(BTN_DP)

        val card = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = roundBg(0xF21B1E2A.toInt(), 20, 0x66FFFFFF)
            elevation = dp(10).toFloat()
        }

        val head = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        popupSubject = TextView(ctx).apply {
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            includeFontPadding = false
        }
        head.addView(popupSubject, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        popupTime = TextView(ctx).apply {
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            fontFeatureSettings = "tnum"
            includeFontPadding = false
            setPadding(dp(8), 0, 0, 0)
        }
        head.addView(popupTime)
        card.addView(
            head,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(8)
            }
        )

        val row = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val btnH = dp(36)

        popupToggle = TextView(ctx).apply {
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = roundBg(0x33FFFFFF, 12)
            setOnClickListener {
                onToggle()
                refreshPopup()
            }
        }
        row.addView(
            popupToggle,
            LinearLayout.LayoutParams(0, btnH, 1.4f).apply { rightMargin = dp(6) }
        )

        popupStop = TextView(ctx).apply {
            text = "종료"
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#FFD9DD"))
            gravity = Gravity.CENTER
            background = roundBg(0x33FF6B81, 12)
            setOnClickListener {
                onStop()
                closePopup()
            }
        }
        row.addView(
            popupStop,
            LinearLayout.LayoutParams(0, btnH, 1f).apply { rightMargin = dp(6) }
        )

        popupOpen = TextView(ctx).apply {
            text = "앱"
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#DCE4F2"))
            gravity = Gravity.CENTER
            background = roundBg(0x22FFFFFF, 12)
            setOnClickListener {
                onOpenApp()
                closePopup()
            }
        }
        row.addView(popupOpen, LinearLayout.LayoutParams(0, btnH, 0.9f))

        card.addView(
            row,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        )

        // 원이 오른쪽 가장자리에 있으면 팝업은 왼쪽으로, 왼쪽 가장자리면 오른쪽으로 펼친다
        val maxX = (dm.widthPixels - popupW).coerceAtLeast(0)
        val maxY = (dm.heightPixels - popupH).coerceAtLeast(0)
        val onRight = p.x + size / 2 >= dm.widthPixels / 2
        val px = if (onRight) p.x - popupW - gap else p.x + size + gap
        val py = p.y + size / 2 - popupH / 2

        val params = WindowManager.LayoutParams(
            popupW,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = px.coerceIn(0, maxX)
            y = py.coerceIn(0, maxY)
        }

        try {
            wm.addView(card, params)
            popup = card
            popupLp = params
            popupShown = true
            refreshPopup()
        } catch (e: Exception) {
            popup = null
            popupLp = null
            popupShown = false
            popupSubject = null
            popupTime = null
            popupToggle = null
            popupStop = null
            popupOpen = null
        }
    }

    private fun closePopup() {
        val v = popup ?: return
        try {
            wm.removeView(v)
        } catch (_: Exception) {
        }
        popup = null
        popupLp = null
        popupSubject = null
        popupTime = null
        popupToggle = null
        popupStop = null
        popupOpen = null
        popupShown = false
    }

    private fun refreshPopup() {
        val st = lastStatus ?: return
        val bright = FocusWatchService.subjectColorBright(st.subject)
        popupSubject?.text = FocusWatchService.subjectShort(st.subject)
        popupSubject?.setTextColor(bright)
        popupTime?.text = FocusWatchService.fmtHMS(st.elapsedAt(System.currentTimeMillis()))
        popupToggle?.text = when {
            st.running -> "일시정지"
            st.hasSession -> "재개"
            else -> "시작"
        }
        if (st.running) {
            popupToggle?.background = roundBg(0x33FFFFFF, 12)
            popupToggle?.setTextColor(Color.WHITE)
        } else {
            popupToggle?.background = roundBg(bright, 12)
            popupToggle?.setTextColor(Color.parseColor("#11131C"))
        }
        popupStop?.visibility = if (st.hasSession) View.VISIBLE else View.GONE
    }

    /** 알림과 같은 상태를 44dp 원형 버튼(과 팝업)에 반영한다 (초가 바뀔 때만 갱신) */
    fun update(st: TimerStatus, now: Long = System.currentTimeMillis()) {
        lastStatus = st
        val v = root ?: return
        val elapsed = st.elapsedAt(now)
        val sig = st.running.toString() + "|" + st.subject + "|" + st.hasSession + "|" + (elapsed / 1000)
        if (sig == lastSig) return
        lastSig = sig

        val bright = FocusWatchService.subjectColorBright(st.subject)
        label?.text = FocusWatchService.subjectShort(st.subject)
        label?.setTextColor(if (st.hasSession && !st.running) 0xCCFFFFFF.toInt() else Color.WHITE)
        // 측정 중: 과목 색 2dp 테두리 + 살짝 물든 배경 / 일시정지: 흐린 테두리 / 대기: 기본 테두리
        val stroke = when {
            st.running -> bright
            st.hasSession -> 0x99FFFFFF.toInt()
            else -> 0x66FFFFFF.toInt()
        }
        val strokeDp = if (st.running) 2 else 1
        val fill = if (st.running) tintedDark(bright) else 0xD91B1E2A.toInt()
        label?.background = circleBg(fill, stroke, strokeDp)
        if (popupShown) refreshPopup()
        v.requestLayout()
    }
}
