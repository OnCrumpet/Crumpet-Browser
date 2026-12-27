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
- **Verified** in a test Flatpak on a virtual TV (Kinoite, Plasma Bigscreen): a new copy fetched all three lists; with
  one publisher out of reach its old list stayed and was asked for alone, and Settings said so; the warning came
  before a made-up site; a PIN that could not be saved was said to end with this run.
- **Left:** started with the address of a listed site, "Go back" shows "Starting" and not Home.
- **Not verified:** a real power cut, Windows and Android by hand, a real TV.
