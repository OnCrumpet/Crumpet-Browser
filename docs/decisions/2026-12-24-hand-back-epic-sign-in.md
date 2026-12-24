# 2026-12-24: another program may ask to be signed in to Epic Games

A second sign-in on the list of hand-backs, `epic-sign-in`, for Crumpet Market
on a TV. Andrew decided on 2026-12-05 what a sign-in handed back is (see that day
in [DECISIONS.md](../DECISIONS.md)), and on 2026-12-13 that a person's Epic
library is to be usable from Crumpet Market. That the two meet here is **the
agent's assumption**, and so are these:

- **Everything of GOG's holds** but one sentence: the same question, with the
  highlight on "Do not share"; the same file; the same ten minutes. The sentence
  says that the program could use the whole account, not only the games, because
  the code signs a launcher in as Epic's own is. (That Epic itself warns so beside
  the code is from memory, not checked.)
- **The code is in an answer, not in an address.** Epic's page for signing a
  launcher in goes on to an address that answers one line of JSON with a one-time
  code in it. Crumpet Browser asks that address once more, as this browser, as it
  does for Steam's list, and takes the code from the answer. Nothing is put into
  Epic's page and no cookie is read. The page is then left for Epic's front page.
- **An answer that cannot be read is a no**, said to the person and to the program.
  No answer at all is asked for twice more first. "Nobody is signed in" sends the
  person back to the sign-in page once; the second time it is a no too, since that
  page may take them for signed in and send them round without end.
- **The question waits for the person.** Gone to Home, or answering something else,
  they are asked once they are back, over whatever page is then in front, within the
  same ten minutes. The code is fetched only then, so that it is a fresh one.
- **The address a sign-in ends at is no page to come back to**: it is kept out of
  History, and Back passes over it and the sign-in pages before it, which would lead
  to a new code. Reached again after the answer, or after the ten minutes, it is left
  for the store's front page as before. This goes for GOG's too.
- **The addresses** are the ones Epic's own launcher and Legendary use, with the
  id of Epic's launcher. Epic publishes no way for other launchers to do this, and
  it can change.

**Not tested:** against Epic itself, by anyone. In particular, Epic's sign-in page
may first show a "verify you are human" check, and whether a remote can answer it
in Crumpet Browser is not known. Tested against an invented store only.
