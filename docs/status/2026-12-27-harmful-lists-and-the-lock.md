# 2026-12-27: the lists of harmful sites, and saving the parental lock (not released)

- **Mended:** a new copy had no list of harmful sites, since one of the three had outgrown the limit
  ([the decision](../decisions/2026-12-27-the-list-of-malware-sites-by-site.md)).
- **Mended:** a settings file that is damaged keeps its name until the new one takes it. It was moved away
  first, and with the power cut right then the parental lock was gone. (On a disk where a file can have only one
  name it is still moved first.)
- **Mended:** "The PIN is set" was said also when it could not be saved. Now the screen says that the change ends
  when Crumpet Browser closes; the same for the lock's other settings.
- **Mended:** taking the lock off, or deleting `lock.json` by hand, also removes the damaged and half-written files
  beside it, which may hold the PIN's hash.
- **Not verified:** a real power cut, a full disk (a folder in the way stood for it), Windows and Android by hand.
