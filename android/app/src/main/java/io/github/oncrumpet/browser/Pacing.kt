// Two small counts, each so that something a website repeats cannot take the
// device over. Pure, so they are unit-tested (PacingTest.kt).
package io.github.oncrumpet.browser

/** The engine's process for a view ended. Opened again at once every time, a page that always ends it would keep the device busy without end. */
class Crashes {
    private var last: Long? = null

    /** It ended now, at `now` milliseconds. True when that is the second time within a minute. */
    fun again(now: Long): Boolean {
        val soon = last?.let { now - it < 60_000 } ?: false
        last = if (soon) null else now
        return soon
    }
}

/** A page's own messages and questions (alert, confirm, prompt), which keep every key while they are up. */
class Asking {
    private var asked = 0

    /** The person said to stop this page asking. */
    var quiet = false

    /** One more is about to be shown. True when it should offer to be the last: the page has asked before. */
    fun offerToStop(): Boolean = ++asked > 1

    fun newPage() {
        asked = 0
        quiet = false
    }
}
