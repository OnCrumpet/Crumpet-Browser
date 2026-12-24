# 2026-12-24: lists, controllers and the menu over a site (not released)

What changed and why is in DECISIONS of the same day: the remote reaches
every row of a list that scrolls by itself, a controller works on every site
and one press of it does one thing, the menu and Settings are as large over a
site as over Home, and Settings lists what each site was allowed. The website
now says there is a Windows version.

**Verified:** `npm run check` (1034 unit tests) and the end-to-end suite from
source, 1047 checks, none failed (skipped there: the desktop's media controls
and the GNOME and KWallet keyrings). Eleven scenarios are new, on invented
pages (`test/e2e/scenarios/reaching.mjs`); each fails on the code before.
Pictures of the menu, Settings and a question at 1920x1080, looked at.

**Not verified:** a real controller (the tests use a made-up one); a TV; any
live site; Windows; Android, which shares the screens and the highlight. That
sites' icons go when switched off, and a very long question's scrolling, were
not run in the app.
