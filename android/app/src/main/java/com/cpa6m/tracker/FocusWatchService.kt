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

/**
 * 포그라운드 감시 서비스.
 * UsageStatsManager 이벤트로 지금 화면에 있는 앱을 추적해, 허용 앱이 아닌 앱이 1.8초 이상 이어서 떠 있으면
 * WebView 스톱워치를 자동 일시정지하고, 허용 앱·본 앱으로 돌아오면(자동 재개 ON일 때) 다시 재생한다.
 * 화면이 꺼졌거나 잠금 상태일 때는 아무것도 하지 않는다(책·태블릿 공부 중일 수 있으므로).
 */
class FocusWatchService : Service() {

    companion object {
        private const val TAG = "FocusWatch"
        const val ACTION_STOP_WATCH = "com.cpa6m.tracker.action.STOP_WATCH"
        const val ACTION_RESUME_FROM_NOTIF = "com.cpa6m.tracker.action.RESUME_FROM_NOTIF"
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
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var prefs: AppPrefs
    private lateinit var power: PowerManager
    private lateinit var keyguard: KeyguardManager
    private lateinit var usm: UsageStatsManager
    private lateinit var nm: NotificationManager

    private var loopJob: Job? = null
    private var lastEventTime = 0L
    private var lastFg: String? = null
    private var candidatePkg: String? = null
    private var candidateSince = 0L
    private var candidateHandled = false
    private var lastStatusPoll = 0L
    private var lastNotifText = ""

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
        goForeground()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_WATCH -> {
                prefs.watchEnabled = false
                WatchState.watchEnabled.value = false
                stopWatch()
                return START_NOT_STICKY
            }
            ACTION_RESUME_FROM_NOTIF -> {
                scope.launch {
                    TimerSync.resumeFromUser(this@FocusWatchService)
                    lastStatusPoll = 0L
                }
            }
        }
        if (!prefs.watchEnabled) {
            stopWatch()
            return START_NOT_STICKY
        }
        goForeground()
        ensureLoop()
        return START_STICKY
    }

    override fun onDestroy() {
        loopJob?.cancel()
        scope.cancel()
        WatchState.serviceRunning.value = false
        try {
            nm.cancel(NOTIF_ONGOING)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    private fun createChannels() {
        val ongoing = NotificationChannel(CH_ONGOING, "집중 감시 상태", NotificationManager.IMPORTANCE_LOW).apply {
            description = "허용 앱 감시 상태를 조용히 표시해요"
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

    private fun statusText(): String {
        val granted = WatchState.usageGranted.value || Usage.hasUsageAccess(this)
        return when {
            !granted -> "사용 정보 접근 권한이 필요해요 — 눌러서 설정하기"
            prefs.pausedByNative -> "일시정지됨 · " + (WatchState.pausedApp.value ?: Usage.labelFor(this, prefs.pausedPkg)) + " 열림"
            WatchState.timerRunning.value -> "측정 중 · " + subjectName(WatchState.timerSubject.value)
            else -> "감시 중 — 스톱워치를 시작하면 기록해요"
        }
    }

    private fun buildOngoing(text: String): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stop = PendingIntent.getService(
            this, 1, Intent(this, FocusWatchService::class.java).setAction(ACTION_STOP_WATCH),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val settings = PendingIntent.getActivity(
            this, 2, Intent(this, SettingsActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CH_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_focus)
            .setContentTitle("CPA 6M 집중 감시")
            .setContentText(text)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false)
            .setContentIntent(open)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(0, "설정", settings)
            .addAction(0, "감시 중지", stop)
            .build()
    }

    private fun goForeground() {
        val text = statusText()
        lastNotifText = text
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIF_ONGOING, buildOngoing(text), type)
        } catch (e: Exception) {
            Log.w(TAG, "startForeground failed", e)
        }
    }

    private fun pushNotification() {
        val text = statusText()
        if (text == lastNotifText) return
        lastNotifText = text
        try {
            nm.notify(NOTIF_ONGOING, buildOngoing(text))
        } catch (_: Exception) {
        }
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
        WatchState.serviceRunning.value = false
        loopJob?.cancel()
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        stopSelf()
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
        if (!prefs.watchEnabled) {
            stopWatch()
            return
        }
        val granted = Usage.hasUsageAccess(this)
        if (WatchState.usageGranted.value != granted) WatchState.usageGranted.value = granted
        if (!granted) {
            pushNotification()
            return
        }

        // 화면 꺼짐·잠금 상태: 책/태블릿으로 공부 중일 수 있으니 건드리지 않는다
        if (!power.isInteractive || keyguard.isKeyguardLocked) return

        val newFg = pollForeground(now)
        if (!newFg.isNullOrEmpty() && newFg != lastFg) {
            lastFg = newFg
            prefs.lastFg = newFg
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
                val st = Bridge.status()
                if (st != null) {
                    if (st.running) {
                        clearPausedState(notify = false)
                    } else if (prefs.pausedAccumMs >= 0 && st.accumulatedMs == prefs.pausedAccumMs) {
                        if (Bridge.resume()) clearPausedState(notify = true)
                    } else {
                        // 사용자가 앱에서 직접 종료·전환한 경우 → 자동 재개하지 않고 상태만 정리
                        clearPausedState(notify = false)
                    }
                }
            }
        }

        if (now - lastStatusPoll >= 1500L) {
            lastStatusPoll = now
            val st = Bridge.status()
            if (st != null) {
                WatchState.timerRunning.value = st.running
                WatchState.timerSubject.value = st.subject
                if (prefs.pausedByNative && st.running) clearPausedState(notify = false)
            }
            pushNotification()
        }
    }

    private suspend fun pauseForDisallowed(fg: String) {
        val st = Bridge.status()
        if (st == null) {
            // WebView가 없거나 아직 준비 전 — 시각을 남겨 두고 페이지가 뜰 때 보정한다
            prefs.pendingPauseAt = System.currentTimeMillis()
            prefs.pausedByNative = true
            prefs.pausedPkg = fg
            prefs.pausedAccumMs = -1L
            markPausedUi(fg)
            return
        }
        if (!st.running) return // 측정 중이 아니면 멈출 것도 없다

        val did = Bridge.pause()
        if (did) {
            val st2 = Bridge.status()
            prefs.pausedByNative = true
            prefs.pausedPkg = fg
            prefs.pausedAccumMs = st2?.accumulatedMs ?: -1L
            prefs.pendingPauseAt = 0L
            markPausedUi(fg)
        } else {
            prefs.pendingPauseAt = System.currentTimeMillis()
            prefs.pausedByNative = true
            prefs.pausedPkg = fg
            prefs.pausedAccumMs = -1L
            markPausedUi(fg)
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
        prefs.clearPause()
        WatchState.paused.value = false
        WatchState.pausedApp.value = null
        cancelPauseNotification(this)
        if (notify) vibrateShort(25)
        pushNotification()
    }
}
