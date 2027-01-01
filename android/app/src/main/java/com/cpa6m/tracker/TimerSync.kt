package com.cpa6m.tracker

import android.content.Context

/** 페이지 로드·사용자 재개 동작에서 스톱워치 상태를 맞춘다 */
object TimerSync {
    /**
     * 페이지가 (다시) 뜬 직후 호출
     * 1) WebView가 내려가 있는 동안 알림·퀵세팅·플로팅 버튼에서 누른 동작을 시간 순으로 재생
     * 2) 집중 감시가 남긴 pendingPauseAt이 있으면 그 시각까지만 측정한 것으로 보정
     */
    suspend fun reconcileOnPageReady(ctx: Context) {
        val prefs = AppPrefs(ctx)
        TimerController.replayPending(prefs)

        val pending = prefs.pendingPauseAt
        if (pending > 0) {
            if (!prefs.pausedByNative) {
                prefs.pendingPauseAt = 0 // 일시정지 상태가 아니면 예약 시각은 의미 없다
            } else {
                val st = Bridge.status()
                if (st != null) {
                    if (st.running) {
                        val did = Bridge.pauseAt(pending)
                        if (did == true) {
                            val st2 = Bridge.status()
                            if (st2 != null && !st2.running) prefs.pausedAccumMs = st2.accumulatedMs
                            prefs.pendingPauseAt = 0
                        }
                    } else {
                        prefs.pausedAccumMs = st.accumulatedMs
                        prefs.pendingPauseAt = 0
                    }
                }
            }
        }

        val st = Bridge.status()
        if (st != null && !(prefs.pausedByNative && prefs.pendingPauseAt > 0 && st.running)) {
            // 예약된 일시정지를 아직 페이지에 걸지 못했으면 미러의 고정(일시정지) 상태를 그대로 둔다
            TimerController.storeMirror(prefs, st)
        } else if (prefs.pausedByNative && prefs.pendingPauseAt > 0) {
            // 페이지가 아직 브리지를 받지 못함: 미러가 '측정 중'으로 덮이지 않게 고정값을 다시 잡는다
            val frozen = prefs.pausedAccumMs.coerceAtLeast(0L)
            prefs.timerRunning = false
            prefs.timerStartedAt = 0L
            prefs.timerAccumulatedMs = frozen
            WatchState.timerRunning.value = false
            WatchState.timerAccumulatedMs.value = frozen
        }
    }

    /** 알림의 '재개' 등 사용자가 직접 재개를 요청했을 때 */
    suspend fun resumeFromUser(ctx: Context): Boolean {
        val prefs = AppPrefs(ctx)
        val st = TimerController.readStatus(ctx, prefs)
        if (st.running) {
            prefs.clearPause()
            prefs.pendingPauseAt = 0L
            WatchState.paused.value = false
            WatchState.pausedApp.value = null
            WatchState.timerRunning.value = true
            FocusWatchService.cancelPauseNotification(ctx)
            return true
        }
        val next = TimerController.resume(ctx)
        prefs.addDebug("resume by user → running=" + next.running)
        return next.running
    }
}
