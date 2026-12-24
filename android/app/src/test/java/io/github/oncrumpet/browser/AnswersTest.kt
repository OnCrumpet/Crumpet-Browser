package io.github.oncrumpet.browser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.mozilla.geckoview.GeckoSession.PromptDelegate.DateTimePrompt.Type
import java.time.LocalDateTime

class AnswersTest {
    @Test
    fun aFieldsValueComesBackAsItWas() {
        for ((type, value) in listOf(
            Type.DATE to "2026-02-28", Type.MONTH to "2026-02", Type.TIME to "07:05", Type.DATETIME_LOCAL to "2026-12-31T23:59",
            // The first and last weeks of a year can hold days of the year beside it.
            Type.WEEK to "2026-W01", Type.WEEK to "2026-W53", Type.WEEK to "2027-W01",
        )) assertEquals(value, Answers.written(type, Answers.moment(type, value)!!))
    }

    @Test
    fun aDayIsWrittenAsTheWeekItIsIn() {
        assertEquals("2026-W53", Answers.written(Type.WEEK, LocalDateTime.of(2027, 1, 1, 0, 0)))
    }

    @Test
    fun aValueThatCannotBeReadIsNone() {
        for (value in listOf(null, "", "tomorrow", "2026-13-01")) assertNull(Answers.moment(Type.DATE, value))
        assertNull(Answers.moment(Type.WEEK, "2026-1"))
        assertNull(Answers.moment(99, "2026-01-01"))
    }

    @Test
    fun aColourIsSixDigits() {
        assertEquals("#00ff7f", Answers.colour(" 00FF7F "))
        assertEquals("#00ff7f", Answers.colour("#00ff7f"))
        assertNull(Answers.colour("green"))
        assertNull(Answers.colour("#fff"))
    }
}
