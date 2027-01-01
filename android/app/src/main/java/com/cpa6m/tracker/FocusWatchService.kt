package com.cpa6m.tracker

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * 통합 포그라운드 서비스.
 *  1) 집중 감시 — UsageStatsManager 이벤트로 지금 화면에 있는 앱을 추적해, 허용 앱이 아닌 앱이
 *     1.8초 이상 이어서 떠 있으면 WebView 스톱워치를 자동 일시정지하고, 허용 앱·본 앱으로 돌아오면
 *     (자동 재개 ON일 때) 다시 재생한다. 화면이 꺼졌거나 잠금 상태일 때는 아무것도 하지 않는다.
 *  2) 스톱워치 컨트롤 — 상시 알림에 현재 과목·경과 시간·상태와 시작/일시정지/재개/종료(저장) 버튼을
 *     표시한다. WebView가 내려가 있어도 동작하며, 페이지가 뜨면 TimerSync가 시간 순으로 재생한다.
 *  3) 선택형 플로팅 미니 타이머(다른 앱 위 알약 버튼)를 표시·갱신한다.
 */
class FocusWatchService : Service() {

    companion object {
        private const val TAG = "FocusWatch"
        const val ACTION_STOP_WATCH = "com.cpa6m.tracker.action.STOP_WATCH"
        const val ACTION_RESUME_FROM_NOTIF = "com.cpa6m.tracker.action.RESUME_FROM_NOTIF"
        const val ACTION_TIMER_START = "com.cpa6m.tracker.action.TIMER_START"
        const val ACTION_TIMER_PAUSE = "com.cpa6m.tracker.action.TIMER_PAUSE"
        const val ACTION_TIMER_RESUME = "com.cpa6m.tracker.action.TIMER_RESUME"
        const val ACTION_TIMER_STOP = "com.cpa6m.tracker.action.TIMER_STOP"
        const val ACTION_TIMER_TOGGLE = "com.cpa6m.tracker.action.TIMER_TOGGLE"
        const val ACTION_TIMER_CYCLE_SUBJECT = "com.cpa6m.tracker.action.TIMER_CYCLE_SUBJECT"
        const val ACTION_REFRESH = "com.cpa6m.tracker.action.REFRESH"
        private const val CH_ONGOING = "watch_ongoing"
        private const val CH_PAUSE = "watch_pause"
        private const val NOTIF_ONGOING = 1001
        private const val NOTIF_PAUSE = 1002
        private const val GRACE_MS = 1800L

        fun start(ctx: Context) {
            try {
                ContextCompat.startForegroundService(ctx, Intent(ctx, FocusWatchService::class.java))
            } catch (e: Exception) {
                Log.w(TAG, "service start failed", e)
            }
        }

        /** 알림 버튼·퀵세팅 타일·플로팅 버튼의 동작을 서비스로 보낸다 */
        fun sendAction(ctx: Context, action: String) {
            if (action == ACTION_REFRESH && !WatchState.serviceRunning.value) return
            val i = Intent(ctx, FocusWatchService::class.java).setAction(action)
            try {
                if (WatchState.serviceRunning.value) ctx.startService(i)
                else ContextCompat.startForegroundService(ctx, i)
            } catch (e: Exception) {
                try {
                    ctx.startService(i)
                } catch (e2: Exception) {
                    Log.w(TAG, "sendAction failed: $action", e2)
                }
            }
        }

        fun cancelPauseNotification(ctx: Context) {
            try {
                val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_PAUSE)
            } catch (_: Exception) {
            }
        }

        fun subjectName(subject: String?): String = when (subject) {
            "audit" -> "회계감사"
            "cost" -> "원가관리회계"
            "fin" -> "재무관리"
            "adv" -> "중급회계"
            else -> "스톱워치"
        }

        fun subjectShort(subject: String?): String = when (subject) {
            "audit" -> "감사"
            "cost" -> "원가"
            "fin" -> "잼관"
            "adv" -> "중급"
            else -> "공부"
        }

