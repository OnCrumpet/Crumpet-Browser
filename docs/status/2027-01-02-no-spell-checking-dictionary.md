# 2027-01-02: no dictionary for spell-checking is fetched (not released)

- **Mended:** the engine asked Google for a spell-checking dictionary at every start, though the privacy text says it
  does not ([the decision](../decisions/2027-01-02-no-spell-checking-dictionary.md)).
- **Verified** on Linux x64, from source, by the engine's own network record: at a usual start, and when another program
  asks for an app to be removed. Both new end-to-end checks fail on 0.7.0.
- **Not verified:** Windows, ARM, a packaged copy.
