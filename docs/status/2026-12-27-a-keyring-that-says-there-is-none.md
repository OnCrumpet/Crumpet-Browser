# 2026-12-27: a keyring that says now and then that there is none

- **Mended, in the tests only:** "made with no password, it never asks again" failed once on GitHub (arm64):
  the keyring had just been made, and the test was told that there was none. GNOME Keyring 46.1 itself says so
  now and then: 8 of some 26,000 answers on a busy machine, with nothing changing in it. The next answer was
  right in the three cases looked at. The test now believes a "none" only after three of them.
- **Not looked into:** Crumpet Browser asks the same question once at each start. Where the answer is a wrong
  "none" it looks through the list of keyrings for the one made at sign-in, so only somebody whose keyring has
  another name could be asked to make one.
