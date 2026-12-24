package io.github.oncrumpet.browser

/**
 * Which of the two views a screen reader may go into. Both stay on the screen,
 * one over the other or moved out of sight, so TalkBack would otherwise find
 * what the person cannot see. `showing` is what MainActivity.show is given.
 */
object Covered {
    /** Home covers the website, and so does a panel on a phone held upright. Beside a narrower panel it can be seen. */
    fun page(showing: String, upright: Boolean): Boolean = showing == "home" || (showing == "strip" && upright)

    /** With the website alone in front, the screens are moved out of sight. */
    fun screens(showing: String): Boolean = showing == "page"
}
