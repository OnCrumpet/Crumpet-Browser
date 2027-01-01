// The app's own words in the person's language: the page for an address that
// did not open, what a page asks through the engine, and the app's messages.
// Written in English inside `l(...)`, as in the repository's TypeScript
// (src/shared/i18n.ts), and translated in the same tables, src/i18n/. The
// build puts those the app uses into assets/crumpet/words.json. One with no
// translation is said in English. Pure but for `read`, so it is unit-tested
// (WordsTest.kt).
package io.github.oncrumpet.browser

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.util.Locale

object Words {
    private const val FILE = "crumpet/words.json"

    /** The language the words are in, as HTML's `lang` names it. */
    var language = "en"
        private set
    private var table: Map<String, String> = emptyMap()

    /** Arabic is read from the right. */
    val direction: String get() = if (language == "ar") "rtl" else "ltr"

    /** Puts a language's words in place for every text asked for from now on. */
    fun use(language: String, table: Map<String, String>) {
        this.language = language
        this.table = table
    }

    /** The first of the languages asked for, best first, that there are words in; English when there is none (as `pickLanguage` does). */
    fun pick(wanted: List<Locale>, known: Set<String>): String =
        wanted.map { it.language }.firstOrNull { it == "en" || it in known } ?: "en"

    /** Reads the words for the languages Android is set to. */
    fun read(context: Context) {
        try {
            val all = JSONObject(context.assets.open(FILE).bufferedReader().use { it.readText() })
            val asked = context.resources.configuration.locales
            val language = pick((0 until asked.size()).map { asked.get(it) }, all.keys().asSequence().toSet())
            val said = all.optJSONObject(language)
            use(language, said?.keys()?.asSequence()?.associateWith { said.getString(it) } ?: emptyMap())
        } catch (e: Exception) {
            Log.e("CrumpetBrowser", "The words could not be read, so they are in English", e)
        }
    }

    /** The text in the person's language, with its `{gaps}` filled in; `{app}` is the app's own name. */
    fun l(text: String, vararg gaps: Pair<String, String>): String {
        val filled = mapOf("app" to "Crumpet Browser", *gaps)
        return Regex("\\{(\\w+)\\}").replace(table[text] ?: text) { gap ->
            val said = filled[gap.groupValues[1]]
            when {
                said == null -> gap.value
                // Set off in a language read from the right, as in src/shared/i18n.ts.
                language == "ar" && gap.groupValues[1] != "app" -> "\u2068$said\u2069"
                else -> said
            }
        }
    }
}
