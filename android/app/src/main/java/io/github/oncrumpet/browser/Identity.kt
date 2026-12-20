// What Crumpet Browser for Android tells every website it is (Hard rule 3):
// the engine's own user agent, unchanged, with Crumpet Browser's name and
// version at the end, as the desktop does (src/main/useragent.ts). This is
// the one file in the Android app that may word an identity; it has no
// exceptions yet, since none has been measured on Android.
package io.github.oncrumpet.browser

import org.mozilla.geckoview.GeckoSession

object Identity {
    /** The name as one word, as at the end of the desktop's (src/shared/product.ts, `agent`). */
    private const val AGENT = "CrumpetBrowser"

    fun userAgent(version: String): String = "${GeckoSession.getDefaultUserAgent()} $AGENT/$version"
}
