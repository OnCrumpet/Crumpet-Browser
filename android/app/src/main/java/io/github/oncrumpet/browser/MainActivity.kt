// The one window. Two engine views: the website, and over it Crumpet
// Browser's own screens (Home, the menu, About) from the built-in extension.
// The screens decide (src/android/screens/shell.ts); this file carries out:
// it shows what they say, loads what they ask, hands the remote's keys to
// the view in front, and presses keys and moves the pointer for the layer.
package io.github.oncrumpet.browser

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.Gravity
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.CursorAnchorInfo
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedText
import android.view.inputmethod.ExtractedTextRequest
import android.widget.FrameLayout
import org.json.JSONObject
import io.github.oncrumpet.browser.Words.l
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.PermissionDelegate
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.MediaSession
import org.mozilla.geckoview.WebExtension
import org.mozilla.geckoview.WebRequestError
import org.mozilla.geckoview.WebResponse

class MainActivity : Activity() {
    private lateinit var pageView: GeckoView
    private lateinit var screensView: GeckoView
    /** On a phone or tablet: a button for the menu, which a touch screen has no key for. */
    private var menuButton: View? = null
    private lateinit var page: GeckoSession
    private lateinit var screens: GeckoSession

    /** The layer on the website now in front; each page that loads opens a new one. */
    private var pagePort: WebExtension.Port? = null
    private var screensPort: WebExtension.Port? = null
    private var extension: WebExtension? = null

    /** What the screens last said to show (decide.ts, showingFor). */
    private var showing = "home"
    private var pageInfo = PageInfo()
    /** A link from another app, kept until the screens are listening. */
    private var waitingUrl: String? = null
    /** When a finger or a pen last touched the screen: the system's own keyboard may come up just after (shared/osk.ts). */
    private var touchedAt = 0L

    private data class PageInfo(
        val url: String = "",
        val title: String = "",
        val canGoBack: Boolean = false,
        val canGoForward: Boolean = false,
        val loading: Boolean = false,
        /** The address could not be opened: what is shown for it is ErrorPage's. */
        val failed: Boolean = false,
    )

    /** An address the engine has just said it could not open, and why; its error page comes next. */
    private var failure: Pair<String, Int>? = null
    /** Where the page was in its history, as the engine last said, to put it back after its process ended. */
    private var pageState: GeckoSession.SessionState? = null
    /** `pageInfo` says a website that the engine no longer holds. It is opened again once the page is in front. */
    private var pageOwed = false
    /** The website that ended the engine's process twice, and what is shown for it until the person tries again. */
    private var stopped: Pair<String, String>? = null
    private val pageCrashes = Crashes()

    /** Crumpet Browser's own screens still have to be loaded: at the start, and after their process ended. */
    private var screensOwed = true
    private val screensCrashes = Crashes()

    /** Between onStart and onStop, and between onResume and onPause. */
    private var started = false
    private var resumed = false

    /** What the engine was last told of whether the page can be seen; null for an engine that has not been told. */
    private var pageSeen: Boolean? = null

    /** The layer says a video is playing. */
    private var playing = false
    /** What the page is playing, as the engine sees it: sound that no player the layer knows makes is here too. */
    private var media: MediaSession? = null

    private lateinit var questions: Questions
    /** What to do with the answer of Android's file chooser, while it is open. */
    private var fileAnswer: ((Intent?) -> Unit)? = null
    /** The engine waits to hear whether Android lets the app reach the home network. */
    private var networkAnswer: PermissionDelegate.Callback? = null

    /** A TV, or anything without a touch screen: pages get the width of a desk screen, as the decision of 2026-11-19 says. */
    private val onTv: Boolean
        get() = (resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK) == Configuration.UI_MODE_TYPE_TELEVISION ||
            !packageManager.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Words.read(this)
        val runtime = Engine.runtime(this)
        val version = packageManager.getPackageInfo(packageName, 0).versionName ?: "0"

