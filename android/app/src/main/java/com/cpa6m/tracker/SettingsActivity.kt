package com.cpa6m.tracker

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val Bg = Color(0xFFF3F5FA)
private val Surface = Color(0xFFFFFFFF)
private val Ink = Color(0xFF191F28)
private val Sub = Color(0xFF566176)
private val Line = Color(0xFFE5E8EB)
private val Primary = Color(0xFF4945CF)
private val PrimarySoft = Color(0xFFEAEAFF)
private val Good = Color(0xFF00844F)
private val GoodSoft = Color(0xFFE1F8EF)
private val Warn = Color(0xFFB86A00)
private val WarnSoft = Color(0xFFFFF1D6)

class SettingsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = true
        val prefs = AppPrefs(this)
        Usage.ensureInitialized(this, prefs)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Primary, background = Bg, surface = Surface)) {
                SettingsScreen(prefs)
            }
        }
    }
}

private fun hasNotifPermission(ctx: Context): Boolean =
    Build.VERSION.SDK_INT < 33 ||
        ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

private fun isIgnoringBattery(ctx: Context): Boolean = try {
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    pm.isIgnoringBatteryOptimizations(ctx.packageName)
} catch (e: Exception) {
    false
}

private fun openUsageAccess(ctx: Context) {
    try {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
        try {
            ctx.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
        }
    }
}