        /** 라이트 배경·알림 강조용 진한 과목 색 (styles.css 의 --s-* 와 같은 값) */
        fun subjectColor(subject: String?): Int = when (subject) {
            "audit" -> 0xFFBC285A.toInt()
            "cost" -> 0xFF1165B5.toInt()
            "fin" -> 0xFF0B837F.toInt()
            "adv" -> 0xFF985400.toInt()
            else -> 0xFF4945CF.toInt()
        }

        /** 어두운 알약(플로팅 버튼) 위에서 잘 보이는 밝은 과목 색 (다크 모드 --s-* 와 같은 값) */
        fun subjectColorBright(subject: String?): Int = when (subject) {
            "audit" -> 0xFFFF7BA0.toInt()
            "cost" -> 0xFF59B2FF.toInt()
            "fin" -> 0xFF4DD8CF.toInt()
            "adv" -> 0xFFFFB020.toInt()
            else -> 0xFFADAAFF.toInt()
        }

        fun fmtHMS(ms: Long): String {
            val total = ms.coerceAtLeast(0) / 1000
            val h = total / 3600
            val m = (total % 3600) / 60
            val s = total % 60
            return String.format(Locale.US, "%02d:%02d:%02d", h, m, s)
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var prefs: AppPrefs
    private lateinit var power: PowerManager
    private lateinit var keyguard: KeyguardManager
    private lateinit var usm: UsageStatsManager
    private lateinit var nm: NotificationManager

    private var loopJob: Job? = null
    private var overlay: FloatTimerOverlay? = null
    private var lastEventTime = 0L
    private var lastFg: String? = null
    private var candidatePkg: String? = null
    private var candidateSince = 0L
    private var candidateHandled = false
    private var lastStatusPoll = 0L
    private var lastNotifSig = ""
    private var lastTileSig = ""
    private var lastStatus: TimerStatus? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = AppPrefs(this)
        power = getSystemService(Context.POWER_SERVICE) as PowerManager
        keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        Usage.ensureInitialized(this, prefs)
        createChannels()
        WatchState.serviceRunning.value = true
        WatchState.watchEnabled.value = prefs.watchEnabled
        lastFg = prefs.lastFg
        overlay = FloatTimerOverlay(
            this,
            onToggle = { sendAction(this, ACTION_TIMER_TOGGLE) },
            onStop = { sendAction(this, ACTION_TIMER_STOP) },
            onOpenApp = { openMainApp() }
        )
        val st = TimerController.mirrorStatus(prefs)
        lastStatus = st
        goForeground(st)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_WATCH -> {
                prefs.watchEnabled = false
                WatchState.watchEnabled.value = false
                if (!hasSessionNow() && !prefs.floatTimerEnabled) {
                    stopWatch()
                    return START_NOT_STICKY
                }
                pushNotification()
            }
            ACTION_TIMER_START -> scope.launch {
                TimerController.start(this@FocusWatchService, null)
                refreshAfterAction()
            }
            ACTION_TIMER_PAUSE -> scope.launch {
                TimerController.pause(this@FocusWatchService)
                refreshAfterAction()
            }
            ACTION_TIMER_RESUME -> scope.launch {
                TimerSync.resumeFromUser(this@FocusWatchService)
                refreshAfterAction()
            }
            ACTION_TIMER_STOP -> scope.launch {
                TimerController.stop(this@FocusWatchService)
                refreshAfterAction()
            }
            ACTION_TIMER_TOGGLE -> scope.launch {
                TimerController.toggle(this@FocusWatchService)
                refreshAfterAction()
            }
            ACTION_TIMER_CYCLE_SUBJECT -> scope.launch {
                // 홈 화면 위젯의 과목 배지 탭: 대기·일시정지 중이면 다음 과목으로(감사→원가→잼관→중급)
                val cur = TimerController.readStatus(this@FocusWatchService, prefs)
                if (!cur.running) {
                    val idx = TimerController.SUBJECTS.indexOf(cur.subject).let { if (it < 0) 0 else it }
                    val next = TimerController.SUBJECTS[(idx + 1) % TimerController.SUBJECTS.size]
                    TimerController.setSubject(this@FocusWatchService, next)
                }
                refreshAfterAction()
            }
            ACTION_RESUME_FROM_NOTIF -> scope.launch {
                TimerSync.resumeFromUser(this@FocusWatchService)
                refreshAfterAction()
            }
            ACTION_REFRESH -> {
                // 알림·플로팅 버튼 설정 변경을 즉시 반영
                lastStatusPoll = 0L
            }
        }
        val st = TimerController.mirrorStatus(prefs)
        goForeground(st)
        ensureLoop()
        return START_STICKY
    }

    override fun onDestroy() {
        loopJob?.cancel()
        overlay?.hide()
        overlay = null
        scope.cancel()
        WatchState.serviceRunning.value = false
        try {
            nm.cancel(NOTIF_ONGOING)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    private fun hasSessionNow(): Boolean = TimerController.mirrorStatus(prefs).hasSession

    private fun createChannels() {
        val ongoing = NotificationChannel(CH_ONGOING, "스톱워치·집중 감시", NotificationManager.IMPORTANCE_LOW).apply {
            description = "공부 스톱워치 컨트롤과 허용 앱 집중 감시 상태를 조용히 표시해요"
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
        }
        val pause = NotificationChannel(CH_PAUSE, "집중 일시정지 알림", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "허용하지 않은 앱을 열면 집중시간이 멈췄다고 알려줘요"
            setSound(null, null)
            enableVibration(false)
        }
        nm.createNotificationChannel(ongoing)
        nm.createNotificationChannel(pause)
    }

    private fun watchNote(): String = when {
        !prefs.watchEnabled -> ""
        prefs.pausedByNative -> " · " + (WatchState.pausedApp.value ?: Usage.labelFor(this, prefs.pausedPkg)) + " 열림"
        !(WatchState.usageGranted.value || Usage.hasUsageAccess(this)) -> " · 사용 정보 접근 권한 필요"
        else -> " · 집중 감시 켜짐"
    }

    private fun servicePendingIntent(action: String, code: Int): PendingIntent =
        PendingIntent.getService(
            this, code,
            Intent(this, FocusWatchService::class.java).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

    private fun settingsPendingIntent(): PendingIntent =
        PendingIntent.getActivity(
            this, 2, Intent(this, SettingsActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

    private fun buildOngoing(st: TimerStatus, now: Long): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val elapsed = st.elapsedAt(now)
        val time = fmtHMS(elapsed)
        val sub = subjectName(st.subject)
        val note = watchNote()
        val b = NotificationCompat.Builder(this, CH_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_focus)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false)
            .setContentIntent(open)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setColor(subjectColor(st.subject))
        when {
            st.running -> {
                b.setContentTitle("$sub · 측정 중")
                    .setContentText("$time$note")
                    .addAction(0, "일시정지", servicePendingIntent(ACTION_TIMER_PAUSE, 21))
                    .addAction(0, "종료(저장)", servicePendingIntent(ACTION_TIMER_STOP, 22))
                    .addAction(0, "설정", settingsPendingIntent())
            }
            st.hasSession -> {
                b.setContentTitle("$sub · 일시정지")
                    .setContentText("$time$note · 재개 또는 종료(저장)")
                    .addAction(0, "재개", servicePendingIntent(ACTION_TIMER_RESUME, 23))
                    .addAction(0, "종료(저장)", servicePendingIntent(ACTION_TIMER_STOP, 24))
                    .addAction(0, "설정", settingsPendingIntent())
            }
            else -> {
                b.setContentTitle("CPA 6M 스톱워치")
                    .setContentText("$time · $sub · 대기 — 시작을 눌러 측정$note")
                    .addAction(0, "시작", servicePendingIntent(ACTION_TIMER_START, 25))
                    .addAction(0, "설정", settingsPendingIntent())
                    .addAction(0, "감시 중지", servicePendingIntent(ACTION_STOP_WATCH, 26))
            }
        }
        return b.build()
    }

    private fun goForeground(st: TimerStatus = TimerController.mirrorStatus(prefs)) {
        lastStatus = st
        val now = System.currentTimeMillis()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIF_ONGOING, buildOngoing(st, now), type)
        } catch (e: Exception) {
            Log.w(TAG, "startForeground failed", e)
        }
        lastNotifSig = notifSig(st, now)
    }

    /** 상태가 바뀌거나 경과 시간(초)이 바뀔 때만 알림을 다시 그린다 */
    private fun refreshNotification(st: TimerStatus, now: Long = System.currentTimeMillis()) {
        val sig = notifSig(st, now)
        if (sig == lastNotifSig) return
        lastNotifSig = sig
        try {
            nm.notify(NOTIF_ONGOING, buildOngoing(st, now))
        } catch (_: Exception) {
        }
    }

    private fun notifSig(st: TimerStatus, now: Long): String {
        val sec = st.elapsedAt(now) / 1000
        return listOf(
            st.running, st.subject, st.hasSession, sec,
            prefs.pausedByNative, WatchState.pausedApp.value ?: "",
            prefs.watchEnabled, WatchState.usageGranted.value,
            prefs.floatTimerEnabled
        ).joinToString("|")
    }

    private fun pushNotification() {
        lastNotifSig = ""
        val st = TimerController.mirrorStatus(prefs)
        refreshNotification(st)
    }

    private fun postPauseNotification(label: String) {
        val openExtra = if (prefs.autoResume) {
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        } else {
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(MainActivity.EXTRA_FROM_PAUSE, true)
        }
        val open = PendingIntent.getActivity(this, 10, openExtra, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val manage = PendingIntent.getActivity(
            this, 11, Intent(this, SettingsActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val resume = servicePendingIntent(ACTION_TIMER_RESUME, 12)
        val text = if (prefs.autoResume) {
            "$label 열림 — 허용 앱으로 돌아가면 자동으로 다시 측정해요"
        } else {
            "$label 열림 — 앱으로 돌아가 계속을 눌러 주세요"
        }
        val n = NotificationCompat.Builder(this, CH_PAUSE)
            .setSmallIcon(R.drawable.ic_stat_focus)
            .setContentTitle("집중시간 일시정지됨")
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)
            .addAction(0, "지금 재개", resume)
            .addAction(0, "허용 앱 관리", manage)
            .build()
        try {
            nm.notify(NOTIF_PAUSE, n)
        } catch (_: Exception) {
        }
    }

    private fun vibrateShort(ms: Long) {
        if (!prefs.vibrate) return
        try {
            val v: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            if (v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
        } catch (_: Exception) {
        }
    }

    private fun stopWatch() {
        cancelPauseNotification(this)
        overlay?.hide()
        WatchState.serviceRunning.value = false
        loopJob?.cancel()
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        stopSelf()
        TimerWidgetProvider.updateAll(this)
    }

    private fun ensureLoop() {
        if (loopJob?.isActive == true) return
        loopJob = scope.launch {
            val now = System.currentTimeMillis()
            initCursor(now)
            while (isActive) {
                try {
                    tick()
                } catch (e: Exception) {
                    Log.w(TAG, "tick failed", e)
                }
                delay(if (candidatePkg != null) 250L else 450L)
            }
        }
    }

    /** 서비스 시작 시점의 '마지막으로 화면에 있던 앱'을 최근 6시간 이벤트에서 찾아 둔다 */
    private fun initCursor(now: Long) {
        lastEventTime = now
        lastFg = prefs.lastFg
        try {
            val events = usm.queryEvents(now - 6 * 3600_000L, now + 1) ?: return
            val e = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(e)
                if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED && !e.packageName.isNullOrEmpty()) {
                    lastFg = e.packageName
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "initCursor", e)
        }
    }

    /** 직전 조회 이후 새 ACTIVITY_RESUMED(포그라운드 전환) 이벤트 중 마지막 패키지 */
    private fun pollForeground(now: Long): String? {
        var found: String? = null
        try {
            val events = usm.queryEvents(lastEventTime, now + 1) ?: return null
            val e = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(e)
                if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED && !e.packageName.isNullOrEmpty()) {
                    found = e.packageName
                }
            }
        } catch (e: Exception) {
            return null
        }
        lastEventTime = now
        return found
    }

    private suspend fun tick() {
        val now = System.currentTimeMillis()
        val granted = Usage.hasUsageAccess(this)
        if (WatchState.usageGranted.value != granted) WatchState.usageGranted.value = granted

        val interactive = power.isInteractive && !keyguard.isKeyguardLocked

        if (prefs.watchEnabled && granted && interactive) {
            watchTick(now)
        } else if (!prefs.watchEnabled && prefs.floatTimerEnabled && granted && interactive) {
            // 감시가 꺼져 있어도 플로팅 버튼을 본 앱 화면에서는 숨기려면 현재 앱을 알아야 한다
            if (now - lastEventTime > 30_000L) {
                initCursor(now)
            } else {
                val newFg = pollForeground(now)
                if (!newFg.isNullOrEmpty() && newFg != lastFg) {
                    lastFg = newFg
                    prefs.lastFg = newFg
                }
            }
        }

        // 스톱워치 상태 동기화 (웹앱 ↔ 미러). 실행 중엔 더 자주.
        // 주의: 미러만 보고 pausedByNative를 해제하면 WebView가 내려간 사이 잘못 풀리므로,
        // 웹앱 상태를 실제로 읽었을 때(web != null)만 해제한다.
        val runningNow = WatchState.timerRunning.value
        val gap = if (runningNow) 500L else 1000L
        if (now - lastStatusPoll >= gap) {
            lastStatusPoll = now
            var web = Bridge.status()
            // WebView가 없거나 응답이 늦어 페이지에 걸지 못한 일시정지를 지금 적용한다.
            // 적용하지 못하면 웹 상태로 미러를 덮지 않고 고정해 둔 '일시정지' 표시를 유지한다.
            when (WatchSyncLogic.onWebStatusForPausedNative(prefs.pausedByNative, prefs.pendingPauseAt, web != null, web?.running == true)) {
                WatchSyncLogic.WebPauseAction.APPLY_PENDING -> {
                    web = applyPendingPauseToWeb()
                }
                WatchSyncLogic.WebPauseAction.MARK_APPLIED -> {
                    prefs.pendingPauseAt = 0L
                    web?.let { prefs.pausedAccumMs = it.accumulatedMs }
                }
                WatchSyncLogic.WebPauseAction.KEEP_FROZEN -> {
                    web = null
                }
                WatchSyncLogic.WebPauseAction.NONE -> {}
            }
            val st = if (web != null) {
                TimerController.storeMirror(prefs, web)
                // 일시정지가 페이지에 정상 적용된 뒤 페이지가 다시 측정 중이면 = 사용자가 앱에서 직접 재개
                if (prefs.pausedByNative && prefs.pendingPauseAt <= 0L && web.running) clearPausedState(notify = false)
                web
            } else {
                TimerController.mirrorStatus(prefs, now)
            }
            lastStatus = st
            updateTileIfChanged(st)
        }

        val cur = TimerController.mirrorStatus(prefs, now)
        lastStatus = cur
        refreshNotification(cur, now)
        updateOverlay(cur, now)
        TimerWidgetProvider.updateIfChanged(this)

        if (!prefs.watchEnabled && !prefs.floatTimerEnabled && !cur.hasSession) {
            stopWatch()
        }
    }

    private suspend fun watchTick(now: Long) {
        val newFg = pollForeground(now)
        if (!newFg.isNullOrEmpty() && newFg != lastFg) {
            lastFg = newFg
            prefs.lastFg = newFg
            prefs.addDebug("fg → " + Usage.labelFor(this, newFg) + " (" + newFg + ")")
        }
        val fg = lastFg ?: return

        val allowed = Usage.isAllowed(this, prefs, fg)
        if (!allowed) {
            if (candidatePkg != fg) {
                candidatePkg = fg
                candidateSince = now
                candidateHandled = false
            }
            if (!candidateHandled && now - candidateSince >= GRACE_MS) {
                candidateHandled = true
                pauseForDisallowed(fg)
            }
        } else {
            candidatePkg = null
            candidateHandled = false
            if (prefs.pausedByNative && prefs.autoResume && Usage.canTriggerResume(this, prefs, fg)) {
                var web = Bridge.status()
                if (web != null) {
                    // 페이지에 아직 일시정지가 안 걸려 있으면(WebView가 없던 동안 멈춤) 먼저 적용한다
                    when (WatchSyncLogic.onWebStatusForPausedNative(true, prefs.pendingPauseAt, true, web.running)) {
                        WatchSyncLogic.WebPauseAction.APPLY_PENDING -> {
                            web = applyPendingPauseToWeb()
                        }
                        WatchSyncLogic.WebPauseAction.MARK_APPLIED -> {
                            prefs.pendingPauseAt = 0L
                            prefs.pausedAccumMs = web.accumulatedMs
                        }
                        else -> {}
                    }
                }
                val w = web
                if (w != null) {
                    when (WatchSyncLogic.onWebStatusForAutoResume(w.running, w.accumulatedMs, prefs.pausedAccumMs)) {
                        WatchSyncLogic.AutoResumeAction.CLEAR_USER_RESUMED -> clearPausedState(notify = false)
                        WatchSyncLogic.AutoResumeAction.RESUME -> {
                            val next = TimerController.resume(this)
                            if (next.running) {
                                prefs.addDebug("auto-resume ← " + Usage.labelFor(this, fg))
                                clearPausedState(notify = true)
                            }
                        }
                        // 사용자가 앱에서 직접 종료·전환한 경우 → 자동 재개하지 않고 상태만 정리
                        WatchSyncLogic.AutoResumeAction.CLEAR_USER_CHANGED -> clearPausedState(notify = false)
                        WatchSyncLogic.AutoResumeAction.NONE -> {}
                    }
                }
                // web == null: 페이지가 내려가 있음 — pendingPauseAt 보정(페이지가 뜰 때)을 기다린다
            }
        }
    }

    private suspend fun pauseForDisallowed(fg: String) {
        val st = TimerController.readStatus(this, prefs)
        if (!st.running) return // 측정 중이 아니면 멈출 것도 없다

        val at = System.currentTimeMillis()
        val did = Bridge.pauseAt(at) // 페이지가 살아 있으면 이 시각으로 정확히 멈춘다
        val confirmed: TimerStatus? = if (did == true) Bridge.status() else null
        if (did == true && (confirmed == null || !confirmed.running)) {
            if (confirmed != null) TimerController.storeMirror(prefs, confirmed)
            prefs.pausedByNative = true
            prefs.pausedPkg = fg
            prefs.pausedAccumMs = if (confirmed != null) confirmed.accumulatedMs
                else WatchSyncLogic.frozenAccumulated(st.accumulatedMs, st.running, st.startedAt, at)
            prefs.pendingPauseAt = 0L
            prefs.addDebug("pause " + Usage.labelFor(this, fg) + " bridge=ok " + fmtHMS(prefs.pausedAccumMs))
            markPausedUi(fg)
        } else {
            // WebView가 없거나(액티비티 종료) 응답이 늦어 페이지에 바로 걸지 못한 경우:
            // 네이티브 미러를 '지금' 시각으로 즉시 고정해 알림·플로팅 버튼·위젯·퀵세팅 타일도 함께 멈춘다.
            // 페이지가 뜨면 TimerSync 가 pendingPauseAt 시각으로 pauseAt 을 적용한다.
            val frozen = WatchSyncLogic.frozenAccumulated(st.accumulatedMs, st.running, st.startedAt, at)
            prefs.timerRunning = false
            prefs.timerStartedAt = 0L
            prefs.timerAccumulatedMs = frozen
            prefs.pendingPauseAt = at
            prefs.pausedByNative = true
            prefs.pausedPkg = fg
            prefs.pausedAccumMs = frozen
            WatchState.timerRunning.value = false
            WatchState.timerAccumulatedMs.value = frozen
            prefs.addDebug("pause " + Usage.labelFor(this, fg) + " bridge=queued " + fmtHMS(frozen))
            markPausedUi(fg)
        }
    }

    /**
     * 페이지에 예약된 일시정지(pendingPauseAt)를 적용하고, 페이지가 '멈춘' 상태로 확인되면 그 웹 상태를 돌려준다.
     * 돌려주지 못하면(null) 호출한 쪽은 미러의 고정(일시정지) 표시를 유지해야 한다.
     */
    private suspend fun applyPendingPauseToWeb(): TimerStatus? {
        val pending = prefs.pendingPauseAt
        if (pending > 0L) Bridge.pauseAt(pending) // 이미 멈춰 있으면 false — 아래 status 로 확인
        val st = Bridge.status()
        return if (st != null && !st.running) {
            prefs.pendingPauseAt = 0L
            prefs.pausedAccumMs = st.accumulatedMs
            prefs.addDebug("pending pause → page " + fmtHMS(st.accumulatedMs))
            st
        } else {
            null
        }
    }

    private fun markPausedUi(fg: String) {
        val label = Usage.labelFor(this, fg)
        WatchState.paused.value = true
        WatchState.pausedApp.value = label
        WatchState.timerRunning.value = false
        vibrateShort(80)
        postPauseNotification(label)
        pushNotification()
    }

    private fun clearPausedState(notify: Boolean) {
        if (prefs.pausedByNative) prefs.addDebug("pause cleared")
        prefs.clearPause()
        WatchState.paused.value = false
        WatchState.pausedApp.value = null
        cancelPauseNotification(this)
        if (notify) vibrateShort(25)
        pushNotification()
    }

    private fun updateTileIfChanged(st: TimerStatus) {
        val sig = listOf(st.running, st.subject, st.hasSession, st.accumulatedMs).joinToString("|")
        if (sig == lastTileSig) return
        lastTileSig = sig
        QuickTileService.requestRefresh(this)
    }

    private fun updateOverlay(st: TimerStatus, now: Long) {
        val o = overlay ?: return
        val can = prefs.floatTimerEnabled && Settings.canDrawOverlays(this)
        val visible = can && lastFg != packageName
        o.show(visible)
        if (visible) o.update(st, now)
    }

    private fun openMainApp() {
        try {
            val i = Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            startActivity(i)
        } catch (e: Exception) {
            Log.w(TAG, "openMainApp failed", e)
        }
    }

    private suspend fun refreshAfterAction() {
        lastStatusPoll = 0L
        val st = TimerController.mirrorStatus(prefs)
        lastStatus = st
        updateTileIfChanged(st)
        refreshNotification(st)
        val now = System.currentTimeMillis()
        updateOverlay(st, now)
        TimerWidgetProvider.updateAll(this)
        if (!prefs.watchEnabled && !prefs.floatTimerEnabled && !st.hasSession) {
            stopWatch()
        }
    }
}
