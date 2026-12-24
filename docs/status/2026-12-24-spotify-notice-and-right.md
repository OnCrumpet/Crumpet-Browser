# 2026-12-24: Spotify's notice first again, and Right opens nothing by itself (not released)

- **Fixed:** two faults the weekly test of streaming sites found in 0.5.3; see
  the decision of the day. Also: when Back closes a notice whose X has the
  highlight, the next press goes to the page's start, not to what lies nearest
  to where the notice was.
- **Verified:** `npm run check`, the end-to-end suite in four parts, and the
  live site, signed out, with a virtual remote on Fedora Kinoite in a virtual
  machine, beside 0.5.3 on the same machine. The other six sites of the weekly
  test did as they do in 0.5.3.
- **Not verified:** Spotify signed in; a real remote or TV; Android.
