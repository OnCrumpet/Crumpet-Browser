// The values a page's form fields take, to and from what Android's dialogs
// give. Pure, so they are unit-tested (AnswersTest.kt).
package io.github.oncrumpet.browser

import org.mozilla.geckoview.GeckoSession.PromptDelegate.ChoicePrompt.Choice
import org.mozilla.geckoview.GeckoSession.PromptDelegate.DateTimePrompt.Type
import java.time.DateTimeException
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.YearMonth
import java.time.temporal.IsoFields
import java.time.temporal.WeekFields
import java.util.Locale

/** One line of a page's list: a choice, or the name of a group of them, which cannot be chosen. */
data class Line(val id: String, val label: String, val depth: Int, val heading: Boolean, val enabled: Boolean, val selected: Boolean)

object Answers {
    /** A list as lines under each other: a group is its name, then its choices. A separator has nothing to say and is left out. */
    fun lines(choices: Array<Choice>, depth: Int = 0): List<Line> = choices.flatMap { c ->
        val inside = c.items
        when {
            c.separator -> emptyList()
            inside != null -> listOf(Line(c.id, c.label, depth, heading = true, enabled = false, selected = false)) + lines(inside, depth + 1)
            else -> listOf(Line(c.id, c.label, depth, heading = false, enabled = !c.disabled, selected = c.selected))
        }
    }

    /** What a date or time field holds, or null when it holds nothing that can be read. */
    fun moment(type: Int, value: String?): LocalDateTime? {
        if (value.isNullOrBlank()) return null
        return try {
            when (type) {
                Type.DATE -> LocalDate.parse(value).atStartOfDay()
                Type.MONTH -> YearMonth.parse(value).atDay(1).atStartOfDay()
                Type.WEEK -> {
                    val (year, week) = Regex("(\\d{4})-W(\\d{2})").matchEntire(value)?.destructured ?: return null
                    // 4 January is always in the first week of its year (ISO 8601).
                    LocalDate.of(year.toInt(), 1, 4).with(WeekFields.ISO.dayOfWeek(), 1).plusWeeks(week.toLong() - 1).atStartOfDay()
                }
                Type.TIME -> LocalTime.parse(value).atDate(LocalDate.of(1970, 1, 1))
                Type.DATETIME_LOCAL -> LocalDateTime.parse(value)
                else -> null
            }
        } catch (_: DateTimeException) {
            null
        }
    }

    /** What the field is given for the moment chosen, written as the HTML standard writes that kind of field. */
    fun written(type: Int, at: LocalDateTime): String {
        fun digits(pattern: String, vararg of: Int) = String.format(Locale.ROOT, pattern, *of.toTypedArray())
        val date = digits("%04d-%02d-%02d", at.year, at.monthValue, at.dayOfMonth)
        val time = digits("%02d:%02d", at.hour, at.minute)
        return when (type) {
            Type.MONTH -> date.dropLast(3)
            Type.WEEK -> digits("%04d-W%02d", at.get(IsoFields.WEEK_BASED_YEAR), at.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR))
            Type.TIME -> time
            Type.DATETIME_LOCAL -> "${date}T$time"
            else -> date
        }
    }

    /** A colour as a page takes it, or null when what was typed is not one. */
    fun colour(typed: String): String? = typed.trim().lowercase(Locale.ROOT).let { if (it.startsWith("#")) it else "#$it" }.takeIf { Regex("#[0-9a-f]{6}").matches(it) }
}
