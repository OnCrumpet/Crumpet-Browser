# 2026-12-24: an extension is kept to the sites it asked for (not released)

Redirect rules, tabs' addresses and titles, styles put into pages and
cookies now go by the sites an extension's manifest names, one by one
(DECISIONS, 2026-12-24, which also corrects two older entries). And an
extension's pages and worker are answered only as that extension.

**Verified:** `npm run check` (1021 unit tests) and the end-to-end suite from
source, 1009 checks, none failed (skipped there: the desktop's media controls
and the GNOME and KWallet keyrings). One scenario is new: three made-up
extensions on two made-up sites; most of its checks fail on the code before.
By hand, with the engine's sandbox on: a made-up extension's worker still
asks and listens as itself, and is refused in another's name.

**Not verified:** any extension from the store since the change (the survey
of 2026-12-03 was not run again).
