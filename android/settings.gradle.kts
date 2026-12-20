// Crumpet Browser for Android: a second shell round the same layer (docs/ANDROID.md).
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        // GeckoView is published here only.
        maven("https://maven.mozilla.org/maven2/")
    }
}
rootProject.name = "crumpet-browser"
include(":app")
