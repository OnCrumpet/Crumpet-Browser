# 2026-12-24: extensions and the browser itself (not released)

An extension not agreed to is never among the installed ones; one that closes
its window, opens its panel or gets a long answer from a desktop program no
longer takes the browser with it; updates are compared by permission and site;
a long address cannot hold the browser up; a website cannot open an
extension's pages (DECISIONS of the same day).

**Verified:** `npm run check` (1,051 unit tests) and the end-to-end suite, about
1,030 checks, all passing (keyring and media controls skipped: this machine
has neither); it now has a scenario for an extension that opens
and shuts things. By hand, with an invented extension offered as the store
offers one: refused, or the browser ended while it asks, nothing of it is on
the disk or runs at the next start; agreed to, it runs. An invented desktop
program that answers with too much, and the browser goes on.

**Not verified:** any extension from the store since the change, a real
password manager with its desktop program, and all of it on Windows.
