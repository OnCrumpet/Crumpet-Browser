package io.github.oncrumpet.browser

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PacingTest {
    @Test
    fun aSecondCrashWithinAMinuteIsTheLastByItself() {
        val crashes = Crashes()
        assertFalse(crashes.again(1_000))
        assertTrue(crashes.again(50_000))
        // Opened again by the person after that, it has a new first time.
        assertFalse(crashes.again(55_000))
    }

    @Test
    fun crashesFarApartAreEachTheFirst() {
        val crashes = Crashes()
        assertFalse(crashes.again(1_000))
        assertFalse(crashes.again(61_000))
        assertFalse(crashes.again(500_000))
    }

    @Test
    fun aPageThatAsksAgainOffersToStopAndANewPageStartsOver() {
        val asking = Asking()
        assertFalse(asking.offerToStop())
        assertTrue(asking.offerToStop())
        asking.quiet = true
        asking.newPage()
        assertFalse(asking.quiet)
        assertFalse(asking.offerToStop())
    }
}
