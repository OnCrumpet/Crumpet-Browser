// The engine, one for the whole app: GeckoView's runtime and the built-in
// extension that carries the layer and Crumpet Browser's own screens
// (built by scripts/build-android.mjs into assets/crumpet/).
package io.github.oncrumpet.browser

import android.content.Context
import android.content.pm.ApplicationInfo
import android.util.Log
import org.mozilla.geckoview.ContentBlocking
import org.mozilla.geckoview.GeckoPreferenceController
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings
import org.mozilla.geckoview.WebExtension

object Engine {
    const val EXTENSION_ID = "layer@browser.oncrumpet.github.io"
    private const val EXTENSION_AT = "resource://android/assets/crumpet/"

    private var runtime: GeckoRuntime? = null
    private var extension: GeckoResult<WebExtension>? = null

    fun runtime(context: Context): GeckoRuntime = runtime ?: run {
        val debuggable = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        val settings = GeckoRuntimeSettings.Builder()
            // The engine's developer tools only in a debug build, for testing it by script.
            .remoteDebuggingEnabled(debuggable)
            .consoleOutput(debuggable)
            // Hard rule 12: what is fetched in the background is disclosed, or
            // off. The engine's lists of harmful sites are off, since Android
            // has no Settings yet to turn them off in; quiet() below does the
            // rest. What stays on is said in About (ANDROID_FETCHES in
            // src/android/screens/decide.ts) and in PRIVACY.md.
            .contentBlocking(
                ContentBlocking.Settings.Builder()
                    .safeBrowsing(ContentBlocking.SafeBrowsing.NONE)
                    .build(),
            )
            .build()
        GeckoRuntime.create(context.applicationContext, settings).also {
            runtime = it
            quiet()
        }
    }

    /**
     * Not using the engine's lists does not stop it fetching them, nor does it
     * ask before testing the connection against three addresses of others'.
     * Both are switched off here, and kept so in the engine's own settings. Its
     * list of withdrawn certificates is left alone: a browser is unsafe without.
     * [Read in the engine's source, not watched on a network. At the very first
     * start a test of the connection may leave before this reaches the engine.]
     */
    private fun quiet() {
        for (pref in listOf("browser.safebrowsing.update.enabled", "network.connectivity-service.enabled"))
            GeckoPreferenceController.setGeckoPref(pref, false, GeckoPreferenceController.PREF_BRANCH_USER)
                .accept({}, { e -> Log.e("CrumpetBrowser", "$pref could not be switched off", e) })
    }

    /** The built-in extension, installed once (it is skipped when the same version is already there). */
    fun extension(context: Context): GeckoResult<WebExtension> = extension ?: runtime(context)
        .webExtensionController
        .ensureBuiltIn(EXTENSION_AT, EXTENSION_ID)
        .also { extension = it }
}
