# 2026-12-24: Crumpet Browser's own screens in twelve languages

Asked for by the Crumpet OS project: its TV edition was tested with the
system in Chinese, and Crumpet Browser was only in English.

- **The languages are Crumpet Market's:** English, Arabic, Chinese
  (simplified), French, German, Hindi, Italian, Japanese, Korean,
  Portuguese, Russian and Spanish.
- **Which one** (the agent's choice): the system's, as sites are asked for
  already. "Language" in Settings, which was for sites only, now changes
  Crumpet Browser's own screens too, from the next start.
- **How** (the agent's choice): a text stands in the code in English inside
  `l(...)`, and `src/i18n/<language>.json` is keyed by it, as in Crumpet
  Market. `npm run i18n` is part of `npm run check` and fails when a table
  lacks a text. No library: the browser's own `Intl` has the plural rules and
  the joining of lists.
- **What stays English:** names of files and folders, the log, the few
  messages only a scripted run shows, and what comes from elsewhere (a
  profile's or an extension's own words).
- **Not checked by anybody who speaks the languages:** the translations are
  the agent's.
