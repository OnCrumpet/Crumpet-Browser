# Crumpet Browser for Android

A second shell round the same layer, for TVs and boxes running Android
(Google TV, Android TV, a Fire TV where it can), handhelds with a
controller, and phones and tablets. The plan is DECISIONS.md, 2026-11-19;
what was built and why is DECISIONS.md, 2026-12-20. What was tested is
`status/archive/2026-12.md`, 2026-12-20.

## How it fits together

```
android/app  (Kotlin)                      assets/crumpet/  (the repository's TypeScript)
+-----------------------------------+      +------------------------------------------+
| MainActivity: one window          |      | a built-in WebExtension                  |
|  page view  <- GeckoSession ------+------+-> content.js: the layer on every website |
|  screens view <- GeckoSession ----+------+-> screens.html: Home, the menu, About    |
|  the remote's keys, the pointer,  | port |   (src/chrome/, unchanged) and the       |
|  typing, what is shown            |<---->|   Android shell beside them (shell.ts)   |
| Engine: GeckoView's runtime       |      | manifest.json                            |
| Identity: the user agent          |      +------------------------------------------+
| Keys: what each key does (tested) |
+-----------------------------------+
```

- **The engine is GeckoView**, Mozilla's (MPL 2.0), from
  `maven.mozilla.org`, declared in `android/app/build.gradle.kts`. Nothing
  of it is in the repository.
- **The layer** (`src/layer/`) runs as a content script of an extension
  built into the app (`ensureBuiltIn`). A content script runs in a world of
  its own beside the page's, as the desktop's preload does (Hard rule 13),
  and talks to the app over a native port that only a built-in extension
  may open (`nativeMessagingFromContent`). `src/android/content.ts` is the
  counterpart of `src/preload/index.ts`.
- **Crumpet Browser's own screens** are the desktop's (`src/chrome/`): the
  build points their `electron` import at `src/android/screens/electron.ts`,
  which hands what they send to `src/android/screens/shell.ts`. That file
  holds what the desktop's main process holds for them (where the person
  is, the page in front, Home's tiles) and tells the app what to show. Its
  decisions are pure, in `decide.ts`, with tests in `test/android.test.ts`.
- **The app** (`android/app/src/main/java/.../`) carries out: it loads
  addresses, shows Home, the page, or a panel beside the page, gives the
  remote's keys to the view in front, and presses keys, types and moves
  the pointer when the layer asks, as the desktop's shell does.
- **What a page asks** (a list, a date, a message, a server's password, a
  file) comes from the engine to `Questions.kt`, which shows Android's own
  dialogs. A page that cannot be opened is `ErrorPage.kt`'s. Their words are
  in the language Android is set to (`Words.kt`, from the tables in `src/i18n/`).
- **What Android takes away** is put back by `MainActivity`: the page after
  its process or the whole app was ended (`openOwedPage`), Home and the menu
  after theirs was (`openScreens`).
- **What the menu offers** is said by the Android shell
  (`ChromeState.shell.offers`); the menu shows only those entries.

## The remote, a controller, a mouse, a finger

