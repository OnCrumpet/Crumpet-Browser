# 2026-12-25: a damaged parental lock stays locked (after 0.6.0)

- **New:** the parental lock is kept in two files, and a damaged one no longer
  means no lock. See the decision of the day.
- **Tried** in the real app under a virtual display, by script: an emptied
  `lock.json` with no copy. The copy taking over is in the unit tests, for five
  kinds of damage.
- **Not verified:** a real power cut; a TV; the new sentence in eleven
  languages has not been read by native speakers.
