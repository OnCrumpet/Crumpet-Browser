# 2026-12-24: the Android version gone over (in the source, not in the packages)

What a review of the Android code found, and what the code does now. What
was chosen, and why, is in DECISIONS of the same day.

- Back works on Android 13, 14 and 15 (the manifest asks for it), and again
  after a page brought back from the engine's memory (`src/android/line.ts`).
- An address that does not open says which and why, with "Try again". One
  that ends the engine twice in a minute is not opened a third time by itself.
- A page's lists, dates, messages, yes/no questions, server sign-ins, colours
  and files are Android dialogs (`Questions.kt`). No page can refuse to be left.
- Going Home, or away from the app, stops a page's sound and video and lets
  the screen sleep. Quit closes the page.
- The page and its history are kept when Android ends the app or its
  processes; Home and the menu come back too.
- About and PRIVACY.md say what the engine fetches; what is not needed is off.
- Android 17 is asked for the home network. A pen brings up the system's
  keyboard, which is told again which kind of field it is typing in. An empty
  pop-up no longer blanks the page.

**Checked:** `npm run check`; the Kotlin compiled (2.4.21) against Android
37.2's own `android.jar` and stand-ins made from the interface GeckoView 162
publishes (`api.txt`), and its 17 unit tests run that way; the manifest and
resources put through `aapt2`.

**Not checked:** the app was not built with Gradle (Mozilla's package server
could not be reached from there), so nothing here has run on an emulator or a
device. To try first: Back on an Android 14 TV; three plain pages, then Back
twice; a drop-down list and a date with a remote; Home during a video; a
wrong address; "Don't keep activities" in Android's developer settings; a
router's address on Android 17; what leaves the device in a day, against
PRIVACY.md.
