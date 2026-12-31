import java.util.Properties
import java.io.FileInputStream

val cleanzaLocalProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) load(FileInputStream(file))
}
val cleanzaMapsApiKey = System.getenv("CLEANZA_GOOGLE_MAPS_API_KEY")
    ?: cleanzaLocalProperties.getProperty("maps.apiKey")
    ?: ""

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
    id("com.google.gms.google-services") // Firebase için gerekli
    id("com.google.firebase.crashlytics") // Crashlytics için
}

android {
    namespace = "com.birtakimyazilim.cleanza"
    compileSdk = flutter.compileSdkVersion
    
    ndkVersion = "28.2.13676358"

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_21.toString()
    }

    defaultConfig {
        applicationId = "com.birtakimyazilim.cleanza"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        
        // GÜNCELLEME 2: Min SDK 23 yapıldı (Firestore için)
        minSdk = flutter.minSdkVersion
        
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["GOOGLE_MAPS_API_KEY"] = cleanzaMapsApiKey
    }

    // Release signing configuration
    signingConfigs {
        create("release") {
            val keystorePropertiesFile = rootProject.file("key.properties")
            val keystoreProperties = Properties()
            
            if (keystorePropertiesFile.exists()) {
                keystoreProperties.load(FileInputStream(keystorePropertiesFile))
                keyAlias = keystoreProperties["keyAlias"] as String?
                keyPassword = keystoreProperties["keyPassword"] as String?
                storeFile = keystoreProperties["storeFile"]?.let { file(it) }
                storePassword = keystoreProperties["storePassword"] as String?
            } else {
                throw GradleException(
                    "Release signing requires android/key.properties; debug signing is forbidden."
                )
            }
        }
    }

    buildTypes {
        release {
            if (cleanzaMapsApiKey.isBlank()) {
                throw GradleException(
                    "Release build requires CLEANZA_GOOGLE_MAPS_API_KEY or maps.apiKey in android/local.properties."
                )
            }
            // Release build için signing config kullan
            signingConfig = signingConfigs.getByName("release")
            
            // Minification ve obfuscation (opsiyonel - performans için)
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
    // Same version as the in_app_update plugin; PlayUpdateProgress reads the
    // download percentage from it.
    implementation("com.google.android.play:app-update:2.1.0")
}
