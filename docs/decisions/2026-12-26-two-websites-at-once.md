# 2026-12-26: a website goes on small over another website

On a TV with Crumpet OS this browser's window can be the small second picture. It has one window for all
websites, so the next website somebody opened took the small one's place, and the TV had to ask first. A
camera's page beside a video on a website is just what people want there (a try with made-up viewers,
December 2026).

- **What happens:** the page that was small stays where it was, as a view of its own over the page that opens in
  the same window. It is silent at first and never has the keys. The menu then has "Small picture": change
  places, hear it too, move it, close it. When the window gets small once more, as on the way to the home
  screen, it shows only that page, and the other one stands still as a tab. (An app with sign-ins of its own is closed
  then, as always when it is left.)
- **Not a second window:** both would have the same name and the same media controls and send their sound
  through one process, so the home screen could not tell them apart. A second copy of the browser would not be signed in anywhere.
- **What the home screen is told:** over the session's own bus, on this machine only, that this window can keep
  its page (`can`), does so (`keeps`), or does not any more (`none`): `src/main/tv-home.ts`. It asks no
  question then, and makes the window small again when somebody leaves it. An older home screen does not know the call and goes on asking.
- **A page there may load itself again**, but only within its own site: no question can be asked about it.
- **Sites of one name share their zoom** in the engine, so two pages of the same site, one small and one large,
  take turns with it. [Not solved: the small one may be drawn too large, or the large one too small.]
- **An app with sign-ins of its own keeps them to itself:** nothing else opens in its place, small or large.
- **The parental lock reaches the small page too:** a YouTube that is small is loaded again restricted when the lock is put on. Where that fails it closes: not tried again, as it was open unrestricted.
- **A small page that does not load** is tried again, more slowly each time, with no notice: there is no room for one.
- **In a language read from the right** the engine turns the places of views round, seen with Arabic, and the
  home screen does not turn its corners. `smallPageBounds` turns the place back.
- **While somebody types** the small page is beside the on-screen keyboard, at the same edge and smaller: over it,
  it covered the address on Home (seen in a try with the made-up viewers, 2026-12-27). Under 12% of the window's
  width it would be too small to see and goes to the other edge instead. [That happens on upright screens,
  and with larger text on 4:3 and 16:10 ones; the address is partly covered there. It never does at 16:9.]
- **The media controls** (a remote's Play and Pause) act on the large page, never on the small one.

[The agent's choice, to undo: `openBesideSmall` in `src/main/browser.ts`.]
