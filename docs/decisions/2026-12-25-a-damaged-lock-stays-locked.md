# 2026-12-25: a damaged parental lock stays locked

Pointed out by the Crumpet OS project, from reading the code. The choices below
are the agent's own, an assumption until Andrew has said yes.

- **The lock is kept twice**, in `lock.json` and `lock-copy.json`, each on the
  disk before it takes the old one's name. When `lock.json` cannot be read, the
  copy counts and is put back in its place, and nothing is asked of anybody. A
  missing or older copy, as after an update from 0.6.0, is made anew at start.
- **With no copy that can be read either**, only the sites on Home open, as under
  the strictest lock, and that is said at start. The PIN is lost, so none is
  asked for: Settings opens, and a new PIN there ends it. The menu can unlock
  every site for as long as Crumpet Browser runs. Asking for a PIN nobody can
  give would shut a parent with only a remote out for good. Crumpet Market
  does the same with a damaged Family mode file.
- **An address asked for from outside is refused** in that state rather than
  opened with a question, since there is no PIN to ask for.
- **Deleting `lock.json` still removes the lock**, as Settings says: a missing
  file is not a damaged one, and the copy goes with it.
