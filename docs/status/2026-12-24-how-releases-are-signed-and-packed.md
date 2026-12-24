# 2026-12-24: how releases are signed and packed (not released)

Android packages are signed in a job that runs only Android's own tools, and
the engine is checked against the checksums that come with its npm package
(DECISIONS, 2026-12-24).

**Verified by hand, on Linux on Intel/AMD:** packing works, and stops at a
wrong checksum for the engine; the signing step's commands, with
a made-up key and a made-up package, give packages that verify, and without
a key give none and no failure.

**Not verified:** the workflows on GitHub, which run only there; Gradle with
the changed build file; packing for Windows and ARM.
