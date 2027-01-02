# 2027-01-02: asked before Widevine is downloaded (not released)

What was chosen and measured is in [the decision](../decisions/2027-01-02-widevine-only-after-a-yes.md).

- **Verified** with the real download from Google, on an Ubuntu virtual machine with the engine's sandbox, from the
  unpacked Linux package: nothing of the component on the disk before the answer; after "Install from Google" the
  browser opened again by itself on the site it was started with, and `createMediaKeys` worked there.
- **Verified** by the end-to-end suite: "No thanks", "Not now", Back and "Install from Google" with the arrows and OK;
  killed at the question; another site opened at the question, also one behind the PIN; a yes that cannot be saved; a start that only adds a
  web app; a Flatpak by its name alone.
- **Not verified:** a remote on a TV; a real Flatpak; Windows, and there a new version waiting during a yes; ARM; an
  AppImage since the question was reworded; a protected film after a yes; what a streaming service shows after a no.
- **Not shown to fail without the mend:** that an OK pressed while the screens still load is not taken for a yes. They
  load too fast on a test machine.
