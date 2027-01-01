# 2026-12-27: a controller in an app made for TVs (0.6.2)

On a site shown as an app for TVs (today that is YouTube) a controller's arrows
and A are pressed as the remote's are. Why is in the decision of the same day.

**Verified:** `npm run check` (1329 unit tests) and the end-to-end suite from
source, 1364 checks in three parts, none failed (skipped there: the desktop's
media controls and the GNOME and KWallet keyrings). The new checks, with a
made-up controller on an invented app, fail on the code before. On YouTube's own
interface for TVs, signed out, with a made-up controller: Down moved YouTube's
highlight, A opened "More options", "Watch as guest" was reached and pressed,
and B went back; the same buttons of a remote did the same, step by step.

Search and a video's page were opened with it too, and A stood on the
player's own Play button.

**Seen there and left:** a question YouTube opens itself ("Add your Google
Account") gets Crumpet Browser's ring round its first button as well as
YouTube's own mark, from a remote and a controller alike, as before.

**Not verified:** a real controller; a TV; YouTube's player (no video could be
played where this was tried; a made-up video in the invented app was); Windows; Android, which shares this part.
