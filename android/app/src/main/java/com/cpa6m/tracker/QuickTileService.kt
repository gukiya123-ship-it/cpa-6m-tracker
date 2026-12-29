package com.cpa6m.tracker

import android.content.ComponentName
import android.content.Context
import android.graphics.drawable.Icon
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * 알림창 퀵세팅 타일 — 한 번 누르면 공부 스톱워치 시작/일시정지 토글.
 * 실제 토글은 통합 포그라운드 서비스(FocusWatchService)가 웹앱 상태를 읽어 처리하고,
 * 서비스가 상태 변화를 TileService.requestListeningState()로 밀어 준다.
 */
class QuickTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        val prefs = AppPrefs(this)
        render(TimerController.mirrorStatus(prefs).running)
    }

    override fun onClick() {
        super.onClick()
        FocusWatchService.sendAction(applicationContext, FocusWatchService.ACTION_TIMER_TOGGLE)
    }

    private fun render(active: Boolean) {
        val tile = qsTile ?: return
        val prefs = AppPrefs(this)
        val st = TimerController.mirrorStatus(prefs)
        tile.state = if (active) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.icon = Icon.createWithResource(this, R.drawable.ic_stat_focus)
        tile.label = "공부 타이머"
        tile.subtitle = when {
            st.running -> FocusWatchService.subjectName(st.subject) + " " + FocusWatchService.fmtHMS(st.elapsedMs)
            st.hasSession -> "일시정지 " + FocusWatchService.fmtHMS(st.elapsedMs)
            else -> "눌러서 시작"
        }
        tile.updateTile()
    }

    companion object {
        /** 서비스가 스톱워치 상태 변화를 감지하면 타일을 다시 그리게 요청한다 */
        fun requestRefresh(ctx: Context) {
            try {
                requestListeningState(ctx, ComponentName(ctx, QuickTileService::class.java))
            } catch (_: Exception) {
            }
        }
    }
}
