# 2026-12-24: releases: the Android key on a machine of its own, and the engine held to its own checksums

The agent's choices, in answer to a review of how releases are made.

- **The Android key.** Gradle runs its plugins and every library they bring.
  It now builds without the key, and the packages are signed in a second job
  that checks out nothing and runs only Android's `zipalign` and `apksigner`.
  The release waits for that job.
- **The engine.** electron-builder downloads castLabs' engine and checked it
  against a list from the same page. It is now held to the checksums that
  come with castLabs' `electron` package, which `package-lock.json` pins
  (`scripts/packaging.cjs`; a config of its own, because `package.json`
  cannot read a file). electron-builder 26.18 silently drops the checksums
  when they are given together with `mirrorOptions`; so after an update of
  electron-builder, pack once with a wrong checksum and see it refused.
- **Left as it is:** Widevine's signing on Windows happens between packing
  and making the installer, so its account would be on the machine that
  builds. There is no account yet; to be looked at again when there is.
