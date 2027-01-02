# Status, one file per piece of work

What a piece of work did, what was verified and what was not, from 2026-12-24 on.
[STATUS.md](../STATUS.md) says on one page where things stand as a whole.

- **Adding one:** a file of its own, `YYYY-MM-DD-the-work.md`, with one heading, for the
  reason in [decisions](../decisions/README.md). About twenty lines: what changed in a
  sentence or two, what was tried and on what, what was **not verified**, what was left.
  Reasons go in the decision, and how it was found in the commit message.
- **Looking something up:** the file names are the index. Nothing here is to be read
  through. `grep -n -iE 'not (verified|checked|tried|looked|done)|unverified|left:' -A20
  docs/status/*some-word*` shows what is owed on one subject.
- **Older entries** are in [archive/2026-12.md](archive/2026-12.md) (up to the 24th) and
  [archive/2026-11.md](archive/2026-11.md), which are long:
  `grep -n '^## ' docs/status/archive/*.md` lists their headings, and `sed -n` reads one.
  Nothing is added there.
