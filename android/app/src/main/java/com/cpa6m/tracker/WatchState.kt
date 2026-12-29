package com.cpa6m.tracker

import kotlinx.coroutines.flow.MutableStateFlow

/** 서비스 ↔ 설정 화면이 함께 보는 실시간 상태 */
object WatchState {
    val watchEnabled = MutableStateFlow(true)
    val usageGranted = MutableStateFlow(false)
    val serviceRunning = MutableStateFlow(false)
    val paused = MutableStateFlow(false)
    val pausedApp = MutableStateFlow<String?>(null)
    val timerRunning = MutableStateFlow(false)
    val timerSubject = MutableStateFlow("audit")
    val timerStartedAt = MutableStateFlow(0L)
    val timerAccumulatedMs = MutableStateFlow(0L)
}
