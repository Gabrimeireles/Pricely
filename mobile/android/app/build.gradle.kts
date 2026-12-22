import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Chave de upload da Play Store: android/key.properties (local, fora do git) ou variáveis de
// ambiente (CI). Sem ela, só o build de release falha; debug e `flutter run` seguem sem segredo.
val keyProperties =
    Properties().apply {
        val file = rootProject.file("key.properties")
        if (file.exists()) file.inputStream().use { load(it) }
    }

fun releaseSigning(name: String, env: String): String? =
    keyProperties.getProperty(name) ?: System.getenv(env)?.takeIf { it.isNotBlank() }

val releaseStoreFile = releaseSigning("storeFile", "ANDROID_KEYSTORE_PATH")
val releaseStorePassword = releaseSigning("storePassword", "ANDROID_KEYSTORE_PASSWORD")
val releaseKeyAlias = releaseSigning("keyAlias", "ANDROID_KEY_ALIAS")
val releaseKeyPassword = releaseSigning("keyPassword", "ANDROID_KEY_PASSWORD")
val hasReleaseSigning =
    listOf(releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword).all { it != null }

android {
    namespace = "dev.grmeireles.pricely"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "dev.grmeireles.pricely"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = rootProject.file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

// Pacote de release sem a chave de upload seria recusado pela Play Store: falha antes de compilar.
gradle.taskGraph.whenReady {
    val wantsRelease = allTasks.any { it.project.name == "app" && it.name.contains("Release") }
    if (wantsRelease && !hasReleaseSigning) {
        throw GradleException(
            "Build de release sem chave de assinatura. Crie android/key.properties " +
                "(storeFile, storePassword, keyAlias, keyPassword) ou defina ANDROID_KEYSTORE_PATH, " +
                "ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS e ANDROID_KEY_PASSWORD. " +
                "Veja docs/release/mobile-android.md.",
        )
    }
}
