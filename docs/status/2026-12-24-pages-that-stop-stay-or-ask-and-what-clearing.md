# 2026-12-24: pages that stop, stay or ask, and what clearing clears (not released)

A page that crashes gives way to a notice, a page cannot keep itself open,
a new page no press asked for is asked about, a certificate is sent only
after a yes, routers' plain sign-in has a screen, a page's message box no
longer sends the browser off the screen, and clearing leaves nothing behind
(DECISIONS, 2026-12-24).

**Verified:** `npm run check` (1033 unit tests). The end-to-end suite from
source, in eight parts (skipped there: the desktop's media controls and the
GNOME and KWallet keyrings): three checks failed on a test screen no larger
than the window, and that scenario passed on the usual one. Eleven new
scenarios on made-up sites; each fails on the code before. Under a real
window manager (Openbox, as a desktop and as a TV's desktop), with keys: the
browser stays while a page's box is up, the answer arrives, and Menu works
after a crash.

**Not verified:** Andrew's TV; KDE and Wayland, where the message box first
sent the browser away; Windows; a game controller; a real router, a real
certificate or a smart card. A page's file chooser is also a window of the
desktop's and may still send the browser off the screen: not tried, not
changed. A page's message box still does not name the site.
