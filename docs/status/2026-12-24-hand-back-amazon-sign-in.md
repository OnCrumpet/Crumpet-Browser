# 2026-12-24: a hand-back may be a sign-in to Amazon (0.6.1)

- Another program may ask for `--hand-back=amazon-sign-in`: Crumpet Browser opens
  Amazon's sign-in page, asks "Sign that program in?" and on a yes writes the one-time
  code with what was made up for it
  ([why and how](../decisions/2026-12-24-hand-back-amazon-sign-in.md)).
- Verified: unit tests, and end to end against an invented store.
- **Not verified:** a sign-in to Amazon itself, the puzzles its page may show, with a
  remote, and Crumpet Market and Crumpet Browser together on a TV.
