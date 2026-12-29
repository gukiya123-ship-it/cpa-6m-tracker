package com.cpa6m.tracker

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.content.ContextCompat

/**
 * 홈 화면 상시 스톱워치 위젯(AppWidgetProvider).
 *
 *  · 과목 배지(감사·원가·잼관·중급) + 과목 색
 *  · 측정 중에는 Chronometer 로 초 단위 실시간 카운트, 일시정지·대기 중에는 정적 HH:MM:SS
 *  · 상태(측정 중 / 일시정지 / 대기 중) + 오늘 총 공부시간(네이티브 미러 기준)
 *  · 버튼: 시작 / 일시정지 / 재개 / 종료 — 모두 FocusWatchService 로 보내 앱 안팎의 컨트롤
 *    (알림바·퀵세팅 타일·플로팅 미니 타이머)과 같은 TimerController 로직·pendingTimerOps 큐를 탄다.
 *  · 과목 배지 탭: 대기·일시정지 중이면 다음 과목으로 순환, 측정 중이면 앱 열기
 *  · 카드·시간 영역 탭: MainActivity 실행
 *  · 4×2(전체) / 4×1(컴팩트) 두 레이아웃을 위젯 높이(options)에 맞춰 고른다.
 */
class TimerWidgetProvider : AppWidgetProvider() {

