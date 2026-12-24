# 2026-12-24: another program may ask to be signed in to Amazon

A third sign-in on the list of hand-backs, `amazon-sign-in`, for Crumpet Market
on a TV. Andrew decided on 2026-12-05 what a sign-in handed back is (see that day
in [DECISIONS.md](../DECISIONS.md)), and on 2026-12-13 that a person's Amazon
games are to be usable from Crumpet Market. That the two meet here is **the
agent's assumption**, and so are these:

- **Everything of GOG's holds**: the question, "Do not share" highlighted, the
  file, the ten minutes, and the code taken from the address.
- **Crumpet Browser makes up the proof.** Amazon wants to know afterwards that the
  program with the code is the one that asked: a random device number and a random
  secret, of which its page is told only the SHA-256 (PKCE, RFC 7636). They are
  made here for each request and written beside the code, only after a yes. Had the
  asking program made them, they would be on a command line other programs can read.
- **The code is good for more than games.** What it is swapped for is the kind of key
  Amazon's own apps have, so the question says "your Amazon account", not "your games".
- **The addresses** are those the Amazon Games app, Nile and Heroic use. Amazon
  publishes no way for other programs to do this, and it can change.

**Not tested:** against Amazon itself, by anyone. Tested against an invented store only.
