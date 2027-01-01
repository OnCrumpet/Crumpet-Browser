# 2026-12-27: removing the speech model takes only its own files (0.6.2)

- **Mended:** Settings' "remove" deleted the model's whole folder. It deletes the model's files now, and the folder
  when nothing else is in it.
- **Three more switches for the tests only** (`src/shared/switches.ts`): the model's folder, the phone page's key and
  the made-up site for "Sites to try". A person's copy does not listen to them any more, with `--automation` either.
- **Verified:** unit tests, seen to fail with the folder deleted as before.