        page = GeckoSession(
            GeckoSessionSettings.Builder()
                .userAgentOverride(Identity.userAgent(version))
                // Behind Home, and with the app away, nothing on the page plays on.
                .suspendMediaWhenInactive(true)
                .viewportMode(if (onTv) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
                .build(),
        )
        screens = GeckoSession(GeckoSessionSettings.Builder().userAgentOverride(Identity.userAgent(version)).build())
        page.open(runtime)
        screens.open(runtime)
        questions = Questions(
            this,
            inFront = { showing == "page" && started },
            site = { Uri.parse(pageInfo.url).host ?: l("This page") },
            menu = { tellScreens(JSONObject().put("do", "key").put("what", "menu")) },
            choose = ::chooseFile,
            notice = ::notice,
        )
        watchPage()
        watchScreens()

        pageView = GeckoView(this).apply { setSession(page) }
        // Drawn as an ordinary view, so it lies over the page's own surface
        // whatever order Android puts surfaces in.
        screensView = GeckoView(this).apply {
            setViewBackend(GeckoView.BACKEND_TEXTURE_VIEW)
            setSession(screens)
        }
        setContentView(
            FrameLayout(this).apply {
                // Android draws apps under its bars from version 15: the page
                // starts below the status bar and ends above the navigation bar
                // and the system's keyboard (on a TV there are none).
                setOnApplyWindowInsetsListener { view, insets ->
                    if (Build.VERSION.SDK_INT >= 30) {
                        val bars = insets.getInsets(
                            android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.displayCutout() or android.view.WindowInsets.Type.ime(),
                        )
                        view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                    } else {
                        @Suppress("DEPRECATION")
                        view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                    }
                    insets
                }
                addView(pageView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
                addView(screensView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
                if (!onTv) {
                    val size = (48 * resources.displayMetrics.density).toInt()
                    menuButton = android.widget.TextView(this@MainActivity).apply {
                        text = "\u2630"
                        textSize = 22f
                        gravity = Gravity.CENTER
                        setTextColor(0xfff1f3f6.toInt())
                        background = android.graphics.drawable.GradientDrawable().apply {
                            shape = android.graphics.drawable.GradientDrawable.OVAL
                            setColor(0xcc141920.toInt())
                        }
                        contentDescription = "Menu"
                        setOnClickListener { tellScreens(JSONObject().put("do", "key").put("what", "menu")) }
                    }
                    addView(menuButton, FrameLayout.LayoutParams(size, size, Gravity.BOTTOM or Gravity.END).apply {
                        setMargins(0, 0, size / 3, size / 3)
                    })
                }
            },
        )
        if (savedInstanceState == null) {
            show("home")
            // Not the link of a start long past, which Android hands over again
            // when the app is opened from the list of recent ones.
            if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) waitingUrl = linkIn(intent)
        } else putBack(savedInstanceState)
        current = this
        if (Build.VERSION.SDK_INT >= 33)
            onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback as android.window.OnBackInvokedCallback)

        Engine.extension(this).accept({ ext ->
            if (ext == null || isDestroyed) return@accept
            extension = ext
            page.webExtensionController.setMessageDelegate(ext, pageMessages, NATIVE_APP)
            screens.webExtensionController.setMessageDelegate(ext, screensMessages, NATIVE_APP)
            // An extension page in a session may be heard as the extension's own rather than the session's.
            ext.setMessageDelegate(screensMessages, NATIVE_APP)
            openScreens()
        }, { e -> Log.e(TAG, "The layer could not be installed", e) })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val url = linkIn(intent) ?: return
        if (screensPort != null) tellScreens(JSONObject().put("do", "open").put("url", url)) else waitingUrl = url
    }

    private fun linkIn(intent: Intent?): String? =
        intent?.takeIf { it.action == Intent.ACTION_VIEW }?.dataString?.takeIf { it.startsWith("https://") || it.startsWith("http://") }

    override fun onStart() {
        super.onStart()
        started = true
        attend()
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        if (screensOwed) openScreens()
        if (showing != "home") openOwedPage()
    }

    override fun onPause() {
        super.onPause()
        resumed = false
        if (showing != "home") pausePlayer()
    }

    override fun onStop() {
        super.onStop()
        started = false
        attend()
    }

