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

data class TimerStatus(val running: Boolean, val subject: String, val startedAt: Long, val accumulatedMs: Long)

/**
 * WebView 페이지의 window.__cpaNativeControl(pause / pauseAt / resume / status)을 실행하는 얇은 다리.
 * 페이지(v2.1.2+)가 아직 안 떴거나 브리지가 없으면 null/false를 돌려준다.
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

    private fun script(expr: String): String =
        "(function(){try{var c=window.__cpaNativeControl;if(!c)return JSON.stringify({ok:false,err:'no-bridge'});" +
            "var r=" + expr + ";return JSON.stringify({ok:true,d:r});}catch(e){return JSON.stringify({ok:false,err:String(e&&e.message||e)});}})()"

    private suspend fun eval(js: String, timeoutMs: Long = 1500L): JSONObject? {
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

    suspend fun status(): TimerStatus? {
        val o = eval(script("c.status()")) ?: return null
        if (!o.optBoolean("ok")) return null
        val d = o.optJSONObject("d") ?: return null
        return TimerStatus(
            running = d.optBoolean("running"),
            subject = d.optString("subject", "audit"),
            startedAt = d.optLong("startedAt"),
            accumulatedMs = d.optLong("accumulatedMs")
        )
    }

    suspend fun pause(): Boolean {
        val o = eval(script("c.pause()")) ?: return false
        return o.optBoolean("ok") && o.optBoolean("d")
    }

    suspend fun pauseAt(atMs: Long): Boolean {
        val o = eval(script("c.pauseAt($atMs)")) ?: return false
        return o.optBoolean("ok") && o.optBoolean("d")
    }

    suspend fun resume(): Boolean {
        val o = eval(script("c.resume()")) ?: return false
        return o.optBoolean("ok") && o.optBoolean("d")
    }
}
