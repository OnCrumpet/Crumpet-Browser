# 2026-12-26: a small picture over another app (not released)

- **New:** on the TV edition of Crumpet OS the home screen can show Crumpet
  Browser small in a corner, over a film or a game. What plays goes on there,
  and a controller's buttons are for the app in front. The reason and the
  choices are in
  [the decision](../decisions/2026-12-26-a-small-picture-over-another-app-goes-on.md).
- **Tried** in a virtual TV (KWin 6.8, no graphics card) with a made-up page and
  a film of its own: a video in full screen shrinks, stays the page's full screen
  and goes on, over a film in another app and over SuperTux; changing places with
  the film and back; made small after it had left the screen. Unit tests for the size,
  and for each order in which size and keys come and go, seen to fail.
- **Not verified:** real sites, protected playback, a real TV or controller, and
  the Android version, which has no such corner.
