package com.cpa6m.tracker

import android.content.Context
import android.content.SharedPreferences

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

    /** 알림 권한을 이미 한 번 물어봤는지 */
    var notifAsked: Boolean
        get() = sp.getBoolean("notif_asked", false)
        set(v) = sp.edit().putBoolean("notif_asked", v).apply()

    fun clearPause() {
        pausedByNative = false
        pausedPkg = null
        pausedAccumMs = -1L
        pendingPauseAt = 0L
    }
}
