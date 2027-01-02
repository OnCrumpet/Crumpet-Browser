# Status

Where Crumpet Browser stands, on one page. `npm run check` fails when this file grows
past 6,000 bytes. What each piece of work did, and what was and was not tried, is in
[docs/status](status/README.md): a file each, and an archive up to 2026-12-24. A date
named elsewhere ("STATUS, 2026-12-20") is an entry there.

- **Released:** 0.7.0, on Linux (AppImage, which updates itself; a Flatpak file; tar.gz)
  and on Windows (an installer that updates itself; a zip), each for Intel/AMD and ARM.
  Releases are made only at Andrew's word.
- **Android:** a first version is in the source and in no release. It was last run on
  emulators on 2026-12-22 and has changed much since; never on a real device. What it
  lacks: the archive, 2026-12-20.

## Tried, and by whom

- **Andrew, at his TV with a remote:** general browsing and a number of well-known
  services signed in. Whether a later fix holds there is known only where an entry says
  that he said so.
- **By script, signed in by Andrew:** Netflix, Prime Video, Disney+, Apple TV,
  Sportsnet+ and TSN play. Rogers Xfinity Stream does not (issue 1).
- **By script, signed out:** the end-to-end suite on invented pages, from source and
  from the package; each release's update on a virtual TV. The survey of 68 sites was
  last run at 0.3.27.

## Never tried by anyone, as far as is recorded here

- An ARM TV box; a real controller; a screen reader listened to; a real power cut.
- Anybody's TV but Andrew's. On his: fast forward and rewind from the remote, and
  Crumpet Browser's own controls over videos.
- The Steam, GOG, Epic and Amazon hand-backs with a real account.
- Windows by hand since 0.5.0: protected video, the phone page, speech, touch, ARM.
- The translations, by anybody who speaks the languages.
- An extension from the store since extensions were kept to their own sites (0.6.0).
- On Android, first of all: Back on an Android 14 TV, and the list at the end of
  [the entry of 2026-12-24](status/2026-12-24-the-android-version-gone-over.md).

## Open, known

- The menu stuck once on Andrew's TV: safeguards added, cause never reproduced.
- YouTube's TV app asks who is watching at each start. What it serves to the name
  "Crumpet Browser" was measured only as far as the TV app coming up (rule 3's condition;
  the archive, 2026-12-11).
- Two sports services send a small picture on the test machine; whether a lock enforces
  that is not known (rule 2).
- A full-screen advertisement on a weather site, seen once, kept the highlight out.
  Pointer mode gets out of it.
- "Go back" on the harmful-site warning leaves "Starting" on the screen when the browser
  was started with that address.
- A page's file chooser may send the browser off the screen on some desktops; a page's
  message box does not name the site.
- Scrolling a very long article by holding Down is slow.
- Left on purpose by the reviews: DECISIONS, 2026-12-01 and 2026-12-11.

## Waiting

- **On Andrew, for protected video on Windows:** a castLabs EVS account, and the
  repository secrets `EVS_ACCOUNT_NAME` and `EVS_PASSWD`. A code-signing certificate, if
  Windows is to stop warning about the installer. Both step by step: the archive,
  2026-12-20, "Windows".
- **On Andrew, for Android:** the signing key ([ANDROID.md](ANDROID.md)).
- **On Andrew:** the name's screening ([LEGAL-GUARDRAILS.md](LEGAL-GUARDRAILS.md), "The
  name"); a size setting for the browser's own screens (entry of 2026-12-24,
  accessibility).
- **On castLabs:** the release after 45.5.0, expected to answer truly about AC-3 sound.
  Then `src/shared/audio-truth.ts` goes. None was out on 2027-01-02.
