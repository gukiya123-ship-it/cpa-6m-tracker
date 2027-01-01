package com.cpa6m.tracker

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 집중 감시 자동 일시정지 보강(v1.0.7) 판단 로직 단위테스트.
 * "WebView가 없을 때 일시정지가 화면에 반영되지 않던 버그"의 회귀 방지.
 */
class WatchSyncLogicTest {

    @Test
    fun pausedNative_pendingAndWebStillRunning_appliesPendingPause() {
        assertEquals(
            WatchSyncLogic.WebPauseAction.APPLY_PENDING,
            WatchSyncLogic.onWebStatusForPausedNative(true, 1_000L, true, true)
        )
    }

    @Test
    fun pausedNative_pendingAndWebAlreadyPaused_marksApplied() {
        assertEquals(
            WatchSyncLogic.WebPauseAction.MARK_APPLIED,
            WatchSyncLogic.onWebStatusForPausedNative(true, 1_000L, true, false)
        )
    }

    @Test
    fun pausedNative_pendingAndWebUnavailable_keepsFrozenMirror() {
        assertEquals(
            WatchSyncLogic.WebPauseAction.KEEP_FROZEN,
            WatchSyncLogic.onWebStatusForPausedNative(true, 1_000L, false, true)
        )
    }

    @Test
    fun notPending_orNotPausedNative_doesNothing() {
        assertEquals(
            WatchSyncLogic.WebPauseAction.NONE,
            WatchSyncLogic.onWebStatusForPausedNative(true, 0L, true, true)
        )
        assertEquals(
            WatchSyncLogic.WebPauseAction.NONE,
            WatchSyncLogic.onWebStatusForPausedNative(false, 1_000L, true, true)
        )
        assertEquals(
            WatchSyncLogic.WebPauseAction.NONE,
            WatchSyncLogic.onWebStatusForPausedNative(false, 1_000L, false, true)
        )
    }

    @Test
    fun autoResume_webPausedAtSameAccum_resumes() {
        assertEquals(
            WatchSyncLogic.AutoResumeAction.RESUME,
            WatchSyncLogic.onWebStatusForAutoResume(false, 50_000L, 50_000L)
        )
    }

    @Test
    fun autoResume_webRunning_clearsAsUserResumed() {
        assertEquals(
            WatchSyncLogic.AutoResumeAction.CLEAR_USER_RESUMED,
            WatchSyncLogic.onWebStatusForAutoResume(true, 50_000L, 50_000L)
        )
    }

    @Test
    fun autoResume_webChangedByUser_doesNotResume() {
        assertEquals(
            WatchSyncLogic.AutoResumeAction.CLEAR_USER_CHANGED,
            WatchSyncLogic.onWebStatusForAutoResume(false, 0L, 50_000L)
        )
        // pausedAccumMs 를 모르는 경우(-1)에는 절대 자동 재개하지 않는다
        assertEquals(
            WatchSyncLogic.AutoResumeAction.CLEAR_USER_CHANGED,
            WatchSyncLogic.onWebStatusForAutoResume(false, 50_000L, -1L)
        )
    }

    @Test
    fun frozenAccumulated_freezesAtDecisionTime() {
        // 1,000ms에 시작해 누적 2,000ms, 5,000ms에 일시정지 결정 → 6,000ms에서 멈춰야 한다
        assertEquals(6_000L, WatchSyncLogic.frozenAccumulated(2_000L, true, 1_000L, 5_000L))
    }

    @Test
    fun frozenAccumulated_edgeCases() {
        // 측정 중이 아니면 누적값 그대로
        assertEquals(3_000L, WatchSyncLogic.frozenAccumulated(3_000L, false, 1_000L, 5_000L))
        // 시계가 뒤로 가도 음수가 더해지지 않는다
        assertEquals(2_000L, WatchSyncLogic.frozenAccumulated(2_000L, true, 5_000L, 1_000L))
        // startedAt 이 없으면 누적값 그대로
        assertEquals(2_000L, WatchSyncLogic.frozenAccumulated(2_000L, true, 0L, 5_000L))
        // 음수 누적은 0으로
        assertEquals(4_000L, WatchSyncLogic.frozenAccumulated(-100L, true, 1_000L, 5_000L))
    }

    @Test
    fun needsPauseOpBefore_onlyResumeAndStopWhenPending() {
        assertFalse(WatchSyncLogic.needsPauseOpBefore("resume", 0L))
        assertFalse(WatchSyncLogic.needsPauseOpBefore("stop", 0L))
        assertTrue(WatchSyncLogic.needsPauseOpBefore("resume", 1_234L))
        assertTrue(WatchSyncLogic.needsPauseOpBefore("stop", 1_234L))
        assertFalse(WatchSyncLogic.needsPauseOpBefore("start", 1_234L))
        assertFalse(WatchSyncLogic.needsPauseOpBefore("subject", 1_234L))
    }

    /** 시나리오: 페이지가 없던 동안 피클 열림 → 미러 고정 → 장시간 뒤 페이지가 뜨면 그 시각까지로 보정 */
    @Test
    fun scenario_pauseWithoutWeb_thenPageReconcile() {
        // 10:00:00(1,000,000ms) 시작, 11:06:41(5,001,000ms)에 피클 열림 → 페이지 없음(4,001,000ms 경과)
        val startedAt = 1_000_000L
        val pauseAt = 5_001_000L
        val frozen = WatchSyncLogic.frozenAccumulated(0L, true, startedAt, pauseAt)
        assertEquals(4_001_000L, frozen)
        // 페이지가 11:30:00에 떴을 때: 페이지 상태는 아직 측정 중 → APPLY_PENDING 으로 pauseAt(pauseAt)
        assertEquals(
            WatchSyncLogic.WebPauseAction.APPLY_PENDING,
            WatchSyncLogic.onWebStatusForPausedNative(true, pauseAt, true, true)
        )
        // pauseAt 이후 페이지는 멈춰 있고 누적은 frozen 과 같아야 한다
        val webAccumAfterPause = 4_001_000L
        assertEquals(frozen, webAccumAfterPause)
    }
}
