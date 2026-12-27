# 2026-12-26: a website goes on small over another website (0.6.2)

Built on "a small picture over another app". Tried with the made-up pages in a window sized by hand (`npm run
e2e`, "small"). The reasons are in docs/decisions/2026-12-26-two-websites-at-once.md.

Tried in a virtual TV too (Crumpet OS's home screen, KWin 6.8.4, no real one), with a made-up camera page and the
real YouTube, not signed in: both pages run; changing places, hearing, moving and closing work from the remote; the
camera goes on when somebody goes home, over a film and beside YouTube again; also in Arabic and with large words.
Two faults showed there and are mended: the camera paused on the way home, and in Arabic a menu lay under it.

2026-12-27: while an address is typed the small page is beside the keyboard, no longer over the address. Tried with
the made-up pages under Xvfb, not in the virtual TV again.

Not tried: a real TV, a real camera, protected playback in either page, two videos at once on a slow device.
