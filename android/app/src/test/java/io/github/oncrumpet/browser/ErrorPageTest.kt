package io.github.oncrumpet.browser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.mozilla.geckoview.WebRequestError
import java.util.Base64

class ErrorPageTest {
    private fun html(page: String): String {
        val start = "data:text/html;charset=utf-8;base64,"
        assertTrue(page.startsWith(start))
        return String(Base64.getDecoder().decode(page.removePrefix(start)))
    }

    @Test
    fun saysWhichAddressAndWhyAndTriesAgain() {
        val page = html(ErrorPage.couldNotOpen("https://example.org/a", WebRequestError.ERROR_UNKNOWN_HOST))
        assertTrue(page.contains("https://example.org/a"))
        assertTrue(page.contains("No website was found"))
        assertTrue(page.contains("Try again"))
    }

    @Test
    fun anAddressCannotAddToThePage() {
        val address = "https://example.org/\"><script>alert('x')</script>&"
        for (page in listOf(html(ErrorPage.couldNotOpen(address, 0)), html(ErrorPage.keepsStopping(address)))) {
            assertFalse(page.contains("<script>alert"))
            assertFalse(page.contains("org/\">"))
            assertTrue(page.contains("&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;"))
        }
    }

    @Test
    fun aCertificateErrorIsNamedAndHasNoWayPast() {
        for (code in listOf(WebRequestError.ERROR_SECURITY_BAD_CERT, WebRequestError.ERROR_BAD_HSTS_CERT, WebRequestError.ERROR_SECURITY_SSL)) {
            val page = html(ErrorPage.couldNotOpen("https://example.org/", code))
            assertTrue(page.contains("did not prove"))
            assertFalse(page.contains("addCertException"))
            assertEquals(1, Regex("<button|<a ").findAll(page).count())
        }
    }

    @Test
    fun aRefusedHomeNetworkSaysWhereToAllowIt() {
        assertTrue(ErrorPage.why(WebRequestError.ERROR_LOCAL_NETWORK_ACCESS_DENIED).contains("Android's settings"))
    }

    @Test
    fun aPageThatKeepsStoppingIsOpenedOnlyByThePerson() {
        assertTrue(html(ErrorPage.keepsStopping("https://example.org/a?b=1&c=2")).contains("href=\"https://example.org/a?b=1&amp;c=2\""))
    }
}
