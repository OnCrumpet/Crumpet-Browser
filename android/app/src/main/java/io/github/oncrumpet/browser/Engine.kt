// The engine, one for the whole app: GeckoView's runtime and the built-in
// extension that carries the layer and Crumpet Browser's own screens
// (built by scripts/build-android.mjs into assets/crumpet/).
package io.github.oncrumpet.browser

import android.content.Context
import android.content.pm.ApplicationInfo
import org.mozilla.geckoview.ContentBlocking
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
            // Hard rule 12: nothing is fetched in the background that Settings
            // does not disclose. The engine's lists of harmful sites are such a
            // request, and Android has no Settings to disclose it in yet.
            .contentBlocking(
                ContentBlocking.Settings.Builder()
                    .safeBrowsing(ContentBlocking.SafeBrowsing.NONE)
                    .build(),
            )
            .build()
        GeckoRuntime.create(context.applicationContext, settings).also { runtime = it }
    }

    /** The built-in extension, installed once (it is skipped when the same version is already there). */
    fun extension(context: Context): GeckoResult<WebExtension> = extension ?: runtime(context)
        .webExtensionController
        .ensureBuiltIn(EXTENSION_AT, EXTENSION_ID)
        .also { extension = it }
}
