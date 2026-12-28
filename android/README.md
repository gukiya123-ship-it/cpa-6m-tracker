# CPA 6M 트래커 — 안드로이드 APK

`cpa-6m-tracker` PWA(https://gukiya123-ship-it.github.io/cpa-6m-tracker/)를 WebView로 그대로 띄우고, **허용 앱이 아닌 앱을 열면 집중 스톱워치를 자동으로 일시정지**하는 얇은 네이티브 껍데기다.

- 패키지: `com.cpa6m.tracker` · minSdk 29 (Android 10) · targetSdk 36
- 스톱워치 제어: 페이지의 `window.__cpaNativeControl` (app.js v2.1.2에 추가된 최소 브리지) — `pause / pauseAt / resume / status`
- 데이터: 기존 `localStorage`(`cpa6m.state.v1`)를 WebView 저장소에 그대로 둔다. 앱 업데이트(덮어쓰기 설치)로 지워지지 않는다.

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
- 상시 알림(포그라운드 서비스 `specialUse`): "CPA 6M 집중 감시 · 측정 중/일시정지됨/대기" + `설정` · `감시 중지` 액션.
- 앱 열 때 GitHub Releases(`android-v*`, 본문의 `versionCode: N`)를 확인해 새 버전이 있으면 상단 배너 → 다운로드 → 시스템 설치 화면.

## 필요한 권한 (앱 안에서 안내)

1. **사용 정보 접근** — 설정 → 보안 및 개인정보 보호 → 특별 접근 → 사용 정보 접근 → CPA 6M 트래커 허용 (`PACKAGE_USAGE_STATS`)
2. **알림** — Android 13+ 알림 권한 (`POST_NOTIFICATIONS`)
3. (권장) **배터리 최적화 예외** — 삼성 등에서 백그라운드 감시가 덜 끊기게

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
- GitHub Actions 워크플로 템플릿은 `android/ci/build-apk.yml`에 있다. GitHub App 토큰에 `workflows` 권한이 없어 `.github/workflows/build-apk.yml`로 바로 커밋하지 못했으므로, 이 파일을 `.github/workflows/build-apk.yml`로 한 번 복사해 두면 그때부터 `android/**` 변경 시 자동 빌드된다.
  - 저장소 Secrets에 `CPA6M_KEYSTORE_B64`(keystore base64), `CPA6M_STORE_PASSWORD`, `CPA6M_KEY_ALIAS`, `CPA6M_KEY_PASSWORD`가 있으면 → 고정 키로 서명 + `android-v<versionName>` Release 자동 게시.
  - 없으면 → unsigned release APK를 아티팩트로 올린다. 이 경우 저장소 밖 고정 키로 `zipalign` → `apksigner sign` 후 Release에 첨부한다.
- 덮어쓰기 업데이트: 같은 고정 키로 서명하고 `versionCode`만 올리면 된다 (SettingsActivity·Release 태그는 `android-v` 접두사 유지).

## 버전 올리기

1. `android/app/build.gradle.kts`의 `versionCode`(+1) · `versionName` 수정
2. 커밋·푸시 → Actions 빌드 → 서명·Release 첨부
