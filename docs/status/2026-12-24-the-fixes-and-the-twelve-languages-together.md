# 2026-12-24: the day's fixes and the twelve languages, put together (not released)

- **New texts translated:** the questions about windows, certificates and a
  site's plain sign-in, the notices, the phone page, the words about updates
  and the Android app's own texts, in all twelve languages.
- **One size on a TV:** the menu over a site takes its size from the same
  measure as every other screen (`sizeUnit`).
- **Mended:** an extension's rule may send a page to the extension's own page
  again; a no to a site's sign-in question holds, and the question stays off
  an open menu; an extension finds its own open page by address; the
  browser's own screens are loaded once when their process ends, not twice.
- **Verified:** `npm run check`, and the whole end-to-end suite from
  source: 1189 checks, none failed, with a scenario for each of the four. Pictures looked at: the menu over a site in English, German and
  Arabic. The Android app's Kotlin compiles against its libraries and its
  unit tests pass, but it was not built as an app.
- **Not verified:** the translations, by anybody who speaks the languages; the
  Android app on a device; Windows; a real TV, remote, router or certificate;
  the desktop's media controls and the GNOME and KWallet keyrings, which the
  test machine does not have.
