# 2026-12-24: another program may ask to be signed in to Epic Games

A second sign-in on the list of hand-backs, `epic-sign-in`, for Crumpet Market
on a TV. Andrew decided on 2026-12-05 what a sign-in handed back is (see that day
in [DECISIONS.md](../DECISIONS.md)), and on 2026-12-13 that a person's Epic
library is to be usable from Crumpet Market. That the two meet here is **the
agent's assumption**, and so are these:

- **Everything of GOG's holds.** The same question in the same words, with the
  highlight on "Do not share"; the same file; the same ten minutes.
- **The code is in an answer, not in an address.** Epic's page for signing a
  launcher in goes on to an address that answers one line of JSON with a one-time
  code in it. Crumpet Browser asks that address once more, as this browser, as it
  does for Steam's list, and takes the code from the answer. Nothing is put into
  Epic's page and no cookie is read. The page is then left for Epic's front page.
- **An answer that cannot be read is a no**, said to the person and to the program.
- **The addresses** are the ones Epic's own launcher and Legendary use, with the
  id of Epic's launcher. Epic publishes no way for other launchers to do this, and
  it can change.

**Not tested:** against Epic itself, by anyone. In particular, Epic's sign-in page
may first show a "verify you are human" check, and whether a remote can answer it
in Crumpet Browser is not known. Tested against an invented store only.
