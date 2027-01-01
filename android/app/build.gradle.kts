import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// 고정 서명키는 저장소 밖에 둔다 (평문 커밋 금지).
// 우선순위: 환경변수 CPA6M_SIGNING이 가리키는 signing.properties → android/signing.properties
// signing.properties 형식: storeFile=... / storePassword=... / keyAlias=... / keyPassword=...
// 서명키가 없으면 unsigned release APK가 나온다 (CI에서 서명 비밀값이 없을 때).
val signingProps = Properties()
val signingPropsFile = File(System.getenv("CPA6M_SIGNING") ?: "${rootProject.projectDir}/signing.properties")
if (signingPropsFile.isFile) signingPropsFile.inputStream().use { signingProps.load(it) }

android {
    namespace = "com.cpa6m.tracker"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.cpa6m.tracker"
        minSdk = 29
        targetSdk = 36
        versionCode = 8
        versionName = "1.0.7"
    }

    if (signingProps.isNotEmpty()) {
        signingConfigs {
            create("fixed") {
                storeFile = file(signingProps.getProperty("storeFile"))
                storePassword = signingProps.getProperty("storePassword")
                keyAlias = signingProps.getProperty("keyAlias")
                keyPassword = signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.findByName("fixed")
        }
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("fixed")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.09.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.10.0")
    implementation("androidx.core:core:1.19.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    testImplementation("junit:junit:4.13.2")
}
