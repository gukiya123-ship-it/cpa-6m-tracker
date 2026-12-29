package com.cpa6m.tracker

import android.os.Handler
import android.os.Looper
import android.webkit.ValueCallback
import android.webkit.WebView
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import org.json.JSONTokener
import java.lang.ref.WeakReference
import kotlin.coroutines.resume

data class TimerStatus(
    val running: Boolean,
    val subject: String,
    val startedAt: Long,
    val accumulatedMs: Long,
    val elapsedMs: Long = accumulatedMs,
    val hasSession: Boolean = running || accumulatedMs > 0,
    /** 오늘 기록된 총 공부 초(웹앱 logs 합계 · 위젯 '오늘' 표시용) */
    val todaySec: Long = 0L,
    /** todaySec 이 기준으로 삼은 날짜(yyyy-MM-dd) */
    val todayKey: String = ""
) {
    /** 기준 시각 기준 경과 ms (실행 중이면 startedAt부터 흐른 시간을 더한다) */
    fun elapsedAt(now: Long): Long =
        accumulatedMs + if (running && startedAt > 0) (now - startedAt).coerceAtLeast(0) else 0
}

/**
 * WebView 페이지의 window.__cpaNativeControl(status / start / pause / pauseAt / resume / stop / setSubject)을
 * 실행하는 얇은 다리. 페이지(v2.1.3+)가 아직 안 떴거나 브리지가 없으면 null을 돌려준다.
 *
 * 반환값 규약
 *  · null  = 브리지 없음(WebView 없음·페이지 미준비·구버전 페이지) 또는 실행 오류
 *  · true/false = 웹앱이 실제로 처리한 결과
 *  · Long  = stop()이 기록한 초
 */
object Bridge {
    private var ref: WeakReference<WebView>? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    fun attach(w: WebView) {
        ref = WeakReference(w)
    }

    fun detach(w: WebView) {
        if (ref?.get() === w) ref = null
    }

    fun isAttached(): Boolean = ref?.get() != null

    private fun script(expr: String): String =
        "(function(){try{var c=window.__cpaNativeControl;if(!c)return JSON.stringify({ok:false,err:'no-bridge'});" +
            "var r=" + expr + ";return JSON.stringify({ok:true,d:r});}catch(e){return JSON.stringify({ok:false,err:String(e&&e.message||e)});}})()"

    private suspend fun eval(js: String, timeoutMs: Long = 1200L): JSONObject? {
        val w = ref?.get() ?: return null
        val raw = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine<String?> { cont ->
                val cb = ValueCallback<String> { v -> if (cont.isActive) cont.resume(v) }
                mainHandler.post {
                    try {
                        w.evaluateJavascript(js, cb)
                    } catch (e: Exception) {
                        if (cont.isActive) cont.resume(null)
                    }
                }
            }
        } ?: return null
        if (raw.isEmpty() || raw == "null") return null
        return try {
            val text = JSONTokener(raw).nextValue() as? String ?: raw
            JSONObject(text)
        } catch (e: Exception) {
            null
        }
    }

    private suspend fun call(expr: String, timeoutMs: Long = 1200L): JSONObject? {
        val o = eval(script(expr), timeoutMs) ?: return null
        return if (o.optBoolean("ok")) o else null
    }

    suspend fun status(): TimerStatus? {
        val o = call("c.status()", 900L) ?: return null
        val d = o.optJSONObject("d") ?: return null
        val running = d.optBoolean("running")
        val acc = d.optLong("accumulatedMs")
        return TimerStatus(
            running = running,
            subject = d.optString("subject", "audit"),
            startedAt = d.optLong("startedAt"),
            accumulatedMs = acc,
            elapsedMs = d.optLong("elapsedMs", acc),
            hasSession = d.optBoolean("hasSession", running || acc > 0),
            todaySec = d.optLong("todaySec", 0L),
            todayKey = d.optString("todayKey", "")
        )
    }

    suspend fun start(subject: String, atMs: Long): Boolean? {
        val o = call("c.start(${JSONObject.quote(subject)}, $atMs)") ?: return null
        return o.optBoolean("d")
    }

    suspend fun resume(atMs: Long = 0L): Boolean? {
        val o = call(if (atMs > 0) "c.resume($atMs)" else "c.resume()") ?: return null
        return o.optBoolean("d")
    }

    suspend fun pause(atMs: Long = 0L): Boolean? {
        val o = call(if (atMs > 0) "c.pauseAt($atMs)" else "c.pause()") ?: return null
        return o.optBoolean("d")
    }

    suspend fun pauseAt(atMs: Long): Boolean? = pause(atMs)

    suspend fun stop(atMs: Long = 0L): Long? {
        val o = call(if (atMs > 0) "c.stop($atMs)" else "c.stop()") ?: return null
        return o.optLong("d")
    }

    suspend fun setSubject(sid: String): Boolean? {
        val o = call("c.setSubject(${JSONObject.quote(sid)})") ?: return null
        return o.optBoolean("d")
    }
}
