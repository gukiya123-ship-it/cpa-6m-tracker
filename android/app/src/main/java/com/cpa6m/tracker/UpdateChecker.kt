package com.cpa6m.tracker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

data class UpdateInfo(
    val versionCode: Int,
    val versionName: String,
    val downloadUrl: String,
    val size: Long,
    val notes: String
)

/**
 * GitHub Releases에서 안드로이드 APK 릴리스(tag android-vX.Y.Z, 본문에 versionCode: N)를 찾아
 * 더 새 버전이면 다운로드·설치를 안내한다.
 */
object UpdateChecker {
    private const val RELEASES_API =
        "https://api.github.com/repos/gukiya123-ship-it/cpa-6m-tracker/releases?per_page=30"

    suspend fun fetchLatest(): UpdateInfo? = withContext(Dispatchers.IO) {
        try {
            val conn = (URL(RELEASES_API).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "CPA6M-Tracker-Android/" + BuildConfig.VERSION_NAME)
            }
            try {
                if (conn.responseCode !in 200..299) return@withContext null
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val arr = JSONArray(body)
                for (i in 0 until arr.length()) {
                    val r = arr.optJSONObject(i) ?: continue
                    if (r.optBoolean("draft", false)) continue
                    val tag = r.optString("tag_name", "")
                    if (!tag.startsWith("android-v")) continue
                    val notes = r.optString("body", "")
                    val vc = Regex("versionCode\\s*[:=]\\s*(\\d+)").find(notes)
                        ?.groupValues?.getOrNull(1)?.toIntOrNull() ?: continue
                    val assets = r.optJSONArray("assets") ?: continue
                    var url: String? = null
                    var size = 0L
                    for (j in 0 until assets.length()) {
                        val a = assets.optJSONObject(j) ?: continue
                        if (a.optString("name", "").endsWith(".apk")) {
                            url = a.optString("browser_download_url")
                            size = a.optLong("size")
                            break
                        }
                    }
                    if (url.isNullOrEmpty()) continue
                    return@withContext UpdateInfo(vc, tag.removePrefix("android-v"), url, size, notes)
                }
                null
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            null
        }
    }

    suspend fun download(url: String, dest: File, onProgress: (Int) -> Unit): Boolean = withContext(Dispatchers.IO) {
        try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10000
                readTimeout = 40000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "CPA6M-Tracker-Android")
            }
            try {
                if (conn.responseCode !in 200..299) return@withContext false
                val total = conn.contentLengthLong
                var read = 0L
                var lastPct = -1
                conn.inputStream.use { input ->
                    dest.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            read += n
                            if (total > 0) {
                                val pct = (read * 100 / total).toInt()
                                if (pct != lastPct) {
                                    lastPct = pct
                                    onProgress(pct)
                                }
                            }
                        }
                    }
                }
                true
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            false
        }
    }

    /**
     * 설치 화면을 연다. 알 수 없는 앱 설치 권한이 없으면 그 설정 화면을 열고 false를 돌려준다.
     */
    fun installApk(ctx: Context, apk: File): Boolean {
        if (!ctx.packageManager.canRequestPackageInstalls()) {
            try {
                val i = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${ctx.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                ctx.startActivity(i)
            } catch (_: Exception) {
            }
            return false
        }
        return try {
            val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", apk)
            val i = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(i)
            true
        } catch (e: Exception) {
            false
        }
    }
}