private fun openBatterySettings(ctx: Context) {
    try {
        ctx.startActivity(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    } catch (e: Exception) {
        try {
            ctx.startActivity(
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (_: Exception) {
        }
    }
}

private fun overlayPermissionIntent(ctx: Context): Intent =
    Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))

private fun openOverlaySettings(ctx: Context) {
    try {
        ctx.startActivity(overlayPermissionIntent(ctx).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
        try {
            ctx.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
        }
    }
}

@Composable
private fun SettingsScreen(prefs: AppPrefs) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var watchEnabled by remember { mutableStateOf(prefs.watchEnabled) }
    var autoResume by remember { mutableStateOf(prefs.autoResume) }
    var vibrate by remember { mutableStateOf(prefs.vibrate) }
    var allow by remember { mutableStateOf(prefs.allowlist) }
    var apps by remember { mutableStateOf<List<AppEntry>>(emptyList()) }
    var query by remember { mutableStateOf("") }
    var usageOk by remember { mutableStateOf(Usage.hasUsageAccess(ctx)) }
    var notifOk by remember { mutableStateOf(hasNotifPermission(ctx)) }
    var batteryOk by remember { mutableStateOf(isIgnoringBattery(ctx)) }
    var floatTimer by remember { mutableStateOf(prefs.floatTimerEnabled) }
    var overlayOk by remember { mutableStateOf(Settings.canDrawOverlays(ctx)) }
    var overlayPending by remember { mutableStateOf(false) }
    var updateMsg by remember { mutableStateOf<String?>(null) }
    var checking by remember { mutableStateOf(false) }
    var widgetMsg by remember { mutableStateOf<String?>(null) }
    var debugLog by remember { mutableStateOf(prefs.debugLog) }

    val paused by WatchState.paused.collectAsState()
    val pausedApp by WatchState.pausedApp.collectAsState()
    val timerRunning by WatchState.timerRunning.collectAsState()
    val timerSubject by WatchState.timerSubject.collectAsState()

    val notifPerm = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        notifOk = granted
    }

    val overlayPerm = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { _ ->
        val ok = Settings.canDrawOverlays(ctx)
        overlayOk = ok
        if (overlayPending) {
            overlayPending = false
            if (ok) {
                floatTimer = true
                prefs.floatTimerEnabled = true
                FocusWatchService.start(ctx)
            }
        }
    }

    LaunchedEffect(Unit) {
        apps = withContext(Dispatchers.IO) { Usage.loadApps(ctx, prefs.allowlist) }
    }
    LaunchedEffect(Unit) {
        while (true) {
            usageOk = Usage.hasUsageAccess(ctx)
            notifOk = hasNotifPermission(ctx)
            batteryOk = isIgnoringBattery(ctx)
            overlayOk = Settings.canDrawOverlays(ctx)
            debugLog = prefs.debugLog
            delay(800)
        }
    }

    val filtered = remember(query, apps) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) apps
        else apps.filter { it.label.lowercase().contains(q) || it.pkg.lowercase().contains(q) }
    }

    val toggleApp: (String) -> Unit = { pkg ->
        val next = allow.toMutableSet()
        if (!next.add(pkg)) next.remove(pkg)
        allow = next
        prefs.allowlist = next
    }

    Box(Modifier.fillMaxSize().background(Bg)) {
        LazyColumn(
            modifier = Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 16.dp),
            contentPadding = PaddingValues(top = 4.dp, bottom = 36.dp)
        ) {
            item {
                Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = { (ctx as? Activity)?.finish() }, colors = ButtonDefaults.textButtonColors(contentColor = Ink)) {
                        Text("‹ 뒤로", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Spacer(Modifier.width(4.dp))
                    Text("집중 감시 설정", fontSize = 19.sp, fontWeight = FontWeight.Bold, color = Ink)
                }
            }

            item {
                CardBox {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("집중 감시", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Ink)
                            Spacer(Modifier.height(4.dp))
                            val statusText = when {
                                !watchEnabled -> "꺼짐"
                                !usageOk -> "사용 정보 접근 권한이 필요해요"
                                paused -> "일시정지됨 · ${pausedApp ?: "다른 앱"} 열림"
                                timerRunning -> "측정 중 · ${FocusWatchService.subjectName(timerSubject)}"
                                else -> "감시 중 · 스톱워치 대기"
                            }
                            Text(statusText, fontSize = 14.sp, color = if (paused) Warn else Sub)
                        }
                        Switch(
                            checked = watchEnabled,
                            onCheckedChange = { on ->
                                watchEnabled = on
                                prefs.watchEnabled = on
                                WatchState.watchEnabled.value = on
                                if (on) FocusWatchService.start(ctx)
                                else ctx.stopService(Intent(ctx, FocusWatchService::class.java))
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = Primary,
                                checkedBorderColor = Primary
                            )
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "허용 앱이 아닌 앱을 1.8초 넘게 열면 스톱워치가 자동으로 멈춰요. 화면이 꺼졌거나 잠겨 있을 때는 멈추지 않아요.",
                        fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp
                    )
                }
            }

            item { Spacer(Modifier.height(10.dp)) }

            item {
                CardBox {
                    Text("권한", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Ink)
                    Spacer(Modifier.height(8.dp))
                    PermRow(
                        title = "사용 정보 접근",
                        ok = usageOk,
                        okText = "허용됨",
                        needText = "필요",
                        buttonText = "설정 열기",
                        onClick = { openUsageAccess(ctx) }
                    )
                    PermRow(
                        title = "알림",
                        ok = notifOk,
                        okText = "허용됨",
                        needText = "필요",
                        buttonText = "권한 요청",
                        onClick = {
                            if (Build.VERSION.SDK_INT >= 33) {
                                notifPerm.launch(android.Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                notifOk = true
                            }
                        }
                    )
                    PermRow(
                        title = "배터리 최적화 예외",
                        ok = batteryOk,
                        okText = "적용됨",
                        needText = "권장",
                        buttonText = "해제하기",
                        onClick = { openBatterySettings(ctx) }
                    )
                }
            }

            item { Spacer(Modifier.height(10.dp)) }

            item {
                CardBox {
                    Text("동작", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Ink)
                    Spacer(Modifier.height(6.dp))
                    ToggleRow("돌아오면 자동 재개", autoResume) { on ->
                        autoResume = on
                        prefs.autoResume = on
                    }
                    ToggleRow("일시정지될 때 진동", vibrate) { on ->
                        vibrate = on
                        prefs.vibrate = on
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "자동 재개가 켜져 있으면 본 앱이나 허용 앱으로 돌아오는 순간 멈췄던 곳부터 다시 측정해요. 끄면 직접 재생을 눌러야 해요.",
                        fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "알림창의 스톱워치 알림에서 바로 시작·일시정지·재개·종료(저장)할 수 있고, 퀵세팅 편집에서 '공부 타이머' 타일을 추가하면 한 번에 토글돼요.",
                        fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp
                    )
                }
            }

            item { Spacer(Modifier.height(10.dp)) }

            item {
                CardBox {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("플로팅 미니 타이머", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Ink)
                            Spacer(Modifier.height(4.dp))
                            Text(
                                when {
                                    floatTimer && overlayOk -> "켜짐 · 인강·PDF 등 다른 앱 위에 표시"
                                    floatTimer -> "켜짐 · 다른 앱 위에 표시 권한이 필요해요"
                                    else -> "꺼짐 — 다른 앱 위에 알약 버튼 표시"
                                },
                                fontSize = 12.5.sp, color = if (floatTimer && !overlayOk) Warn else Sub
                            )
                        }
                        Switch(
                            checked = floatTimer,
                            onCheckedChange = { on ->
                                if (!on) {
                                    floatTimer = false
                                    prefs.floatTimerEnabled = false
                                    FocusWatchService.sendAction(ctx, FocusWatchService.ACTION_REFRESH)
                                } else if (Settings.canDrawOverlays(ctx)) {
                                    overlayOk = true
                                    floatTimer = true
                                    prefs.floatTimerEnabled = true
                                    FocusWatchService.start(ctx)
                                } else {
                                    overlayPending = true
                                    try {
                                        overlayPerm.launch(overlayPermissionIntent(ctx))
                                    } catch (e: Exception) {
                                        overlayPending = false
                                        openOverlaySettings(ctx)
                                    }
                                }
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = Primary,
                                checkedBorderColor = Primary
                            )
                        )
                    }
                    if (floatTimer && !overlayOk) {
                        Spacer(Modifier.height(8.dp))
                        PermRow(
                            title = "다른 앱 위에 표시",
                            ok = false,
                            okText = "허용됨",
                            needText = "필요",
                            buttonText = "설정 열기",
                            onClick = {
                                overlayPending = true
                                try {
                                    overlayPerm.launch(overlayPermissionIntent(ctx))
                                } catch (e: Exception) {
                                    openOverlaySettings(ctx)
                                }
                            }
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "켜면 인강·PDF 등 다른 앱 위에 작은 알약 버튼이 떠요. 알약(또는 시작·일시정지)을 누르면 측정 토글, 종료는 오늘 기록에 저장, 앱은 이 앱을 열어요. 본 앱 화면에서는 숨겨요.",
                        fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp
                    )
                }
            }

            item { Spacer(Modifier.height(10.dp)) }

            item {
                CardBox {
                    Text("홈 화면 스톱워치 위젯", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Ink)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "홈 화면에서 과목 배지·실시간 시간·시작/일시정지/재개/종료를 바로 조작해요. 배지(대기·일시정지 중)를 누르면 과목이 감사→원가→잼관→중급 순으로 바뀌고, 시간과 카드 영역을 누르면 앱이 열려요. 위젯은 세로로 늘이지면 4×2 전체 모양, 줄이면 4×1 컴팩트 모양으로 바뀌어요.",
                        fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            val ok = TimerWidgetProvider.requestPin(ctx)
                            widgetMsg = if (ok) {
                                "홈 화면에 위젯을 놓을 수 있어요 — 뜨는 확인 창에서 '추가'를 누르세요"
                            } else {
                                "이 런처는 위젯 바로 고정을 지원하지 않아요. 홈 화면을 길게 눌러 '위젯' → 'CPA 6M 트래커'에서 추가하세요"
                            }
                        },
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Primary, contentColor = Color.White)
                    ) {
                        Text("홈 화면에 위젯 추가", fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                    widgetMsg?.let {
                        Spacer(Modifier.height(6.dp))
                        Text(it, fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp)
                    }
                }
            }

            item { Spacer(Modifier.height(16.dp)) }

            item {
                Row(Modifier.fillMaxWidth().padding(horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("허용 앱 ${allow.size}개", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Ink, modifier = Modifier.weight(1f))
                    TextButton(
                        onClick = {
                            val def = Usage.defaultAllowlist(ctx)
                            allow = def
                            prefs.allowlist = def
                            apps = Usage.loadApps(ctx, def)
                        },
                        colors = ButtonDefaults.textButtonColors(contentColor = Primary)
                    ) {
                        Text("기본값으로", fontSize = 13.sp)
                    }
                }
                Text(
                    "체크한 앱은 열어도 집중시간이 계속 흘러요. 시스템 UI·키보드·권한 창은 항상 허용이에요.",
                    fontSize = 12.5.sp, color = Sub, lineHeight = 18.sp, modifier = Modifier.padding(horizontal = 2.dp, vertical = 2.dp)
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text("앱 이름 · 패키지 검색", fontSize = 14.sp, color = Sub) },
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search)
                )
                Spacer(Modifier.height(6.dp))
            }

            items(filtered, key = { it.pkg }) { app ->
                AppRow(app = app, checked = allow.contains(app.pkg), onToggle = { toggleApp(app.pkg) })
            }

            item {
                if (filtered.isEmpty()) {
                    Text("검색 결과가 없어요", fontSize = 14.sp, color = Sub, modifier = Modifier.padding(16.dp))
                }
                Spacer(Modifier.height(18.dp))
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("CPA 6M 트래커 v${BuildConfig.VERSION_NAME}", fontSize = 13.sp, color = Sub)
                    Spacer(Modifier.height(4.dp))
                    TextButton(
                        onClick = {
                            if (checking) return@TextButton
                            checking = true
                            updateMsg = "확인 중…"
                            scope.launch {
                                val info = UpdateChecker.fetchLatest()
                                updateMsg = when {
                                    info == null -> "릴리스 정보를 확인하지 못했어요"
                                    info.versionCode > BuildConfig.VERSION_CODE -> "새 버전 v${info.versionName}가 있어요 — 앱을 다시 열면 업데이트 배너가 떠요"
                                    else -> "최신 버전 v${BuildConfig.VERSION_NAME} 이에요"
                                }
                                checking = false
                            }
                        },
                        colors = ButtonDefaults.textButtonColors(contentColor = Primary)
                    ) {
                        Text("업데이트 확인", fontSize = 13.sp)
                    }
                    updateMsg?.let { Text(it, fontSize = 12.5.sp, color = Sub) }
                    Spacer(Modifier.height(10.dp))
                    Text("최근 감시 기록", fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = Sub)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        if (debugLog.isBlank()) "아직 기록이 없어요" else debugLog,
                        fontSize = 11.sp, color = Sub, lineHeight = 16.sp
                    )
                }
            }
        }
    }
}