| Input | What happens |
|---|---|
| D-pad, OK, Enter | To the page or the screens as the DOM keys a desktop gets; the layer moves the highlight |
| Back | The app's: Android never gives it to a page. The layer closes what is open (the keyboard first); then the page goes back, or Home; from Home with nothing behind, the app goes to the background |
| Menu (and a controller's Start) | Opens or closes the menu. On a touch screen, which has no key for it, a round button in the corner of the page does; Up twice at the top of a page works everywhere |
| ⏯ ⏭ ⏮, fast forward, rewind | To the page as `MediaPlayPause`, `MediaTrackNext` and the rest: the same seek path as the desktop (`src/layer/parts/scrub.ts`), holding included |
| Channel up and down | As Pg+ and Pg- |
| A controller | A is OK, B is Back, X is play/pause, Y is search, L1 and R1 rewind and fast forward, Start is the menu; the sticks and the hat become the arrows (Android does that when the app leaves them) |
| An air-mouse remote, a mouse | The engine's own pointer: hover and click as on a desk |
| A finger | The engine's own touch: scrolling, tapping, pinching. A text field tapped brings up the system's keyboard; Crumpet Browser's comes up for OK and for a mouse's click (`pressBringsKeyboard`, `src/shared/osk.ts`) |

## Building

Node 22, Java 17, the Android SDK with platform 37.2 and build-tools 37,
and Gradle 9.9 (not committed: the wrapper's jar would be someone else's
binary in the repository, Hard rule 1).

```
npm ci
npm run build:android                 # the layer and the screens into android/app/src/main/assets/crumpet/
cd android
gradle --max-workers=2 assembleDebug testDebugUnitTest
# android/app/build/outputs/apk/debug/app-<abi>-debug.apk
adb install -r app/build/outputs/apk/debug/app-arm64-v8a-debug.apk
```

`android/local.properties` (not committed) says where the SDK is:
`sdk.dir=/path/to/Android/Sdk`. `org.gradle.jvmargs` is `-Xmx3g`, so the
build fits beside other work on a small machine.

`node scripts/android-art.mjs` draws the launcher icon and the TV banner
(320 x 180) as vector drawables: the icon is `assets/icon.svg`, the name on
the banner is written in a stroke alphabet of the project's own, so no font
is shipped (Hard rule 1).

## Testing on an emulator

- Keys from a script: `adb shell input keyevent DPAD_DOWN` (and `DPAD_CENTER`,
  `BACK`, `MENU`, `MEDIA_FAST_FORWARD` ...) arrive as a remote's do.
  Pace them (a third of a second apart): an emulator without a graphics
  chip is slow, and keys sent faster queue up and land later.
- **An emulator with no graphics chip** (the Lab's) needs the engine to
  draw in software, or its renderer spins for good once Home or a panel and
  a page are drawn at once (measured 2026-12-20). A debug build reads
  settings from a file, so nothing in the app changes:
  ```
  printf 'prefs:\n  gfx.webrender.software: true\n' > cfg.yaml
  adb push cfg.yaml /data/local/tmp/io.github.oncrumpet.browser-geckoview-config.yaml
  adb shell am set-debug-app --persistent io.github.oncrumpet.browser
  ```
  A real TV or phone draws with its graphics chip and needs none of this
  [not tried on one].
- Pictures: `adb exec-out screencap -p > picture.png`.
- Never sign in to a Google account on a test image.

## Packages

One per processor, since one for all would be over 300 MB:

| Package | For | Release (0.4.4, unsigned) | Debug |
|---|---|---|---|
| `arm64-v8a` | Most TVs and boxes since about 2020, Shield, handhelds, phones | 98 MB | 106 MB |
| `armeabi-v7a` | Older and cheaper TVs and sticks, Fire TV sticks | 95 MB | 101 MB |
| `x86_64` | Emulators, a few Intel boxes | 103 MB | 113 MB |

There is no 32-bit Intel package: GeckoView is not published for it. So a
Fire TV emulator image (32-bit x86) cannot install Crumpet Browser; a real
Fire TV stick is ARM and takes `armeabi-v7a` or `arm64-v8a`.

## Signing and releases

- **Debug builds** are signed with the SDK's debug key on the machine that
  builds them. "Build packages" (`.github/workflows/build.yml`) builds those,
  as `-debug.apk`, for trying.
- **Releases** are signed only when the release key is among the
  repository's secrets: `ANDROID_KEYSTORE_BASE64` (the keystore file,
  base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
  `ANDROID_KEY_PASSWORD`. Without them a release carries no Android
  packages and says so in the job's log. Gradle always leaves them unsigned
  (`app-<processor>-release-unsigned.apk`); they are signed in a job of its
  own (`sign-android` in `.github/workflows/release.yml`), on a machine that
  runs only Android's `zipalign` and `apksigner`, so no library a build runs
  is ever on the same machine as the key. See "What Andrew decides" below.

## New versions

**Decided by the agent (an assumption until Andrew says otherwise):** a
copy installed from a GitHub release will learn of a new version from
GitHub Releases, as the desktop's does (`src/shared/update.ts`, the same
once-a-day check, which Settings discloses and can turn off, Hard rule 12),
and offer to open the new package's page; Android then asks the person to
install it. Reasons: Crumpet Market finds and installs its Android updates
the same way; it needs no store account; and one check serves both shells.
A store copy (Google Play, Amazon's store) would be updated by the store,
and the check would then stay off. **Not built yet:** the first version
has no Settings to disclose a check in, so it does not check at all.

## What Andrew decides

1. **The release key.** Android installs an update only when it is signed
   with the key the installed copy was signed with, so this choice is for
   good. Choices: a key of the project's own, kept by Andrew and given to
   CI as the secrets above (the usual way; lose it and no copy can be
   updated again), or Google Play's app signing (Google holds the key;
   only for the Play copy). To make one:
   `keytool -genkeypair -v -keystore crumpet-release.jks -alias crumpet -keyalg RSA -keysize 4096 -validity 10000`,
   then `base64 -w0 crumpet-release.jks` into `ANDROID_KEYSTORE_BASE64`.
2. **Stores.** Whether to list it on Google Play (a developer account,
   USD 25 once; Google's TV review asks for a working D-pad interface and
   a banner, both here; GeckoView's dependency on a Google library for
   passkeys, `play-services-fido`, is fine there), Amazon's store for Fire
   TV, or F-Droid (which would refuse that same library: it would need a
   GeckoView build without it). GitHub Releases needs nothing more.
3. Whether the honest identity's exceptions (Hard rule 3: `tv` and
   `tv-browser` profiles) are wanted on Android, once measured there.
