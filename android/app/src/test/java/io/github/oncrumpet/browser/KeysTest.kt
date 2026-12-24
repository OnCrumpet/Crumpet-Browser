package io.github.oncrumpet.browser

import android.view.KeyEvent
import android.view.MotionEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class KeysTest {
    @Test
    fun backAndMenuAreTheApps() {
        assertEquals(KeyUse.Back, Keys.use(KeyEvent.KEYCODE_BACK))
        assertEquals(KeyUse.Back, Keys.use(KeyEvent.KEYCODE_BUTTON_B))
        assertEquals(KeyUse.Menu, Keys.use(KeyEvent.KEYCODE_MENU))
        assertEquals(KeyUse.Menu, Keys.use(KeyEvent.KEYCODE_BUTTON_START))
    }

    @Test
    fun theRemotesOtherKeysReachThePageAsTheyAre() {
        for (code in listOf(
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_REWIND,
            KeyEvent.KEYCODE_MEDIA_NEXT, KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_PAGE_UP, KeyEvent.KEYCODE_1,
        )) assertEquals(KeyUse.AsItIs, Keys.use(code))
    }

    @Test
    fun aControllersButtonsAreTheKeysTheyStandForOnTheDesktop() {
        assertEquals(KeyUse.As(KeyEvent.KEYCODE_DPAD_CENTER), Keys.use(KeyEvent.KEYCODE_BUTTON_A))
        assertEquals(KeyUse.As(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE), Keys.use(KeyEvent.KEYCODE_BUTTON_X))
        assertEquals(KeyUse.As(KeyEvent.KEYCODE_MEDIA_REWIND), Keys.use(KeyEvent.KEYCODE_BUTTON_L1))
        assertEquals(KeyUse.As(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD), Keys.use(KeyEvent.KEYCODE_BUTTON_R1))
        assertEquals(KeyUse.Search, Keys.use(KeyEvent.KEYCODE_BUTTON_Y))
        assertEquals(KeyUse.As(KeyEvent.KEYCODE_PAGE_DOWN), Keys.use(KeyEvent.KEYCODE_CHANNEL_DOWN))
    }

    @Test
    fun theLayersKeysHaveAndroidCodes() {
        assertEquals(KeyEvent.KEYCODE_SPACE, Keys.forPlayerKey("playPause"))
        assertEquals(KeyEvent.KEYCODE_DPAD_LEFT, Keys.forPlayerKey("seekBack"))
        assertEquals(KeyEvent.KEYCODE_DPAD_RIGHT, Keys.forPlayerKey("ArrowRight"))
        assertEquals(KeyEvent.KEYCODE_ESCAPE, Keys.forPlayerKey("close"))
        assertEquals(KeyEvent.KEYCODE_DEL, Keys.forPlayerKey("backspace"))
        assertEquals(KeyEvent.KEYCODE_K, Keys.forPlayerKey("k"))
        assertNull(Keys.forPlayerKey("F12"))
    }

    @Test
    fun aFingerAndAPenBringUpTheSystemsKeyboardAndAMouseDoesNot() {
        for (tool in listOf(MotionEvent.TOOL_TYPE_FINGER, MotionEvent.TOOL_TYPE_STYLUS, MotionEvent.TOOL_TYPE_ERASER)) assertTrue(Keys.bringsSystemKeyboard(tool))
        assertFalse(Keys.bringsSystemKeyboard(MotionEvent.TOOL_TYPE_MOUSE))
        assertFalse(Keys.bringsSystemKeyboard(MotionEvent.TOOL_TYPE_UNKNOWN))
    }
}
