package io.github.oncrumpet.browser

import org.junit.Assert.assertEquals
import org.junit.Test

class CoveredTest {
    private fun covered(showing: String, upright: Boolean) = Covered.page(showing, upright) to Covered.screens(showing)

    @Test
    fun aScreenReaderFindsOnlyWhatIsInFront() {
        for (upright in listOf(true, false)) {
            assertEquals(true to false, covered("home", upright))
            assertEquals(false to true, covered("page", upright))
        }
        assertEquals(true to false, covered("strip", true))
    }

    @Test
    fun besideAPanelThePageCanStillBeReached() {
        assertEquals(false to false, covered("strip", false))
    }
}