    companion object {
        const val ACTION_WIDGET_REFRESH = "com.cpa6m.tracker.action.WIDGET_REFRESH"

        private const val REQ_OPEN_APP = 100
        private const val REQ_START = 101
        private const val REQ_PAUSE = 102
        private const val REQ_RESUME = 103
        private const val REQ_STOP = 104
        private const val REQ_CYCLE_SUBJECT = 105

        /** 이 높이(dp)보다 낮으면 4×1 컴팩트 레이아웃을 쓴다 (전체 레이아웃은 약 107dp 필요) */
        private const val COMPACT_HEIGHT_DP = 96

        /** 마지막으로 위젯에 밀어 넣은 상태 서명 — 같은 상태면 다시 그리지 않는다 */
        @Volatile
        private var lastSig: String = ""

        fun updateIfChanged(context: Context) {
            try {
                val st = TimerController.mirrorStatus(AppPrefs(context))
                val sig = currentSig(context, st)
                if (sig == lastSig) return
                updateAll(context)
            } catch (_: Exception) {
            }
        }

        fun updateAll(context: Context) {
            try {
                val mgr = AppWidgetManager.getInstance(context)
                val ids = mgr.getAppWidgetIds(ComponentName(context, TimerWidgetProvider::class.java))
                val st = TimerController.mirrorStatus(AppPrefs(context))
                lastSig = currentSig(context, st)
                if (ids.isEmpty()) return
                for (id in ids) {
                    mgr.updateAppWidget(id, buildViews(context, mgr.getAppWidgetOptions(id), st))
                }
            } catch (_: Exception) {
            }
        }

        /** 홈 화면에 위젯 고정 요청(Android 8+ · 런처가 지원할 때). 성공 시 true */
        fun requestPin(context: Context): Boolean {
            return try {
                val mgr = AppWidgetManager.getInstance(context)
                if (mgr.isRequestPinAppWidgetSupported) {
                    mgr.requestPinAppWidget(ComponentName(context, TimerWidgetProvider::class.java), null, null)
                } else {
                    false
                }
            } catch (_: Exception) {
                false
            }
        }

        fun statusSignature(st: TimerStatus, now: Long = System.currentTimeMillis()): String {
            val sec = if (st.running) 0L else st.elapsedAt(now) / 1000
            return listOf(st.running, st.subject, st.hasSession, sec, st.todaySec).joinToString("|")
        }

        /** 상태 서명 + 다크 모드 여부 — 테마가 바뀌어도 다시 그리도록 */
        private fun currentSig(context: Context, st: TimerStatus, now: Long = System.currentTimeMillis()): String {
            val dark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            return statusSignature(st, now) + "|" + if (dark) "d" else "l"
        }

        /** 오늘 총 공부시간 표시 (0m / 45m / 2h / 2h 15m) */
        fun fmtToday(sec: Long): String {
            val s = sec.coerceAtLeast(0)
            val h = s / 3600
            val m = (s % 3600) / 60
            return when {
                h > 0 && m > 0 -> "${h}h ${m}m"
                h > 0 -> "${h}h"
                else -> "${m}m"
            }
        }

        private fun isCompact(context: Context, options: Bundle?): Boolean {
            if (options == null) return false
            val minH = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
            val maxH = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
            if (minH <= 0 && maxH <= 0) return false
            val landscape = context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
            // 옵션의 MIN/MAX 높이는 회전 방향에 따라 달라진다(세로일 때 큰 값이 현재 높이).
            val h = when {
                minH > 0 && maxH > 0 -> if (landscape) minH else maxH
                maxH > 0 -> maxH
                else -> minH
            }
            return h < COMPACT_HEIGHT_DP
        }

        private fun subjectAccentColorRes(subject: String): Int = when (subject) {
            "cost" -> R.color.widget_subject_cost
            "fin" -> R.color.widget_subject_fin
            "adv" -> R.color.widget_subject_adv
            else -> R.color.widget_subject_audit
        }

        private fun subjectBadgeRes(subject: String): Int = when (subject) {
            "cost" -> R.drawable.widget_badge_cost
            "fin" -> R.drawable.widget_badge_fin
            "adv" -> R.drawable.widget_badge_adv
            else -> R.drawable.widget_badge_audit
        }

        private fun subjectButtonRes(subject: String): Int = when (subject) {
            "cost" -> R.drawable.widget_btn_cost
            "fin" -> R.drawable.widget_btn_fin
            "adv" -> R.drawable.widget_btn_adv
            else -> R.drawable.widget_btn_audit
        }

        private fun servicePending(context: Context, action: String, requestCode: Int): PendingIntent =
            PendingIntent.getForegroundService(
                context,
                requestCode,
                Intent(context, FocusWatchService::class.java).setAction(action),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        private fun openAppPending(context: Context): PendingIntent =
            PendingIntent.getActivity(
                context,
                REQ_OPEN_APP,
                Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        private fun buildViews(context: Context, options: Bundle?, st: TimerStatus): RemoteViews {
            val now = System.currentTimeMillis()
            val compact = isCompact(context, options)
            val layout = if (compact) R.layout.widget_timer_compact else R.layout.widget_timer_full
            val rv = RemoteViews(context.packageName, layout)

            val subject = st.subject
            val accent = ContextCompat.getColor(context, subjectAccentColorRes(subject))
            val ink = ContextCompat.getColor(context, R.color.widget_ink)
            val sub = ContextCompat.getColor(context, R.color.widget_sub)
            val pausedColor = ContextCompat.getColor(context, R.color.widget_status_paused)
            val onAccent = ContextCompat.getColor(context, R.color.widget_on_accent)
            val stopColor = ContextCompat.getColor(context, R.color.widget_stop_text)

            // 과목 배지
            rv.setTextViewText(R.id.widget_badge, FocusWatchService.subjectShort(subject))
            rv.setTextColor(R.id.widget_badge, accent)
            rv.setInt(R.id.widget_badge, "setBackgroundResource", subjectBadgeRes(subject))

            // 상태 텍스트
            val statusText: String
            val statusColor: Int
            when {
                st.running -> {
                    statusText = "측정 중"
                    statusColor = accent
                }
                st.hasSession -> {
                    statusText = "일시정지"
                    statusColor = pausedColor
                }
                else -> {
                    statusText = "대기 중"
                    statusColor = sub
                }
            }
            rv.setTextViewText(R.id.widget_status, statusText)
            rv.setTextColor(R.id.widget_status, statusColor)

            // 오늘 총 공부시간(미러 기준 · 컴팩트 4×1 에서는 자리상 생략)
            if (!compact) {
                rv.setTextViewText(R.id.widget_today, "오늘 " + fmtToday(st.todaySec))
                rv.setTextColor(R.id.widget_today, sub)
            }

            // 시간: 측정 중에는 Chronometer 실시간, 그 외에는 정적 HH:MM:SS
            if (st.running) {
                rv.setViewVisibility(R.id.widget_chrono, View.VISIBLE)
                rv.setViewVisibility(R.id.widget_time, View.GONE)
                rv.setChronometerCountDown(R.id.widget_chrono, false)
                rv.setChronometer(
                    R.id.widget_chrono,
                    SystemClock.elapsedRealtime() - st.elapsedAt(now),
                    null,
                    true
                )
                rv.setTextColor(R.id.widget_chrono, ink)
            } else {
                rv.setViewVisibility(R.id.widget_chrono, View.GONE)
                rv.setViewVisibility(R.id.widget_time, View.VISIBLE)
                rv.setTextViewText(R.id.widget_time, FocusWatchService.fmtHMS(st.elapsedAt(now)))
                rv.setTextColor(R.id.widget_time, ink)
            }

            // 기본 동작 버튼: 시작 / 일시정지 / 재개
            val actionText: String
            val actionPending: PendingIntent
            when {
                st.running -> {
                    actionText = "일시정지"
                    actionPending = servicePending(context, FocusWatchService.ACTION_TIMER_PAUSE, REQ_PAUSE)
                }
                st.hasSession -> {
                    actionText = "재개"
                    actionPending = servicePending(context, FocusWatchService.ACTION_TIMER_RESUME, REQ_RESUME)
                }
                else -> {
                    actionText = "시작"
                    actionPending = servicePending(context, FocusWatchService.ACTION_TIMER_START, REQ_START)
                }
            }
            rv.setTextViewText(R.id.widget_action, actionText)
            rv.setTextColor(R.id.widget_action, onAccent)
            rv.setInt(R.id.widget_action, "setBackgroundResource", subjectButtonRes(subject))
            rv.setOnClickPendingIntent(R.id.widget_action, actionPending)

            // 종료(저장) 버튼: 세션이 있을 때만
            if (st.hasSession) {
                rv.setViewVisibility(R.id.widget_stop, View.VISIBLE)
                rv.setTextColor(R.id.widget_stop, stopColor)
                rv.setOnClickPendingIntent(
                    R.id.widget_stop,
                    servicePending(context, FocusWatchService.ACTION_TIMER_STOP, REQ_STOP)
                )
            } else {
                rv.setViewVisibility(R.id.widget_stop, View.GONE)
            }

            // 과목 배지 탭: 측정 중이 아니면 다음 과목으로 순환, 측정 중이면 앱 열기
            val badgePending = if (st.running) {
                openAppPending(context)
            } else {
                servicePending(context, FocusWatchService.ACTION_TIMER_CYCLE_SUBJECT, REQ_CYCLE_SUBJECT)
            }
            rv.setOnClickPendingIntent(R.id.widget_badge, badgePending)

            // 카드·시간 영역 탭 → 앱 열기
            val open = openAppPending(context)
            rv.setOnClickPendingIntent(R.id.widget_root, open)
            rv.setOnClickPendingIntent(R.id.widget_time, open)
            rv.setOnClickPendingIntent(R.id.widget_chrono, open)

            return rv
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        try {
            val st = TimerController.mirrorStatus(AppPrefs(context))
            lastSig = currentSig(context, st)
            for (id in appWidgetIds) {
                appWidgetManager.updateAppWidget(id, buildViews(context, appWidgetManager.getAppWidgetOptions(id), st))
            }
        } catch (_: Exception) {
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        try {
            val st = TimerController.mirrorStatus(AppPrefs(context))
            lastSig = currentSig(context, st)
            appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, newOptions, st))
        } catch (_: Exception) {
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_WIDGET_REFRESH) updateAll(context)
    }
}
