// What is shown where a website would be when it cannot be: the address, why,
// and "Try again". Without it the engine stops the load and leaves the view
// blank, or the page before it still there. Pure, so it is unit-tested
// (ErrorPageTest.kt).
//
// There is no way past a certificate error, here or anywhere (Hard rule 13).
package io.github.oncrumpet.browser

import io.github.oncrumpet.browser.Words.l
import org.mozilla.geckoview.WebRequestError
import java.util.Base64

object ErrorPage {
    /** Why the address could not be opened, in words for the person. */
    fun why(code: Int): String = when (code) {
        WebRequestError.ERROR_OFFLINE -> l("This device is not connected to the internet.")
        WebRequestError.ERROR_UNKNOWN_HOST ->
            l("No website was found at this address. Look for a typing mistake in it, and check that this device is connected to the internet.")
        WebRequestError.ERROR_NET_TIMEOUT -> l("The website took too long to answer.")
        WebRequestError.ERROR_CONNECTION_REFUSED -> l("The website refused the connection. It may be out of order, or not running.")
        WebRequestError.ERROR_NET_RESET, WebRequestError.ERROR_NET_INTERRUPT -> l("The connection was lost while the page was loading.")
        WebRequestError.ERROR_LOCAL_NETWORK_ACCESS_DENIED ->
            l("This address is on your home network, and Android has not let {app} reach devices there. Say yes when Android asks, or allow it in Android's settings for {app}, then try again.")
        WebRequestError.ERROR_SECURITY_BAD_CERT, WebRequestError.ERROR_BAD_HSTS_CERT, WebRequestError.ERROR_SECURITY_SSL ->
            l("A safe connection could not be made: the website did not prove that it is the one you asked for. Someone may be between you and it, or it is set up wrongly. {app} does not open such pages. A wrong date or time on this device can cause this too.")
        WebRequestError.ERROR_REDIRECT_LOOP -> l("The website keeps sending the browser from one address to another without end.")
        WebRequestError.ERROR_PORT_BLOCKED -> l("This address uses a port that browsers do not open, for safety.")
        WebRequestError.ERROR_MALFORMED_URI, WebRequestError.ERROR_UNKNOWN_PROTOCOL -> l("This is not an address the browser can open.")
        WebRequestError.ERROR_PROXY_CONNECTION_REFUSED, WebRequestError.ERROR_UNKNOWN_PROXY_HOST ->
            l("The proxy this device is set to use did not answer.")
        WebRequestError.ERROR_CORRUPTED_CONTENT, WebRequestError.ERROR_INVALID_CONTENT_ENCODING, WebRequestError.ERROR_UNSAFE_CONTENT_TYPE ->
            l("What the website sent is damaged, or is not what it says it is.")
        else -> l("Something went wrong while opening it.")
    }

    /** The page for an address that did not load. Reloading it asks for the address again, as the engine's own would. */
    fun couldNotOpen(address: String, code: Int): String =
        page(l("This page could not be opened"), address, why(code), """<button autofocus onclick="location.reload()">${l("Try again")}</button>""")

    /** The page for a website that ended the engine's process twice in a short time: opening it a third time waits for the person. */
    fun keepsStopping(address: String): String =
        page(
            l("This page stopped twice"),
            address,
            l("It made the browser's engine stop twice within a minute, so it was not opened again."),
            """<a href="${escaped(address)}" autofocus>${l("Try again")}</a>""",
        )

    /** Text as HTML shows it, in an attribute too: an address is a website's to choose. */
    fun escaped(text: String): String = buildString {
        for (c in text) when (c) {
            '&' -> append("&amp;")
            '<' -> append("&lt;")
            '>' -> append("&gt;")
            '"' -> append("&quot;")
            '\'' -> append("&#39;")
            else -> append(c)
        }
    }

    private fun page(title: String, address: String, why: String, again: String): String {
        val shown = if (address.length > 200) address.take(200) + "\u2026" else address
        // The colours are those of Crumpet Browser's own screens (res/values/colors.xml).
        // The last line: inside another page (a frame that failed) nothing is
        // shown, as before; the page round it is there to look at.
        val html = """<!doctype html><html lang="${Words.language}" dir="${Words.direction}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped(title)}</title><style>
body{margin:0;min-height:100vh;box-sizing:border-box;padding:8vmin;display:flex;flex-direction:column;justify-content:center;
background:#0b0e13;color:#f1f3f6;font:max(18px,3vmin)/1.5 sans-serif}
h1{font-size:1.6em;margin:0 0 .4em}p{margin:0 0 1em;max-width:36em}.a{color:#b6bec9;overflow-wrap:anywhere}
button,a{align-self:flex-start;font:inherit;color:#0b0e13;background:#5fd0d8;border:0;border-radius:.5em;padding:.5em 1.2em;text-decoration:none}
button:focus,a:focus{outline:.2em solid #fff;outline-offset:.15em}
</style></head><body><h1>${escaped(title)}</h1><p class="a">${escaped(shown)}</p><p>${escaped(why)}</p>$again
<script>if(top!==self)document.body.remove()</script></body></html>"""
        return "data:text/html;charset=utf-8;base64," + Base64.getEncoder().encodeToString(html.toByteArray())
    }
}
