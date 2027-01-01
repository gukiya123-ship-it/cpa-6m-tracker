package com.cpa6m.tracker

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToLong

/**
 * 스톱워치 상태를 웹앱(window.__cpaNativeControl)과 네이티브 미러(AppPrefs) 사이에서 맞추고,
 * 알림바 버튼 · 퀵세팅 타일 · 플로팅 미니 버튼의 동작을 처리한다.
 *
 * - WebView가 살아 있으면 웹앱을 직접 호출하고 결과 상태를 미러에 저장한다(양방향 동기화).
 * - WebView가 내려가 있으면 미러를 갱신하고 동작을 큐에 쌓아 두었다가, 페이지가 뜰 때
 *   TimerSync.reconcileOnPageReady()가 시간 순으로 재생한다.
 */
object TimerController {
    val SUBJECTS = listOf("audit", "cost", "fin", "adv")

    /** 기기 로컬 날짜 키(yyyy-MM-dd) — 웹앱 todayKey() 와 같은 형식 */
    fun todayKey(now: Long = System.currentTimeMillis()): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))

    fun mirrorStatus(prefs: AppPrefs, now: Long = System.currentTimeMillis()): TimerStatus {
        val running = prefs.timerRunning && prefs.timerStartedAt > 0
        val acc = prefs.timerAccumulatedMs.coerceAtLeast(0)
        val started = if (running) prefs.timerStartedAt else 0L
        val elapsed = acc + if (running) (now - started).coerceAtLeast(0) else 0
        val key = todayKey(now)
        val todaySec = if (prefs.timerTodayKey == key) prefs.timerTodaySec.coerceAtLeast(0) else 0L
        return TimerStatus(
            running = running,
            subject = prefs.timerSubject.takeIf { it in SUBJECTS } ?: "audit",
            startedAt = started,
            accumulatedMs = acc,
            elapsedMs = elapsed,
            hasSession = running || elapsed > 0,
            todaySec = todaySec,
            todayKey = key
        )
    }

    fun storeMirror(prefs: AppPrefs, st: TimerStatus) {
        val subj = st.subject.takeIf { it in SUBJECTS } ?: "audit"
        if (prefs.timerRunning != st.running) prefs.timerRunning = st.running
        if (prefs.timerSubject != subj) prefs.timerSubject = subj
        val started = if (st.running) st.startedAt else 0L
        if (prefs.timerStartedAt != started) prefs.timerStartedAt = started
        if (prefs.timerAccumulatedMs != st.accumulatedMs) prefs.timerAccumulatedMs = st.accumulatedMs
        if (st.todayKey.isNotBlank()) {
            if (prefs.timerTodayKey != st.todayKey) prefs.timerTodayKey = st.todayKey
            if (prefs.timerTodaySec != st.todaySec) prefs.timerTodaySec = st.todaySec
        }
        WatchState.timerRunning.value = st.running
        WatchState.timerSubject.value = subj
        WatchState.timerStartedAt.value = started
        WatchState.timerAccumulatedMs.value = st.accumulatedMs
    }

    /** 미러만으로 동작할 때 오늘 기록(초)에 더한다. 날짜가 바뀌었으면 0부터 새로 센다. */
    private fun addTodaySec(prefs: AppPrefs, at: Long, sec: Long) {
        if (sec <= 0) return
        val key = todayKey(at)
        if (prefs.timerTodayKey != key) {
            prefs.timerTodayKey = key
            prefs.timerTodaySec = 0L
        }
        prefs.timerTodaySec = prefs.timerTodaySec + sec
    }

    private fun syncFlowsFromPrefs(prefs: AppPrefs) {
        val st = mirrorStatus(prefs)
        WatchState.timerRunning.value = st.running
        WatchState.timerSubject.value = st.subject
        WatchState.timerStartedAt.value = st.startedAt
        WatchState.timerAccumulatedMs.value = st.accumulatedMs
    }

    /** 웹앱 상태를 우선 읽고, 없으면 미러를 돌려준다 */
    suspend fun readStatus(ctx: Context, prefs: AppPrefs = AppPrefs(ctx)): TimerStatus {
        val web = Bridge.status()
        if (web != null) {
            storeMirror(prefs, web)
            return web
        }
        return mirrorStatus(prefs)
    }

    private fun enqueue(prefs: AppPrefs, op: String, subject: String?, at: Long) {
        val arr = try {
            JSONArray(prefs.pendingTimerOps)
        } catch (e: Exception) {
            JSONArray()
        }
        val o = JSONObject().put("op", op).put("at", at)
        if (!subject.isNullOrBlank()) o.put("subject", subject)
        arr.put(o)
        prefs.pendingTimerOps = arr.toString()
    }

    /** 브리지 없이 미러에만 동작을 적용한다 (타임스탬프 기준) */
    private fun applyMirrorOp(prefs: AppPrefs, op: String, subject: String?, at: Long) {
        when (op) {
            "start" -> {
                val cur = mirrorStatus(prefs, at)
                val sid = subject?.takeIf { it in SUBJECTS } ?: cur.subject
                if (!cur.running) {
                    if (sid != cur.subject) {
                        prefs.timerSubject = sid
                        prefs.timerAccumulatedMs = 0L
                    }
                    prefs.timerRunning = true
                    prefs.timerStartedAt = at
                }
            }
            "resume" -> {
                if (!prefs.timerRunning) {
                    prefs.timerRunning = true
                    prefs.timerStartedAt = at
                }
            }
            "pause" -> {
                if (prefs.timerRunning) {
                    val s = prefs.timerStartedAt
                    val add = if (s > 0) (at - s).coerceAtLeast(0) else 0
                    prefs.timerAccumulatedMs = prefs.timerAccumulatedMs + add
                    prefs.timerRunning = false
                    prefs.timerStartedAt = 0
                }
            }
            "stop" -> {
                // 웹앱 stopTimer 와 같음: 20초 이상이면 오늘 기록에 누적(초)하고 초기화
                val s = prefs.timerStartedAt
                val elapsed = prefs.timerAccumulatedMs.coerceAtLeast(0) +
                    if (prefs.timerRunning && s > 0) (at - s).coerceAtLeast(0) else 0
                if (elapsed >= 20000L) addTodaySec(prefs, at, (elapsed / 1000.0).roundToLong())
                prefs.timerRunning = false
                prefs.timerStartedAt = 0
                prefs.timerAccumulatedMs = 0
            }
            "subject" -> {
                // 웹앱 selectTimerSubject 와 같음: 측정 중이 아니면 전환, 20초 이상 누적은 오늘 기록에 반영 후 초기화
                if (!subject.isNullOrBlank() && subject in SUBJECTS && !prefs.timerRunning) {
                    val acc = prefs.timerAccumulatedMs.coerceAtLeast(0)
                    if (acc >= 20000L) addTodaySec(prefs, at, (acc / 1000.0).roundToLong())
                    prefs.timerSubject = subject
                    prefs.timerAccumulatedMs = 0
                    prefs.timerStartedAt = 0
                }
            }
        }
    }

    /** 웹앱에 동작을 보내고 결과를 미러에 저장. 브리지가 없으면 미러에 적용 + 재생 큐에 추가 */
    private suspend fun perform(ctx: Context, prefs: AppPrefs, op: String, subject: String?, at: Long): TimerStatus {
        // start 는 시작 시점의 과목을 확정해 두어야 오프라인 큐 재생 때 과목이 바뀌지 않는다
        val resolvedSubject = subject?.takeIf { it in SUBJECTS } ?: prefs.timerSubject.takeIf { it in SUBJECTS } ?: "audit"
        val opSubject = if (op == "start") resolvedSubject else subject
        val result: Any? = when (op) {
            "start" -> Bridge.start(resolvedSubject, at)
            "resume" -> Bridge.resume(at)
            "pause" -> Bridge.pause(at)
            "stop" -> Bridge.stop(at)
            "subject" -> Bridge.setSubject(subject ?: "")
            else -> null
        }
        if (result == null) {
            // 페이지가 내려가 있는 동안 걸어 둔 일시정지가 아직 페이지에 적용되지 않았으면
            // 재개·종료보다 먼저 적용되도록 큐 앞에 pause 를 넣는다 (안 그러면 멈춘 구간까지 시간이 더해진다)
            if (WatchSyncLogic.needsPauseOpBefore(op, prefs.pendingPauseAt)) {
                enqueue(prefs, "pause", null, prefs.pendingPauseAt)
            }
            applyMirrorOp(prefs, op, opSubject, at)
            enqueue(prefs, op, opSubject, at)
            syncFlowsFromPrefs(prefs)
            prefs.addDebug("op " + op + " queued (web 없음)")
            return mirrorStatus(prefs)
        }
        val st = Bridge.status() ?: mirrorStatus(prefs)
        storeMirror(prefs, st)
        return st
    }

    private fun clearPauseFlags(ctx: Context, prefs: AppPrefs) {
        if (prefs.pausedByNative || prefs.pendingPauseAt > 0 || WatchState.paused.value) {
            prefs.clearPause()
            WatchState.paused.value = false
            WatchState.pausedApp.value = null
            FocusWatchService.cancelPauseNotification(ctx)
        }
    }

    suspend fun start(ctx: Context, subject: String? = null): TimerStatus {
        val prefs = AppPrefs(ctx)
        val now = System.currentTimeMillis()
        val cur = readStatus(ctx, prefs)
        if (cur.running) return cur
        val st = perform(ctx, prefs, "start", subject, now)
        if (st.running) clearPauseFlags(ctx, prefs)
        return st
    }

    suspend fun resume(ctx: Context): TimerStatus {
        val prefs = AppPrefs(ctx)
        val now = System.currentTimeMillis()
        val cur = readStatus(ctx, prefs)
        if (cur.running) {
            clearPauseFlags(ctx, prefs)
            return cur
        }
        val st = perform(ctx, prefs, "resume", null, now)
        if (st.running) clearPauseFlags(ctx, prefs)
        return st
    }

    suspend fun pause(ctx: Context): TimerStatus {
        val prefs = AppPrefs(ctx)
        val cur = readStatus(ctx, prefs)
        if (!cur.running) return cur
        return perform(ctx, prefs, "pause", null, System.currentTimeMillis())
    }

    suspend fun stop(ctx: Context): TimerStatus {
        val prefs = AppPrefs(ctx)
        val cur = readStatus(ctx, prefs)
        val st = perform(ctx, prefs, "stop", null, System.currentTimeMillis())
        clearPauseFlags(ctx, prefs)
        // 웹앱이 기록한 양은 페이지 쪽이 처리한다(20초 미만은 기록 안 함)
        if (!st.hasSession && cur.hasSession) {
            WatchState.timerRunning.value = false
        }
        return st
    }

    suspend fun toggle(ctx: Context): TimerStatus {
        val prefs = AppPrefs(ctx)
        val cur = readStatus(ctx, prefs)
        return when {
            cur.running -> pause(ctx)
            cur.hasSession -> resume(ctx)
            else -> start(ctx, null)
        }
    }

    suspend fun setSubject(ctx: Context, subject: String): TimerStatus {
        val prefs = AppPrefs(ctx)
        val cur = readStatus(ctx, prefs)
        if (cur.running || subject !in SUBJECTS) return cur
        return perform(ctx, prefs, "subject", subject, System.currentTimeMillis())
    }

    /** 페이지가 뜬 직후: WebView가 없던 동안 쌓아 둔 알림·타일·플로팅 동작을 시간 순으로 재생한다 */
    suspend fun replayPending(prefs: AppPrefs): Boolean {
        val raw = prefs.pendingTimerOps
        if (raw.isBlank() || raw == "[]") return false
        val arr = try {
            JSONArray(raw)
        } catch (e: Exception) {
            prefs.pendingTimerOps = "[]"
            return false
        }
        if (arr.length() == 0) {
            prefs.pendingTimerOps = "[]"
            return false
        }
        prefs.pendingTimerOps = "[]"
        var applied = false
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val op = o.optString("op")
            val at = o.optLong("at")
            val subject = o.optString("subject", "")
            val res: Any? = when (op) {
                "start" -> Bridge.start(subject.ifBlank { prefs.timerSubject }, at)
                "resume" -> Bridge.resume(at)
                "pause" -> Bridge.pause(at)
                "stop" -> Bridge.stop(at)
                "subject" -> Bridge.setSubject(subject)
                else -> null
            }
            if (res != null) {
                applied = true
            } else {
                // 페이지가 아직 브리지를 준비하지 못했으면 남은 동작을 다시 큐에 넣는다
                val rest = JSONArray()
                for (j in i until arr.length()) arr.optJSONObject(j)?.let { rest.put(it) }
                prefs.pendingTimerOps = rest.toString()
                break
            }
        }
        val st = Bridge.status()
        if (st != null) storeMirror(prefs, st) else syncFlowsFromPrefs(prefs)
        return applied
    }
}
