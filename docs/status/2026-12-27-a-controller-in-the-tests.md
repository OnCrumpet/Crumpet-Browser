# 2026-12-27: the controller test on a machine with a /dev/input

- **Mended, in the tests only:** "one press of a controller does one thing" failed whole on some machines and
  passed on others. The browser reads no controller while /dev/input says that there is none (DECISIONS,
  2026-12-24), and the test's controller exists in its pages alone. Where there is no /dev/input nobody can say,
  so the pages look for themselves and the test passed. The test now names a folder with a controller in it
  (`--controllers=`, one of the switches that count only in a scripted run).
- **Tried:** with an empty /dev/input the same four checks failed as on GitHub, and with this change they pass,
  with and without that folder.
- **Not verified:** that GitHub's machines differ in this; the four checks and their timing are the same.