@Composable
private fun CardBox(content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Surface)
            .padding(16.dp),
        content = content
    )
}

@Composable
private fun PermRow(
    title: String,
    ok: Boolean,
    okText: String,
    needText: String,
    buttonText: String,
    onClick: () -> Unit
) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontSize = 14.5.sp, color = Ink, modifier = Modifier.weight(1f))
        Box(
            Modifier
                .clip(RoundedCornerShape(99.dp))
                .background(if (ok) GoodSoft else WarnSoft)
                .padding(horizontal = 8.dp, vertical = 3.dp)
        ) {
            Text(if (ok) okText else needText, fontSize = 11.5.sp, color = if (ok) Good else Warn, fontWeight = FontWeight.SemiBold)
        }
        if (!ok) {
            TextButton(onClick = onClick, colors = ButtonDefaults.textButtonColors(contentColor = Primary)) {
                Text(buttonText, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        } else {
            Spacer(Modifier.width(8.dp))
        }
    }
}

@Composable
private fun ToggleRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontSize = 14.5.sp, color = Ink, modifier = Modifier.weight(1f))
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.White,
                checkedTrackColor = Primary,
                checkedBorderColor = Primary
            )
        )
    }
}

@Composable
private fun AppRow(app: AppEntry, checked: Boolean, onToggle: () -> Unit) {
    val ctx = LocalContext.current
    val icon by produceState<ImageBitmap?>(initialValue = null, app.pkg) {
        value = withContext(Dispatchers.IO) { loadIconBitmap(ctx, app.pkg) }
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable { onToggle() }
            .padding(horizontal = 4.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val bmp = icon
        if (bmp != null) {
            Image(
                bitmap = bmp,
                contentDescription = null,
                modifier = Modifier.size(36.dp).clip(RoundedCornerShape(9.dp))
            )
        } else {
            Box(Modifier.size(36.dp).clip(RoundedCornerShape(9.dp)).background(Line))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(app.label, fontSize = 15.sp, color = Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(app.pkg, fontSize = 11.sp, color = Sub, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Checkbox(
            checked = checked,
            onCheckedChange = { onToggle() },
            colors = CheckboxDefaults.colors(checkedColor = Primary, checkmarkColor = Color.White)
        )
    }
}

private fun loadIconBitmap(ctx: Context, pkg: String): ImageBitmap? = try {
    val d = ctx.packageManager.getApplicationIcon(pkg)
    val size = 96
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    d.setBounds(0, 0, size, size)
    d.draw(c)
    bmp.asImageBitmap()
} catch (e: Exception) {
    null
}
