# 2026-12-24: settings files, phones, updates and the browser's own screens (not released)

Fixed as in DECISIONS of the same day. Also: a kept sign-in is offered when a
site changes its address without loading a page; pressing Speak again stops
listening from the first moment; a download with a long Japanese or Chinese
name is saved; and of two profiles with one id the later is used.

**Verified:** `npm run check`, with new unit tests for each, and end-to-end
scenarios for unreadable files, the screens' process ending, Speak, a long
file name, and looking for new versions. The whole end-to-end suite from
source: 1030 checks, none failed (skipped there: the desktop's media controls
and the GNOME and KWallet keyrings).

**Not verified:** anything here on Windows itself (drives, the folder chooser,
an installer that does not start), two real phones on a home network, a real
microphone, and a copy started from another program's AppImage.
