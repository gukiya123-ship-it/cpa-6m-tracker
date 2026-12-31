# CPA 6M 트래커 — 안드로이드 APK

`cpa-6m-tracker` PWA(https://gukiya123-ship-it.github.io/cpa-6m-tracker/)를 WebView로 그대로 띄우고, **허용 앱이 아닌 앱을 열면 집중 스톱워치를 자동으로 일시정지**하는 얇은 네이티브 껍데기다. 앱을 나가도 홈 화면 위젯·상단 알림바·퀵세팅 타일·(선택) 플로팅 알약 버튼으로 공부시간 측정을 이어갈 수 있다.

- 패키지: `com.cpa6m.tracker` · minSdk 29 (Android 10) · targetSdk 36
- 스톱워치 제어: 페이지의 `window.__cpaNativeControl` (app.js v2.1.5의 브리지 v3) — `status / start / pause / pauseAt / resume / stop / setSubject` (`status`에 `elapsedMs`·`hasSession`·`todaySec`·`todayKey` 포함)
- 데이터: 기존 `localStorage`(`cpa6m.state.v1`)를 WebView 저장소에 그대로 둔다. 앱 업데이트(덮어쓰기 설치)로 지워지지 않는다.

## 홈 화면 스톱워치 위젯 (v1.0.3)

| 기능 | 동작 |
| --- | --- |
| 표시 | 과목 배지(`감사` 빨강 · `원가` 파랑 · `잼관` 청록 · `중급` 주황) + 상태(`측정 중` / `일시정지` / `대기 중`) + 실시간 시간(측정 중엔 `Chronometer`, 일시정지·대기 중엔 정적 `HH:MM:SS`) + 오늘 총 공부시간(미러 기준) |
| 버튼 | 대기: `시작` / 측정 중: `일시정지`·`종료` / 일시정지: `재개`·`종료` — 모두 `FocusWatchService`의 기존 `TimerController` 로직·`pendingTimerOps` 큐로 처리(앱을 열면 `TimerSync.reconcileOnPageReady`가 반영) |
| 과목 배지 탭 | 대기·일시정지 중이면 다음 과목 순환(`감사→원가→잼관→중급`), 측정 중이면 앱 열기 |
| 카드·시간 탭 | `MainActivity` 실행 |
| 크기 | `4×2`(전체 · `widget_timer_full.xml`) 또는 세로로 줄인 `4×1`(컴팩트 · `widget_timer_compact.xml`). `onAppWidgetOptionsChanged`에서 높이를 보고 고른다 |
| 테마 | 라이트·다크 색 모두 `values/colors.xml` · `values-night/colors.xml` 리소스로 분리(Samsung One UI 라이트/다크) |
| 추가 | 설정 → `홈 화면에 위젯 추가` 버튼(`AppWidgetManager.requestPinAppWidget`, Android 8+) 또는 홈 화면 길게 누르기 → 위젯 → CPA 6M 트래커 → `공부 스톱워치` |

- `res/xml/timer_widget_info.xml`: `minWidth 250dp / minHeight 110dp / targetCellWidth 4 / targetCellHeight 2`, `minResizeHeight 40dp`, `resizeMode horizontal|vertical`, `updatePeriodMillis 30분`(날짜가 바뀐 뒤 오늘 시간 0으로 돌아가는 용도).
- 리시버: `.TimerWidgetProvider` (`APPWIDGET_UPDATE` + `com.cpa6m.tracker.action.WIDGET_REFRESH`).
- 동기화: `FocusWatchService`의 매 tick과 `refreshAfterAction()`, `MainActivity`의 1.2초 루프·페이지 준비 후에 `TimerWidgetProvider.updateIfChanged()`/`updateAll()`을 호출한다.

## 스톱워치 밖에서도 살아 있는 컨트롤 (v1.0.2)

| 기능 | 동작 |
| --- | --- |
| 상시 알림바(Foreground Service) | 대기/측정/일시정지 모든 상태에서 과목·경과 시간·상태 표시. 대기: `시작` / 측정: `일시정지`·`종료(저장)` / 일시정지: `재개`·`종료(저장)` + `설정` |
| 퀵세팅 타일(`QuickTileService`) | 알림창 퀵세팅 편집에서 '공부 타이머' 타일 추가 → 한 번 눌러 시작·일시정지 토글 |
| 플로팅 미니 타이머(선택) | 설정 → 플로팅 미니 타이머 ON + `SYSTEM_ALERT_WINDOW` 허용 시 다른 앱(인강·PDF 등) 위에 **44dp × 44dp 원형 버튼**(반투명 어두운 원 + 얇은 테두리, 가운데 과목 약칭 2글자) 표시. 측정 중엔 과목 색 테두리(2dp), 일시정지엔 흐린 테두리. 짧게 누르면 옆에 작은 컨트롤(`일시정지/재개/시작` · `종료` · `앱` + 경과 시간)이 펼쳐지고 다시 누르면 접힘. `종료` = 오늘 기록에 저장, `앱` = 본 앱 열기, 끌어서 이동하면 가까운 좌/우 가장자리로 스냅. 본 앱 화면에서는 숨김 |
| WebView가 내려가 있을 때 | 동작을 네이티브 미러 + 재생 큐(`pendingTimerOps`)에 시각과 함께 쌓아 두었다가 페이지가 뜨면 시간 순으로 재생(`TimerSync.reconcileOnPageReady`) |
| 웹앱에서 바꾼 상태 | 0.5~1초 주기로 `__cpaNativeControl.status()`를 읽어 미러·알림·타일·플로팅 버튼에 반영 |

## 동작

| 상황 | 동작 |
| --- | --- |
| 허용 앱이 아닌 앱이 1.8초 이상 이어서 포그라운드 | 스톱워치 자동 일시정지 + 진동 + "집중시간 일시정지됨 · ○○ 열림" 알림 + 상시 알림 문구 변경 |
| 본 앱·허용 앱으로 복귀 (자동 재개 ON) | 멈춘 누적시간 그대로 이어서 측정 |
| 자동 재개 OFF | 복귀해도 멈춘 채로 두고 알림 문구만 "앱으로 돌아가 계속을 눌러 주세요" |
| 화면 꺼짐(`!isInteractive`) · 잠금(`isKeyguardLocked`) | 아무것도 하지 않음 (책·태블릿 공부 중일 수 있으므로) |
| 시스템 UI(`com.android.systemui`) · 키보드 · 런처(초기값) · 권한/설치 대화상자 | 항상 허용 — 일시정지하지 않음 |
| WebView가 내려가 있는 사이에 비허용 앱이 열림 | 시각(`pendingPauseAt`)을 남겨 두고 페이지가 뜰 때 그 시각까지만 측정하도록 `pauseAt()` 보정 |

- 허용 앱 목록: 설정 화면에서 설치된 앱을 아이콘·이름·패키지 검색으로 켜고 끈다 (SharedPreferences 영구 저장).
- 초기 기본값: 본 앱, `com.android.systemui`, 설치된 런처, 사용 중인 키보드, 그리고 설치돼 있으면 `com.openai.chatgpt`, `com.google.android.apps.youtube.music`, `com.spotify.music`, `com.iloen.melon`, `com.neowiz.android.bugs`, `com.samsung.android.app.music`.
- 상시 알림(포그라운드 서비스 `specialUse`): 스톱워치 상태·과목·경과 시간 + `시작`/`일시정지`/`재개`/`종료(저장)`/`설정`/`감시 중지` 액션. 집중 감시가 꺼져 있어도 스톱워치 세션이나 플로팅 버튼이 켜져 있으면 서비스가 유지된다.
- 앱 열 때 GitHub Releases(`android-v*`, 본문의 `versionCode: N`)를 확인해 새 버전이 있으면 상단 배너 → 다운로드 → 시스템 설치 화면.

## 필요한 권한 (앱 안에서 안내)

1. **사용 정보 접근** — 설정 → 보안 및 개인정보 보호 → 특별 접근 → 사용 정보 접근 → CPA 6M 트래커 허용 (`PACKAGE_USAGE_STATS`)
2. **알림** — Android 13+ 알림 권한 (`POST_NOTIFICATIONS`) — 스톱워치 알림바 컨트롤에 필요
3. (선택) **다른 앱 위에 표시** — 플로팅 미니 타이머를 켤 때만 요청 (`SYSTEM_ALERT_WINDOW`)
4. (권장) **배터리 최적화 예외** — 삼성 등에서 백그라운드 감시가 덜 끊기게

## 빌드

```bash
cd android
./gradlew assembleRelease      # 서명키가 없으면 app-release-unsigned.apk
```

- 서명키는 저장소 밖에 둔다. `CPA6M_SIGNING=<signing.properties 경로>` 또는 `android/signing.properties`(gitignore 됨).
  ```
  storeFile=/절대경로/cpa6m-fixed.p12
  storePassword=...
  keyAlias=cpa6m
  keyPassword=...
  ```
- GitHub Actions 워크플로 `.github/workflows/build-apk.yml`이 활성화되어 있다. `versionCode`와 `versionName`을 올려 `main`에 푸시하면 등록된 Actions Secrets 4개로 APK에 서명하고 `android-v<versionName>` 릴리스에 APK와 SHA-256 검증 파일을 자동 게시한다. PR과 수동 실행에서는 빌드 아티팩트만 업로드한다.
- 덮어쓰기 업데이트: 같은 고정 키로 서명하고 `versionCode`만 올리면 된다 (SettingsActivity·Release 태그는 `android-v` 접두사 유지).

## 버전 올리기

1. `android/app/build.gradle.kts`의 `versionCode`(+1) · `versionName` 수정
2. 커밋·푸시 → Actions 빌드 → 서명·Release 첨부
