// The Android app. The engine is Mozilla's GeckoView (MPL 2.0, a declared
// dependency: docs/DECISIONS.md, 2026-12-20). The layer, Home and the menu
// are the repository's own TypeScript, built into src/main/assets/crumpet/
// by `npm run build:android` before this runs.
import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
}

/** The version is package.json's, so the two shells never disagree. */
val packageJson = JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<*, *>
val version = packageJson["version"] as String
val (major, minor, patch) = version.split(".").map { it.toInt() }

/** One package per processor; the last digit of the version code says which. */
val abiDigits = mapOf("armeabi-v7a" to 1, "arm64-v8a" to 2, "x86_64" to 3)

android {
    namespace = "io.github.oncrumpet.browser"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "io.github.oncrumpet.browser"
        minSdk = 26
        targetSdk = 37
        versionName = version
        versionCode = (major * 10_000 + minor * 100 + patch) * 10
    }

    splits {
        abi {
            isEnable = true
            reset()
            include(*abiDigits.keys.toTypedArray())
            isUniversalApk = false
        }
    }

    // A release is signed only where the key has been given, as CI's secrets
    // (.github/workflows/release.yml). Whose key it is is Andrew's to decide
    // (docs/ANDROID.md); without one the release package is left unsigned.
    val keystore = System.getenv("CRUMPET_ANDROID_KEYSTORE")
    signingConfigs {
        if (!keystore.isNullOrEmpty()) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("CRUMPET_ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CRUMPET_ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("CRUMPET_ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (!keystore.isNullOrEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        // The engine's libraries are stored compressed: a package half the
        // size to download, at the cost of Android unpacking them on install.
        jniLibs.useLegacyPackaging = true
    }
}

androidComponents {
    onVariants { variant ->
        variant.outputs.forEach { output ->
            val abi = output.filters.find { it.filterType == com.android.build.api.variant.FilterConfiguration.FilterType.ABI }?.identifier
            val digit = abiDigits[abi] ?: 0
            output.versionCode.set((major * 10_000 + minor * 100 + patch) * 10 + digit)
        }
    }
}

dependencies {
    // Kept to the newest stable release (Hard rule 14 reads, here, as each stable GeckoView promptly).
    implementation("org.mozilla.geckoview:geckoview:162.0.20261214154921")
    testImplementation("junit:junit:4.13.2")
}

// The layer must be built first: without it the app would start with no highlight at all.
tasks.named("preBuild") {
    doFirst {
        if (!file("src/main/assets/crumpet/manifest.json").exists())
            throw GradleException("Run `npm run build:android` in the repository first: it puts the layer in src/main/assets/crumpet/")
    }
}
