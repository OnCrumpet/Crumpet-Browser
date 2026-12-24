// The one window. Two engine views: the website, and over it Crumpet
// Browser's own screens (Home, the menu, About) from the built-in extension.
// The screens decide (src/android/screens/shell.ts); this file carries out:
// it shows what they say, loads what they ask, hands the remote's keys to
// the view in front, and presses keys and moves the pointer for the layer.
package io.github.oncrumpet.browser

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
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
import android.view.inputmethod.EditorInfo
import android.widget.FrameLayout
import org.json.JSONObject
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.PermissionDelegate
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.WebExtension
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
    /** When a finger last touched the screen: the system's own keyboard may come up just after (shared/osk.ts). */
    private var touchedAt = 0L

    private data class PageInfo(
        val url: String = "",
        val title: String = "",
        val canGoBack: Boolean = false,
        val canGoForward: Boolean = false,
        val loading: Boolean = false,
    )

    /** A TV, or anything without a touch screen: pages get the width of a desk screen, as the decision of 2026-11-19 says. */
    private val onTv: Boolean
        get() = (resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK) == Configuration.UI_MODE_TYPE_TELEVISION ||
            !packageManager.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val runtime = Engine.runtime(this)
        val version = packageManager.getPackageInfo(packageName, 0).versionName ?: "0"

        page = GeckoSession(
            GeckoSessionSettings.Builder()
                .userAgentOverride(Identity.userAgent(version))
                .viewportMode(if (onTv) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
                .build(),
        )
        screens = GeckoSession(GeckoSessionSettings.Builder().userAgentOverride(Identity.userAgent(version)).build())
        page.open(runtime)
        screens.open(runtime)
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
        show("home")
        waitingUrl = linkIn(intent)
        if (Build.VERSION.SDK_INT >= 33)
            onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback as android.window.OnBackInvokedCallback)

        Engine.extension(this).accept({ ext ->
            if (ext == null) return@accept
            extension = ext
            page.webExtensionController.setMessageDelegate(ext, pageMessages, NATIVE_APP)
            screens.webExtensionController.setMessageDelegate(ext, screensMessages, NATIVE_APP)
            // An extension page in a session may be heard as the extension's own rather than the session's.
            ext.setMessageDelegate(screensMessages, NATIVE_APP)
            screens.loadUri("${ext.metaData.baseUrl}screens.html")
        }, { e -> Log.e(TAG, "The layer could not be installed", e) })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val url = linkIn(intent) ?: return
        if (screensPort != null) tellScreens(JSONObject().put("do", "open").put("url", url)) else waitingUrl = url
    }

    private fun linkIn(intent: Intent?): String? =
        intent?.takeIf { it.action == Intent.ACTION_VIEW }?.dataString?.takeIf { it.startsWith("https://") || it.startsWith("http://") }

    override fun onPause() {
        super.onPause()
        tellPage(JSONObject().put("do", "away"))
    }

    // ---- What is shown ----

    /** `home`: the screens fill the window. `strip`: they are a panel at the side of the page. `page`: the page alone. */
    private fun show(what: String) {
        showing = what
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
        page.setFocused(what == "page")
        screens.setFocused(what != "page")
        tellPage(JSONObject().put("do", "front").put("on", what == "page"))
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
        if (event.getToolType(0) == MotionEvent.TOOL_TYPE_FINGER) touchedAt = SystemClock.uptimeMillis()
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
            "playerKey" -> Keys.forPlayerKey(msg.optString("key"))?.let { press(view, it) }
            "typeText" -> msg.optString("text").takeIf { it.isNotEmpty() && it.length <= 2000 }?.let { type(view, it) }
            "hover" -> mouse(view, msg.optDouble("x").toFloat(), msg.optDouble("y").toFloat(), false)
            "revealControls" -> {
                val at = msg.optJSONObject("at")
                mouse(view, at?.optDouble("x")?.toFloat() ?: (view.width / 2f), at?.optDouble("y")?.toFloat() ?: (view.height / 2f), false)
            }
            "pictureClick" -> if (view == pageView && showing == "page" && msg.has("x"))
                mouse(view, msg.optDouble("x").toFloat(), msg.optDouble("y").toFloat(), true)
            "playback" -> if (msg.optBoolean("playing")) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            // Going back, the menu and quitting are decided by the screens.
            "back", "menu", "exit" -> if (view == pageView) tellScreens(JSONObject().put("do", "layer").put("msg", JSONObject().put("kind", msg.optString("kind"))))
        }
    }

    // ---- The two ports ----

    private fun tellPage(msg: JSONObject) = pagePort?.postMessage(msg)
    private fun tellScreens(msg: JSONObject) = screensPort?.postMessage(msg)

    private fun pageToScreens() {
        val info = pageInfo
        tellScreens(
            JSONObject().put("do", "page").put(
                "page",
                if (info.url.isEmpty()) JSONObject.NULL else JSONObject()
                    .put("url", info.url).put("title", info.title)
                    .put("canGoBack", info.canGoBack).put("canGoForward", info.canGoForward)
                    .put("loading", info.loading),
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
            pagePort = port
            port.setDelegate(object : WebExtension.PortDelegate {
                override fun onPortMessage(message: Any, port: WebExtension.Port) {
                    if (message is JSONObject) fromLayer(pageView, message)
                }

                override fun onDisconnect(port: WebExtension.Port) {
                    if (pagePort == port) pagePort = null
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
                page.loadUri(it)
            }
            "show" -> msg.optString("showing").takeIf { it in setOf("home", "page", "strip") }?.let { show(it) }
            "back" -> page.goBack()
            "forward" -> page.goForward()
            "reload" -> page.reload()
            "stop" -> page.stop()
            "notice" -> tellPage(JSONObject().put("do", "notice").put("text", msg.optString("text").take(200)))
            "leave" -> moveTaskToBack(true)
            "quit" -> finishAndRemoveTask()
            "layer" -> msg.optJSONObject("msg")?.let { fromLayer(screensView, it) }
        }
    }

    // ---- The website's session ----

    private fun watchPage() {
        page.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, perms: MutableList<GeckoSession.PermissionDelegate.ContentPermission>, hasUserGesture: Boolean) {
                pageInfo = pageInfo.copy(url = url ?: "", title = if (url != pageInfo.url) "" else pageInfo.title)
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
                GeckoResult.fromValue(if (mayOpen(request.uri)) AllowOrDeny.ALLOW else AllowOrDeny.DENY)

            override fun onSubframeLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny> =
                GeckoResult.fromValue(if (mayOpen(request.uri) || request.uri.startsWith("blob:") || request.uri.startsWith("data:")) AllowOrDeny.ALLOW else AllowOrDeny.DENY)

            // A pop-up opens in the same view, as on the desktop.
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession>? {
                if (mayOpen(uri)) page.loadUri(uri)
                return null
            }
        }
        page.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onPageStart(session: GeckoSession, url: String) {
                pageInfo = pageInfo.copy(loading = true)
                pageToScreens()
            }

            override fun onPageStop(session: GeckoSession, success: Boolean) {
                pageInfo = pageInfo.copy(loading = false)
                pageToScreens()
                tellPage(JSONObject().put("do", "loading").put("on", false))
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
                tellPage(JSONObject().put("do", "notice").put("text", "Downloads are not in Crumpet Browser for Android yet"))
            }

            // The engine's process for the page went away: start again where it was.
            override fun onCrash(session: GeckoSession) = restart()
            override fun onKill(session: GeckoSession) = restart()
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

            override fun onAndroidPermissionsRequest(session: GeckoSession, permissions: Array<out String>?, callback: PermissionDelegate.Callback) = callback.reject()

            override fun onMediaPermissionRequest(session: GeckoSession, uri: String, video: Array<out PermissionDelegate.MediaSource>?, audio: Array<out PermissionDelegate.MediaSource>?, callback: PermissionDelegate.MediaCallback) = callback.reject()
        }
        page.textInput.setDelegate(keyboardRule)
    }

    private fun restart() {
        val url = pageInfo.url
        page.close()
        page.open(Engine.runtime(this))
        if (url.startsWith("http")) page.loadUri(url)
    }

    private fun mayOpen(uri: String): Boolean =
        uri.startsWith("https://") || uri.startsWith("http://") || uri == "about:blank"

    /**
     * The system's own keyboard comes up only just after a finger touched the
     * screen; for the remote, Crumpet Browser's keyboard is drawn by the layer
     * (shared/osk.ts, pressBringsKeyboard).
     */
    private val keyboardRule = object : GeckoSession.TextInputDelegate {
        override fun showSoftInput(session: GeckoSession) {
            if (SystemClock.uptimeMillis() - touchedAt > 1500) return
            val view = if (session == page) pageView else screensView
            (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(view, 0)
        }

        override fun hideSoftInput(session: GeckoSession) {
            val view = if (session == page) pageView else screensView
            (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(view.windowToken, 0)
        }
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
        screens.textInput.setDelegate(keyboardRule)
        screens.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onCrash(session: GeckoSession) {
                screens.close()
                screens.open(Engine.runtime(this@MainActivity))
                extension?.let { screens.loadUri("${it.metaData.baseUrl}screens.html") }
            }
        }
    }

    companion object {
        private const val TAG = "CrumpetBrowser"
        private const val NATIVE_APP = "crumpet"
        /** The share of the width a panel takes beside a website, as on the desktop (src/main/browser/core.ts, PANEL_WIDTH). */
        private const val PANEL_WIDTH = 0.38
    }
}
