# 배포 규칙

- 안드로이드 앱은 `android/`의 WebView 래퍼다. `android/**` 또는 웹 앱 수정 후 APK 배포가 필요하면 `android/app/build.gradle.kts`의 `versionCode`를 1 올리고 `versionName`도 올린다. 필요하면 `android/RELEASE_NOTES.md`를 갱신한다.
- 이 변경을 `main`에 푸시하면 `.github/workflows/build-apk.yml`이 서명된 APK를 빌드하고 GitHub Release `android-v<versionName>`에 `cpa6m-tracker-v<versionName>.apk`와 `cpa6m-tracker-v<versionName>.apk.sha256`을 자동 게시한다.
- 서명에는 저장소의 Actions Secrets 4개를 사용한다. 서명 키, 비밀번호, keystore 등 민감정보는 절대 커밋하지 않는다.
- PWA 버전은 루트 `README.md`의 업데이트 절차에 따라 올린다.
