package com.cpa6m.tracker

import android.content.Context
import android.content.SharedPreferences
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** 앱 환경설정 + 감시 상태 저장 (SharedPreferences, 앱 데이터로 영구 보존) */
class AppPrefs(context: Context) {
    private val sp: SharedPreferences =
        context.applicationContext.getSharedPreferences("cpa6m_prefs", Context.MODE_PRIVATE)

    /** 집중 감시(허용 앱 외 자동 일시정지) ON/OFF */
    var watchEnabled: Boolean
        get() = sp.getBoolean("watch_enabled", true)
        set(v) = sp.edit().putBoolean("watch_enabled", v).apply()

    /** 허용 앱 기본값 1회 자동 채움 여부 */
    var initialized: Boolean
        get() = sp.getBoolean("allow_initialized", false)
        set(v) = sp.edit().putBoolean("allow_initialized", v).apply()

    /** 허용 앱 패키지 목록 */
    var allowlist: Set<String>
        get() = sp.getStringSet("allow_packages", emptySet())?.toSet() ?: emptySet()
        set(v) = sp.edit().putStringSet("allow_packages", v).apply()

    /** 허용 앱·본 앱으로 돌아오면 자동 재개 */
    var autoResume: Boolean
        get() = sp.getBoolean("auto_resume", true)
        set(v) = sp.edit().putBoolean("auto_resume", v).apply()

    /** 일시정지될 때 짧게 진동 */
    var vibrate: Boolean
        get() = sp.getBoolean("vibrate_on_pause", true)
        set(v) = sp.edit().putBoolean("vibrate_on_pause", v).apply()

    /** 네이티브 감시가 스톱워치를 일시정지시킨 상태인지 */
    var pausedByNative: Boolean
        get() = sp.getBoolean("paused_by_native", false)
        set(v) = sp.edit().putBoolean("paused_by_native", v).apply()

    /** 일시정지를 유발한 앱 패키지 */
    var pausedPkg: String?
        get() = sp.getString("paused_pkg", null)
        set(v) = sp.edit().putString("paused_pkg", v).apply()

    /** 일시정지 시점의 스톱워치 누적값(ms). 사용자가 앱에서 직접 바꿨는지 판별용 (-1 = 모름) */
    var pausedAccumMs: Long
        get() = sp.getLong("paused_accum_ms", -1L)
        set(v) = sp.edit().putLong("paused_accum_ms", v).apply()

    /** WebView 없이(액티비티가 내려간 사이) 일시정지가 필요했던 시각. 페이지가 뜨면 이 시각 기준으로 보정 */
    var pendingPauseAt: Long
        get() = sp.getLong("pending_pause_at", 0L)
        set(v) = sp.edit().putLong("pending_pause_at", v).apply()

    /** 마지막으로 감지한 포그라운드 패키지 */
    var lastFg: String?
        get() = sp.getString("last_fg", null)
        set(v) = sp.edit().putString("last_fg", v).apply()

    /** 플로팅 버튼 위치 (px, -1 = 기본) */
    var fabX: Int
        get() = sp.getInt("fab_x", -1)
        set(v) = sp.edit().putInt("fab_x", v).apply()
    var fabY: Int
        get() = sp.getInt("fab_y", -1)
        set(v) = sp.edit().putInt("fab_y", v).apply()

    /** 사용자가 닫아버린 업데이트 versionCode */
    var dismissedUpdate: Int
        get() = sp.getInt("dismissed_update", 0)
        set(v) = sp.edit().putInt("dismissed_update", v).apply()

    /* ---------- 스톱워치 네이티브 미러 (WebView 없이도 알림·타일·플로팅 표시) ---------- */
    var timerRunning: Boolean
        get() = sp.getBoolean("timer_running", false)
        set(v) = sp.edit().putBoolean("timer_running", v).apply()

    var timerSubject: String
        get() = sp.getString("timer_subject", "audit") ?: "audit"
        set(v) = sp.edit().putString("timer_subject", v).apply()

    var timerStartedAt: Long
        get() = sp.getLong("timer_started_at", 0L)
        set(v) = sp.edit().putLong("timer_started_at", v).apply()

    var timerAccumulatedMs: Long
        get() = sp.getLong("timer_accumulated_ms", 0L)
        set(v) = sp.edit().putLong("timer_accumulated_ms", v).apply()

    /** 웹앱이 마지막으로 알려준 '오늘' 날짜 키(yyyy-MM-dd)와 오늘 기록된 총 공부 초(로그 합) — 위젯 표시용 */
    var timerTodayKey: String
        get() = sp.getString("timer_today_key", "") ?: ""
        set(v) = sp.edit().putString("timer_today_key", v).apply()

    var timerTodaySec: Long
        get() = sp.getLong("timer_today_sec", 0L)
        set(v) = sp.edit().putLong("timer_today_sec", v).apply()

    /** WebView가 내려가 있는 동안 누른 알림·타일·플로팅 동작을 페이지가 뜰 때 재생할 큐(JSON 배열) */
    var pendingTimerOps: String
        get() = sp.getString("pending_timer_ops", "[]") ?: "[]"
        set(v) = sp.edit().putString("pending_timer_ops", v).apply()

    /** 플로팅 미니 타이머 버튼 ON/OFF (선택형 · SYSTEM_ALERT_WINDOW 권한 필요) */
    var floatTimerEnabled: Boolean
        get() = sp.getBoolean("float_timer_enabled", false)
        set(v) = sp.edit().putBoolean("float_timer_enabled", v).apply()

    /** 플로팅 버튼 위치 (px, -1 = 기본) */
    var floatX: Int
        get() = sp.getInt("float_timer_x", -1)
        set(v) = sp.edit().putInt("float_timer_x", v).apply()

    var floatY: Int
        get() = sp.getInt("float_timer_y", -1)
        set(v) = sp.edit().putInt("float_timer_y", v).apply()

    /** 알림 권한을 이미 한 번 물어봤는지 */
    var notifAsked: Boolean
        get() = sp.getBoolean("notif_asked", false)
        set(v) = sp.edit().putBoolean("notif_asked", v).apply()

    /** 최근 집중 감시 동작 기록 (최신이 앞, 최대 40줄) — 안 멈춤 같은 문제 진단용 */
    var debugLog: String
        get() = sp.getString("debug_log", "") ?: ""
        set(v) = sp.edit().putString("debug_log", v).apply()

    fun addDebug(line: String) {
        try {
            val t = SimpleDateFormat("MM-dd HH:mm:ss", Locale.US).format(Date())
            val next = (t + " " + line + "\n" + debugLog)
                .lines().filter { it.isNotBlank() }.take(40).joinToString("\n")
            debugLog = next
        } catch (_: Exception) {
        }
    }

    fun clearPause() {
        pausedByNative = false
        pausedPkg = null
        pausedAccumMs = -1L
        pendingPauseAt = 0L
    }
}