    /**
     * Android may end the app while it is away, and makes the window anew for
     * some changes of its settings: the website is kept across both. The
     * engine's own record holds the page's history too; a very long one is
     * left out, since Android ends an app that hands it too much.
     */
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        waitingUrl?.let { outState.putString("waiting", it) }
        if (!isWeb(pageInfo.url)) return
        outState.putString("url", pageInfo.url)
        outState.putString("title", pageInfo.title)
        outState.putBoolean("front", showing != "home")
        stateOf(pageInfo.url)?.toString()?.takeIf { it.length <= LONGEST_STATE }?.let { outState.putString("state", it) }
    }

    private fun putBack(kept: Bundle) {
        waitingUrl = kept.getString("waiting")
        val url = kept.getString("url")
        if (url != null && isWeb(url)) {
            pageInfo = PageInfo(url = url, title = kept.getString("title") ?: "")
            pageState = kept.getString("state")?.let { GeckoSession.SessionState.fromString(it) }
            pageOwed = true
        }
        show(if (pageOwed && kept.getBoolean("front")) "page" else "home")
    }

    override fun onDestroy() {
        super.onDestroy()
        questions.close()
        networkAnswer?.reject()
        networkAnswer = null
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.unregisterOnBackInvokedCallback(backCallback as android.window.OnBackInvokedCallback)
        // The extension outlives the window. Unless a newer window has it already, nothing of this one hears it any more.
        if (current === this) {
            extension?.setMessageDelegate(null, NATIVE_APP)
            current = null
        }
        pagePort = null
        screensPort = null
        // Closed, not only dropped: a page left open plays on, and the screens
        // of a window that has gone would write their old list of sites over
        // the next window's.
        for (session in listOf(page, screens)) {
            session.navigationDelegate = null
            session.progressDelegate = null
            session.contentDelegate = null
            session.promptDelegate = null
            session.mediaSessionDelegate = null
            if (session.isOpen) session.close()
        }
    }

    // ---- Android's own questions ----

    private fun chooseFile(intent: Intent, answer: (Intent?) -> Unit): Boolean {
        fileAnswer?.invoke(null)
        fileAnswer = null
        return try {
            @Suppress("DEPRECATION")
            startActivityForResult(intent, FILE_CHOSEN)
            fileAnswer = answer
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    @Deprecated("Android's newer way needs a library this app does not carry")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != FILE_CHOSEN) return
        val answer = fileAnswer
        fileAnswer = null
        answer?.invoke(data.takeIf { resultCode == RESULT_OK })
    }

    /**
     * From Android 17 an app reaches a router, a media server or a disk at
     * home only when the person has said yes to Android. The engine asks when
     * a page first tries; that one question is passed on, and no other
     * (docs/DECISIONS.md, 2026-12-24).
     */
    private fun askAndroid(permissions: Array<out String>?, callback: PermissionDelegate.Callback) {
        if (permissions?.singleOrNull() != LOCAL_NETWORK || Build.VERSION.SDK_INT < 37) return callback.reject()
        if (checkSelfPermission(LOCAL_NETWORK) == PackageManager.PERMISSION_GRANTED) return callback.grant()
        networkAnswer?.reject()
        networkAnswer = callback
        requestPermissions(arrayOf(LOCAL_NETWORK), NETWORK_ASKED)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode != NETWORK_ASKED) return
        val answer = networkAnswer ?: return
        networkAnswer = null
        if (grantResults.firstOrNull() != PackageManager.PERMISSION_GRANTED) return answer.reject()
        answer.grant()
        // The page that made it ask did not wait for the answer.
        if (pageInfo.failed && page.isOpen) page.reload()
    }

    // ---- What is shown ----

    /** `home`: the screens fill the window. `strip`: they are a panel at the side of the page. `page`: the page alone. */
    private fun show(what: String) {
        if (what == "home" && showing != "home") pausePlayer()
        showing = what
        if (what != "home") openOwedPage()
        val width = resources.displayMetrics.widthPixels
        val params = screensView.layoutParams as FrameLayout.LayoutParams
        // Both views stay on the screen, the screens' moved out of sight when
        // not wanted, so neither the page nor the screens ever start drawing
        // from nothing. (On the Lab's emulators, with no graphics chip, the
        // engine's renderer spun for good as soon as the two were drawn at
        // once, whatever the layout, until the test set the engine to draw in
        // software: docs/ANDROID.md, "Testing". [Not tried on a real TV.])
        // A phone held upright has no room for a panel beside the page: it takes the width.
        val upright = resources.displayMetrics.heightPixels > width
        params.width = if (what == "strip" && !upright) (width * PANEL_WIDTH).toInt() else FrameLayout.LayoutParams.MATCH_PARENT
        params.gravity = Gravity.END
        screensView.layoutParams = params
        screensView.translationX = if (what == "page") width.toFloat() * 2 else 0f
        // Out of a screen reader's way when out of sight. [Not tried with TalkBack.]
        fun reach(view: View, covered: Boolean) {
            view.importantForAccessibility =
                if (covered) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_YES
        }
        reach(pageView, Covered.page(what, upright))
        reach(screensView, Covered.screens(what))
        if (what == "page") pageView.requestFocus() else screensView.requestFocus()
        menuButton?.visibility = if (what == "page") View.VISIBLE else View.GONE
        if (page.isOpen) page.setFocused(what == "page")
        if (screens.isOpen) screens.setFocused(what != "page")
        tellPage(JSONObject().put("do", "front").put("on", what == "page"))
        attend()
    }

    /**
     * Behind Home, or with the app away, the page rests: it stays as it is,
     * its sound and its videos stop (as on the desktop), and it is no reason
     * to keep the screen on. In front again, what was not paused goes on.
     */
    private fun attend() {
        val seen = started && showing != "home"
        if (page.isOpen && seen != pageSeen) {
            pageSeen = seen
            page.setActive(seen)
        }
        if (playing && showing != "home") window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    /**
     * Pauses what plays, so that it waits for the person. Asked of the engine
     * where it knows what plays, else of the layer; never of both, since the
     * layer presses the player's own key, which pauses and plays in turn.
     */
    private fun pausePlayer() {
        media?.pause() ?: tellPage(JSONObject().put("do", "away"))
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // A turned screen is a new width for the strip.
        screensView.post { show(showing) }
    }

    // ---- The remote, a controller, a keyboard ----

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val front = if (showing == "page") pageView else screensView
        return when (val use = Keys.use(event.keyCode)) {
            KeyUse.AsItIs -> super.dispatchKeyEvent(event)
            is KeyUse.As -> front.dispatchKeyEvent(KeyEvent(event.downTime, event.eventTime, event.action, use.keyCode, event.repeatCount, event.metaState))
            // From Android 13 the system's Back is answered by backCallback
            // (below): left to the system, Back from here closed the app
            // whatever was done with the key (Google TV, Android 16, 2026-12-20).
            KeyUse.Back -> if (event.keyCode == KeyEvent.KEYCODE_BACK && Build.VERSION.SDK_INT >= 33) super.dispatchKeyEvent(event)
            else {
                // Held, Back is still one press: its repeats do nothing.
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) back()
                true
            }
            KeyUse.Menu -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0)
                    tellScreens(JSONObject().put("do", "key").put("what", "menu"))
                true
            }
            KeyUse.Search -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 && showing == "page")
                    tellPage(JSONObject().put("do", "action").put("action", JSONObject().put("type", "search")))
                true
            }
        }
    }

    /** Back, as the system gives it from Android 13: every Back is Crumpet Browser's, which decides when to leave. */
    private val backCallback: Any? = if (Build.VERSION.SDK_INT >= 33) android.window.OnBackInvokedCallback { back() } else null

    private fun back() {
        Log.d(TAG, "Back, with $showing in front; a layer on the page: ${pagePort != null}")
        when {
            showing != "page" -> tellScreens(JSONObject().put("do", "key").put("what", "back"))
            pagePort != null -> tellPage(JSONObject().put("do", "back"))
            // A page with no layer (one that failed to load): Back goes back, or Home.
            else -> tellScreens(JSONObject().put("do", "layer").put("msg", JSONObject().put("kind", "back")))
        }
    }

    /**
     * A controller's sticks and hat are left to Android, which turns them into
     * the arrow keys when no view takes them, and those come to dispatchKeyEvent.
     */
    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
        if (event.isFromSource(InputDevice.SOURCE_JOYSTICK) || event.isFromSource(InputDevice.SOURCE_GAMEPAD)) return false
        return super.dispatchGenericMotionEvent(event)
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (Keys.bringsSystemKeyboard(event.getToolType(0))) touchedAt = SystemClock.uptimeMillis()
        return super.dispatchTouchEvent(event)
    }

    // ---- What the layer asks for ----

    /** A key pressed on a view, as a keyboard's would be: the site's player decides what it does (Hard rule 2). */
    private fun press(view: GeckoView, keyCode: Int) {
        val now = SystemClock.uptimeMillis()
        view.dispatchKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
        view.dispatchKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
    }

    /** Text typed into the field with the cursor, as the system's keyboard types it. */
    private fun type(view: GeckoView, text: String) {
        val connection = view.onCreateInputConnection(EditorInfo())
        if (connection != null) {
            connection.commitText(text, 1)
            return
        }
        val map = android.view.KeyCharacterMap.load(android.view.KeyCharacterMap.VIRTUAL_KEYBOARD)
        map.getEvents(text.toCharArray())?.forEach { view.dispatchKeyEvent(it) }
    }

    /** The pointer moved to a point of the view (the layer has turned it into the screen's pixels), or clicked there. */
    private fun mouse(view: GeckoView, x: Float, y: Float, click: Boolean) {
        val now = SystemClock.uptimeMillis()
        fun event(action: Int, buttons: Int): MotionEvent {
            val props = MotionEvent.PointerProperties().apply { id = 0; toolType = MotionEvent.TOOL_TYPE_MOUSE }
            val coords = MotionEvent.PointerCoords().apply { this.x = x; this.y = y; pressure = if (buttons != 0) 1f else 0f }
            return MotionEvent.obtain(now, SystemClock.uptimeMillis(), action, 1, arrayOf(props), arrayOf(coords), 0, buttons, 1f, 1f, 0, 0, InputDevice.SOURCE_MOUSE, 0)
        }
        val controller = view.panZoomController
        for (step in listOf(x - 3f, x)) {
            val e = event(MotionEvent.ACTION_HOVER_MOVE, 0)
            e.setLocation(step, y)
            controller.onMouseEvent(e)
            e.recycle()
        }
        if (!click) return
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
            val e = event(action, if (action == MotionEvent.ACTION_DOWN) MotionEvent.BUTTON_PRIMARY else 0)
            controller.onMouseEvent(e)
            e.recycle()
        }
    }

    /** What a layer said, on the page or on the screens. Only these few things are done; anything else is dropped. */
    private fun fromLayer(view: GeckoView, msg: JSONObject) {
        when (msg.optString("kind")) {
            // Not to a page behind Home: the key was meant for what was in front.
            "playerKey" -> if (view != pageView || showing != "home") Keys.forPlayerKey(msg.optString("key"))?.let { press(view, it) }
            "typeText" -> msg.optString("text").takeIf { it.isNotEmpty() && it.length <= 2000 }?.let { type(view, it) }
            "hover" -> mouse(view, msg.optDouble("x").toFloat(), msg.optDouble("y").toFloat(), false)
            "revealControls" -> {
                val at = msg.optJSONObject("at")
                mouse(view, at?.optDouble("x")?.toFloat() ?: (view.width / 2f), at?.optDouble("y")?.toFloat() ?: (view.height / 2f), false)
            }
            "pictureClick" -> if (view == pageView && showing == "page" && msg.has("x"))
                mouse(view, msg.optDouble("x").toFloat(), msg.optDouble("y").toFloat(), true)
            "playback" -> if (view == pageView) setPlaying(msg.optBoolean("playing"))
            // Going back, the menu and quitting are decided by the screens.
            "back", "menu", "exit" -> if (view == pageView) tellScreens(JSONObject().put("do", "layer").put("msg", JSONObject().put("kind", msg.optString("kind"))))
        }
    }

    // ---- The two ports ----

    private fun tellPage(msg: JSONObject) = pagePort?.postMessage(msg)

    private fun tellScreens(msg: JSONObject) {
        // Screens that stopped twice come up again for a key, not for the page's news.
        if (screensPort == null && screensOwed && resumed && msg.optString("do") != "page") openScreens()
        screensPort?.postMessage(msg)
    }

    private fun notice(text: String) {
        tellPage(JSONObject().put("do", "notice").put("text", text))
    }

    private fun setPlaying(on: Boolean) {
        playing = on
        attend()
    }

    /** The layer in front, or none. What the last one said was playing went with it: a page that is left does not say so. */
    private fun setPagePort(port: WebExtension.Port?) {
        pagePort = port
        setPlaying(false)
    }

    private fun pageToScreens() {
        val info = pageInfo
        tellScreens(
            JSONObject().put("do", "page").put(
                "page",
                if (info.url.isEmpty()) JSONObject.NULL else JSONObject()
                    .put("url", info.url).put("title", info.title)
                    .put("canGoBack", info.canGoBack).put("canGoForward", info.canGoForward)
                    .put("loading", info.loading).put("failed", info.failed),
            ),
        )
    }

    private val pageMessages = object : WebExtension.MessageDelegate {
        override fun onConnect(port: WebExtension.Port) {
            // Only the layer's content script on the page in front.
            if (port.sender.session != page || port.sender.environmentType != WebExtension.MessageSender.ENV_TYPE_CONTENT_SCRIPT) {
                port.disconnect()
                return
            }
            setPagePort(port)
            port.setDelegate(object : WebExtension.PortDelegate {
                override fun onPortMessage(message: Any, port: WebExtension.Port) {
                    if (message is JSONObject) fromLayer(pageView, message)
                }

                override fun onDisconnect(port: WebExtension.Port) {
                    if (pagePort == port) setPagePort(null)
                }
            })
            tellPage(JSONObject().put("do", "front").put("on", showing == "page"))
        }
    }

    private val screensMessages = object : WebExtension.MessageDelegate {
        override fun onConnect(port: WebExtension.Port) {
            // Only Crumpet Browser's own screens, never a content script on a website.
            val base = extension?.metaData?.baseUrl ?: ""
            if (port.sender.environmentType != WebExtension.MessageSender.ENV_TYPE_EXTENSION || base.isEmpty() || !port.sender.url.startsWith(base)) {
                port.disconnect()
                return
            }
            screensPort = port
            port.setDelegate(object : WebExtension.PortDelegate {
                override fun onPortMessage(message: Any, port: WebExtension.Port) {
                    if (message is JSONObject) fromScreens(message)
                }

                override fun onDisconnect(port: WebExtension.Port) {
                    if (screensPort == port) screensPort = null
                }
            })
            pageToScreens()
            waitingUrl?.let { url ->
                waitingUrl = null
                tellScreens(JSONObject().put("do", "open").put("url", url))
            }
        }
    }

    private fun fromScreens(msg: JSONObject) {
        // What the screens ask for, never what a page says: no address typed, only what was done.
        Log.d(TAG, "screens: ${msg.optString("do")} ${msg.optString("showing")}")
        when (msg.optString("do")) {
            "open" -> msg.optString("url").takeIf { it.startsWith("https://") || it.startsWith("http://") }?.let {
                // The system's keyboard, up for Home's field, has done its work.
                (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(screensView.windowToken, 0)
                // What was there before is not wanted any more.
                questions.close()
                pageOwed = false
                stopped = null
                if (!page.isOpen) page.open(Engine.runtime(this))
                page.loadUri(it)
            }
            "show" -> msg.optString("showing").takeIf { it in setOf("home", "page", "strip") }?.let { show(it) }
            "back" -> page.goBack()
            "forward" -> page.goForward()
            "reload" -> stopped?.let { (address, _) ->
                stopped = null
                page.loadUri(address)
            } ?: page.reload()
            "stop" -> page.stop()
            "notice" -> notice(msg.optString("text").take(200))
            "leave" -> moveTaskToBack(true)
            "quit" -> finishAndRemoveTask()
            "layer" -> msg.optJSONObject("msg")?.let { fromLayer(screensView, it) }
        }
    }

    // ---- The website's session ----

    private fun watchPage() {
        page.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, perms: MutableList<GeckoSession.PermissionDelegate.ContentPermission>, hasUserGesture: Boolean) {
                // The page shown for a website that keeps stopping stands for that website.
                val instead = stopped?.takeIf { (_, shown) -> shown == url }?.first
                val at = instead ?: url ?: ""
                if (instead == null) stopped = null
                val failed = instead != null || failure?.first == url
                failure = null
                pageInfo = pageInfo.copy(url = at, title = if (at != pageInfo.url) "" else pageInfo.title, failed = failed)
                pageToScreens()
            }

            override fun onCanGoBack(session: GeckoSession, canGoBack: Boolean) {
                pageInfo = pageInfo.copy(canGoBack = canGoBack)
                pageToScreens()
            }

            override fun onCanGoForward(session: GeckoSession, canGoForward: Boolean) {
                pageInfo = pageInfo.copy(canGoForward = canGoForward)
                pageToScreens()
            }

            // Only websites open in the page; the app's own files and the engine's insides never do.
            override fun onLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny> =
                GeckoResult.fromValue(if (mayOpen(request.uri) || request.uri == stopped?.second) AllowOrDeny.ALLOW else AllowOrDeny.DENY)

            override fun onSubframeLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny> =
                GeckoResult.fromValue(if (mayOpen(request.uri) || request.uri.startsWith("blob:") || request.uri.startsWith("data:")) AllowOrDeny.ALLOW else AllowOrDeny.DENY)

            // A pop-up opens in the same view, as on the desktop.
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession>? {
                // An empty one, which the site means to fill in itself, has
                // nothing to show here, and would take the site's own page away.
                if (isWeb(uri)) page.loadUri(uri)
                else notice(l("This site tried to open another window, which {app} for Android cannot do yet"))
                return null
            }

            // With no answer here the engine shows nothing at all, or the page before.
            override fun onLoadError(session: GeckoSession, uri: String?, error: WebRequestError): GeckoResult<String> {
                if (uri != null) failure = uri to error.code
                return GeckoResult.fromValue(ErrorPage.couldNotOpen(uri ?: "", error.code))
            }
        }
        page.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onPageStart(session: GeckoSession, url: String) {
                questions.asking.newPage()
                // (The error page itself starts too, and is not a website.)
                if (isWeb(url)) failure = null
                pageInfo = pageInfo.copy(loading = true)
                pageToScreens()
            }

            override fun onPageStop(session: GeckoSession, success: Boolean) {
                pageInfo = pageInfo.copy(loading = false)
                pageToScreens()
                tellPage(JSONObject().put("do", "loading").put("on", false))
            }

            override fun onSessionStateChange(session: GeckoSession, sessionState: GeckoSession.SessionState) {
                pageState = sessionState
            }
        }
        page.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) {
                pageInfo = pageInfo.copy(title = title ?: "")
                pageToScreens()
            }

            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                // A video asking for the whole screen gets it, system bars included.
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = if (fullScreen)
                    View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                else 0
            }

            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                notice(l("Downloads are not in {app} for Android yet"))
            }

            // The engine's process for the page went away: start again where
            // it was. Not without end for a page that brings it down itself.
            override fun onCrash(session: GeckoSession) {
                val url = pageInfo.url
                if (pageCrashes.again(SystemClock.elapsedRealtime()) && isWeb(url)) stopped = url to ErrorPage.keepsStopping(url)
                lostPage()
            }

            // Android took it for its memory, which it gets to keep until the page is wanted.
            override fun onKill(session: GeckoSession) = lostPage()
        }
        page.permissionDelegate = object : PermissionDelegate {
            // Protected video goes through Android's own decoder (MediaDrm) and
            // the engine's standard interface; allowing the question is all that
            // is done (Hard rule 2). Everything else is refused until Android has
            // a way to ask the person (Hard rule 13).
            override fun onContentPermissionRequest(session: GeckoSession, perm: PermissionDelegate.ContentPermission): GeckoResult<Int> =
                GeckoResult.fromValue(
                    if (perm.permission == PermissionDelegate.PERMISSION_MEDIA_KEY_SYSTEM_ACCESS) PermissionDelegate.ContentPermission.VALUE_ALLOW
                    else PermissionDelegate.ContentPermission.VALUE_DENY,
                )

            override fun onAndroidPermissionsRequest(session: GeckoSession, permissions: Array<out String>?, callback: PermissionDelegate.Callback) = askAndroid(permissions, callback)

            override fun onMediaPermissionRequest(session: GeckoSession, uri: String, video: Array<out PermissionDelegate.MediaSource>?, audio: Array<out PermissionDelegate.MediaSource>?, callback: PermissionDelegate.MediaCallback) = callback.reject()
        }
        page.promptDelegate = questions
        page.mediaSessionDelegate = object : MediaSession.Delegate {
            override fun onActivated(session: GeckoSession, mediaSession: MediaSession) {
                media = mediaSession
            }

            override fun onDeactivated(session: GeckoSession, mediaSession: MediaSession) {
                media = null
            }
        }
        page.textInput.setDelegate(KeyboardRule(page))
    }

    private fun lostPage() {
        questions.close()
        media = null
        if (page.isOpen) page.close()
        pageSeen = null
        setPagePort(null)
        pageOwed = true
        if (resumed && showing != "home") openOwedPage()
    }

    /** Opens again the website the engine lost, or that was open when Android ended the app. */
    private fun openOwedPage() {
        if (!pageOwed) return
        pageOwed = false
        if (!page.isOpen) page.open(Engine.runtime(this))
        val url = pageInfo.url
        val shown = stopped?.second
        val state = stateOf(url)
        when {
            shown != null -> page.loadUri(shown)
            state != null -> page.restoreState(state)
            isWeb(url) -> page.loadUri(url)
        }
        attend()
    }

    /** The engine's record of the page and its history, if it is of this address: it is a few seconds behind. */
    private fun stateOf(url: String): GeckoSession.SessionState? =
        pageState?.takeIf { state -> state.isNotEmpty() && state.currentIndex in state.indices && state[state.currentIndex].uri == url }

    private fun isWeb(uri: String): Boolean = uri.startsWith("https://") || uri.startsWith("http://")

    private fun mayOpen(uri: String): Boolean =
        isWeb(uri) || uri == "about:blank"

    /**
     * The system's own keyboard comes up only just after a finger or a pen
     * touched the screen; for the remote, Crumpet Browser's keyboard is drawn
     * by the layer (shared/osk.ts, pressBringsKeyboard). Everything else a
     * keyboard is told is the engine's own to tell: above all that another
     * field has the cursor, without which a keyboard would go on treating a
     * password as the words typed before it.
     */
    private inner class KeyboardRule(session: GeckoSession) : GeckoSession.TextInputDelegate {
        /** The engine's own, which is what it answers with while it has been given no other. */
        private val engines = session.textInput.delegate

        override fun showSoftInput(session: GeckoSession) {
            if (SystemClock.uptimeMillis() - touchedAt > 1500) return
            val view = if (session == page) pageView else screensView
            (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(view, 0)
        }

        override fun hideSoftInput(session: GeckoSession) = engines.hideSoftInput(session)
        override fun restartInput(session: GeckoSession, reason: Int) = engines.restartInput(session, reason)
        override fun updateSelection(session: GeckoSession, selStart: Int, selEnd: Int, compositionStart: Int, compositionEnd: Int) =
            engines.updateSelection(session, selStart, selEnd, compositionStart, compositionEnd)
        override fun updateExtractedText(session: GeckoSession, request: ExtractedTextRequest, text: ExtractedText) =
            engines.updateExtractedText(session, request, text)
        override fun updateCursorAnchorInfo(session: GeckoSession, info: CursorAnchorInfo) = engines.updateCursorAnchorInfo(session, info)
    }

    // ---- Crumpet Browser's own screens' session ----

    @SuppressLint("WrongConstant")
    private fun watchScreens() {
        screens.navigationDelegate = object : GeckoSession.NavigationDelegate {
            // Nothing but the screens' own page ever loads here.
            override fun onLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny> {
                val base = extension?.metaData?.baseUrl
                return GeckoResult.fromValue(if (base != null && request.uri.startsWith(base)) AllowOrDeny.ALLOW else AllowOrDeny.DENY)
            }
        }
        screens.textInput.setDelegate(KeyboardRule(screens))
        // The engine asks for the app's own permissions through whichever view
        // it opened last, so the one about the home network can come here.
        screens.permissionDelegate = object : PermissionDelegate {
            override fun onAndroidPermissionsRequest(session: GeckoSession, permissions: Array<out String>?, callback: PermissionDelegate.Callback) = askAndroid(permissions, callback)
            override fun onContentPermissionRequest(session: GeckoSession, perm: PermissionDelegate.ContentPermission): GeckoResult<Int> =
                GeckoResult.fromValue(PermissionDelegate.ContentPermission.VALUE_DENY)
        }
        screens.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onCrash(session: GeckoSession) = lostScreens(screensCrashes.again(SystemClock.elapsedRealtime()))
            // Android ends this process too when memory is short.
            override fun onKill(session: GeckoSession) = lostScreens(false)
        }
    }

    /** Home and the menu went with their process. They come back at once, or when the app is next in front or a key asks for them. */
    private fun lostScreens(wait: Boolean) {
        screensPort = null
        if (screens.isOpen) screens.close()
        screensOwed = true
        if (resumed && !wait) openScreens()
    }

    private fun openScreens() {
        val base = extension?.metaData?.baseUrl ?: return
        screensOwed = false
        if (!screens.isOpen) screens.open(Engine.runtime(this))
        // They start on Home, unless told that a website is in front (screens/shell.ts).
        screens.loadUri("${base}screens.html${if (showing == "home") "" else "#page"}")
    }

    companion object {
        private const val TAG = "CrumpetBrowser"
        private const val NATIVE_APP = "crumpet"
        /** The share of the width a panel takes beside a website, as on the desktop (src/main/browser/core.ts, PANEL_WIDTH). */
        private const val PANEL_WIDTH = 0.38
        /** Android asks the person this one from version 17. */
        private const val LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK"
        private const val NETWORK_ASKED = 1
        private const val FILE_CHOSEN = 2
        /** In letters. All that an app hands Android at once must stay under 1 MB. */
        private const val LONGEST_STATE = 100_000
        /** The window that hears the extension: a new one can be there before the old one has gone. */
        @SuppressLint("StaticFieldLeak")
        private var current: MainActivity? = null
    }
}
