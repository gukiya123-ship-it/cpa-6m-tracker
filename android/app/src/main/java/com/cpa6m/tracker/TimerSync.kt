package com.cpa6m.tracker

import android.content.Context

/** 페이지 로드·사용자 재개 동작에서 스톱워치 상태를 맞춘다 */
object TimerSync {
    /**
     * 페이지가 (다시) 뜬 직후 호출: WebView가 없던 사이 일시정지가 필요했던 기록(pendingPauseAt)이 있으면
     * 그 시각까지만 측정한 것으로 보정한다 (그 뒤 앱을 열고 돌아다닌 시간은 공부 시간에서 뺀다).
     */
    suspend fun reconcileOnPageReady(ctx: Context) {
        val prefs = AppPrefs(ctx)
        val pending = prefs.pendingPauseAt
        if (pending > 0) {
            val st = Bridge.status()
            if (st != null) {
                if (st.running) {
                    val did = Bridge.pauseAt(pending)
                    if (did) {
                        val st2 = Bridge.status()
                        prefs.pausedAccumMs = st2?.accumulatedMs ?: st.accumulatedMs
                    }
                }
                prefs.pendingPauseAt = 0
            }
        }
    }

    /** 알림의 '앱 열기' 등 사용자가 직접 재개를 요청했을 때 */
    suspend fun resumeFromUser(ctx: Context): Boolean {
        val prefs = AppPrefs(ctx)
        val st = Bridge.status() ?: return false
        if (st.running) {
            prefs.clearPause()
            WatchState.paused.value = false
            WatchState.pausedApp.value = null
            return true
        }
        val did = Bridge.resume()
        if (did) {
            prefs.clearPause()
            prefs.pendingPauseAt = 0L
            WatchState.paused.value = false
            WatchState.pausedApp.value = null
            WatchState.timerRunning.value = true
            FocusWatchService.cancelPauseNotification(ctx)
        }
        return did
    }
}
