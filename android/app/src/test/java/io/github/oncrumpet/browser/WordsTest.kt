package io.github.oncrumpet.browser

import io.github.oncrumpet.browser.Words.l
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.mozilla.geckoview.WebRequestError
import java.util.Base64
import java.util.Locale

class WordsTest {
    @After
    fun english() = Words.use("en", emptyMap())

    @Test
    fun takesTheFirstLanguageThereAreWordsIn() {
        val known = setOf("de", "zh")
        fun pick(vararg tags: String) = Words.pick(tags.map { Locale.forLanguageTag(it) }, known)
        assertEquals("de", pick("de-AT", "en-GB"))
        assertEquals("zh", pick("nl-NL", "zh-Hans-CN"))
        assertEquals("en", pick("en-US", "de-DE"))
        assertEquals("en", pick("nl-NL"))
    }

    @Test
    fun fillsTheGapsAndSaysInEnglishWhatHasNoTranslation() {
        Words.use("de", mapOf("Sign in to {site}" to "Bei {site} anmelden"))
        assertEquals("Bei a.example anmelden", l("Sign in to {site}", "site" to "a.example"))
        assertEquals("Not translated, Crumpet Browser", l("Not translated, {app}"))
    }

    @Test
    fun thePageForAnAddressThatDidNotOpenIsInTheLanguage() {
        Words.use("ar", mapOf("Try again" to "أعد المحاولة"))
        val page = ErrorPage.couldNotOpen("https://example.org/", WebRequestError.ERROR_OFFLINE)
        val html = String(Base64.getDecoder().decode(page.substringAfter("base64,")))
        assertTrue(html.contains("<html lang=\"ar\" dir=\"rtl\">"))
        assertTrue(html.contains("أعد المحاولة"))
    }
}
