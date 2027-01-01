// What each of a remote's, a game controller's and a keyboard's keys does,
// before the engine sees it. Pure, so it is unit-tested (KeysTest.kt).
//
// Most keys go to the page as they are: the engine hands the arrows, OK,
// Enter, the page keys and the media keys (play/pause, fast forward, rewind,
// next, previous) to the page as the same DOM keys a desktop gets, and the
// layer answers them there, with the seek indicator and holding
// (src/layer/parts/scrub.ts). Android never gives a page Back or Menu, so
// those are the app's. A controller's buttons become the keys they stand for
// on the desktop (src/layer/input/gamepad.ts).
package io.github.oncrumpet.browser

import android.view.KeyEvent
import android.view.MotionEvent

sealed interface KeyUse {
    /** To the view in front, unchanged. */
    data object AsItIs : KeyUse

    /** Back: what is open closes, or the page goes back. */
    data object Back : KeyUse

    /** The menu opens or closes. */
    data object Menu : KeyUse

    /** To the view in front as another key. */
    data class As(val keyCode: Int) : KeyUse

    /** An action of the layer's with no key of its own on Android: search. */
    data object Search : KeyUse
}

object Keys {
    fun use(keyCode: Int): KeyUse = when (keyCode) {
        KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_BUTTON_B -> KeyUse.Back
        KeyEvent.KEYCODE_MENU, KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_SETTINGS -> KeyUse.Menu
        // OK on a controller is the remote's OK.
        KeyEvent.KEYCODE_BUTTON_A -> KeyUse.As(KeyEvent.KEYCODE_DPAD_CENTER)
        KeyEvent.KEYCODE_BUTTON_X -> KeyUse.As(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
        KeyEvent.KEYCODE_BUTTON_L1 -> KeyUse.As(KeyEvent.KEYCODE_MEDIA_REWIND)
        KeyEvent.KEYCODE_BUTTON_R1 -> KeyUse.As(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD)
        KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_SEARCH -> KeyUse.Search
        // A remote's channel keys move a screen at a time, as Pg+ and Pg- do.
        KeyEvent.KEYCODE_CHANNEL_UP -> KeyUse.As(KeyEvent.KEYCODE_PAGE_UP)
        KeyEvent.KEYCODE_CHANNEL_DOWN -> KeyUse.As(KeyEvent.KEYCODE_PAGE_DOWN)
        else -> KeyUse.AsItIs
    }

    /** Whether a touch of this kind on a field brings up the system's keyboard: a finger's, and a pen's either end (shared/osk.ts, pressBringsKeyboard). */
    fun bringsSystemKeyboard(toolType: Int): Boolean =
        toolType == MotionEvent.TOOL_TYPE_FINGER || toolType == MotionEvent.TOOL_TYPE_STYLUS || toolType == MotionEvent.TOOL_TYPE_ERASER

    /**
     * The key the layer asks to be pressed on the page (shared/player-keys.ts:
     * the player's keys, the on-screen keyboard's own, and the keys a profile
     * may name), as an Android key code. Null for a name it does not know.
     */
    fun forPlayerKey(name: String): Int? = when (name) {
        "playPause", "space", "Space" -> KeyEvent.KEYCODE_SPACE
        "seekBack", "left", "ArrowLeft" -> KeyEvent.KEYCODE_DPAD_LEFT
        "seekForward", "right", "ArrowRight" -> KeyEvent.KEYCODE_DPAD_RIGHT
        "up", "ArrowUp" -> KeyEvent.KEYCODE_DPAD_UP
        "down", "ArrowDown" -> KeyEvent.KEYCODE_DPAD_DOWN
        "close" -> KeyEvent.KEYCODE_ESCAPE
        "backspace" -> KeyEvent.KEYCODE_DEL
        "enter", "Enter" -> KeyEvent.KEYCODE_ENTER
        "k" -> KeyEvent.KEYCODE_K
        "j" -> KeyEvent.KEYCODE_J
        "l" -> KeyEvent.KEYCODE_L
        "f" -> KeyEvent.KEYCODE_F
        "m" -> KeyEvent.KEYCODE_M
        else -> null
    }
}
