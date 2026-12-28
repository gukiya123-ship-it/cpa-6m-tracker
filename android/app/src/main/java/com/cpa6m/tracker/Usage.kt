package com.cpa6m.tracker

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process
import android.view.inputmethod.InputMethodManager
import java.text.Collator
import java.util.Locale

data class AppEntry(val pkg: String, val label: String)

/** 허용 앱 판정 · 사용 정보 권한 · 설치 앱 목록 */
object Usage {
    const val SYS_UI = "com.android.systemui"

    /** 대표 학습·음악 앱 후보 — 기기에 설치돼 있을 때만 초기 허용 목록에 들어간다 */
    val CANDIDATE_PACKAGES = listOf(
        "com.openai.chatgpt",
        "com.google.android.apps.youtube.music",
        "com.spotify.music",
        "com.iloen.melon",
        "com.neowiz.android.bugs",
        "com.samsung.android.app.music"
    )

    /** 항상 허용하는 시스템 패키지 — 일시정지 트리거에서 제외 */
    private val HARD_ALLOWED_EXTRA = setOf(
        "android",
        "com.android.permissioncontroller",
        "com.google.android.permissioncontroller",
        "com.samsung.android.permissioncontroller",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.samsung.android.packageinstaller",
        "com.android.documentsui",
        "com.google.android.documentsui"
    )

    fun hasUsageAccess(ctx: Context): Boolean {
        val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        return if (mode == AppOpsManager.MODE_DEFAULT) {
            ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
        } else {
            mode == AppOpsManager.MODE_ALLOWED
        }
    }

    fun isInstalled(ctx: Context, pkg: String): Boolean = try {
        ctx.packageManager.getApplicationInfo(pkg, 0)
        true
    } catch (e: Exception) {
        false
    }

    /** 기본 런처(홈) 패키지들 */
    fun launcherPackages(ctx: Context): Set<String> {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        return ctx.packageManager.queryIntentActivities(i, PackageManager.MATCH_DEFAULT_ONLY)
            .mapNotNull { it.activityInfo?.packageName }.toSet()
    }

    /** 현재 사용 중인 키보드(입력기) 패키지들 — 키보드는 일시정지 트리거에서 제외 */
    fun imePackages(ctx: Context): Set<String> {
        val imm = ctx.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager ?: return emptySet()
        return imm.enabledInputMethodList.mapNotNull { it.packageName }.toSet()
    }

    /** 포커스 앱 판정: 본 앱·시스템UI·입력기·권한 대화상자·허용 목록이면 계속 측정 */
    fun isAllowed(ctx: Context, prefs: AppPrefs, pkg: String): Boolean {
        if (pkg == ctx.packageName) return true
        if (pkg == SYS_UI) return true
        if (pkg in HARD_ALLOWED_EXTRA) return true
        if (pkg in imePackages(ctx)) return true
        return pkg in prefs.allowlist
    }

    /** 허용 앱으로 돌아왔을 때 자동 재개해도 되는지 — 시스템 UI·권한 대화상자 복귀는 재개로 치지 않는다 */
    fun canTriggerResume(ctx: Context, prefs: AppPrefs, pkg: String): Boolean {
        if (pkg == ctx.packageName) return true
        if (pkg == SYS_UI || pkg in HARD_ALLOWED_EXTRA) return false
        if (pkg in imePackages(ctx)) return false
        return pkg in prefs.allowlist
    }

    /** 초기 기본 허용 목록: 본 앱 + 시스템UI + 설치된 런처 + 사용 중인 키보드 + 설치된 후보 앱 */
    fun defaultAllowlist(ctx: Context): Set<String> {
        val out = linkedSetOf<String>()
        out += ctx.packageName
        out += SYS_UI
        out += launcherPackages(ctx)
        out += imePackages(ctx)
        for (c in CANDIDATE_PACKAGES) if (isInstalled(ctx, c)) out += c
        return out
    }

    fun ensureInitialized(ctx: Context, prefs: AppPrefs) {
        if (!prefs.initialized) {
            prefs.allowlist = defaultAllowlist(ctx)
            prefs.initialized = true
        }
    }

    /** 설정 화면에 보여줄 앱 목록: 런처에 뜨는 앱 + 본 앱·시스템UI·허용 목록의 숨은 패키지 */
    fun loadApps(ctx: Context, extraPackages: Set<String>): List<AppEntry> {
        val pm = ctx.packageManager
        val found = LinkedHashMap<String, String>()
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        for (ri in pm.queryIntentActivities(i, 0)) {
            val pkg = ri.activityInfo?.packageName ?: continue
            if (!found.containsKey(pkg)) {
                val label = ri.loadLabel(pm)?.toString()?.takeIf { it.isNotBlank() }
                    ?: ri.activityInfo.applicationInfo?.loadLabel(pm)?.toString()
                    ?: pkg
                found[pkg] = label
            }
        }
        val extras = linkedSetOf<String>()
        extras += ctx.packageName
        extras += SYS_UI
        extras += extraPackages
        for (pkg in extras) {
            if (found.containsKey(pkg)) continue
            try {
                val ai = pm.getApplicationInfo(pkg, 0)
                found[pkg] = pm.getApplicationLabel(ai).toString()
            } catch (_: Exception) {
            }
        }
        val collator = Collator.getInstance(Locale.KOREAN)
        return found.map { AppEntry(it.key, it.value) }.sortedWith { a, b -> collator.compare(a.label, b.label) }
    }

    fun labelFor(ctx: Context, pkg: String?): String {
        if (pkg.isNullOrEmpty()) return "다른 앱"
        return try {
            val ai = ctx.packageManager.getApplicationInfo(pkg, 0)
            ctx.packageManager.getApplicationLabel(ai).toString()
        } catch (e: Exception) {
            pkg
        }
    }
}
