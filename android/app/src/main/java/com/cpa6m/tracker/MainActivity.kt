package com.cpa6m.tracker

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/**
 * CPA 6개월 트래커(PWA)를 그대로 띄우는 WebView 껍데기.
 * 위에 작은 '감시' 플로팅 버튼(드래그 가능)과 업데이트 배너만 얹는다.
 */
class MainActivity : ComponentActivity() {

    companion object {
        const val EXTRA_FROM_PAUSE = "from_pause"
        private const val START_URL = "https://gukiya123-ship-it.github.io/cpa-6m-tracker/"
        private const val HOST = "gukiya123-ship-it.github.io"
    }

    private lateinit var prefs: AppPrefs
    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private lateinit var fab: TextView
    private lateinit var banner: LinearLayout
    private lateinit var bannerText: TextView

    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingUpdate: UpdateInfo? = null
    private var pendingInstallApk: File? = null
    private var currentBarColor = Int.MIN_VALUE
    private var updateChecked = false

    private val fileChooserLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = pendingFileCallback
        pendingFileCallback = null
        if (cb != null) {
            val data = res.data
            val uris: Array<Uri>? = if (res.resultCode == RESULT_OK && data != null) {
                val clip = data.clipData
                if (clip != null && clip.itemCount > 0) {
                    Array(clip.itemCount) { clip.getItemAt(it).uri }
                } else {
                    data.data?.let { arrayOf(it) }
                }
            } else {
                null
            }
            cb.onReceiveValue(uris)
        }
    }

    private val notifPermLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = AppPrefs(this)
        Usage.ensureInitialized(this, prefs)
        WatchState.watchEnabled.value = prefs.watchEnabled

        WindowCompat.setDecorFitsSystemWindows(window, false)

        root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#F3F5FA"))

        webView = WebView(this)
        root.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        buildBanner()
        buildFab()

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        setContentView(root)
        ViewCompat.requestApplyInsets(root)

        setupWebView()
        Bridge.attach(webView)
        webView.loadUrl(START_URL)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        maybeAskNotificationPermission()

        if (needsService()) FocusWatchService.start(this)

        checkUpdateOnce()

        // 페이지 테마(meta theme-color)에 맞춰 상태바·내비게이션바 색과 아이콘 밝기를 맞춘다
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                while (true) {
                    syncBarsFromPage()
                    ensureServiceIfTimerRunning()
                    TimerWidgetProvider.updateIfChanged(this@MainActivity)
                    delay(1200)
                }
            }
        }

        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA_FROM_PAUSE, false) == true) {
            intent.removeExtra(EXTRA_FROM_PAUSE)
            lifecycleScope.launch { TimerSync.resumeFromUser(this@MainActivity) }
        }
    }

    override fun onResume() {
        super.onResume()
        watchState()
        syncBarsFromPage()
        // 설정에서 플로팅 타이머 권한을 허용하고 돌아온 경우 등 — 서비스가 꺼져 있으면 다시 띄운다
        if (needsService()) FocusWatchService.start(this)
        lifecycleScope.launch {
            TimerSync.reconcileOnPageReady(this@MainActivity)
            TimerWidgetProvider.updateAll(this@MainActivity)
        }
        // 업데이트 설치 권한 설정에서 돌아온 경우 설치 화면을 다시 연다
        val apk = pendingInstallApk
        if (apk != null && packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = null
            if (UpdateChecker.installApk(this, apk)) {
                banner.visibility = View.GONE
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.setBackgroundColor(Color.parseColor("#F3F5FA"))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            loadsImagesAutomatically = true
            useWideViewPort = true
            loadWithOverviewMode = false
            mediaPlaybackRequiresUserGesture = false
            javaScriptCanOpenWindowsAutomatically = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            textZoom = 100
            builtInZoomControls = false
            displayZoomControls = false
        }
        CookieManager.getInstance().setAcceptCookie(true)
        webView.addJavascriptInterface(WebAppInterface(), "CpaNative")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleUrl(request.url)
            }

            @Deprecated("Deprecated in API 24")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleUrl(Uri.parse(url))
            }

            override fun onPageFinished(view: WebView, url: String) {
                Bridge.attach(view)
                injectDownloadHook()
                lifecycleScope.launch {
                    TimerSync.reconcileOnPageReady(this@MainActivity)
                    TimerWidgetProvider.updateAll(this@MainActivity)
                    syncBarsFromPage()
                }
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFileCallback?.onReceiveValue(null)
                pendingFileCallback = filePathCallback
                val i = Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                return try {
                    fileChooserLauncher.launch(i)
                    true
                } catch (e: Exception) {
                    pendingFileCallback = null
                    filePathCallback.onReceiveValue(null)
                    false
                }
            }
        }
        // http(s) 파일 다운로드 등은 브라우저로 넘긴다 (blob: 백업 저장은 injectDownloadHook이 처리)
        webView.setDownloadListener { url, _, _, _, _ ->
            if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                openExternal(Uri.parse(url))
            }
        }
    }

    private fun handleUrl(uri: Uri): Boolean {
        val host = uri.host
        if (host == HOST) return false
        if (uri.scheme == "http" || uri.scheme == "https" || uri.scheme == "intent" ||
            uri.scheme == "mailto" || uri.scheme == "tel"
        ) {
            openExternal(uri)
        }
        return true
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "열 수 있는 앱이 없어요", Toast.LENGTH_SHORT).show()
        }
    }

    /** 페이지의 'JSON 내보내기'(Blob 다운로드)를 다운로드 폴더에 저장되게 가로챈다 */
    private fun injectDownloadHook() {
        val js = """
        (function(){
          if (window.__cpaDownloadHook) return; window.__cpaDownloadHook = true;
          try {
            var orig = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              var self = this;
              try {
                if (self.download && self.href && self.href.indexOf('blob:') === 0 && window.CpaNative && window.CpaNative.saveFile) {
                  var name = self.download, url = self.href;
                  fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
                    var fr = new FileReader();
                    fr.onload = function () {
                      var s = String(fr.result || '');
                      var comma = s.indexOf(',');
                      if (comma > 0 && window.CpaNative) window.CpaNative.saveFile(name, s.slice(comma + 1), b.type || 'application/octet-stream');
                    };
                    fr.readAsDataURL(b);
                  }).catch(function () { orig.call(self); });
                  return;
                }
              } catch (e) {}
              return orig.call(self);
            };
          } catch (e) {}
        })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    private fun syncBarsFromPage() {
        val js = """(function(){try{var m=document.querySelector('meta[name="theme-color"]');return m?m.content:'';}catch(e){return '';}})()"""
        webView.evaluateJavascript(js) { raw ->
            val hex = raw?.trim('"')?.trim() ?: ""
            if (hex.startsWith("#") && hex.length >= 7) {
                try {
                    applyBarColor(Color.parseColor(hex.substring(0, 7)))
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun applyBarColor(color: Int) {
        if (currentBarColor == color) return
        currentBarColor = color
        val luminance = 0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)
        val dark = luminance < 128
        root.setBackgroundColor(color)
        webView.setBackgroundColor(color)
        val ctrl = WindowCompat.getInsetsController(window, root)
        ctrl.isAppearanceLightStatusBars = !dark
        ctrl.isAppearanceLightNavigationBars = !dark
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun buildBanner() {
        bannerText = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#191F28"))
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        val btn = TextView(this).apply {
            text = "업데이트"
            textSize = 13f
            setTextColor(Color.parseColor("#4945CF"))
            setTypeface(typeface, Typeface.BOLD)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            setOnClickListener { startUpdateDownload() }
        }
        val close = TextView(this).apply {
            text = "✕"
            textSize = 14f
            setTextColor(Color.parseColor("#566176"))
            setPadding(dp(8), dp(6), dp(8), dp(6))
            setOnClickListener {
                banner.visibility = View.GONE
                prefs.dismissedUpdate = pendingUpdate?.versionCode ?: 0
            }
        }
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(4), dp(4), dp(4))
            background = GradientDrawable().apply {
                cornerRadius = dp(16).toFloat()
                setColor(Color.WHITE)
                setStroke(dp(1), Color.parseColor("#E5E8EB"))
            }
            elevation = dp(8).toFloat()
        }
        row.addView(bannerText, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        row.addView(btn)
        row.addView(close)
        banner = row
        banner.visibility = View.GONE
        val lp = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        lp.gravity = Gravity.TOP
        lp.setMargins(dp(8), dp(6), dp(8), 0)
        root.addView(banner, lp)
    }

    private fun buildFab() {
        val size = dp(42)
        fab = TextView(this).apply {
            text = "감시"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            gravity = Gravity.CENTER
            includeFontPadding = false
            setTypeface(typeface, Typeface.BOLD)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0xC21B1E2A.toInt())
                setStroke(dp(1), 0x55FFFFFF)
            }
            elevation = dp(6).toFloat()
            alpha = 0.9f
        }
        val lp = FrameLayout.LayoutParams(size, size)
        lp.gravity = Gravity.TOP or Gravity.START
        lp.leftMargin = dp(8)
        lp.topMargin = dp(8)
        root.addView(fab, lp)
        root.post { placeFab(prefs.fabX, prefs.fabY) }

        fab.setOnTouchListener(object : View.OnTouchListener {
            private var downRawX = 0f
            private var downRawY = 0f
            private var startX = 0
            private var startY = 0
            private var moved = false

            override fun onTouch(v: View, ev: MotionEvent): Boolean {
                val lp = fab.layoutParams as FrameLayout.LayoutParams
                when (ev.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        downRawX = ev.rawX
                        downRawY = ev.rawY
                        startX = lp.leftMargin
                        startY = lp.topMargin
                        moved = false
                        return true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = ev.rawX - downRawX
                        val dy = ev.rawY - downRawY
                        if (Math.abs(dx) + Math.abs(dy) > dp(6)) moved = true
                        if (moved) {
                            val maxX = (root.width - root.paddingLeft - root.paddingRight - fab.width).coerceAtLeast(0)
                            val maxY = (root.height - root.paddingTop - root.paddingBottom - fab.height).coerceAtLeast(0)
                            lp.leftMargin = (startX + dx.toInt()).coerceIn(0, maxX)
                            lp.topMargin = (startY + dy.toInt()).coerceIn(0, maxY)
                            fab.layoutParams = lp
                        }
                        return true
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        if (moved) {
                            val maxX = (root.width - root.paddingLeft - root.paddingRight - fab.width).coerceAtLeast(0)
                            lp.leftMargin = if (lp.leftMargin + fab.width / 2 < maxX / 2) 0 else maxX
                            lp.topMargin = lp.topMargin.coerceIn(0, (root.height - root.paddingTop - root.paddingBottom - fab.height).coerceAtLeast(0))
                            fab.layoutParams = lp
                            prefs.fabX = lp.leftMargin
                            prefs.fabY = lp.topMargin
                            v.performClick()
                        } else if (ev.actionMasked == MotionEvent.ACTION_UP) {
                            openSettings()
                            v.performClick()
                        }
                        return true
                    }
                }
                return false
            }
        })
    }

    private fun placeFab(x: Int, y: Int) {
        val lp = fab.layoutParams as FrameLayout.LayoutParams
        val maxX = (root.width - root.paddingLeft - root.paddingRight - fab.width).coerceAtLeast(0)
        val maxY = (root.height - root.paddingTop - root.paddingBottom - fab.height).coerceAtLeast(0)
        if (maxX <= 0 || maxY <= 0) return
        lp.leftMargin = if (x < 0) maxX - dp(6) else x.coerceIn(0, maxX)
        lp.topMargin = if (y < 0) (maxY * 0.62f).toInt() else y.coerceIn(0, maxY)
        fab.layoutParams = lp
    }

    private fun openSettings() {
        startActivity(Intent(this, SettingsActivity::class.java))
    }

    private fun maybeAskNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        if (prefs.notifAsked) return
        prefs.notifAsked = true
        notifPermLauncher.launch(android.Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun checkUpdateOnce() {
        if (updateChecked) return
        updateChecked = true
        lifecycleScope.launch {
            val info = UpdateChecker.fetchLatest() ?: return@launch
            if (info.versionCode > BuildConfig.VERSION_CODE && info.versionCode > prefs.dismissedUpdate) {
                pendingUpdate = info
                bannerText.text = "새 버전 v${info.versionName} 나왔어요"
                banner.visibility = View.VISIBLE
            }
        }
    }

    private fun startUpdateDownload() {
        val info = pendingUpdate ?: return
        lifecycleScope.launch {
            val dest = File(filesDir, "update/cpa6m-update.apk")
            dest.parentFile?.mkdirs()
            if (dest.exists()) dest.delete()
            bannerText.text = "다운로드 준비 중…"
            val ok = UpdateChecker.download(info.downloadUrl, dest) { pct ->
                runOnUiThread { bannerText.text = "다운로드 중… $pct%" }
            }
            if (!ok || !dest.exists() || dest.length() == 0L) {
                bannerText.text = "다운로드에 실패했어요 · 잠시 뒤 다시 눌러 주세요"
                return@launch
            }
            if (info.size > 0 && dest.length() != info.size) {
                bannerText.text = "다운로드가 덜 됐어요 · 다시 눌러 주세요"
                return@launch
            }
            bannerText.text = "설치 화면을 여는 중…"
            val started = withContext(Dispatchers.Main) { UpdateChecker.installApk(this@MainActivity, dest) }
            if (started) {
                banner.visibility = View.GONE
            } else {
                pendingInstallApk = dest
                bannerText.text = "설치 권한을 허용한 뒤 이 배너를 다시 눌러 주세요"
            }
        }
    }

    private fun watchState() {
        WatchState.watchEnabled.value = prefs.watchEnabled
    }

    private fun needsService(): Boolean =
        prefs.watchEnabled || prefs.floatTimerEnabled || TimerController.mirrorStatus(prefs).hasSession

    /** 집중 감시·플로팅이 꺼져 있어도 앱 안에서 스톱워치를 시작하면 알림바 컨트롤을 위해 서비스를 띄운다 */
    private fun ensureServiceIfTimerRunning() {
        if (WatchState.serviceRunning.value) return
        val js = "(function(){try{var c=window.__cpaNativeControl;return c&&c.status().running?'1':'0'}catch(e){return '0'}})()"
        webView.evaluateJavascript(js) { raw ->
            if (raw?.contains("1") == true && !WatchState.serviceRunning.value) FocusWatchService.start(this)
        }
    }

    override fun onDestroy() {
        Bridge.detach(webView)
        super.onDestroy()
    }

    /** 페이지에서 호출하는 최소한의 네이티브 기능 (백업 JSON 저장만) */
    inner class WebAppInterface {
        @JavascriptInterface
        fun saveFile(name: String, base64: String, mime: String): Boolean {
            return try {
                val safe = (name.ifBlank { "cpa6m-backup.json" })
                    .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                    .take(80)
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                val values = android.content.ContentValues().apply {
                    put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safe)
                    put(android.provider.MediaStore.Downloads.MIME_TYPE, mime.ifBlank { "application/octet-stream" })
                    put(android.provider.MediaStore.Downloads.RELATIVE_PATH, "Download")
                    put(android.provider.MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = contentResolver
                val uri = resolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri == null) {
                    return false
                }
                resolver.openOutputStream(uri)?.use { it.write(bytes) }
                values.clear()
                values.put(android.provider.MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "다운로드 폴더에 저장했어요: $safe", Toast.LENGTH_LONG).show()
                }
                true
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "저장에 실패했어요: ${e.message}", Toast.LENGTH_LONG).show()
                }
                false
            }
        }
    }
}
