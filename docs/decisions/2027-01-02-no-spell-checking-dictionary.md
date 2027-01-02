# 2027-01-02: no dictionary for spell-checking is fetched

Spell-checking has been off since 0.3.34, so that the engine fetches no
dictionary from Google (DECISIONS; PRIVACY.md says so to everyone). In 0.7.0 it
fetched one all the same, for every session at every start.

**Measured** (castLabs Electron 45.5.0, Linux, a made-up program with three
sessions, and the engine's own network record):

| At `session-created` | Dictionaries asked for |
|---|---|
| `setSpellCheckerEnabled(false)`, as it was | One for each session, also at a second start |
| The same, and Chromium's `--disable-spell-checking` | The same |
| The same, and `setSpellCheckerLanguages([])` | None |

So the list of languages is emptied as well, and before anything makes a
session: a start that only removes an app with a sign-in of its own makes one
too, and asked for a dictionary for it. A dictionary an older version
fetched stays in the data folder, in `Dictionaries`, and is not used.
[Windows is not tried: there the engine may use the system's own.]
