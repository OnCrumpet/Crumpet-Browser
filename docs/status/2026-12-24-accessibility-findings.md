# 2026-12-24: the accessibility check's findings (not released)

An accessibility and wording check listed 30 faults here; what was mended:

- **To be read by everyone:** the arrows show every word of About and the
  other panels; the menu beside a website is as large as over Home; pale
  words on highlighted things are darker; messages stay for as long as they
  take to read; a highlighted tile shows more of a long name; the profile
  editor's boxes say what they mark; the loading line has a dark band.
- **The highlight** stays on "Bigger" at the largest size and on "Try again
  now" while a page is tried again; it no longer jumps in Downloads.
- **For a screen reader:** the on-screen keyboard's keys, what a question
  asks and which site asks it, what a setting is for, the keyring's screen,
  the phone's page, "Loading", how many suggestions. Nothing slides when the
  system asks for less movement.
- **Words:** the wait after a wrong PIN in minutes, "and its sign-ins" only
  for an app that has its own, the right page of Settings on the keyring's
  screen, `*.crumpet-profile.json`.
- **Android:** sizes for the hand on a touched screen; TalkBack kept off the
  covered view.

**Verified:** `npm run check` at each change; the whole end-to-end suite
from source, about 1000 checks (new ones in `test/e2e/scenarios/everyone.mjs`;
one failed, on an id these changes had added, and passes since it was put
right; skipped there: the desktop's media controls and both keyrings); pictures of the screens looked at at
1920x1080 and 1280x720. Which words reach a screen reader was watched on
Linux's accessibility interface (AT-SPI).

**Not verified:** nobody has listened to any of it with a screen reader, on
any system. Nothing was run on Android: the phone's sizes were drawn in
Chromium, the app was not built, and TalkBack was not tried. The keyring's
screen was drawn from its own code with made-up states, with no keyring; the
phone's page not on a phone. Windows was not tried.

**Left:** a size setting for Crumpet Browser's own screens is a new feature
and Andrew's to decide; every size there is now given in one unit, so it
could be one factor, but no layout has been looked at any larger. A tile's
name of more than about 75 letters is still cut.
