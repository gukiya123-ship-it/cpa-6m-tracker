package com.cpa6m.tracker

/**
 * 집중 감시(허용 앱 밖 자동 일시정지)의 '페이지 반영' 판단만 순수 함수로 뽑아 둔 곳.
 *
 * 핵심 원칙: 집중 감시가 일시정지를 결정하면, 그 순간 WebView(페이지)가 없거나 응답이 늦더라도
 * 네이티브 미러(알림·플로팅 버튼·위젯·퀵세팅 타일이 보는 값)는 즉시 '일시정지'로 고정돼야 한다.
 * 페이지에는 pendingPauseAt 시각으로 나중에 pauseAt을 걸어 시간을 맞춘다.
 */
object WatchSyncLogic {

    /** tick()에서 WebView 상태를 읽었을 때 예약된 일시정지를 어떻게 처리할지 */
    enum class WebPauseAction {
        /** 일시정지 상태가 아님 — 할 일 없음 */
        NONE,
        /** 아직 페이지에 일시정지를 못 걸었고 페이지는 측정 중 → pendingPauseAt으로 pauseAt 적용 */
        APPLY_PENDING,
        /** 페이지는 이미 멈춰 있음 → pendingPauseAt만 정리하고 그 누적값을 기준으로 삼는다 */
        MARK_APPLIED,
        /** 페이지에 닿지 못함(또는 적용 실패) → 미러의 고정(일시정지) 상태를 유지하고 웹 상태로 덮지 않는다 */
        KEEP_FROZEN
    }

    /**
     * @param pausedByNative 네이티브가 걸어 둔 일시정지 상태인지
     * @param pendingPauseAt 페이지에 아직 적용하지 못한 일시정지 예약 시각(0 = 이미 적용/없음)
     * @param webAvailable Bridge.status()가 웹 상태를 돌려줬는지 (false = WebView 없음·응답 시간 초과)
     * @param webRunning 웹 상태의 측정 중 여부 (webAvailable=false면 의미 없음)
     */
    fun onWebStatusForPausedNative(
        pausedByNative: Boolean,
        pendingPauseAt: Long,
        webAvailable: Boolean,
        webRunning: Boolean
    ): WebPauseAction {
        if (!pausedByNative || pendingPauseAt <= 0L) return WebPauseAction.NONE
        if (!webAvailable) return WebPauseAction.KEEP_FROZEN
        return if (webRunning) WebPauseAction.APPLY_PENDING else WebPauseAction.MARK_APPLIED
    }

    /** 허용 앱으로 돌아왔고 autoResume=true일 때, 페이지 상태(적용 후)를 보고 할 일 */
    enum class AutoResumeAction {
        /** 자동 재개 대상 아님 / 페이지가 없어 대기 */
        NONE,
        /** 페이지가 이미 측정 중 = 사용자가 앱 안에서 직접 재개 → 상태만 정리 */
        CLEAR_USER_RESUMED,
        /** 페이지가 pausedAccumMs에서 멈춰 있음 → 그 지점부터 재개 */
        RESUME,
        /** 사용자가 앱에서 종료·과목 전환 등 → 재개하지 않고 상태만 정리 */
        CLEAR_USER_CHANGED
    }

    fun onWebStatusForAutoResume(
        webRunning: Boolean,
        webAccumulatedMs: Long,
        pausedAccumMs: Long
    ): AutoResumeAction {
        if (webRunning) return AutoResumeAction.CLEAR_USER_RESUMED
        if (pausedAccumMs >= 0L && webAccumulatedMs == pausedAccumMs) return AutoResumeAction.RESUME
        return AutoResumeAction.CLEAR_USER_CHANGED
    }

    /**
     * 페이지에 닿지 못한 채 일시정지를 결정한 시각(atMs)까지의 경과 ms.
     * 이 값으로 미러를 즉시 고정한다. (= 화면에 보이던 시간이 그대로 멈춰 선다)
     */
    fun frozenAccumulated(accumulatedMs: Long, running: Boolean, startedAt: Long, atMs: Long): Long {
        val base = accumulatedMs.coerceAtLeast(0L)
        return if (running && startedAt > 0L) base + (atMs - startedAt).coerceAtLeast(0L) else base
    }

    /**
     * 페이지가 내려가 있는 동안 사용자가 '재개' 또는 '종료'를 누른 경우,
     * 페이지가 뜨면 pendingPauseAt 시각에 먼저 멈췄다가 그 동작을 이어 가야 시간이 맞는다.
     */
    fun needsPauseOpBefore(op: String, pendingPauseAt: Long): Boolean {
        if (pendingPauseAt <= 0L) return false
        return op == "resume" || op == "stop"
    }
}
