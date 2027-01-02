---
name: words
description: Add, change or remove a text on screen, in all twelve languages.
---

# A text on screen, in twelve languages

Never open `src/i18n/*.json`: they are about 100 KB each. `words.py`, beside this file,
looks things up in them and writes to them.

1. **In the code**, in English, whole and not put together from parts: `l('…')`, or
   `ln(n, '{n} tab', '{n} tabs')` for a count; `l("…")` in the Android app's Kotlin.
2. `node scripts/i18n.mjs` puts the new text into every table, empty, and takes out what
   is no longer used. It lists what is missing.
3. **See how the same words were said before:**
   `python3 .claude/skills/words/words.py find "private tab" de ja ar`.
   German says "du", French "vous". Keep every `{gap}`.
4. **Put all eleven in at once:** write `{"English text": {"ar": "…", "de": "…", "es": "…",
   "fr": "…", "hi": "…", "it": "…", "ja": "…", "ko": "…", "pt": "…", "ru": "…", "zh": "…"}}`
   to a file in the scratch folder, then `python3 .claude/skills/words/words.py put <file>`.
   A counted text has an object of forms: `find` one in `ar` and `ru` to see which.
5. `node scripts/i18n.mjs && npm run i18n` must end with 0 problems.
6. If a text is longer than what it stands beside, look at it in German on the real screen.

Say in the pull request that nobody who speaks the languages has read them.
