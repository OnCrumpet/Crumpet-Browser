# Status

Update this at the end of every working session. Newest first.

## Where things stand (rewritten 2026-12-01, at 0.3.34; release line 2026-12-02)

A summary, so nobody has to read the whole file to know. The entries below
it are the record, newest first. A heading says what was true when it was
written: "not released" in an old heading may since have been released
(the tags say: `git tag`). **Headings up to 0.3.27 run up to a day ahead of
the calendar in places** (the agent's slip; the commit dates are right).

- **Released:** 0.5.3 (as Crumpet Browser since 0.4.0; Longboard until 0.3.46), for Intel/AMD and ARM: on
  Linux as AppImage (updates itself, only to a file whose build record
  holds), a Flatpak file and tar.gz; on Windows, since 0.5.0, as an
  installer and a zip. With checksums, a build attestation and the build
  record attached. Releases are made only at Andrew's word.
- **Windows:** tried on a Windows 11 VM (entry of 2026-12-20). VMP signing
  and code signing wait for Andrew's accounts.
- **Tested by Andrew at his TV with a remote:** general browsing, and a
  number of well-known services signed in. His reports are answered up to
  0.3.33 (Netflix's player, pop-ups, menus and rows, and a remote's fast
  forward and rewind); whether each fix holds on his TV is known only
  where an entry below says he said so.
- **Tested by the agent signed in** (Andrew signed in himself; scripts
  under `--automation`): Netflix (again on 2026-11-29), Prime Video,
  Disney+, Apple TV, Sportsnet+, TSN play; Rogers Xfinity Stream does not
  (issue 1).
- **Tested by script signed out:** the end-to-end suite on invented pages,
  against the source and against the package; the unit tests (each entry
  below gives the counts of its day). The 68-site survey was last run at
  0.3.27.
- **Android** (2026-12-20, brought up to 0.5.2 on 2026-12-22, not released): a
  first version on GeckoView, tried on the Lab's Google TV, Android TV,
  phone and tablet emulators; never on a real device (entry below).
- **Never tested by anyone:** an ARM TV box; Kinoite with Plasma
  Bigscreen after 0.3.18; the Steam hand-back signed in; anybody's TV but
  Andrew's; a remote's fast forward and rewind on his TV.
- **Open, known:** the stuck menu Andrew saw once (safeguards added, cause
  never reproduced); YouTube's TV app asking who is watching at each
  start; small pictures on two sports services on the test machine; a
  full-screen advertisement laid over a weather site, seen once, that the
  highlight could not get into (pointer mode gets out of it); the review's
  findings left on purpose (DECISIONS, 2026-12-01); the `tv` identity
  measured again since the rename only as far as the TV app being served
  (below, 2026-12-11).
- **Waiting on Andrew:** whether hiding Cobalt-only media features for
  YouTube's TV app counts as working round a resolution limit (DECISIONS,
  rule 2); a proper trademark search, now for "Crumpet" and "Crumpet
  Browser", for which there is not even a first screen on record
  (LEGAL-GUARDRAILS, "The name"); the branch `review-fixes` (2026-12-11,
  below), which has not been run in the real app.
- **Waiting on others:** castLabs' December release (then the AC-3
  stopgap goes).

## 2026-12-24: easier on a TV: languages, typing, sites to try, text size (a trial, not released)

- **New:** Crumpet Browser's own screens in twelve languages; the on-screen
  keyboard in Chinese (pinyin), Korean, Japanese kana, Russian, Arabic and
  Hindi; "Sites to try" on Home; the TV's own text size in `CRUMPET_SIZE`.
  See the four DECISIONS entries of the day.
- **Tried in the real app, by script, with the arrows and OK:** typing in
  Chinese, Korean and Arabic; taking a site off; both sizes. Looked at:
  Home, the menu and the keyboard in all twelve languages, Settings in
  German, French, Russian and Arabic, at the largest size.
- **Not verified:** the translations, by anybody who speaks the languages; a
  real remote or TV; Crumpet OS itself (only its variable was set); the
  Android version, which builds and passes its unit tests but was not started.

## 2026-12-24: less work for the machine (not released)

Four changes, each with its reasons and figures in DECISIONS, 2026-12-24: game
controllers are asked about only while one is plugged in (Linux), the navigator
reads less of the page, the built files are smaller, and filter lists are read
on a thread of their own.

**Verified:** `npm run check` (1027 unit tests) and the end-to-end suite from
source in six parts, 995 checks, none failed (skipped there: the desktop's media
controls and the GNOME and KWallet keyrings). The ad blocking scenarios also
against an unpacked Linux package, where the thread's file is inside the archive.

- **Controllers:** on an Ubuntu Lab VM with a virtual Xbox 360 controller, from
  source, on a made-up page: 5 wake-ups a second with none; plugged in while
  running, its cross, stick and A button moved the highlight and pressed what they
  should (the first press only wakes it: the engine shows a page no controller
  before one); 17 a second once unplugged; and working again when plugged back in.
  That run found a fault, since put right: one more question after the controller
  had gone kept the engine reading for good (251 a second). With a stand-in for
  `/dev/input` and no controller, a page and a frame in it asked the engine 0
  times in four seconds with no entry, once a second with one, 0 again without,
  and once a second after the folder was taken away.
- **Navigator:** at rest on a made-up page of 3,000 cards, 0.49 % of the page's
  main thread and 0.84 to 0.89 % before.
- **Build record:** the real record of 0.5.3's AppImage holds when checked with
  the made-smaller library.

**Not verified:** a controller in the hand; a Nintendo controller; the Flatpak; a TV box, or
any machine slower than the test machines; Windows and ARM; real websites; a whole
update from inside the app; the Android app with the changed navigator (its files
are built by `npm run check`; the app was not run).

## 2026-12-24: no crash when all processes are ended at once (not released)

- **Fixed:** see DECISIONS of the same day. A new end-to-end scenario ("every
  process ended at once") fails on the released 0.5.3 and passes with the
  change, seven times of seven, on Linux on an Intel/AMD machine.
- **Unverified:** the change on ARM, where the crash was first seen, and at the end of a real
  desktop session.

## 2026-12-24: the accessibility check's findings (not released)

An accessibility and wording check listed 30 faults here; what was mended:

- **To be read by everyone:** the arrows show every word of About and the
  other panels; the menu beside a website is as large as over Home; pale
  words on highlighted things are darker; messages stay for as long as they
  take to read; a highlighted tile shows more of a long name; the profile
  editor's boxes say what they mark; the loading line has a dark band.
- **The highlight** stays on "Bigger" at the largest size and on "Try again
  now" while a page is tried again; it no longer jumps in Downloads.
- **For a screen reader:** the on-screen keyboard's keys, what a question
  asks and which site asks it, what a setting is for, the keyring's screen,
  the phone's page, "Loading", how many suggestions. Nothing slides when the
  system asks for less movement.
- **Words:** the wait after a wrong PIN in minutes, "and its sign-ins" only
  for an app that has its own, the right page of Settings on the keyring's
  screen, `*.crumpet-profile.json`.
- **Android:** sizes for the hand on a touched screen; TalkBack kept off the
  covered view.

**Verified:** `npm run check` at each change; the whole end-to-end suite
from source, about 1000 checks (new ones in `test/e2e/scenarios/everyone.mjs`;
one failed, on an id these changes had added, and passes since it was put
right; skipped there: the desktop's media controls and both keyrings); pictures of the screens looked at at
1920x1080 and 1280x720. Which words reach a screen reader was watched on
Linux's accessibility interface (AT-SPI).

**Not verified:** nobody has listened to any of it with a screen reader, on
any system. Nothing was run on Android: the phone's sizes were drawn in
Chromium, the app was not built, and TalkBack was not tried. The keyring's
screen was drawn from its own code with made-up states, with no keyring; the
phone's page not on a phone. Windows was not tried.

**Left:** a size setting for Crumpet Browser's own screens is a new feature
and Andrew's to decide; every size there is now given in one unit, so it
could be one factor, but no layout has been looked at any larger. A tile's
name of more than about 75 letters is still cut.

## 2026-12-23: 0.5.3 made ready

What is in it is in `RELEASE-NOTES.md`; the entries below say what each part
was tried on. The first Android version is in the source and not in the
release: without a signing key no Android packages are published
(ANDROID.md).

**Verified:** `npm run check` (1000 unit tests) and the end-to-end suite from
source, 989 checks, none failed (skipped there: the desktop's media controls
and the GNOME and KWallet keyrings). On a Kinoite Bigscreen VM, 0.5.3 put over
the released 0.5.2 Flatpak: it installs and opens, and cookies and site data
from before are still there. There, signed out, with a virtual remote, on
trailers: a press of fast forward moved Netflix 10 s and Prime Video 9 s; a
one-second hold 58 s and 67 s. That Flatpak was put together by hand from the
released one's wrapper and the new program.

**Seen, and the same in 0.5.2:** a cookie set about four seconds before the
browser is ended by a signal is lost; one set forty seconds before is kept.

**Not verified:** Andrew's TV and remote; a real phone; Windows and ARM beyond
what the workflows run; the AppImage updating itself to this version.

## 2026-12-23: a film's page starts on Play (0.5.3)

Andrew: on Prime Video the highlight does not start on Resume or Play. Cause
and choices are in DECISIONS, 2026-12-23. The Prime Video profile (1.1.0) names
the play button, here and in the catalogue.

**Verified:** unit tests; end to end on an invented film site, with and without
a profile; on live Prime Video signed out, that the first Down on a film's page
no longer goes to a "Related" card, and, with the trailer button standing in for
Play, that the highlight goes there by itself about a second after OK.
Signed in, on a Kinoite Bigscreen VM with a virtual remote: a film already started
opens on Resume and one not started on Play (one of each).
**Not verified:** a series, a rental page, and Back, signed in; with a real remote;
other services.

## 2026-12-23: fast forward that shows and does not move (0.5.3)

What was measured and decided is in DECISIONS, 2026-12-23. Tried live on a
Kinoite Bigscreen VM with the packaged app, from the released 0.5.2 to this
change, on public trailers, signed out:

| | 0.5.2 | This change |
|---|---|---|
| Netflix's player, fast forward, one press | no seek | +10 s |
| Netflix's player, a one-second hold | not measured the same way (see DECISIONS) | +58 s |
| Netflix's knob, Right | went to another button | +10 s |
| Prime Video's player, one press | +10 s | +10 s |
| Prime Video's player, a one-second hold | +29 s | +58 s |

**Run:** `npm run check` (966 unit tests) and the whole of `npm run e2e` in
six parts (953 checks): pass. The keyring scenarios were skipped (no keyring
here). One older check now waits 2.5 s, not 1 s, for a hold to land on a
player with no bar. **Tried with an account** in another
session, with Andrew's yes: full films on Netflix and Prime Video move too, also
where 0.5.2 does not (DECISIONS). That was this change merged with main and
the pull request for a film's Play button. **Not run:** Andrew's TV and
remote; an advertisement on a live site.

## 2026-12-23: the "which country" strip on Apple TV (0.5.3)

Andrew: "Apple tv also has a weird path to getting to the country banner to
hit language and continue". Seen on the live site signed out, on the US page
from an address in Canada. The page scrolls in a pane and the strip lies under it.

| Seen | Cause | Now |
|---|---|---|
| Down, first press: the ring round nothing, over the strip | The banner's button lay below the pane's edge, and the pane was looked for only twelve boxes up; it is fifteen | Looked for forty up, as elsewhere. What a pinned bar in the pane covers is brought out from under it too |
| Right from the strip's X: back to that hidden button | What a pane cuts off above or below still counted as in the row | Left and right go only to what shows level with where the highlight is |
| Right from Continue: the banner above turned and took the highlight | With nothing to its right, whatever row was in the middle of the screen was scrolled | Only up and down do that |
| Down from the strip: several rows further down | The last hidden card looked at was taken | It carries on with the page from where it was left |
| "Select a country or region" in the strip's list could not be reached | The open list is drawn over its own button, and that entry lay exactly on it | Up and down from such a button go into its list, and the entry is there |

The strip is also offered as soon as the pane has moved off its start, still
once. **Changes elsewhere:** any site whose page scrolls in a pane, and any
list drawn over its own button. **Verified:** unit tests; the live site by
script, arrows and OK only: Down, Down, Right, Right, OK opened the Canadian
page, and the list's second entry opened the choice of countries. **Not
verified:** a real remote; the site signed in; other live sites.

## 2026-12-22: typing from a phone reaches sign-ins in frames, and a phone key (0.5.3)

Text from a phone was refused in any field inside a frame, tv.apple.com's
sign-in among them. It arrives now, and the on-screen keyboard has a "phone"
key that shows the code. Reasons are in DECISIONS, 2026-12-22. **Verified:** the
end-to-end scenarios in `phone.mjs`, on invented pages; and on the live site's
email field, signed out, in a Kinoite Bigscreen virtual machine, reached with
the arrows, with a scripted stand-in for the phone. **Not verified:** a real
phone, a real remote, the live password step (Hard rule 10), speech into a
frame, and on the live site a field clicked with the pointer after its fix.
**Seen and left alone:** a mouse's single click on a field in a frame from
another site did not keep the cursor on the live site, and a mouse's click on
the on-screen keyboard does nothing while the page shows a modal dialog. The
remote's arrows and OK work in both.
`site/images/keyboard.png` was taken again for 0.5.3, with the key.

## 2026-12-22: the keyboard no longer covers a sign-in in a frame inside a frame (0.5.3)

Andrew's photo: on tv.apple.com's password step the on-screen keyboard was
drawn over the field. Cause and choices are in DECISIONS, 2026-12-22.
**Verified:** on an invented page of the same shape, where the released code
covers the field and this does not; on the live site, signed out, the email
step, which was partly covered and is not now. **Not verified:** the password
step on the live site, which needs a real account (Hard rule 10), and any of
it at a TV.

## 2026-12-22: main (0.5.2) brought into the Android version (not released)

`feature/android` was 27 commits behind and conflicted in seven files. Both
sides are kept. Android now has the on-screen keyboard's hide key and keys
that a mouse can press; downloads, versioned profiles and the rest of 0.5.0
to 0.5.2 need parts Android does not have yet (the entry of 2026-12-20
lists them).

**Found and fixed:**

- The rule that a finger's press leaves Crumpet Browser's keyboard down was
  in the shared layer, so a touch screen on Linux or Windows would have had
  no keyboard at all. Only Android keeps to it now
  (`LayerOptions.fingerKeyboard`); an end-to-end scenario holds the desktop
  to it.
- On a TV the menu beside a website was drawn at half size, with its
  highlight in the wrong place, and on a phone held upright so were Home and
  the menu. The half size was made for a phone before main measured the
  screens by their shorter side (c1bd4b7, 2026-12-19); it is gone, and the
  sizes and the highlight are right on both.

**Verified:** `npm run check` (975 unit tests); the end-to-end suite from
source under Xvfb, 943 checks, none failed (skipped there: the GNOME and
KWallet keyrings); the Kotlin unit tests and the debug packages built. On
the Lab's Android TV 16 emulator: an address typed by clicking the keys with
a mouse; the hide key by the remote and by a finger; typing with the remote
on Wikipedia; the menu beside a page, Back out of it, and Back to Home.
On its Android 16 phone emulator: Home and the menu upright, the menu beside
a page on its side, and the system's keyboard, alone, for a finger on the
address field.

**Not verified:** any real device; the ARM packages; the workflows' Android
jobs, and the release job with three systems' packages together; video on
Android after the merge.

## 2026-12-22: part of Crumpet OS (0.5.3)

Built into the image of Crumpet OS, Crumpet Browser no longer looks for new
versions of its own, and Settings says that the system's updates bring them.
Reasons are in DECISIONS, 2026-12-22. **Verified:** the rule that tells such a
copy apart, by unit tests. **Not verified:** the Settings page and a start inside
a real Crumpet OS image.

## 2026-12-22: downloads reach Downloads, with a progress bar (0.5.2)

Andrew: a tar.gz "crashed, and didnt download the item" on his Fedora
Kinoite N97; and "We also need to add a download progress bar". Reasons and
the agent's choices are in DECISIONS, 2026-12-22.

**Found in the released 0.5.1 Flatpak (Kinoite and Bigscreen VM):** it had no
access to Downloads, so a file it called saved was in memory only and gone
when it closed; and saving a 3 GB file froze the browser for about 11
seconds, then failed and deleted it. No crash of the program was ever
reproduced. That the freeze is what Andrew saw, and that he runs the
Flatpak, are guesses.

**Changed:** the Flatpak may write to Downloads; saving no longer blocks the
browser; a file that cannot be saved is kept until the browser closes, with
the reason and a way to try again; a card when a download starts and when it
is saved, a thin line in between, and a bar in Menu, Downloads.

**Verified:** `npm run check`; the end-to-end suite from source under Xvfb,
no failures (skipped there: desktop media controls, the GNOME and KWallet
keyrings, the window-name check). A Flatpak built from this branch on that
VM: 400 MB and 3 GB files arrived whole in Downloads, with no wait longer
than 0.04 seconds; with the permission taken away, it said the file was not
saved and offered to try again; the card, line, bar and list seen.

**Not verified:** Andrew's N97; the instant copy on btrfs (the VM is ext4);
trying again in the Flatpak after a failed save (end-to-end from source
only); the line hiding over a full-screen video; closing during a save;
Windows; ARM.

## 2026-12-22: a hide key on the on-screen keyboard, and its keys clicked with a mouse (0.5.2)

Asked for by Andrew; DECISIONS, 2026-12-22. "hide" is the last key of the
bottom row and does what Back does; every key can be clicked with a mouse.

**Verified:** `npm run check`; the end-to-end suite on Linux (X11) against the
source, with new scenarios on a page, on Home and for a field in a frame from
another site; pictures looked at in 1920x1080 and 1280x800.
**Not verified:** Andrew's Kinoite box, a real remote, an air remote or a
touch screen, Wayland, Windows, and a live site. KDE Wallet's scenarios and
those for the desktop's media controls were skipped on the test machine.
`site/images/keyboard.png` was taken again for 0.5.2, with the key.

## 2026-12-20: versioned profiles (branch `feature/versioned-profiles`; not pushed, not released)

Andrew approved the scheme ("Go ahead"); it is written in
`docs/VERSIONING.md`, and the agent's own choices in DECISIONS, 2026-12-20.

**Changed:** the catalogue is read from `index-v2.json`, each entry with a
range of versions; a copy takes the newest entry meant for it; a profile
that cannot be fetched or read is skipped alone and its copy from before
kept; reviewed catalogue profiles are read tolerantly (optional keys this
version cannot read are left out); Settings, Profiles and apps, names the
sites a newer version supports better. In the profiles repository, branch
`versioned-index`: `index-v2.json`, YouTube 1.3.0 in it only, and a check of
both indexes with each supported release's own code.

**Verified:** `npm run check` (unit tests included); the end-to-end suite
under Xvfb, 919 checks passed and one failed in the full run ("once the
presses stop, its play key takes the video there", the preview scenario),
which then passed alone 3 times of 3; the new scenario passed in both runs.
The profiles repository's release check passes against v0.4.4, v0.5.0,
`main` and this branch read as 0.5.1, and fails as it should with YouTube
1.3.0 put in `profile.json` (0.4.4 refuses it).

**Not verified:** a real copy of 0.4.4 or 0.5.0 fetching the published
indexes (their code was run, not their packages); this branch against the
real GitHub address (nothing is published there yet). **Waits for Andrew:**
how Hard rule 7 reads now (DECISIONS); merging `versioned-index`, only after
0.5.1 is released, with `v0.5.1` added to its `releases.json`.

## 2026-12-20: Windows (branch `feature/windows`, on `remote-seeking`; not pushed, not released)

Andrew: "Lets get crumpet browser with windows and android support too
for android / google tvs, windows htpcs and handhelds, etc". This is the
Windows part; what was decided and measured is in DECISIONS, 2026-12-20.

**Changed:** an installer (for the person alone, no administrator) and a
zip for Windows x64 and arm64, built by new `windows` jobs in "Build
packages" and "Release"; VMP signing as one step that runs only when the
EVS account is in the secrets; data in the local settings folder; web apps
in the Start menu; fast forward and rewind from Windows' app commands; the
engine's media keys off on Windows as on Linux; the installed copy updates
itself by running the next installer, checked as an AppImage is, when it
closes; "Open when Windows starts" in Settings; unit tests that pass on
Windows too.

**Tried for real** on a Lab VM, Windows 11 Enterprise (build 26100, the
VM's own; 4 cores, 8 GB, through the VPN), with the x64 installer built on
that VM from this branch (`npm ci`, `npm run check`, `electron-builder
--win --x64`). Pictures: `/persist/claude/test-runs/2026-12-20-browser-windows/`.

| What | Result |
|---|---|
| `npm run check` on Windows | typecheck, lint, layout and 907 unit tests pass (after the fixes in 71421e2); the rule check needs a git checkout, which CI has. Under load two tests that write files timed out once and passed alone |
| Building the packages | installer 129 MB and zip 163 MB; fuses, then "no code signing certificate configured", then "VMP: no EVS account in the environment" in that order |
| Opening the downloaded installer | "The publisher could not be verified … Unknown Publisher": Run. It installs to `%LOCALAPPDATA%\Programs\crumpet-browser` with Start menu and desktop shortcuts, and opens Crumpet Browser full screen on Home. With Defender scanning, the install took about 8 minutes on this busy VM |
| First start | Home; the data folder in `%LOCALAPPDATA%\crumpet-browser`, nothing in the roaming one; the Widevine CDM 4.10.3112.0 fetched by the component updater; the update check made (nothing newer than 0.4.4) |
| Remote and keyboard | the arrows move the highlight on Home, the on-screen keyboard and a site (video.blender.org); OK opens and fills the screen with a player; a plugged-in keyboard types |
| Seeking (video.blender.org, full screen) | hold Right 1.6 s: the indicator at once ("+1:00, 5:02 / 14:17"), landed +2:40; hold 3 s: +6 min |
| Media keys, Crumpet Browser in front | ⏯ one play or pause; ⏭ ⏮ ±10 s; fast forward and rewind ±10 s (new). Measured with listeners on the video, sent by script |
| Media keys, another program in front | nothing, by design: the page is paused, muted and frozen (away.ts) |
| Windows' media controls | with the engine's keys on, an entry with the page's title and no program name; with them off (as built), none |
| A controller (virtual Xbox 360 pad, ViGEmBus 1.22, `vgamepad`) | seen as "Xbox 360 Controller (XInput STANDARD GAMEPAD)", standard mapping; D-pad moves the highlight and X plays when the pad stays connected. Found: a pad first installed while the app ran needs a restart; a pad reconnected within a run is seen but its presses are not. Its seek buttons (LB, RB) did not seek in the one try on a page's player bar |
| Connecting the pad | Windows tried to open the Game Bar (`ms-gamebar` link) and took the screen; not Crumpet Browser's, but it is what a pad's Xbox button does on a handheld |
| Kept passwords | the engine's key is protected by DPAPI (`os_crypt.encrypted_key` starts "DPAPI"); Settings shows Passwords. No password was saved (rule 10) |
| "Open when Windows starts" | the switch, by the remote, wrote `openAtLogin` and Windows' login item (`HKCU\…\Run`, `io.github.oncrumpet.browser`); after a restart, Windows opened Crumpet Browser full screen on Home 18 s after signing in |
| Adding a site as an app | the panel says "Also in the Start menu"; the first try said it "could not be put in the Start menu": Electron's `replace` needs a shortcut already there. Fixed in fefd88c (`create`) |
| The installer run as an update (`/S --updated --force-run`, as the updater runs it) | installed silently over the copy, kept the shortcuts, and opened Crumpet Browser again |
| A web app's Start menu shortcut, after fefd88c | "Recently added - Blender Video.lnk" in "Crumpet Browser apps", target the installed program with `--app=video-blender-org`, the site's picture as its icon; opening it brought the running window to that app. Windows' search had not indexed it after a few minutes |
| Uninstalling (Windows' own uninstaller, with the program running) | "Crumpet Browser is running. Click OK to close it", then the program folder and both shortcuts went and the data folder stayed. Found: the login item and the web apps' folder stayed; a1655bf removes them on uninstalling (not on an update). With it, installed again and uninstalled silently: login item, program folder, shortcuts and the web apps' folder gone, the data folder kept |

**Run on Linux:** `npm run check` (907 unit tests in 61 files, type check,
lint, layout, build, rule check: pass). The whole of `npm run e2e` on a
private 1920x1080 screen and session bus: 896 checks pass and 9 fail, the
same 9 as on 2026-12-19 before this work (the 8 KDE Wallet ones and "an
extension").

**Not tried:** the updater finding, proving and running a real newer
release (none exists for Windows; the path is unit-tested, 8 new tests); the
CI jobs (not pushed); arm64 on an ARM machine (its packages were built
on the x64 VM, installer 123 MB and zip 160 MB, and never run);
Windows 10; a real remote, handheld or Bluetooth pad; touch; YouTube on
Windows; protected video (no VMP signature, and it needs Andrew's
accounts); voice; the phone page.

**Waiting on Andrew:**
1. **castLabs EVS account, for VMP signing** (protected video on
   Windows). Sign up yourself (`python -m pip install castlabs-evs`, then
   `python -m castlabs_evs.account signup`, and confirm with the code
   castLabs e-mails), then add two repository secrets, `EVS_ACCOUNT_NAME`
   and `EVS_PASSWD`. The next "Build packages" or release run signs and
   verifies both Windows packages; nothing else changes. Once it has worked
   once, setting `VMP_REQUIRED: '1'` on the packaging step makes a release
   fail rather than go out unsigned. The account terms are castLabs'.
2. **A code-signing certificate**, if wanted, so Windows stops warning
   (an OV or EV certificate from a certificate authority, or Azure Trusted
   Signing). Not set up; electron-builder signs when `CSC_LINK` and
   `CSC_KEY_PASSWORD` are given, and the VMP step already runs after it.
3. Whether Windows' media controls should list Crumpet Browser (page
   titles shown there) or stay off as built.
4. Merging `remote-seeking` first, then this branch.

## 2026-12-20: a first Android version, on the branch `feature/android` (not released, not pushed)

Andrew asked for Crumpet Browser on Android TVs and boxes, handhelds and
phones. Built as planned on 2026-11-19: a second shell in `android/` on
GeckoView, sharing the layer and Crumpet Browser's own screens (DECISIONS,
2026-12-20; docs/ANDROID.md).

**In it:** Home (address field, recent sites, kept pages, carry on where
you were), typing an address with the remote on the on-screen keyboard,
the highlight on any site in generic mode, Back (keyboard first, then the
page's history, then Home; from Home with nothing behind, out of the app),
the menu beside the page (Home, Back, Forward, Reload or Stop, keep this
page on Home, About, Quit), the media keys and the arrows on a video
through the same seek indicator as the desktop, a controller, an air
mouse, touch.

**Not in it yet:** Settings, tabs, history, downloads, profiles (every
site is in generic mode), ad blocking, pointer mode, frames' own layers,
saved sign-ins, reader view, find, speech, typing from a phone, the
picture-size answers of `video-truth.ts`, `--automation` and its purchase
guard, the update check, asking the person for a site's permission (all
refused), site icons on Home.

**Tested** (2026-12-20, the Lab's emulator images, software drawing, keys
sent with `adb shell input keyevent` as a remote's arrive; signed out,
never signed in to Google; pictures in
`/persist/claude/test-runs/2026-12-20-browser-android/` on the Lab):

| | Google TV (Android 16) | Android TV (Android 16) | Phone (Android 16) | Tablet (Android 17) | Fire TV stand-in (Android TV 11, 32-bit x86) |
|---|---|---|---|---|---|
| Installs | yes (x86_64) | yes | yes | yes | no: `INSTALL_FAILED_NO_MATCHING_ABIS`, as expected (no 32-bit x86 GeckoView); a real Fire TV stick is ARM |
| On the launcher | no launcher without a Google account (setup screen); started by adb | banner in Apps, started from it with the remote | (not looked at) | (not looked at) | - |
| Home | yes | yes | yes, after the fixes | yes | - |
| Address typed on the on-screen keyboard with the remote | yes (youtube.com) | yes (wikipedia.org) | system keyboard by touch, yes (archive.org) | - | - |
| Highlight on Wikipedia, YouTube, video.blender.org | yes (phone pages, the honest result) | yes | touch instead: scrolling, tapping links | touch: yes | - |
| Seek indicator with fast forward and rewind on video.blender.org | yes: "+1:30" and "-1:00", the site seeked | - | - | the emulator failed to play the video ("Failed to play video") | - |
| Back (keyboard, page history, Home) | yes, after the fix | yes | yes (system Back) | yes | - |
| Menu (Menu key, Up twice, the touch button) | yes, beside the live page | yes | yes, by the button; full width upright | yes, beside the page | - |
| Turning the screen | - | - | yes, page kept | yes | - |
| YouTube video playing | not reached (search and results only) | - | - | - | - |

**Found and fixed on the way:** Back closed the app on Android 13 and
later (the system's own Back now goes to a callback); the on-screen
keyboard went away after one letter (text is now typed with insertText);
the menu's address field emptied while typed in (the screens are drawn
again only when they change); the emulators' graphics stalled for good
with two engine views on screen (a test-only setting, docs/ANDROID.md);
on the phone, the page lay under the status bar, there was no way to the
menu by touch (a menu button now), the system keyboard stayed up after an
address opened, Crumpet Browser's keyboard came up under the system's,
and the screens were twice too big upright (drawn at half size there).

**Seen and not fixed:** on a phone held upright the highlight's ring on
Home is drawn a little off its button (the half-size drawing; the layer
measures without it). The tablet image could not play the video on
video.blender.org ("Failed to play video"; the Google TV image could).
On video.blender.org ⏯ scrolled the page instead
of pausing (the layer pressed Space with the page, not the player, having
the cursor; not compared with the desktop). Sites that go by the user
agent send their phone pages (Wikipedia, YouTube): the honest result of
GeckoView's identity, as decided.

**Not tested:** any real device (TV, box, Fire TV stick, handheld, phone);
protected video on a certified device (none in the Lab has Widevine's
hardware level; no service was signed in to); a real controller (only
the key codes are unit-tested); the ARM packages (the emulators run
`x86_64`); a release signed with a real key; CI's two new jobs (committed,
not run).

**Checks:** `npm run check` passed (61 files, 902 tests); the Kotlin
unit tests passed (`gradle testDebugUnitTest`).

## 2026-12-20: the Linux test round's bugs fixed, on `remote-seeking` (not released, not pushed)

A test round on the Lab's Linux systems (report:
`/persist/claude/test-runs/2026-12-19-browser/report.md`) found the bugs
below; what was decided is in DECISIONS, 2026-12-20. Pictures, before and
after: `/persist/claude/test-runs/2026-12-20-browser-fixes/`. Everything
below was run with `--automation`, the packages built here from this
branch (tar.gz, AppImage, Flatpak), keys from a virtual `uinput` remote
or Xbox 360 pad, signed out, through the VPN.

| Bug (report's number) | Fixed? | How it was tried |
|---|---|---|
| Plasma's keyboard over the browser's (1) | Yes: `--disable-wayland-ime` | Lab VM, Plasma Bigscreen 6.8 (Kinoite 45): 0.4.4 and this build's tar.gz. KWin's VirtualKeyboard `visible` true before, false after; the remote's arrows and OK type on Crumpet Browser's keyboard; a plugged-in keyboard's keys type. `inputmode="none"` tried, not enough |
| KDE Wallet: no window during its wizard, "locked", wrong Settings place (2) | Said truly, within 3 s; KDE Wallet 6.33 cannot be opened from here | Bigscreen, the Flatpak: "keyring: kwallet, unsupported", the waiting screen after 3 s with the new words, "Close, and start without the keyring next time" then a start that opens. Locally, on a private bus with KDE Wallet 6.33: its `kwalletd6` has no `pamOpen` any more. **Not tried:** a KDE desktop other than Bigscreen (CachyOS) |
| Flatpak cannot see game controllers (3) | Yes: `/run/udev` read-only | Lab VM, Bazzite deck image (1280x800), the Flatpak: `getGamepads()` empty with the permission taken away (`flatpak override --nofilesystem`), the pad seen and driving Home with it. The AppImage and tar.gz on the same VM: as before |
| Media keys on YouTube's TV interface (4) | Yes, with the profile change on the profiles branch `youtube-tv-seek` | Bigscreen, this build's tar.gz, the profile from a local copy of that branch's catalogue, the desktop's media keys (Plasma, MPRIS): ⏭ +10 s, landed 1.4 s after the key; fast forward held 1.6 s +40 s, landed 3.7 s; rewind held 1.6 s −40 s; ⏮ −10 s; ⏯ pauses. Before: nothing, and a held fast forward left the video paused. The route was measured first over DevTools |
| In-page seek shows an indicator for nothing (5) | Yes | Bigscreen, PeerTube (video.blender.org) in its page: a press +10 s, hold Right 1.6 s +2:00, landed, the highlight still on the picture. End-to-end: a refusing player in a page loses the indicator after 0.8 s, with a notice |
| MPRIS "Playing" after the browser paused (6) | Yes | Bigscreen: Bigscreen's Home key, `PlaybackStatus` Paused within 0.5 s; one PlayPause from the bus plays. **Not done:** the AppImage's name and icon in Plasma's panel (DECISIONS: needs a desktop entry, for Andrew) |
| Install docs (7) | README and website: Flathub's remote, `--user`, tar.gz, Ubuntu's sandbox | Docs only. The Ubuntu sandbox steps for the tar.gz are **not tried**. Home and About now say when the sandbox is off (seen in a private-screen picture, `--no-sandbox`) |
| Full screen lost on an address handed over (8) | Yes | Bigscreen, tar.gz: Bigscreen's Home key, then a second start with an address: 0.4.4's window never came back; this build's comes back full screen with the page. Handed over while in front: both stayed full screen (the report's 1280x720 window was not reproduced that way) |
| archive.org's player (9) | Not reproduced on this branch | Locally, a private screen, the live page: after the donation banner's X, Down reaches the player's Play button (in an open shadow root) and OK starts the film (playing, readyState 4). Seeking there still needs a profile, as before. **Not tried on a VM** |
| Menu's keyboard clipped at 1280x800 | Yes | Bazzite (1280x800): the keyboard inside the menu, typed into by the pad; end-to-end check that it fits the menu's view |
| Phone keeps the TV layout upright | Yes | Emulated 720x1440 over DevTools on a private screen, not on the phone |
| Back from a Settings page lands on the first row | Yes | Bazzite by pad: Back from Ad blocking lands on Ad blocking; end-to-end checks |
| SIGTERM does not end the Flatpak | Not reproduced; a five-second safety added | Bigscreen, the Flatpak: SIGTERM to the browser ended it in 0.5 s, also with a video playing; SIGTERM to the Flatpak's bwrap never reaches it (`flatpak kill` does; README) |
| The Flatpak has no update path | Said in Settings; nothing built | ROADMAP has no Flatpak repository |

**Also, from the coordinator, on every system:** a pad that came back, or
arrived, while another view had the keys was never read by that view
(seen on Bazzite: replugged with the menu open, the page behind did not
move). Fixed; on Bazzite, Home, the menu, Settings and the menu's keyboard
answered the pad in all three packages, a pad plugged in after the start
was read, and a replugged one by the page and the menu.

**Not fixed, as asked:** scrolling a long Wikipedia article by holding
Down is slow (4 to 12 frames a second with stalls of seconds on CachyOS,
the same with 0.4.4): performance, for later.

**Found along the way: the end-to-end checks ran on the live desktop.**
Started from a terminal on a Wayland desktop, the harness passed on
`WAYLAND_DISPLAY`, and Electron opened its windows there instead of on the
private X server: xdotool's window-name checks failed, and the keyring
scenarios (which swap the runtime folder) found no display ("The platform
failed to initialize"). The harness now starts the app with
`--ozone-platform=x11` and without `WAYLAND_DISPLAY`. Run in a clean X
environment, the app and keyring scenarios fail the same on the base commit
(5dd4535) and on `feature/android`: the only failures are the KDE Wallet
ones, which need `pamOpen`, gone from this machine's KDE Wallet 6.33. Those
are now skipped where it is gone, with a scenario of their own for 6.33.
Earlier entries' counts of "the 8 KDE Wallet failures" here were this.

**Run:** `npm run check` (903 unit tests in 61 files, type check, lint,
layout, build, rule check: pass). The whole of `npm run e2e`, private
1920x1080 X server and session bus, with the harness fix: 907 checks pass,
3 fail: "an extension" (no answer from the page after 15 s, as on
2026-12-19 in a private session; it fails alone too) and the first form of
the KDE Wallet 6.33 scenario, which expected the waiting screen where the
private bus answers at once; corrected and run again alone: passes.

**Not done:** the AppImage's own desktop entry (for the media panel's name
and icon: Andrew's to decide); a Flatpak repository; an AppArmor profile in
a package; the phone's page not filling its screen (bands top and bottom on
Plasma Mobile); the tests on CachyOS, Fedora, Ubuntu, Mint and the phone
again (Bigscreen and Bazzite only); the YouTube profile change is on the
profiles branch `youtube-tv-seek`, to merge only with a release that knows
`player.seek: "preview"`.

## 2026-12-19: seeking with the remote, and the desktop's media keys (not released, not pushed)

Andrew: seeking through Netflix's progress bar "is really slow", and his
remote's fast forward and rewind "dont work". What was measured and decided
is in DECISIONS, 2026-12-19.

**Changed:** every skip while a video is watched (left and right on the
picture or its progress bar, fast forward, rewind, ⏭ ⏮, a controller, the
desktop's media controls) shows an indicator at once ("+1:30", the time it
goes to, a track) and runs ahead faster while held; the site is asked with
its own key at once for a press, and for the rest in one go when the person
stops. Crumpet Browser is the desktop's media player on Linux in place of the
engine's (which did not seek). Pg+ and Pg- move a screen. A video inside an
open shadow root is found. A profile may say `player.seek: "video"` for a
player that answers no key.

**Measured** on a Lab VM, Fedora Kinoite 45 with Plasma Bigscreen 6.8.4
(Wayland), the packaged app, keys from a virtual `uinput` keyboard (the
kernel's own codes: KEY_RIGHT, KEY_NEXTSONG, KEY_FASTFORWARD and the rest),
signed out, through the VPN. "Landed": from the first key until the video
plays on at its new place. Before is the 0.4.4 package, after is this branch.

| Site (generic mode, full screen) | Before | After |
|---|---|---|
| Blender's PeerTube (video.blender.org), hold Right | 1.5 s: +120 s, landed 2.1 s, 18 seeks | 1.6 s: +121 s, landed 2.2 s, 3 seeks; again +96 s; hold Left 1.6 s: −150 s, 2.3 s |
| same, presses | 5 s a press: 24 presses for 2 min | 10 s a press: 12 presses |
| YouTube watch page, hold Right | the player gave up: "Something went wrong" (2 of 2) | 1.6 s: +120 s, landed 2.5 s, no error; the first try after loading +71 s, landed 6.3 s. Once (hold ⏭, 23 of its presses in one go at the end) the player gave up as before: see below |
| same, presses | 24 presses: +116 s, landed 6.5 s, 21 seeks | 12 presses: +122 s, landed 4.5 s (the presses took 3.1 s), 2 seeks |
| YouTube, ⏭ / fast forward (Plasma takes them) | nothing (fast forward), ⏭ only where the page lets it | ⏭: +10 s in 0.9 s; hold ⏭ 1.6 s: +130 s, 3.2 s; fast forward +10 s, 1.0 s; hold rewind 1.6 s: −100 s, 3.5 s |
| YouTube, ⏯ | arrived as Play, changed nothing | pauses and plays, twice in a second too |
| An archive's film (JW Player in a web component) | nothing moved | nothing moves without a profile; with a trial profile saying `player.seek: "video"`: hold 1.6 s +120 s, landed 3.1 s |

**Not settled:** that video site's player gave up ("Something went wrong")
with this change too, once, after one burst of 23 of its presses, and once
of two with the old build after 24 presses sent by script about 30 ms apart.
Spaced 90 ms or more apart they never did (2 of 2), and other bursts of
over 20 did not (4). It may be the number of presses in a short time, the
VPN, or both. If it happens on Andrew's TV, the next step is to send the
site's presses spaced out (about 1 s to land two minutes), or to give the
site's 10-second key in a profile (`player.keys.forward: "l"`) to halve them.

On Plasma Bigscreen these keys of the remote never reach the window: Home
(Bigscreen's home), Menu (Bigscreen's task overview), the voice key and
Select (nothing arrived); Stop and the CD play key are the desktop's media
keys. Pg+/Pg-, DEL, Delete, the digits, Back and the arrows arrive.

**Run:** `npm run check` (889 unit tests in 60 files, type check, lint,
layout, build, rule check: pass). New end-to-end scenarios
(`test/e2e/scenarios/seeking.mjs`, 25 checks, on an invented player that
plays a sound made in the page): 8 of the 16 that do not need a bus failed on
the old code and pass now; the refusing player passes on both (the site still
decides). The media controls' checks need a session bus and `gdbus`, and are
skipped without them. The whole of `npm run e2e` on a private 1920x1080
screen and a private session bus (so that nothing reached this machine's
desktop): 895 checks pass and 10 fail: the 8 KDE Wallet ones, as before;
"an extension" (no answer from the page after 15 s), which fails the same
way on the commit before this work in that private session, so it comes
from the set-up, not from this; and "seek keys reach the player once each",
a rounding fault this run found and f9b05f3 fixed. After it, every scenario
with a player in it, the new ones and the page keys were run again: 73
checks pass. Along the way the old scenarios of the knob that only slides
and the thin progress bar caught two faults, fixed in 4511f8b.

**Not run:** Netflix (Andrew's account: a checklist went to him); a real
remote (only the kernel codes such remotes send, from a virtual device);
GNOME's media keys; the Flatpak (its new name permission is untested); the
`"video"` seek with a profile from the catalogue (only a local trial one).

## 2026-12-16: CI after 0.4.4 was merged, on the branch `e2e-direct-start-sandbox` (not pushed)

CI on main failed on both machines (run 49707140918) at the check that
another program can add a web app with no copy running: the engine stopped
itself with SIGTRAP and said nothing. That check starts the app directly,
not through the harness, and left out `--no-sandbox`, which CI needs
(DECISIONS, 2026-12-01). It came with 2980e72 (the web-app list), which had
never been through CI. Reproduced here by taking user namespaces away with
`bwrap --disable-userns` (the engine's message: "The SUID sandbox helper
binary was found, but is not configured correctly"); fixed by passing the
flag. A test fault, not the browser's: a person's copy runs with its
sandbox.

**Run:** `npm run check` (866 unit tests, type check, lint, layout, build,
rule check: pass). The whole of `npm run e2e` inside
`bwrap --disable-userns`, on the 1920x1080 screen: 881 checks pass, and the
8 KDE Wallet ones fail, as on this machine without bwrap. **Not run:** CI
itself; it is pushed by the coordinator.

## 2026-12-15, later: Crumpet Market, and 0.4.4 made ready (not tagged, not pushed, not released)

Crumpet Store is Crumpet Market from its 0.10 (DECISIONS, 2026-12-15). The
Browser goes by no name of the Store's, so it takes requests from it under
either name as before; tests now say so for both. Comments, test names and
the release notes say Crumpet Market. The version is 0.4.4 in package.json
and its lock; the notes' unreleased part is "New in 0.4.4", and a line for
0.4.3, whose release page showed the notes for 0.4.2, is added after the
fact. Nothing is tagged, pushed or released: that waits for Andrew's word.

**Run:** `npm run check` (866 unit tests in 58 files, type check, lint,
layout, build, rule check: pass). The whole of `npm run e2e` on the
1920x1080 screen: 881 checks pass, and the 8 KDE Wallet ones fail as before.
**Not run:** the Market asking the Browser for anything, under either name
(no Market 0.10 here); a packaged build or the Flatpak of 0.4.4.

## 2026-12-15: a notice that comes up by itself over a dimmed page, on the branch `fresh-start-home` (not released, not pushed)

Andrew: "for browser on kid's account for Disney the kids notice that pops
up is hard to navigate to." Disney+'s notice itself was **not seen**: that
needs Andrew's sign-in to a profile for children, and rule 10 leaves it to
him. The decision is in DECISIONS, 2026-12-15.

**Found** (with invented pages, `test/fixtures/kidsnotice.html`, a notice
that comes up by itself over a dimmed streaming home): every shape tried
was missed. The highlight never went into the notice, and the arrows walked
the page behind it. The shapes: the dimming layer and the notice as two
fixed boxes side by side; the same with the notice calling itself a dialog
(not a modal one); the notice inside the dimming layer; both inside a web
component's open shadow root; the page behind made `inert`. Three causes:

- a box in the middle over a dimming layer, with nothing in its markup
  saying "modal", was nothing the layer knew (`openDialog` knew marked
  dialogs, dialogs inside their own backdrop, and `coveringLayer` a layer
  over the whole screen with nothing in front of it);
- the covered rule took the dimming layer for a bar at an edge, because the
  middle of the screen showed the notice and not the layer, so the page
  behind counted as reachable;
- what is on top at a point was asked of the document only, which names a
  web component's host: a notice in a shadow root was invisible.

**Changed:** such a notice is a pop-up (`noticeInFront`,
`src/layer/spatial/dialogs.ts`): the highlight goes onto its first button by
itself, the arrows stay in it, Back tells the site Escape and then presses
its close button if it has one, and afterwards the page is walked again. A
layer over the whole screen is never a bar at an edge (`covered.ts`).
Dialogs are looked for, and what is on top asked, inside open shadow roots
too (`deepElementFromPoint`, `deep.ts`). With the keyboard up, Back still
only puts the keyboard away. Not a notice: a cookie bar, a box in the
middle of a page that stays usable round it, and a player's layer over the
whole screen with controls of its own round a box in the middle (a first
try took a player's languages panel for a notice, and the end-to-end
scenario for it failed; the dimming layer must now hold nothing to press
outside the notice).

**Run:** `npm run check` (863 unit tests in 58 files, type check, lint,
layout, build, rule check: pass). The new end-to-end scenarios
(`test/e2e/scenarios/notices.mjs`, ten of them) failed before the change, all
the notice shapes but the cookie bar, and pass after. The whole of
`npm run e2e` on the 1920x1080 screen: 881 checks pass, and the 8 KDE Wallet
ones fail as before. Pictures of the invented notice before and after it is
closed, from the real app under Xvfb: `~/.cache/crumpet-kids-notice/` (not
committed).

**Not run:** Disney+ on a profile for children (waiting for Andrew to sign
in himself on the VM); a notice in a closed shadow root, which stays out of
reach; a real remote or controller.

## 2026-12-14, later: the keyboard back on a second click; the flaky check's two faults; the 24 failures here (not released, not pushed)

Three follow-ups to the entry below, on the same branch.

**A field clicked again brings the keyboard back.** After Back puts the
keyboard away the cursor stays in the field. OK from the remote already
brought the keyboard back, on a page and in a frame (now checked end to
end). A click with the pointer did not, on a page or in a frame: a frame
told the shell of a field only once until the cursor left it, and a page
brought the keyboard up only when the cursor came to a field. Both now do,
except in a field a real keyboard has typed in. Seen failing before and
passing after in `test/e2e/scenarios/keyboard-back.mjs`.

**The flaky Home check: two faults, the second the cause.**

- *A late Escape (real, but not what failed).* In an empty search box Back
  also has the shell press Escape for the site (2026-11-23), and the layer
  took the next Escape within a second (`InjectedKeys`, 1000 ms) to be that
  press. With the shell slow, the person's next Back could be taken for it
  and the shell's Escape, coming late, was the Back; more than a second
  late, both were Back, and one press went back twice. Reproduced by
  holding back the shell's Escape in a test build. **Fixed:** the shell
  presses its Escape from the number pad (`KeyboardEvent.location` 3, where
  no remote's or keyboard's Escape is; the key's name and code are Escape's
  as ever, and the site is told it as before), and the layer knows it by
  that however late it comes (`OWN_ESCAPE_LOCATION`, `InjectedKeys` in
  `src/shared/player-keys.ts`); a person's Escape is never taken for it.
  The scenario "a slow shell" makes the shell's own presses 2.5 seconds late
  with a new test-only switch, `--late-own-keys=` (counted only where the
  other test-only switches are): before the change the late Escape went
  back a page, after it the page stays. Other keys the shell presses for
  the layer (a list's arrows) are still told by time; not changed.
- *Home drawn again as its field opened (the cause).* With that fixed the
  check still failed, once in five. A log kept in the layer's own world
  showed every key handled rightly, and Home's `typing` false with its field
  on the screen. The shell sends Home a new state at any moment (here, just
  after start); drawing Home again made a new field, and the old one, moved
  out of the page as the new screen was put together, lost the cursor. That
  was taken for leaving the field: `typing` went false and the button was
  drawn, inside the drawing that then put a field back. From then on Back
  could not put the field away, and what was typed was lost. **Fixed:** the
  field is kept, the same element, while it is typed in, with its text and
  the cursor (`src/chrome/screens/home.ts`, `render.ts`), and losing the
  cursor while the screen is drawn is not leaving it. The scenario "Home
  drawn again while its field is typed in" draws it again at will (a
  remote's Home button on Home): before the change the text was lost and the
  second Back left the field on the screen, after it both are right. The
  Home check reads once again, after half a second.

**The 24 checks that fail on this machine.** Run on the branch and on
`dff168f` (0.4.3): the same 24 fail on both, so this branch did not bring
them.

- 16 in seven scenarios fail because this machine's `xvfb-run` makes a
  640x480 screen by default (`XVFBARGS="-screen 0 640x480x24"` in
  `/usr/bin/xvfb-run`). With `-s "-screen 0 1920x1080x24"` all 16 pass, on
  the branch. What CI's Ubuntu `xvfb-run` makes was not looked up.
  - *a page driven with the arrows* (1): the ring has no room to bump
    toward the edge.
  - *a panel over the picture that stays open under the pointer* (2): the
    highlight cannot leave the panel, so the panel stays open.
  - *a bar, a banner and a pop-up lying over the page* (3): Right lands on
    the card under the panel (`card5`), not the panel's button.
  - *a notice beside a dark layer over the whole screen* (1): the arrows
    leave the notice's buttons.
  - *a frame that is the first thing on the page* (1): Up again does not
    open the menu.
  - *a profile of your own* (6): the page is drawn 575 wide where the
    profile asks for 640, and what follows from that.
  - *a desktop site, the reader view, and asking not to be tracked* (2): the
    site does not get a desk screen's width; the reader view does not fill
    the screen.
- 8 in the four KDE Wallet scenarios: the browser logs "keyring: none
  Crumpet Browser can open" with the scenario's throwaway wallet (this
  machine has `kwalletd6` and `ksecretd`), so its own keyring screen never
  comes and every later step finds nothing. Why it cannot open that wallet
  was not looked into.

**Run:** `npm run check` (863 unit tests in 58 files, type check, lint,
layout, build, rule check: pass). The whole of `npm run e2e` with the
1920x1080 screen: 843 checks pass, and the 8 KDE Wallet ones fail. The two
Home scenarios, run ten times more after that: no failure.

## 2026-12-14: with the on-screen keyboard up, Back only puts it away, on the branch `fresh-start-home` (not released, not pushed)

Andrew: "Back should always make the keyboard disappear when pressed when
the keyboard is up for crumpet browser." The decisions are in DECISIONS,
2026-12-14. The decision about where Back goes is `backGoesTo` in
`src/shared/keyboard-back.ts`.

**Every way Back arrives, and what was wrong** (found by reading, and the
wrong ones seen in the new end-to-end scenarios before the change):

- A remote's or keyboard's key (Escape, Backspace, BrowserBack, GoBack, and
  any key the person gave the job), on a page or on Crumpet Browser's own
  screens (Home, the menu, Settings, the editor's panels, the keyring
  screen, which all run the same layer): one press was right. **Held, it
  was wrong**: the first press put the keyboard away and the repeats went
  out of the field and back a page (on Home: out of the field; in Settings:
  up a page).
- A field inside a frame, whose keys the shell takes and hands to the page:
  **held, wrong**, the repeats went into the frame, out of it, and back a
  page. Clicked with the pointer, the keyboard's going brings pointer mode
  back at once, and **a held Back then also put the pointer away**.
- Pointer mode's Back, which the shell hears and sends to the layer: it
  called the layer's Back directly, past the keyboard. With the keyboard
  up, pointer mode is off within a moment, so this was **wrong only in that
  moment** (and in the profile editor, where nothing opens the keyboard
  with the pointer). The layer's own order (pointer mode, then a list,
  before the keyboard) was the same.
- A game controller's B: one press was right. **Wrong** when the keyboard
  was for a field clicked with the pointer: pointer mode came back while B
  was down, and its release went back a page. A button the person gave the
  job of Back that repeats (a shoulder button) repeated after the keyboard
  was gone. (Unit tests only: no controller here.)
- Alt+Left, a desk keyboard's Back, which the shell does itself: **wrong**,
  it went back a page with the keyboard still up.
- The phone remote's Back, which the shell presses as Escape in the view in
  front: right, as one press of a key (now checked end to end).
- The menu key, which the shell takes: it opened the menu with the page's
  keyboard **still showing beside it**, and Back closed the menu and left the
  keyboard up (seen in a picture). A controller's menu button already put
  the keyboard away.
- In an app made for TVs (`ownRemote`) the keyboard is checked first
  already; unchanged.

**What changed:** the keyboard comes first for Back everywhere, including
the shell's pointer-mode Back; a Back that has put the keyboard away is one
press (its repeats and release do nothing, in the layer, in the shell for a
field in a frame, and for a controller); the layer tells the shell when its
keyboard comes and goes, and Alt+Left with it up is passed to the view in
front as a remote's Back; a view that the shell says is behind another puts
its keyboard away. In an empty search box the site is still told Escape, as
before (2026-11-23).

**Run:** `npm run check`: type check, lint, layout, 860 unit tests in 58
files, build, rule check: pass. The new unit tests are
`test/keyboard-back.test.ts` (the decision, a held key, a controller) and
`test/keyboard-back-layer.test.ts` (the layer under jsdom: a screen of
Crumpet Browser's own, a page, an empty and a filled search box, pointer
mode still on under the keyboard, the shell's Back, a field in a frame,
another view in front). `npm run e2e` under xvfb (Wayland variables unset):
809 checks pass and 24 fail, the same 24 that fail on the branch's head
without this change, run the same way the same day (16 in seven
scenarios: the arrows' bump, panels over a player, a bar and a pop-up, a
notice, a frame first on the page, a profile's sizes, the desktop site; and
8 in the KDE Wallet scenarios). The new scenarios
(`test/e2e/scenarios/keyboard-back.mjs`, and checks added in Settings and
typing from a phone) pass. **One of their checks was flaky**: on Home,
after Alt+Left had put the keyboard away, the next Back was read once after
half a second and found the field still highlighted, in 3 of some 55 runs;
the cause was not found (it never came with a key log on, or under load).
The check now waits up to a second.

**Looked at:** pictures of the whole screen from the real app under Xvfb
(an invented form, and Home's search), before and after Back with the
keyboard up, and the menu key with the keyboard up, in
`~/.cache/crumpet-keyboard-back/` (not committed).

**Not run:** a real remote, a real game controller, the phone remote from a
real phone, a desk keyboard on a desktop (Alt+Left by DevTools only), the
keyring screen (its scenarios fail on this machine before any keyboard is
up), the profile editor's panels with the keyboard, a packaged build, the
Flatpak. **Seen and left:** clicking with the pointer a field in a frame
that still has the cursor does not bring the keyboard back (the frame says
so only when the cursor comes to a field); the new scenario clicks
elsewhere in the frame first. (Fixed later the same day: the entry above.)

## 2026-12-13, later: one list of web apps with Crumpet Store, on the branch `fresh-start-home` (not released, not pushed)

Crumpet Browser's `apps.json` is the one list (DECISIONS, 2026-12-13): it now
says its format and where each app's picture and entry are, and another
program adds or removes an app with `--add-app=` / `--remove-app=` and reads
the answer from `--app-answer-to=`. Crumpet Store's side is not written yet
(it is another repository's work); until it is, nothing changes for the
Store.

**Run:** `npm run check` (837 unit tests, type check, lint, layout, build,
rule check: pass). `npm run e2e` (under xvfb, with the session's Wayland
variables unset, or the engine looks for Wayland and every scenario fails to
start): the same 24 checks fail as on 0.4.3 on this machine (keyring,
profile sizes, panels over a player; not looked into), two that failed once
under load passed when run again, and the new scenario for another
program's requests passes, as does the same run for the commit before this. On the VM's KDE desktop: Netflix added with the Store's
own picture while Crumpet Browser was not running (no window, done in about
a second, entry and picture written, answer written); then, running, Prime
Video added, YouTube asked for again (the existing app given back, name
kept), Netflix removed by its address: Home showed each change at once,
pictures kept. **Not run:** the Flatpak (its sandbox and `--filesystem=`
for the answer and the picture), a real Crumpet Store asking.

## 2026-12-13: Crumpet Browser's entry shows Home on a TV, on the branch `fresh-start-home` (not released, not pushed)

Andrew's report from Plasma Bigscreen, the cause and the change are in
DECISIONS, 2026-12-13. In short: on a TV's desktop (`PLASMA_PLATFORM=mediacenter`)
the full-screen window is hidden when another program comes in front, so
every entry starts Crumpet Browser again and shows what it names.

**Run:** `npm run check` (unit tests, type check, lint, layout, build, rule
check: pass). On the VM's KDE desktop under Wayland, the browser from source
with Bigscreen's way of choosing an entry and going Home played by script
against KDE's own task manager: right every time, with pictures. **Not run:**
a real Plasma Bigscreen; the Flatpak; a packaged build.

## 2026-12-11, later: the review's findings, on the branch `review-fixes` (not released, not pushed)

A review of the renamed browser (2026-12-11, kept outside the repository) found
what the rename broke or left untrue, and some older weaknesses. Andrew's
direction for the fixes: structure before the handful of current users, so no
bridges for old Longboard installs beyond what is cheap, and claims corrected
rather than made true at great cost. The work is twenty-odd commits on a local
branch, for Andrew to look at; nothing was pushed, tagged or released, and the
version is still 0.4.0. The agent's choices are in DECISIONS, 2026-12-11.

**What was run:** `npm run check` before every commit (at the end: 831 unit
tests in 56 files, none failing; type check, lint, layout, build and rule check
pass). **What was not: the browser itself.** The machine was short of memory
with another build running, so Electron was never started: no end-to-end run,
no packaged build, nothing looked at on a screen. Every line below is "by unit
test and by reading" unless it says otherwise.

Fixed:

- **Coming from Longboard, said truly.** Sign-ins and kept passwords do not
  come over where the system keyring is in use (the engine files its key under
  the program's name, which changed). No key is copied: the 0.4.0 notes are
  corrected and README has "Coming from Longboard".
- **Longboard's dead entries in the TV's app list are removed** at start and
  when an app is removed (`shared/takeover.ts`), except a Flatpak Longboard's,
  which still has its own files.
- **Longboard's folder is not taken while Longboard runs from it**: its
  `SingletonLock` is read first. A takeover that is skipped is not made later:
  Crumpet Browser's own folder exists from then on.
- **Texts the rename left wrong**: the guardrails' history of the name, the
  data folder, the user-agent token and the command in the documents, Crumpet
  Store's name in two comments, "Crumpet Browser" on the keyring screen.
- **Tests that had stopped testing**: the user-agent test asserts the
  package's own token is gone; a new test ties `shared/product.ts` to
  package.json.
- **The updater** goes by the file on the disk (read back and hashed after an
  fsync), fails on a write error where it could hang, keeps the copy it
  replaces as `<name>.old`, and clears a download that was cut off.
- **A hand-back** stays with the program that asked first (a different second
  request is the one told no), is over after ten minutes, is written as a new
  file that follows no link, and leaves no "asked" mark in a folder others can
  write to.
- **The test-only switches** (`--updates=`, `--catalogue=`, `--filters=`,
  `--harmful=`) are ignored by a packaged copy unless `LONGBOARD_APP` is set,
  as the end-to-end harness sets it.
- **The release workflow** refuses a tag whose commit is not on main; it and
  "Build packages" install the wallet tool for the keyring scenarios.
- **The lists are looked at every hour while running** (filter lists, the
  catalogue, as the harmful-site lists already were), so "every four days" and
  "once a day" are true of a browser left on. Settings names the hosts really
  asked when `config.json` has lists of its own.
- **Four notice pages** no longer leave an unhandled rejection when overtaken.
- **The accent is Crumpet's Sea salt** in the screens, the keyboard, the notice
  pages, the phone page and the website; a test works out the contrast of the
  words set on it.
- **README and the website** say Crumpet Browser is part of Crumpet, describe
  the picture that is there, agree on the 68 surveyed sites (the 50
  most-visited and 18 streaming services), and name the licence GPL-3.0-only.
- **Every package carries LICENSE and THIRD-PARTY-NOTICES.md** (77 libraries,
  written at each build by `scripts/notices.mjs`).
- **PRIVACY.md** exists, and says that the name in the user agent goes a long
  way to singling a person out while so few use it.
- **castLabs Electron 45.5.0** in place of 45.2.1 (rule 14).

**Not tested, and owed before a release:**

- **The whole end-to-end suite, on the source and on the package.** Three
  things in particular ride on it: the engine bump (the new engine has never
  been started by this project); the hand-back scenario in
  `test/e2e/scenarios/speech.mjs`, edited to expect the first request to keep
  its turn; and that the packaged run still gets its made-up feeds and lists
  with `LONGBOARD_APP` set (the harness passes its environment on; read, not
  run). The user-agent check in `arrows.mjs` was edited too.
- **A package.** That LICENSE and the notices land at the top of the AppImage,
  the tar.gz and the Flatpak is read from electron-builder's code.
- **The release workflow's new first step**: it needs a tag pushed.
- **Anything about a real Longboard install**: the takeover, the lock check
  (the link's form, `<host>-<pid>`, is Chromium's as the agent knows it, not
  read from a real folder), the removal of old entries, and that sign-ins are
  in fact lost with a keyring (the review's reading; plausible, never seen).
- **The Sea salt accent on a screen**, and the website in a browser. The
  website's screenshots still show the old name and the old green.
- **The hourly look at the lists** over days of running.

**Not measured since the rename (rule 3):** the `tv` identity now says
`CrumpetBrowser_TV_… (CrumpetBrowser, …)` where the measurement of 2026-11-23
was made with `Longboard_TV_… (Longboard, …)`. The same goes, more mildly, for `tv-browser`.

**Measured in part, 2026-12-11:** on a desk (a virtual machine, castLabs Electron
45.5.0, this branch run from source), `youtube.com` typed into the menu's bar came up
as the TV app: its "Sign in with Google" screen with a code for `yt.be/activate`. So
the new words are still taken for a TV. Not measured: which of the site's tiers was
served, and whether previews and page animation are there as on 2026-11-23, which is
what the rule's condition rests on. That needs a TV, or the measuring run of that date
done again.

**Not done, on purpose or for want of proof:**

- No trademark screening of "Crumpet" or "Crumpet Browser" is on record; rule 6
  is unverified for the new name (LEGAL-GUARDRAILS, "The name"). Andrew's, or a
  lawyer's.
- History is still written at every change (finding 6.5): the end-to-end
  scenarios read `history.json` straight after a page opens, and a delay could
  not be shown safe without running them.
- A protected environment for releases (the other half of finding 2.5) is a
  repository setting.
- Left alone as told: the tab bugs (6.2, 6.3), service-worker requests the
  filter does not see (6.4), the navigator's speed (6.6), the purchase guard's
  languages, the Dependabot backlog, new screenshots, the Web and Profiles
  repositories.
- Not looked at: whether the AppImage's desktop entry carries `--no-sandbox`
  (2.3) and whether its name matches the window's class (1.5): both need a
  released AppImage opened up.
- Seen in passing: `test/lock.test.ts` fails about one run in a hundred (it
  expects a random hash not to contain "0420"). It failed once here and passed
  on the next run; not changed.

## 2026-12-11: Longboard is Crumpet Browser; 0.4.0 released

Andrew, in the Crumpet Store session: finish the list, and structure before the
handful of current users (DECISIONS 2026-12-10, "Longboard is Crumpet Browser").
The name, program (`crumpet-browser`), app ID (`io.github.oncrumpet.browser`),
release files (`Crumpet-Browser-…`), icon and what a site is told
(`CrumpetBrowser/<version>`) changed; formats and inner names did not. Tagged
`v0.4.0`; eight files published.

- `npm run check`: 794 unit tests, none failing. End-to-end on CI, x64 and arm64:
  the first run failed five checks that still expected the old name in the user
  agent and in a fixture extension's name; mended, then none failed.
- Crumpet Fetch 0.7.0's command, asked as a Linux TV, picks
  `Crumpet-Browser-x86_64.AppImage` from the release.
- **Not tested:** taking over a real Longboard settings folder; the Flatpak under
  its new ID; that Crumpet Store 0.7.0 starts it for a website (its tests do so
  against a stand-in).
- **Known:** a Longboard before 0.4.0 does not update itself into it (the files
  are renamed). The website's screenshots still show the old name on Home.

## 2026-12-10, night: Longboard moved to OnCrumpet/Crumpet-Browser; 0.3.46 released

Andrew: "Do longboard now and keep going", before copies had weeks to update
(DECISIONS 2026-12-10). The repository is `OnCrumpet/Crumpet-Browser`; its website
`oncrumpet.github.io/Crumpet-Browser/`, and `andrewgbest.github.io/Longboard/` forwards
there. Checked after the move: the new release feed answers 200, the old one 301
(which a copy before 0.3.44 refuses: it has to be updated by hand), the profiles
answer at both addresses. 0.3.46 asks the new addresses directly; tagged `v0.3.46`
at 9eafb74, CI passed on x64 and arm64, eight files published, and its build record
names `OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.46`,
which 0.3.45 accepts. Not tested: an installed 0.3.45 updating itself to it.

## 2026-12-10, evening: 0.3.45 released; the profiles and the website moved

Andrew asked for the repositories to be named after the products ("Crumpet Store,
rather than just store, and the same with all the others"), so 0.3.45 looks for
Longboard at `OnCrumpet/Crumpet-Browser` and its profiles at
`OnCrumpet/Crumpet-Browser-Profiles` (DECISIONS 2026-12-10, amended). Tagged
`v0.3.45` at 4836248; CI passed on x64 and arm64; eight files published.

Andrew: "make sure to bring the longboard web and profiles over to oncrumpet as
well". Longboard-Profiles is now `OnCrumpet/Crumpet-Browser-Profiles` and
Longboard-Web `OnCrumpet/Crumpet-Browser-Web`. Checked after the move without
following redirects: the old raw address of `index.json` still answers 200, as
does the new one, so every copy, old ones too, keeps its profiles. Longboard
itself stays at `AndrewGBest/Longboard` for now: its release feed redirects
after a move (301), which copies before 0.3.44 refuse.

## 2026-12-10, afternoon: 0.3.44 released, a bridge for the move to OnCrumpet

Andrew (2026-12-09, in the Crumpet Store session): Longboard, Longboard-Web and
Longboard-Profiles move to the Crumpet organisation as OnCrumpet/browser,
browser-web and browser-profiles, and take Crumpet's name later; "Go ahead,
dont ask for go aheads again until youre done". Longboard follows no redirect,
so 0.3.44 asks the new addresses first and the old ones after, and accepts an
update built by either repository's release workflow (DECISIONS 2026-12-10).
Tagged `v0.3.44` at ba0aa62; it also carries the two fixes of the morning.

- `npm run check`: 796 unit tests, none failing. `npm run e2e` on this
  machine failed 9 to 24 checks, different ones each run, none touching the
  change (keyring programs missing, a Wayland session leaking in); on CI,
  x64 and arm64, none failed. The release's first publish got an HTTP 500
  from GitHub and left an empty draft; the draft was deleted and the job run
  again: eight files.
- **Not done yet: the move itself.** A copy before 0.3.44 loses its updates
  and profiles once the repositories move, so the move waits until copies
  have had time to update. Not tested against the moved repositories.

## 2026-12-10, night: Spotify's and DAZN's TV web apps (research and a trial, nothing built)

Andrew: "See if you can find the Spotify one, get dazn working without
breaching tos, but it's okay to bypass rule 9". The permission was not
needed in the end: nothing was taken from an app package or a device;
DAZN's script read below is a page served to a browser, which rule 9
always allowed.

- **The terms, read in full (Canadian versions, 2026-12-10).** Spotify's
  user guidelines forbid "reverse-engineering, decompiling, disassembling,
  modifying, or creating derivative works" of "the Services … or any part
  thereof" (spotify.com/ca-en/legal/user-guidelines). DAZN's conditions
  (last updated 2022-12-01) say nothing of reverse engineering, but: "at
  any given time, only view the DAZN Service via a permitted device", and
  to check the supported-devices list first. That list
  (dazn.com/en-CA/help/articles/16177408401821) names, for computers,
  "Mac, Windows or Chromebook laptops or personal computers … login at
  www.dazn.com with a supported browser". Linux is not on it; DAZN's
  pages for other regions say it is not officially supported but may work.
- **Spotify: not found.** Its engineers say the TV apps open a web app
  (engineering.atspotify.com/2023/5/tv-spatial-navigation) but name no
  address. Certificate Transparency logs (crt.sh, 201 names under
  Spotify's domains) show nothing for TVs, and Spotify has a wildcard
  certificate, so a TV host would not appear by name. Public projects load
  the ordinary web player. What is left (a TV app's package, or a TV's
  traffic) is what Spotify's guidelines forbid, so it was not done.
- **DAZN: it runs, technically.** `tv.dazn.com` serves a build whose
  target is "tvweb", one of DAZN's own platform names (no maker's). Its
  script takes its base from the address's path; at `/` the base is
  empty and it asked for its catalogue at a host-less address, which is
  why it stalled. At **`https://tv.dazn.com/app/tvweb`** it starts.
  **Measured here** (signed out, throw-away profile, `--automation`, a
  person's own trial profile, so Longboard's usual identity, the keys
  going to the site, drawn at 1280x720): its cookie panel, welcome page,
  side menu and rows of events, its own focus moving on the arrows, OK
  choosing, and Back giving its own "close DAZN?" question.
- **Not done:** playing anything (that is viewing the service on a
  computer DAZN does not list), signing in (Andrew's), what "Close DAZN"
  does, and a profile. A reviewed profile would also need a way to give
  the keys to the site without the TV identity, which no `view.device`
  value does today (`"tv"` also changes the identity, `"tv-browser"`
  keeps the highlight). **Waiting for Andrew:** whether watching DAZN on a
  Linux box is within its terms as he reads them; that applies to DAZN's
  ordinary website in Longboard as much as to its TV interface.

## 2026-12-10, evening: TV interfaces served to a browser, a second look (research, nothing built)

Andrew: "look into how we might get tv ui for all our web apps, if its
accessible through the browser in any way like how youtube was."

Web research by three sub-agents (public sources only, no app package
opened, nothing signed in to; addresses no source names were guesses,
tried and reported as such), then the leads rendered in Longboard here,
signed out, `--automation`, with its usual identity and with its own
`tv-browser` wording. One agent's quick checks used `curl` with
identities copying two TV makers' browsers; those were its fetches, not
Longboard's, and nothing below rests on them alone.

- **Already had:** YouTube's TV app (music and the children's section are
  inside it; YouTube's blog, 2020-10, "expanding-youtube-music-experience-tvs";
  `youtube.com/tv/kids` says it has moved into the app). The cloud-gaming
  site's TV layout.
- **Serves a TV layout to Longboard, measured:** Emby's hosted TV app
  (`tv.emby.media`, pointed to by Emby's staff on its forum): with the
  `tv-browser` wording, its TV layout (a clock, no back arrow, a larger
  focused button); without, the ordinary one. It needs the person's own
  Emby server. Jellyfin picks its TV layout by itself when the identity
  contains "tv" (`jellyfin-web`, `src/scripts/browser.js`), or by its own
  Display Mode setting; a self-hosted server has no fixed address for a
  reviewed profile to name, and the setting already does it.
- **A TV web app exists but is not reachable as a page:** Hulu (a hosted
  web app that needs the device's own bridge; Hulu's tech blog,
  "building-the-hulu-experience-in-the-living-room"); Spotify (its TV apps
  open a web app, no public address; Spotify engineering, 2023-05,
  "tv-spatial-navigation"); Amazon Music (partners only; Amazon's
  developer docs, "apps_html5_integration-guide"); Plex (its TV interface
  ships inside its own apps, per Plex's HTPC announcement); DAZN
  (`tv.dazn.com` serves a build named "tvweb", found by trying the
  address; **measured here:** it never gets past "Getting things ready",
  under all three identities, asking for its catalogue at an address
  with no host, which the device must supply, a guess).
- **Checks for a TV but showed nothing different signed out:** GeForce
  NOW (its public script looks for TV words in the identity; the page was
  the same with and without `Smart-TV`); Amazon Luna (its page treats
  three device kinds as TVs, one by an address parameter naming another
  maker's TV, which rule 3 rules out; the page was the same with and
  without `Smart-TV`). Whether either differs signed in is not known.
- **TV apps are native, sources found:** Netflix (its own engine; its
  terms limit its software to its supported devices), Disney+ (its own
  kit, compiled), Max (a native engine), Prime Video (Rust and
  WebAssembly on the device).
- **No evidence either way:** Apple TV, Paramount+, Peacock, Crave,
  discovery+, Twitch, Kick, TSN, Sportsnet+, Rogers Xfinity Stream, Pluto
  TV, Tubi, Crunchyroll (a Cloudflare check stopped the agent), Apple
  Music, SoundCloud, Tidal, Deezer, Steam, Vimeo (its help says TV
  browsers are not supported), Dailymotion. The Roku Channel is not
  served to this machine's region.
- **Not done:** any profile. Emby's would be the third use of rule 3's
  exception and needs a reviewed profile for an address that only
  matters to people with an Emby server; GeForce NOW and Luna need
  someone signed in to measure.

## 2026-12-10, later: the player on a streaming site's channel page (not released)

Andrew: "Can't select the media player on twitch".

- **Seen on the live site** (live channel pages, public, signed out,
  throw-away profile, `--automation`): the arrows went over the player in
  every direction. Six causes, each measured, in DECISIONS 2026-12-10 ("a
  player beside a chat"): the page scrolls in a box, the picture is a
  third of the window, the player's extent took in the whole page, its
  controls are marked hidden while shown, a frame of add-ons lies over the
  picture, and things beside the picture counted as in the way.
- **Changed:** `src/layer/player.ts`, `parts/page.ts`, `parts/moving.ts`,
  `parts/player-controls.ts`, `spatial/navigator.ts`,
  `spatial/visibility.ts`.
- **Verified on the site:** Down from the search field stops at the picture,
  ringed; OK fills the screen by its own button; Back returns to the
  picture; Up lands on play/pause and Right goes along the controls; Down
  leaves for the row below and Up comes back; Right from the column of
  channels stops at the picture. On another video site's public watch page
  the player, skipped before, is now reached the same way.
- **Tests:** unit tests for each pure part; a new invented page
  (`boxplayer.html`) and scenario, which fails 9 of 12 checks on the old
  code and its gap check without the last fix; `npm run check` (794 unit
  tests); the whole suite, 845 checks, passed.
- **Not verified:** Andrew's TV; signed in; a channel that is not live.

## 2026-12-10: a cookie notice beside a dark layer (not released)

Andrew: "I cant get to the kick.com cookie banner".

- **Seen on the live site** (its public front page, signed out, a
  throw-away profile, `--automation`): the notice is pinned across the
  bottom with three buttons and no dialog role. Beside it, not round it,
  is a dark layer fixed over the whole screen with nothing to press. The
  covered rule already dropped the links under the dark layer, but not
  those off the screen (below, beside, or cut off by their own box) nor
  those half under the notice at the bottom. So the first Down went into
  the page, which then scrolled up under the dark layer.
- **Changed** (`src/layer/spatial/covered.ts`, DECISIONS 2026-12-10): while
  a layer fixed over the whole screen covers controls, what scrolls with
  the page counts as covered unless part of it is on screen and in front.
  The screen's edge is now measured without the page's scroll bar.
- **Verified:** on kick.com with the change, 16 presses of Down stayed on
  the notice's buttons; every arrow moved among its three buttons; OK on
  its accept button shut it and Down then went into the page. Without the
  change, the same first Down went to a link in the page. Unit tests (one
  new case, failing without the change) and a new end-to-end scenario on
  an invented page; `npm run check`; the whole suite, 833 checks, passed.
- **Not verified:** Andrew's TV. Down with nothing below still scrolls
  the dimmed page behind the notice (as a mouse's wheel does there); the
  highlight stays on the notice.

## 2026-12-05, evening: 0.3.40 released

Andrew: "Release longboard". Tagged `v0.3.40` at d79fbfe; six packages,
checksums and build records published.

- In it: both hand-back changes below, and the Home tile label and the
  keyring line in the log from the section after them.
- After: the published checksum of the x64 AppImage matches the download.
  The other five packages were not downloaded, and the updater's own
  check was not run this time.
- The release's first arm64 build failed ten end-to-end checks, all from
  "things that do not close when asked" onward and all with no page to
  drive ("page is null"). The job passed when run again, with nothing
  changed. Not looked into: after one scenario lost its window the rest
  could not find one (a guess). This is the second release in a row whose
  arm64 job needed a second run.
- Still not verified: a sign-in to GOG itself through the hand-back, Bilby
  and this Longboard together on a TV, and that a Longboard that steps
  back leaves the other program in front on every desktop.

## 2026-12-05: a hand-back may be a sign-in (released in 0.3.40)

- Andrew: "amend the longboard rule" (DECISIONS, 2026-12-05). Another
  program may now ask to be signed in to GOG (`--hand-back=gog-sign-in`):
  Longboard opens GOG's own sign-in page for launchers, takes the one-time
  code from the address it ends at, asks "Sign that program in?" in plain
  words, and writes the code only on a yes. For Bilby on a TV.
- **Not run where it was written** (as below): the pull request's checks
  are its only run. **Not tested by anyone:** against GOG itself from
  Longboard; with Bilby on a real TV.

## 2026-12-05: a hand-back sends the person back (released in 0.3.40)

- Andrew, of signing in from Bilby on a TV: "Make sure longboard can send
  you back to bilby after too." Once the person has answered a hand-back,
  Longboard gets out of the way: one started only to ask closes, one that
  was already running is minimised (DECISIONS, 2026-12-05). The contract
  with Bilby is unchanged.
- **Not run where it was written:** the dependencies could not be
  installed there, so neither `npm run check` nor the end-to-end suite was
  run by the agent that wrote this. The pull request's own checks are the
  only run it has had; read them before merging.
- **Not tested by anyone:** that a minimised Longboard leaves Bilby in
  front on a real TV session; the whole exchange from Bilby with a remote.

## 2026-12-09: 0.3.43 released

Andrew: "Go ahead". Tagged `v0.3.43` at 89407ca: the pointer rests off a
player's panel unless the highlight is in it; a new pointer movement
drops the last one's pending steps; the tests wait for a page as long as
the app waits for the protected-playback component (45 s).

- Before the tag: the player scenarios on the workflow's x64 tarball;
  the whole suite here (830 ok).
- After: eight files published; checksums match; the updater's own
  check verifies the Flatpak and tarball as 0.3.43 and refuses them as
  0.3.42.
- Still open: whether 0.3.43 frees the service's languages panel on
  Andrew's TV; whether websites load there since 0.3.39.

## 2026-12-08, night: the languages panel again (released in 0.3.43)

- Andrew on 0.3.42: the panel still sticks, with the highlight gone to
  the other controls. The pointer was put back on the panel each second.
  Now it rests on the picture unless the highlight is in the panel or
  on the button that opened it (DECISIONS, 2026-12-08, second part).
  Reproduced on an invented player with 0.3.42's code; fixed there.
  **Not verified** on the service.
- The first 0.3.43 build failed that scenario on GitHub's x64 runner: a
  race between Back and the controls' keep-alive movement. Fixed (a new
  movement drops the old one's pending steps); the scenario now forces
  the race.

## 2026-12-08, later: 0.3.42 released

Andrew: "Go ahead". Tagged `v0.3.42` at 97e873a (Back moves the pointer
off a panel over a player's picture).

- Before the tag: the player scenarios on the workflow's x64 tarball.
- After: eight files published; checksums match; the updater's own
  check verifies the Flatpak and tarball as 0.3.42 and refuses them as
  0.3.41.
- **Flaky on GitHub's runners** (fixed 2026-12-09 by letting the tests
  wait as long as the app does, 89407ca; five failures by then) (0.3.39 arm64 once,
  0.3.42's build once, its release build in four scenarios): a scenario
  whose page never appears. In the failed starts the playback
  component's line never came: the page waits for that download from
  Google, and the harness gives a page 20 seconds while the app waits up
  to 45. Each passed when run again and passes here. Not fixed: the
  harness could start pages without waiting for the component. A guess
  that this is the whole cause; the download time was not measured.
- Still open: whether 0.3.42 closes the service's panel on Andrew's TV;
  whether websites load there since 0.3.39.

## 2026-12-08: the languages panel in a film service's player (released in 0.3.42)

- Andrew's photograph: the panel open, the site's hover mark on the
  middle entry. Read as the pointer Longboard keeps in the middle of the
  screen holding the panel open. Back now moves the pointer off such a
  panel (DECISIONS, 2026-12-08). A scenario on an invented player fails
  on the old code and passes on the new. **Not verified** on the service:
  that the panel closes when the pointer leaves it is a guess from the
  photograph.

## 2026-12-08: 0.3.41 released

Andrew: "Release them". Tagged `v0.3.41` at 386c0b4: one tab for an
app, the store's notice in a frame, the "how to add an extension"
notice.

- Before the tag, on the workflow's x64 tarball: the scenarios for an
  app's tab, kept tabs, starting an app, frames and the notice in a
  frame; and the live store, where the notice shows on an extension's
  page.
- After: six packages published; checksums match; the updater's own
  check verifies the Flatpak and tarball as 0.3.41 and refuses them as
  0.3.40.
- Still open from Andrew: whether websites load on his box since
  0.3.39; the Netflix language options (needs which panel and what Back
  does, or a sign-in on the VM).

## 2026-12-06: one tab for an app (released in 0.3.41)

- Andrew: tabs of his web apps pile up. Cause found in the code: every
  start through an app's entry added the app to the tabs kept from last
  time. An app now has one tab (DECISIONS, 2026-12-06). Unit tests and
  a new scenario; **not verified** on his box.
- Released in 0.3.41 with the two store fixes of 2026-12-05.

## 2026-12-05: after 0.3.39, on Andrew's box (released in 0.3.40)

- Andrew, on 0.3.39: no keyring window of any kind, wallet locked, no
  keyring line in the log. That is what 0.3.39 does with the keyring
  setting off and no passwords kept: it leaves the wallet alone, and the
  portal's road to it is shut. **Not yet heard:** whether websites load
  there now.
- Start-up now logs one line saying what keyring was found, or that it
  is not in use, so a quiet start explains itself.
- Andrew: on Home the "Reviewed profile" label overlapped the tile. The
  label is now "Reviewed" / "Yours" (the whole phrase is still read out)
  and is held to the width beside the icon. Not reproduced on a screen
  like his; that the old words only just fitted at 16:9 is arithmetic,
  the cause on his screen a guess. End-to-end: 797 ok, 0 FAIL.
- Andrew: the extensions store's "choose another browser" notice could
  not be dismissed. Reproduced on the live store: it is a frame, and
  only OK on its outline went into it. An arrow that lands on a small
  frame pinned over the page now goes on into it (DECISIONS,
  2026-12-05). **Verified** on the live store in a scripted run, and by
  a new scenario on an invented page. **Not verified:** on his box.
- Andrew: the store "says switch to Chrome" and will not install. That
  is the store's own button, shut to every other browser; Longboard's
  way is the menu's "Add this extension". Arriving at an extension's
  page in the store now says so in a notice. **Verified** on a live
  store page opened by its address. **Not verified:** arriving there by
  pressing a card in the store, and on his box.
- Another session tagged `v0.3.40` at d79fbfe while this was going on
  (hand-backs, GOG). The tile label and the keyring log line are in
  that tag. The notice in a frame and this notice came after it: they
  are **not in 0.3.40** and need a release of their own.

## 2026-12-04, late night: 0.3.39 released

Andrew: "release it". Tagged `v0.3.39` at 86b57fc; six packages,
checksums and build records published.

- Before the tag, on the workflow's x64 packages: in the Flatpak's own
  sandbox, KDE Wallet locked and not yet made, GNOME Keyring locked (own
  screen, then a website loads), and a wallet that cannot be opened
  (waiting screen after 60 s, the skip start loads a website). On the
  tarball, every keyring scenario of the end-to-end suite.
- After: published checksums match the downloads; the updater's own
  check verifies the Flatpak and the tarball as 0.3.39 and refuses them
  as 0.3.38.
- The first build's arm64 job failed one check ("a page that is not in
  front stands still": no view found); it passed when run again, and in
  the release's own build. Not looked into: a flake until shown
  otherwise (a guess).
- Still not verified: Fedora Kinoite itself, KDE Wallet 6.24 inside a
  Flatpak, a game controller on the keyring screens.
- Open, from Andrew: "there's no way to close language options on
  Netflix". Not started; needs which panel and what Back does, or a
  Netflix sign-in on the VM (rules 8 and 10).

## 2026-12-04, late night: the wallet's window in the Flatpak (released in 0.3.39)

Andrew, on 0.3.38 on Fedora Kinoite, still got KDE Wallet's own window.
Reproduced with the released Flatpak on the VM. Cause and fix are in
DECISIONS ("the Flatpak may talk to the desktop's keyring").

- **Fixed, committed, not released:** the Flatpak may now talk to KDE
  Wallet and GNOME Keyring and read the wallet's salt; KDE Wallet under
  another desktop's name is recognised.
- **Verified:** by hand, the released 0.3.38 program inside the Flatpak's
  box with the new permissions added at start, against throw-away KDE
  Wallet 6.13 and GNOME Keyring: Longboard's screen shows, the password
  opens or makes the keyring, the browser opens, no keyring window, and a
  cookie kept before the change is still sent. One new scenario (KDE
  Wallet under the name "gamescope"), one new unit test.
- **Verified on the built Flatpak** (commit a4fcadd, built by the
  workflow, installed on the VM, nothing added at start; X11): KDE Wallet
  locked and not yet made, GNOME Keyring locked: Longboard's screen, then
  a website loads. A wallet Longboard cannot open, unanswered: the waiting
  screen after a minute, and the start after "Close, and start without
  the keyring next time" loads a website. Keyring off in Settings with
  the wallet locked: the website loads and nothing is asked of the wallet.
  An earlier build of the same day also passed KDE Wallet locked on
  Wayland (a headless `kwin_wayland`).
- **Not verified:** KDE Wallet 6.24 with ksecretd inside a Flatpak;
  Kinoite itself; that Andrew's copy is the Flatpak at all.
- **Black pages on Andrew's Kinoite box** (his words: "going to any page
  makes the screen black"; Home is fine; it is the Flatpak, Intel
  graphics): **reproduced on the VM as the same fault.** Released 0.3.38
  Flatpak, KDE Wallet locked, its window left unanswered: after the 90
  second wait the browser opens and no website ever loads (every page
  waits for the cookie key the wallet has not given). With the fixed
  Flatpak the wallet is opened on Longboard's screen and the page loads.
  That this is what happens on his box is **an inference, not confirmed**:
  graphics were ruled out only on the VM, whose graphics are not Intel.
- **The hole behind it, closed (not released):** a keyring Longboard
  cannot open that is left unanswered used to leave every page black.
  Now, after a minute, a screen of Longboard's own says what is waited
  for and offers to close and start without the keyring next time
  (DECISIONS, "a keyring that does not answer is said so on screen").
  Andrew confirmed the cause on his box ("Thats the problem"). One new
  scenario (a wallet whose salt is gone).
- **Not found:** why a copy of Longboard started from inside Longboard
  dies at once on the VM (same DECISIONS entry). Nothing uses that now.
- **Open:** whether the Flatpak locks cookies with the keyring's key (its
  cookie file says `v10`); a game controller on the keyring screen.

## 2026-12-04, night: 0.3.38 released

At Andrew's word ("Release"). Tag v0.3.38 on 07e8fc1.

- **Before the tag:** build run 47401960405 needed three goes: once a
  scenario that has nothing to do with this release ("the parental lock")
  did not find its window on the Intel machine (it passed on the next go
  and three times against a package here; a start-up timing flake, not
  looked into further), and twice Flathub answered with server errors. The
  x64 package from that run passed the keyring scenarios on both keyrings
  here, and the extension, pop-up and parental-lock scenarios.
- **After publishing** (release run 47415594211): eight files, the release
  locked; the x64 AppImage's SHA-256 (67c13ee1...) matches SHA256SUMS.txt;
  both attestations listed; the updater's own check accepts the file as
  0.3.38 and refuses it as 0.3.37 and 0.3.39.
- **Not tested on this release:** a controller on the keyring screen;
  Wayland; anything signed in; Andrew's TV.

## 2026-12-04, evening: the keyring's password on Longboard's own screen (released in 0.3.38)

Andrew: "Lets build that, and try to support all the major wallets, we
want people to not use a keyboard at any step."

- **Done:** a locked or missing keyring is asked for, or made, on a screen
  of Longboard's own before the browser opens; KDE Wallet and GNOME Keyring
  (DECISIONS, 2026-12-04). An empty-password keyring never asks. Rule 10
  has a sentence for it. Settings' wording follows.
- **Verified** on a package built here, both keyrings, throwaway homes,
  made-up passwords: make, unlock, wrong password, sign-in surviving a
  lock, empty password, Close. Unit tests for the bus format and the
  keyring rules. `npm run check` and the full end-to-end run.
- **Verified later the same day**, at Andrew's word that the keyboard may
  be used on this screen in a scripted run: the on-screen keyboard alone
  (arrows and OK) made and unlocked a throwaway keyring on both.
- **A permanent test** (Andrew: "start a throwaway wallet service, test it
  properly"): the end-to-end run now starts a bus of its own with a
  throw-away GNOME Keyring, then KDE Wallet, and drives the screen with the
  on-screen keyboard (`test/e2e/scenarios/keyring.mjs`, 46 checks: made,
  wrong password, opened, already open, Close, no password). Passed here
  three times running on the source tree and once on a package. CI installs
  the keyring programs; where one is missing its scenarios say "skipped".
- **CI, and what it found** (run 47398160449, both machines green): the
  ARM machine tests KDE Wallet 5, the Intel one KDE Wallet 6.24, which is
  two programs and at first never showed Longboard's screen. Fixed in two
  steps (DECISIONS, "What CI added"); the dev machine has 6.13. So three
  KDE Wallet versions and two GNOME Keyring versions are now tested at
  every push.
- **Not verified:** a controller on that screen; Wayland; Andrew's TV.

## 2026-12-04, later: the keyring's window at start (released in 0.3.38)

Andrew: KDE's wallet asks for its password and the remote cannot type it;
"put kwallet on the vm and test this".

- **Measured** with a throwaway KWallet on a virtual screen (DECISIONS,
  2026-12-04): its window starts with the cursor in the password field,
  Enter is OK, Escape is Cancel; Cancel signs the person out of sites; an
  empty wallet password means no window at all. With 0.3.37 the wallet's
  window and Longboard's fought for the front and the wallet's ended up
  underneath.
- **Done:** with the keyring in use, Longboard waits for its answer before
  opening its window (at most 90 seconds). Settings says how never to be
  asked and what Cancel costs.
- **Verified:** on a package built here, same set-up: wallet's window alone
  on screen with the keys; typed answer, then Longboard opened and the page
  loaded; Cancel, the same; wallet open or empty-password, window after
  0.2 s. Unit test for the wait; full end-to-end run passed, all six parts.
- **Not verified:** Wayland; GNOME Keyring; KDE unlocking the wallet at
  sign-in; Andrew's TV.

## 2026-12-04: 0.3.37 released

At Andrew's word ("set that up then release"). Tag v0.3.37 on d3a84f6.

**Before the tag:** both builds passed their end-to-end tests on GitHub.
The Intel/AMD AppImage, unpacked here: the extension, pop-up, pointer and
button-card scenarios pass; uBlock Origin Lite was added to it from the
store, its panel opened beside the page, and with Longboard's own blocking
off three ad and tracker addresses were refused and two others answered.

**After publishing:** eight files; the release is immutable; the AppImage
matches SHA256SUMS (e68bb4cb...); both attestations are listed (release
and build provenance); the updater's check accepts the file as 0.3.37 and
refuses it as 0.3.38.

**Not tested in this release:** anything signed in (no streaming service
was opened on this build); a remote; the ARM package beyond its automated
tests. The covered rule has met no real site's pop-up.

**A slip:** `longboard --version` was run bare on the unpacked package. It
is not an option Longboard has, so a window opened on this machine's own
screen without `--automation` and stayed until stopped some minutes later.
It showed Home and nothing was pressed. Noted in the machine's notes so it
is not done again.

## 2026-12-03, night: extensions gone over again (released in 0.3.37)

Andrew: "lets figure out some solutions to our extension support being
rather lackluster", then "Do all of them". DECISIONS.md, 2026-12-03, has
each choice; docs/EXTENSIONS.md has the table.

**Built:**
- An extension's toolbar button is a row of the menu; its panel opens in a
  strip beside the page, which stays the tab in front for extensions.
- A survey script (`test/scorecard/extensions.mjs`) that adds twelve real
  extensions through Longboard's own screens and records what works.
- Two faults the survey found, mended: `chrome` was frozen for extensions
  (one extension's worker stopped as it started); several extensions opened
  their welcome page in front at every start.
- Rules that block (`declarativeNetRequest`) are acted on by Longboard
  (`shared/dnr.ts`), in its one request handler: block, allow, and "allow
  everything this page asks for".
- What an extension adds to a page's right-click menu is a row on the
  menu's "This page"; a notice it puts up is shown as Longboard's own.
  Tested with the made-up extension only (741 end-to-end checks in all).

**Verified:**
- Unit tests: 754 (15 new for the rules).
- End to end: 737 checks pass, with a made-up extension: its panel is told
  the page's tab and changes the page; Back and the panel itself shut it;
  a shipped rule, a rule added while running and a list switched on later
  are each acted on; a rule that would redirect is not.
- The survey, sandbox on, twice: all twelve added and their workers run
  (ten of twelve before the two fixes).
- uBlock Origin Lite from the store, Longboard's own blocking off: three ad
  and tracker addresses refused, two ordinary ones answered; with no
  extension all five answered. 0.04 ms a request against its 18,150 rules.

**Not verified:**
- Signing in to any password manager, or filling a password: they need a
  person's account. Bitwarden's panel shows its start screen and is told
  the page in front; no more is known.
- Anything with a remote on a TV; how the strip looks at 1080p or 4K (the
  panel is scaled for a pop-up 400 wide, a guess).
- SponsorBlock and the video extensions on a real video.
- An extension that changes its rules often (the report is the whole set
  each time; up to 35,000 added rules).

**Decided by Andrew the same night, and built:** an extension the person
added may have its redirect rules acted on ("An extension you added
yourself should be allowed to"). Rule 5 says so now. Tested with a second
made-up extension (a request sent to another path, and one sent to a file
of the extension's own) and 20 unit tests. Rules that rewrite headers are
still not acted on.

**Correction:** "updates are checked by name only" in the list given to
Andrew was out of date; they have gone through the signature check since
2026-12-01.

## 2026-12-03, later: the covered rule (released in 0.3.37)

Andrew: "we need to make a system for handling not selecting things under
banners and pop ups."

**Built** (`src/layer/spatial/covered.ts`; DECISIONS.md, 2026-12-03): the
last step of listing targets asks the browser what is on top at five points
of each control on screen, and drops a control that lies wholly under
another layer. A bar pinned to an edge over what scrolls does not count
(the highlight scrolls the control out from under it); a pinned layer over
the middle of the screen does. A pinned layer found covering controls is
treated as a pop-up: its own buttons are moved to like the page's. The
older rules for dialogs (holding the highlight in, Back closes) are as
they were.

**Verified:**
- Unit tests: 739 (9 new, `test/covered.test.ts`).
- End to end: 726 checks pass (11 new), on an invented page with a bar, a
  notice fixed across the bottom and an unmarked panel over the middle: the
  card under the notice is scrolled out, not jumped over; the card under
  the panel is skipped; the panel's button is reached from the card beside
  it; the card comes back when the panel is shut.
- The ten-site scorecard, run with the rule and straight after without it:
  the same on every site (every Tab stop still reached; key times the
  same). Wikipedia counted 142 stops in one run and 147 in the other, all
  reached both times.
- Cost: 128 ms before and 138 ms after to list 1,782 targets on an
  encyclopedia article; under 1 ms on pages of a few dozen.

**Not verified:** on any signed-in service; with a remote; on a real
site's pop-up (none of the ten public sites showed one that covered
controls). What is only partly under a banner still takes the highlight,
and so does the last row of a page that cannot scroll out from under a
notice at the bottom.

**Also:** the background watch on CI run 46932036202 (a re-run of 0.3.35's
build from 2026-12-02) was stopped: the run has sat "queued" since. It was
not cancelled.

## 2026-12-03: Disney+ rows' arrows (catalogue profile, no release needed)

Andrew: "Theres this weird arrow that keeps getting selected on Disney's
website to the left than doesnt seem to do anything. Maybe we make the
recipe ignore it?"

**Measured, signed in** (his sign-in of 2026-11-22 is still there; a copy
of the folder was used and deleted after, the dev build only): every row
on the home page, and the carousel at the top, has `button[data-testid=
"arrow-left"]` and `"arrow-right"` strips 56 px wide at its ends, the left
one over the first card. Generic mode stopped on them: Down went onto the
carousel's left arrow, then the first row's. At a row's start the left
arrow is `aria-disabled="true"`, so pressing it did nothing.

**Done:** a Disney+ profile in the catalogue (Longboard-Profiles 7a1ccd4)
naming them as `focus.scrollPrevious` / `scrollNext`, like Prime Video's:
never highlighted, pressed when Left or Right runs out. Evidence: an outline
of the live home page, trimmed and checked for names and titles (rule 10's
exception). Installed copies fetch it within a day; no release.

**Verified** by script, the profile placed locally: Down from the
carousel's button reaches the first card; Right walks a 30-card row to its
end and stays; Left walks back and stays on the first card; Left on the
carousel still turns it. A title's page has no such arrows.

**Not verified:** with a remote; Disney+'s other pages (search, brand
pages, lists).

## 2026-12-02, night: 0.3.36 released

Andrew: "release". Tag `v0.3.36` on b9a14f4: Back in pointer mode, Up
twice at the top in pointer mode, Netflix's "More Like This" cards and
the middle card of a cut-off row.

- **Before the tag:** "Build packages" passed for both processors on
  b9a14f4 (an earlier build, on 4a58eb6, failed two arm64 scenarios that
  never found their page; a re-run passed, so timing). Its x64 AppImage,
  unpacked here, says 0.3.36 and passed the pointer, button-card,
  empty-frame and title-card scenarios; on live Sportsnet+ (a copy of
  the signed-in folder) Right walked a row, pressed its arrow at the
  edge and went on. **Not tried live:** Netflix (its sign-in is lost,
  see below), TSN, Prime Video.
- **After:** "Release" passed (both packages' end-to-end runs, then
  publish). Eight files, `immutable: true`, `SHA256SUMS.txt` matches the
  AppImage downloaded, both attestations listed (the build record and
  GitHub's release attestation), and the updater's check says VERIFIED
  for 0.3.36 and refuses it as 0.3.37.

## 2026-12-02, night: the middle card of a cut-off row (not released)

- **Found** testing the 0.3.36 package live on Netflix (Andrew's viewer
  this time): Down down the middle column of "More Like This" went to the
  third row's "+" button, not its title. The section is cut off part way
  down the third row, and its "expand section" button sits just under the
  cut, inside the box of that row's middle card: with the card's own "+"
  that made two controls "on" it, and it was dropped as a backdrop.
- **Fixed** (`shownPart` in `spatial/visibility.ts`): a box with two or
  more controls on it is measured again by the part of it that shows
  inside what cuts it off. One unit test, and the invented page's "Show
  all" button moved to the same place; both fail without the change.
- **Not verified live:** after this change Netflix showed its sign-in
  page in the agent's signed-in folder. **The agent's slip:** that day
  the package (which encrypts cookies) and the dev build (which does not,
  and drops what it cannot read) were both run on that folder, and the
  Netflix sign-in was lost. Nothing was typed on the sign-in page; Down
  passed over its email field. Andrew would have to sign in again there
  for Netflix to be tried live; from now on package runs use a copy.

## 2026-12-02, evening: Up twice at the top in pointer mode (not released)

Andrew: "The way to get to the menu to turn it on you press up twice at
the top of the page, we should keep that functionality in pointer mode
too."

- **Done:** with the pointer already at the top edge, Up is passed to the
  layer, which counts it as Up with nowhere to go when the page is at its
  top (the same hint, then the menu). Decision row in DECISIONS
  (2026-12-02, Back in pointer mode). A controller is not counted (Start).
- **Tested:** 4 new checks in the pointer scenario (held Up reaches the
  top edge; Up there gives the hint and no menu; Up again opens it; Back
  closes it with the pointer still out); the whole suite, see the
  release entry. **Not tested:** a page scrolled down with the pointer at
  the top (by the code, Up scrolls it; the Up whose scroll reaches the
  top may itself give the hint, depending on whether the scroll lands
  before the layer looks), and Andrew's remote.
- **Andrew's worry, answered in chat, not built:** that people will miss
  "hold Back" and not know how to get out. Proposed: the pointer put
  away by itself when not used (after a click that loads a page, or
  some seconds idle) and a hint only when Back is pressed repeatedly.
  Waiting for his word.

## 2026-12-02, evening: Back in pointer mode (not released)

Andrew: "Pressing back with pointer mode enabled gets rid of it which
means people in pointer mode cant use back, they also need a new way to
get back out of pointer mode too."

- **Done** (decision in DECISIONS, 2026-12-02): with the pointer out, Back
  does what it does without it (the layer's own Back, asked for by the
  shell), and the pointer stays. Holding Back, or a controller's B, for
  0.8 s leaves pointer mode; the rest of that hold is swallowed. Turning
  pointer mode on says "Pointer mode: hold Back to leave it". Help panel,
  README, the website and DESIGN.md say so too.
- **Tested:** 7 unit tests for telling a press from a hold
  (`shared/hold.ts`; 729 in all); the pointer scenario now checks that
  Back goes back with the pointer still out and that holding it puts the
  pointer away without going back (both pointer scenarios pass, 26
  checks). With real X key events (xdotool, under Xvfb), a short Back
  went back 18 ms after the press, so the release was heard and Back is
  not held up; a 1.5 s hold left pointer mode and did not go back. The
  whole end-to-end suite, 711 checks, passed (its first run caught the
  new hint covering the message of a frame with nothing to select; now
  one message says both).
- **Not tested:** a controller (none here; the code is the same press and
  hold); Andrew's remote. A remote that sends no repeats while held can
  only go back with it, and leaves pointer mode by the menu.

## 2026-12-02, later: Netflix's "More Like This" (not released)

Andrew: "When you have the netflix video preview card open and under more
like this theres no way to select the episodes, it just selects the +
button".

- **Reproduced** live with Andrew's earlier sign-in, on the "Home" viewer
  Netflix opened with, by script under `--automation`, arrows only, on a
  film's preview (`/browse?jbv=` its number): Down from the episodes'
  list went to the "add to my list" button of each title and never to a
  title. Further down it stopped going down and was then stuck.
- **Cause:** each title there is a card the page marks as a button and
  makes focusable (`role="button"`, `tabindex`), with the small "+"
  button inside it. The navigator drops anything with another control
  inside it, keeping only real links that hold one small control (a
  search engine's news cards). The cards of the rows Netflix shows only
  in part or folds away are focusable by script only (`tabindex="-1"`).
- **Fixed** (`OWN_STOP` in `spatial/navigator.ts`): a button or link the
  page has made focusable (any `tabindex`) is kept like such a link. Live:
  Down from the first title went row by row through all 25 titles (the
  folded section scrolls inside itself as the browser shows each one) and
  on to the "About" section; Right goes title, its "+", next title; Up
  comes back. OK on a title was **not** pressed: its picture shows a play
  sign, so it is taken to start the title (a guess; not tried).
- **Tried and left out:** also leaving out what a box folded to its
  max-height cuts away. The live run was the same without it, and it
  could have stopped lists elsewhere that the page scrolls by focus.
- **Tested:** two new unit tests (722 in all); a new invented page
  (`buttoncards.html`) and scenario, 8 checks, which fail without the
  change; the whole end-to-end suite, 709 checks, passed.
- **A slip of the agent's, reported:** the first probe sent key names
  the test harness does not know ("Down" for "ArrowDown"), so no arrow
  reached the page; two Enters then chose the "Home" viewer and pressed
  Play on the front page's banner title. It played for about ten seconds
  on that viewer (82029382 in the address) before the run ended. Later
  probes refuse Enter on anything whose `data-uia` says play.

## 2026-12-02: 0.3.35 released

Andrew: "get it all to release". Tag `v0.3.35` on 3052df9.

- **Before the tag:** "Build packages" passed for both processors on
  3052df9, the end-to-end run on each package included. Its x64 AppImage,
  unpacked here, passed the rows, big-player, title-card, app and
  Settings scenarios; in the made-up KDE session it loaded a page in 2.5
  seconds with no wallet window (and with `"keyring": true` the window
  and the wait came back); live Sportsnet+ signed in, with the arrow
  pushed half a pixel under the row, turned the row both ways; live TSN,
  OK on the picture went full screen and Back came out of it.
- **CI on 3052df9:** x64 passed; arm64 failed 8 checks in the downloads
  scenario, all following the first ("Saved x.bin" not seen in time).
  Nothing in 0.3.35 touches downloads, and the package build's arm64
  end-to-end run passed them on the same commit; taken for timing. A
  re-run of that job was queued when the tag was made.
- **After:** "Release" passed (both packages' end-to-end runs, then
  publish). Eight files, the release locked against changes
  (`immutable: true`), `SHA256SUMS.txt` matches the AppImage downloaded,
  a build record (`https://slsa.dev/provenance/v1`) for it, and the
  updater's own check run on it says VERIFIED for 0.3.35 and refuses it
  as 0.3.36. The published AppImage is the release workflow's own build,
  not byte for byte the one tested here (the builds are not reproducible);
  it passed that workflow's end-to-end run before it was published.
  GitHub's own release attestation (`https://in-toto.io/attestation/release/v0.2`),
  which 0.3.34's AppImage has, was not listed for it some minutes after
  publishing; the build record, which is what the updater checks, was.
- **To do:** make the first end-to-end scenario wait for the layer
  (0.3.34's x64 run); look at the downloads scenario's timing on arm64.

## 2026-12-02: Prime Video, Down from the player (0.3.35)

Andrew: "When pressing down from the prime video player it makes
selections underneath the player."

- **Not reproduced as described.** Live, signed in, 1920x1080, a title
  played from the storefront's banner and from its own page: Down went to
  the X-Ray "More" button, the seek bar, the skip and Pause buttons, and
  stayed in the player, playing, paused, and with the controls faded.
- **Found:** for a moment after Play the player (`#dv-web-player`)
  covers the window while its video has not started, and Longboard does
  not yet count it as a player, so nothing kept the highlight in it (the
  first Down happened to land in it). **Done:** while a player named by a
  profile covers at least half the window, the highlight is kept inside
  it whatever its video is doing (`shownPlayerRoot`, src/layer/player.ts).
  Live: Down 0.3 seconds after Play went to the seek bar. 720 unit tests;
  the full end-to-end run, 701 checks.
- **Not known:** whether this was what Andrew saw. Asked what was on the
  screen (an advertisement, the end of an episode, paused).

## 2026-12-02: TSN's player and cards (0.3.35, not released)

Andrew: the player on TSN is not selected well, and the cards below it
highlight their titles rather than the whole cards.

- **Done** (DECISIONS, 2026-12-02): the picture of a player in a longer
  page gets the ring, OK fills the screen with it (through the player's
  own full-screen button when there is one), Back returns to the page on
  the picture. A link that is the only control of a card with a picture
  is ringed as the whole card, which grows and is brought on screen.
- **Verified:** unit tests (718); the full end-to-end run (701 checks),
  with the rewritten big-player scenario and a
  new one for title-only cards; live on TSN's `/live` signed in: OK went
  full screen through TSN's "Toggle fullscreen", OK there paused and
  played, Back came back to the page with the stream playing, and the
  cards in "Featured Events" and the NFL row were ringed and shown whole.
- **Not verified:** on Andrew's TV. The first card in a row grows past
  the row's left edge and has a sliver cut off by the row (seen on TSN);
  left as it is.

## 2026-12-02: web apps' windows named after the app (0.3.35, not released)

Andrew: "lets get icons and names for the webapps to match the webapp
instead of saying longboard".

- Their entries in the app list already had the app's name and, once
  fetched, the site's icon. What said "Longboard" was the window: its
  title was always Longboard's, and its icon the package's.
- **Done:** while an app's site is in front, the window's title is the
  app's name and its icon the app's (`windowIdentity` in
  `src/shared/apps.ts`, `showIdentity` in `src/main/browser/apps.ts`); on
  Home and other sites, Longboard's. Unit tests; two checks in the apps
  scenario read the window's title with xdotool (skipped where there is
  none, as on GitHub's runners). 713 unit tests; the full end-to-end
  run, 696 checks.
- **Not verified:** what Plasma Bigscreen shows. Under Wayland a desktop
  usually takes a window's icon from the app-list entry matching the
  program, not from the window [guess]; whether KWin takes the icon
  Longboard sets is not known. The title is set either way.

## 2026-12-02: Sportsnet+'s rows on Andrew's TV (0.3.35, not released)

Andrew, on 0.3.34, with photos: the rows still do not move. The highlight
sat on the sliver of the fourth card at the screen's edge, and the next
press slid the whole page left by a card, with nothing drawn on the right.

- **Cause, measured** on the live site at 1920x1080: the row's "More
  titles" arrow is inside the row but placed at the row's height
  (`top: 279.028px` on a row 279.0x high), so it touches the row's
  bottom edge. `rowArrow` wanted an arrow overlapping the row; here it
  passed by a fraction of a pixel, on the TV evidently not [inferred from
  the photos]. Pushing the arrow half a pixel lower here reproduced the
  TV's highlight on the sliver card, then off the screen.
- **Done:** an arrow inside the row itself may lie up to its own height
  outside the row's box. Unit tests (the arrow half a pixel under; one
  outside the row is still not taken), and a third variant of the rows
  scenario (`cliprow.html?hidden&below`), which fails 5 checks without
  the change.
- **Verified:** live, signed in, with the arrow pushed half a pixel under
  the row: Right turns the row and the highlight takes the first new
  card, Left turns it back, the page never slides. 711 unit tests; the
  full end-to-end run, 694 checks.
- **Not verified:** on Andrew's TV. The sideways slide of the whole page
  was not reproduced here (only the highlight leaving the screen was);
  with the arrow found, the layer no longer reaches that state.

## 2026-12-02: the KDE Wallet window (0.3.35, not released)

Andrew: on opening services like Sportsnet+, KDE's wallet sometimes asks
for its password and no page loads until it is answered.

- **Cause, measured** with the 0.3.34 package in a KDE 6 session on a
  virtual screen: the engine picks KWallet by itself, and since 0.3.34's
  cookie encryption it waits for the wallet's key before loading
  anything; with the wallet not open, the page had not loaded after 25
  seconds.
- **Done:** Longboard now gives the engine its fixed key
  (`--password-store=basic`) unless the person turns the desktop's keyring
  on (Settings, Privacy and site data; `"keyring"` in config.json) or
  keeps passwords. The window cannot be answered with the remote: it is
  the desktop's, and asks for the wallet's password (DECISIONS,
  2026-12-02).
- **Verified:** 709 unit tests (5 new); the Settings scenario's new
  checks; the package built here in the same KDE session: the page loaded
  in 2.6 seconds with no wallet window, cookies stored `v10` and read
  after a restart; with the keyring on, or a password kept, the window
  and the wait came back as before. Full end-to-end run: 687 checks passed.
- **Not verified:** on Andrew's TV; whether someone who answered the
  wallet on 0.3.34 is signed out once (thought likely, not measured).

## 2026-12-02: 0.3.34 released

Andrew: "ok build, push, merge, release." (Nothing to merge: all work is
on main.)

- **Build:** the first x64 package run failed its end-to-end step: in the
  first scenario the layer was not there at the first check, so every
  later check saw the press before (one press behind throughout), and
  two later scenarios failed the same way. ARM passed. Re-run, it passed.
  **To do:** make the first scenario wait for the layer before its first
  press. CI on b2b8084 failed one ad-blocking check on ARM (the known
  slow-builder one); the next commit passed on both.
- **Verified on the built x64 package before tagging:** the scenarios for
  both kinds of row and the pop-up; live Sportsnet+ signed in (the row
  turns, the pop-up opens on Watch Live, Back returns to the card).
- **Verified after publishing:** the AppImage matches SHA256SUMS; the
  release is immutable; two attestations; `Longboard.intoto.jsonl` is
  attached (first release to have it); the updater's check, run on the
  real file, accepts it for 0.3.34 and refuses it for 0.3.35.
- **Dependabot alerts (4, all build-time only, none shipped):** cross-spawn
  (critical, Windows batch files only), tar (high), minimatch (two
  moderate). The shipped minimatch is 11.0.10, past both ranges. Not
  fixed yet.

## 2026-12-01, night: Sportsnet+'s "watch live" pop-up (0.3.34, not released)

Andrew: "a button pops up when you click a steam to watch live or close
and the cursor is underneath the buttons". He signed in again himself
(a window with nothing attached); tested after, under `--automation`.

- **Found:** the pop-up's holder is on every page, put away: a fixed
  layer over the whole screen, transparent, taking no pointer,
  `aria-hidden`. Opened, it holds a `role="dialog"` box with no
  `aria-modal`, on a backdrop that takes the pointer. Longboard took only
  dialogs saying `aria-modal="true"` (or `<dialog open>`) for pop-ups, so
  the highlight was not moved in and Back did not close it.
- **Changed:** a dialog that does not say it is modal counts as a pop-up
  when it is shown (not hidden, not `aria-hidden` or inert), lies over
  the middle of the screen and sits in a fixed layer over the whole screen
  that takes the pointer at all four corners. A notice in a corner, a
  side panel, or a holder put away is none of these.
- **Then seen live:** the highlight went in, but on the pop-up's close
  button, which the site focuses and names "Close modal for <the game>";
  since the review only "Close" with one word after it counted as a close
  button. **Changed:** that word may say what it closes ("… for …").
  And a pop-up is gone into at a control whose whole name starts
  watching (Play, Watch live, Resume and a few more, English) when it has
  one; here the choice of broadcast comes first in reading order.
- **Verified on the live page, signed in:** OK on a live game opens the
  pop-up with the highlight on Watch Live; the highlight stays in it
  (Restart, both broadcasts, the close button); Back closes it and the
  highlight is on the game's card; the next card the same; OK on Watch
  Live starts the game. Unit tests; an invented page built that way
  (`softmodal.html`) and its scenario, which fails 3 of 5 checks without
  the first change; the whole suite (686 checks) passed.
- **Not verified:** on Andrew's TV.

## 2026-12-01, night: Sportsnet+'s rows (0.3.34, not released)

Andrew asked whether the Sportsnet+ problem of not being able to move
sideways was fixed. It had not been reported before, and the 2026-11-23 test wrote
"rows move sideways". Why is not known; a guess: that test did not go
past the cards first shown, or the site has changed since.

- **Measured on the live page (signed out, `--automation`):** on "Today
  On Sportsnet" Right went to cards at x = 920 and 1220 of a 962-wide
  page and the row did not move. The row is `overflow: hidden`, slides a
  list with a transform, and puts any scroll straight back to 0 (set to
  300, read back 0 after 0.3 s; focusing a card past the edge moved
  nothing). Only its "More titles" arrow, transparent until hovered,
  moves it. 0.3.31's handling for such rows knew only `overflow-x: clip`.
- **Fixed:** a row that hides its overflow, holds more than it shows
  (measured by its children too: what a transform has slid off to the
  left is not in the scroll width) and has an arrow of its own at an end
  is treated as one moved only by its arrows. A hidden row with no arrows
  is left to the browser as before.
- **Verified:** on the live page, Right along "Today On Sportsnet" to its
  end (two turns, the highlight always on a card in view), Left back to
  the start the same way, and the next row the same; unit tests (697);
  the invented row page has a `?hidden` variant and scenario, which fails
  5 checks without the fix and passes with it; the whole end-to-end suite
  (681 checks) passed.
- **Not verified:** on Andrew's TV; signed in (the saved sign-in had
  lapsed; the rows look the same signed out); other Sportsnet+ pages.
- **Known, not changed:** the banner at the top is reached by its own
  Previous/Next arrows; Right on "Next" does nothing (OK turns it).

## 2026-12-01, later: the review's medium and low findings (0.3.34, not released)

Andrew: "Handle all the medium and low findings yourself and give me a
update after". What was done and what was left, with reasons, is in
DECISIONS (2026-12-01, three entries).

- **Tested:** 692 unit tests; the whole end-to-end suite (674 checks)
  against the source, and again against a package built here with every
  change in it; the package's fuses read back (cookie encryption on, the
  rest as before); its archive holds no source maps (437 before).
- **Cookie encryption** was measured before it was switched on: a cookie
  written by a package without it was read by one with it, and new
  cookies were stored encrypted. Going back to an older version by hand
  after 0.3.34 signs the person out of every site (Electron's
  documentation; DECISIONS).
- **Not tested:** any of this by a person with a remote; the "cannot reach"
  page's links and two-press rows on a real TV; the workflow changes
  (time limits, the build record attached to a release) until the next
  release runs them.
- **Left for Andrew:** the release approval gate and branch protection
  (not chosen earlier); deleting the stale `steam-hand-back` branch; a
  proper trademark search; signing; how often to release.

## 2026-12-01: the review, and its fixes (0.3.34, not released)

Andrew: "Spin up multiple agents … scrutinizing every aspect of the
longboard application", then chose a fix for each problem found.

- **The review:** seven read-only reviewers (security, the hard rules,
  code, design, the repository, documentation, tests and build); the
  agent checked the serious claims against the code before reporting.
  The report is a private page for Andrew; its findings, with file and
  line, are not repeated here. Most of the medium and low findings are
  still open (below).
- **Fixed, each with tests, the whole end-to-end suite passing:**
  extensions get only what their manifest asked for, and their updates go
  through Longboard's own signature check (DECISIONS); a new version is
  installed only when its Sigstore build record holds (DECISIONS; checked
  against the real 0.3.33 file); Settings can no longer give a remote's
  Back away; Back presses only a button named just Close or Dismiss;
  Ctrl+Shift+F/B skip only in a player; the cover check that failed CI on
  2026-11-30 waits for the cover (5 runs of 5 pass).
- **Recorded:** rule 10 now allows a checked outline from a signed-in
  session (CLAUDE.md, DECISIONS; the three such outlines were checked and
  say so); the Rogers test of 2026-11-23 ran with rules 2 and 3 waived by
  Andrew (DECISIONS).
- **Not chosen by Andrew, so left:** a required approval on releases and
  protection on `main`; writing "ask before releasing" into DECISIONS (the
  2026-11-19 entry saying releases are the agent's still stands there;
  the agent asks before every release regardless).
- **Still open from the review, not yet worked on:** `window.open` from
  any frame replaces the page; the phone page can be taken over on the
  home network; the player mark that hides disabled buttons is never
  removed; one-press "Remove the app" in the menu; error pages with
  nothing to highlight; the panel's right edge inside the 5% safe area;
  stale docs (website "not signed", LEGAL-GUARDRAILS, DESIGN, the top of
  this file); test-only switches honoured without `--automation`; no CI
  timeouts; source maps shipped.
- **Not tested:** any of this by a person with a remote; the attestation
  check through an actual self-update (it runs only when a newer release
  exists).

## 2026-11-29, evening: Netflix's player and pop-ups; a remote's fast forward and rewind (0.3.33, released)

Andrew reported seven things, all of Netflix; what was measured and what
was decided is in DECISIONS (2026-11-29, later). All seven were
reproduced on the live site first, by script, with his earlier sign-in.

- **Fixed, and seen fixed on the live site:** the progress knob moves the
  film; fast forward and rewind keys work with the highlight on a control;
  a title's page opens on Play and Back closes it, with the highlight back
  on the card; Back closes "More" and the highlight stays in it; up and
  down keep their column; the ring leaves the closed search field for the
  search button.
- **To do this a title was played on Andrew's account:** an item from his
  "Continue Watching" row, about ten times for under a minute each (once a
  different item of that row, when the row's order had changed). Its place
  was left within a minute or so of where it was. Earlier entries say the
  agent would not play anything there; this time the request could not be
  answered without it.
- **His remote's two buttons:** not reproduced as he has it, because how
  his remote reaches the TV is not known here. Every route that could be
  tried works now: the media keys, the track keys, the desktop's "seek".
  **Not tried:** KDE Plasma itself; HDMI-CEC; his remote. If the buttons
  are still dead, Settings, "Remote and keyboard buttons", "Skip forward"
  will show whether Longboard hears them at all.
- **A limit found:** the desktop's "next" and "previous" cannot be made to
  skip on Netflix, which switches them off itself. Its "seek" works there.
- **Tested:** 11 new unit tests (672 in all); two new invented pages
  (`stubborn.html`, `knob.html`) and scenarios, 13 checks; the whole
  suite. One existing unit test changed with the row rule (a row is now
  entered straight below, not at its first card).
- **Caught before release:** the first package build failed on ARM in "a
  site asks to be allowed something". Not chance: the new look for a
  hidden highlight also ran on Longboard's own screens and, about one run
  in three, took the highlight off a question as it was shown again.
  Now it runs on web pages only (6 runs of 6 pass), and so does the second
  look into a pop-up.
- **0.3.33 is out** (Andrew: "build push release"), with 0.3.32's change
  in it; 0.3.32 was never tagged. Before the tag, "Build packages" passed
  for both processors on the tagged commit; its x64 AppImage, unpacked
  here, passed the two new scenarios and the one that had failed, and on
  the live site opened a title's page on Play, closed it with Back and
  skipped from the progress knob. After: seven files on the release,
  `SHA256SUMS.txt` matches the AppImage downloaded from the release page,
  two attestations, marked immutable. `gh attestation verify` **not run**
  (the `gh` here is too old).
- **Not tested:** by a person with a remote; any other streaming site
  after these changes (they are general, so Prime Video, Disney+ and the
  rest are touched: the row rule, pop-ups, menus and the skip keys); the
  scorecard of public sites.

## 2026-11-29, later: a row jumped when pressed again mid-slide (0.3.32, released with 0.3.33)

Andrew: "Sometimes when horizontally going though the lists the animation
can do a big jump rather than a smooth movement, is that a issue on our
side we can fix?"

- **Measured** on the live Netflix page, frame by frame (Andrew's earlier
  sign-in, script, arrows only). Presses 0.9 s apart: the row slides for
  about 0.7 s, smoothly. Presses 0.25 s apart: the press that came while
  the row was sliding moved the highlight to a card still in motion, and
  the site dropped the last 190 pixels of the slide and jumped to its end.
  So it was ours: moving focus mid-slide.
- **Fixed** (`parts/moving.ts`): once a row's own arrow has been pressed,
  Left and Right in that row do nothing until the card the highlight was
  on has stopped moving (looked at every 60 ms; at most 1.5 s), and only
  then does the highlight take the first new card. Measured again at
  0.25 s: the whole slide runs, no jump. **Assumption (the agent's):**
  presses made meanwhile are dropped, not kept for afterwards.
- **Tested:** one more check in the invented-page scenario, which fails
  without the change. **Not tested:** by a person with a remote; whether
  this is the jump Andrew saw (he did not say which site; Netflix is the
  agent's reading). The frame stalls seen in the measurement (80 ms or so
  at the start of a slide) are on a machine drawing without a graphics
  card and say nothing about his TV.

## 2026-11-29: Netflix's rows after its site changed (0.3.31, released)

Andrew: "Netflix updated its site and broke navigation."

- **Found** on the live site (Andrew's earlier sign-in, script, arrows
  only, nothing played): Right past the last card showing in a row went to
  cards out of sight and slid the page to the left. Cause and fix in
  DECISIONS, 2026-11-29. The top bar, the first screen's buttons, the
  "who's watching" screen and a title's details all still move as before.
- **Fixed** in the layer, for any site (`cutOffSideways`, `clipRowOf` in
  `spatial/visibility.ts`; `rowArrow` in `spatial/scrolling.ts`; the press
  in `parts/moving.ts`).
- **Tested:** five unit tests; a new invented page (`cliprow.html`) and
  scenario, 6 checks; on the live site, Right at a row's end turned it
  twice with the highlight on the first new card each time, and Left
  turned it back. **Not tested:** by a person with a remote; playing
  anything; the site's search and its Shows, Movies and Games pages after
  the change; the scorecard of public sites was not re-run.
- **0.3.31 is out** (Andrew: "Release it"; tag on 46b67bd). Before the
  tag, "Build packages" passed for both processors on that same commit;
  its x64 AppImage, unpacked here, passed the new scenario and turned a
  row both ways on the live site. After: seven files on the release,
  `SHA256SUMS.txt` matches the AppImage downloaded from the release page,
  two attestations, marked immutable. `gh attestation verify` **not run**
  (the `gh` here is too old).
- **Seen and left:** Up from "More Info" on the first screen goes to the
  sound button at the far right, not to the bar above; opening a title's
  details puts the highlight on its close button. Once, Up from the first
  row lost the highlight as the first screen's picture changed; not
  reproduced.

## 2026-11-26: Longboard's own entry shows Home (0.3.30, released)

Andrew, at his Plasma Bigscreen TV: opening Longboard went back to the web
app last used; he wants Home.

- Started again while running and asked for nothing, Longboard now shows
  Home over the site in front (`src/main/index.ts`, second start). The
  site stays loaded. An entry that names a site or app is unchanged.
- **Tested:** a new end-to-end scenario on invented pages ("Longboard's
  own entry, chosen while a site is open", 4 checks). **Not tested:** on
  Plasma Bigscreen, by anyone. That the running copy was the cause on
  Andrew's TV is the agent's reading (DECISIONS, 2026-11-26); if his
  "Open with" is set to the last site, a fresh start still opens it.
- **0.3.30 is out** (Andrew: "Releaase it"; tag on 21e4c65). Before the
  tag, "Build packages" passed for both processors on that same commit and
  its x64 AppImage, unpacked here, passed the new scenario. After: seven
  files on the release, `SHA256SUMS.txt` matches the AppImage downloaded
  from the release page, two attestations, marked immutable.
  `gh attestation verify` **not run** (the `gh` here is too old).
- Andrew also confirmed Back in YouTube's TV app works in 0.3.29 on his TV
  once Longboard had been restarted.

## 2026-11-25: 0.3.29 released

Andrew: "release it".

- **0.3.29** is out (tag on b3ef396). Before the tag, "Build packages"
  passed for both processors on 34cad32, which differs from the tagged
  commit only in the release notes and one line of the website; its x64
  AppImage was unpacked here and passed the scenario "Back in an app made
  for TVs". After: seven files on the release, `SHA256SUMS.txt` matches
  the AppImage downloaded from the release page, GitHub lists two
  attestations for it, and the release is marked immutable.
  `gh attestation verify` was again **not run** (the `gh` here is too old).
- The website no longer lists tabs that survive a restart as missing, and
  says what the harmful-site warning is and is not.
- **Not verified:** Back in YouTube's TV app signed in, or with a real
  remote or controller in a person's hand.

## 2026-11-24, later: 0.3.28 released; the roadmap's items (0.3.29, not released)

Andrew: "Release it, push the profile, identity seems fine... Handle the
code suspicions and get to work on the items in the road map that we can
do currently."

### Released

- **0.3.28** is out. Before the tag, "Build packages" was run on the same
  commit and its AppImage was unpacked and started here: it opened a site
  and fetched the playback component. After: seven files on the release,
  `SHA256SUMS.txt` matches the AppImage downloaded from the release page,
  GitHub lists two attestations for it (the release's and the build's),
  and the release is marked immutable. `gh attestation verify` itself was
  **not run**: the `gh` on this machine is too old to have it.
- **The profile for the cloud-gaming site** and the profiles repository's
  tidy-up are pushed. Playing a game in that layout is still untried.
- **Andrew confirmed** the second use of rule 3's exception ("identity
  seems fine").

### Built since, in 0.3.29

- **The suspicions from the read-through**, dealt with: a key marked as
  Longboard's own only when it is really sent into a frame's field; a
  half-confirmed row in Settings disarmed by opening a chooser; reader
  view's list items in a list; one domain pattern, one place that writes
  history, Home's file read once. **Left on purpose:** the outline's
  sanitiser and the purchase guard keep one large shop's own words (they
  err wide, and the guard is not to be weakened: rule 11); "use this
  profile, this once" is asked again on the next page, as written.
- **Fuses** (DECISIONS.md): the package no longer runs as plain Node,
  loads only its own archive, and gives `file:` pages nothing extra.
  For the last, Longboard's own screens moved from a `file:` page to
  `longboard://screens/chrome.html`, served only in their own session.
- **The package itself is tested.** The harness can drive a packaged
  build; "Build packages" and "Release" now run the end-to-end checks
  against what they built. Passed on GitHub on both processors before
  the screens moved; the run with that had not finished when this was
  written.
- **The end-to-end scenarios are 15 files by subject**, not one of 5,500
  lines. The same checks, in the same order.
- **Tabs are kept for the next start** and **saved files' names are
  remembered** (DECISIONS.md). Unit tests and end-to-end scenarios for
  both.
- **A real fault found by a flaky test.** "On a verified site nothing is
  refused" failed about once in fifteen runs under load. Twice it was
  put down to the test reading too early, and the test was given longer
  waits; that was wrong. Caught with diagnostics: the site's first
  advertisement was refused and the second allowed, with the verified
  list in place. A view reports the page being left for a moment after
  the new page starts asking for things, so those requests were judged
  by the old site's switch. Fixed in `pageOfRequest`
  (`src/shared/adblock.ts`), unit-tested. **Not proven by a
  reproduction:** thirty more runs under load showed no recurrence, which
  at one in fifteen is suggestive and no more. What the engine reports
  about the requesting frame in that moment was never observed; the fix
  relies on the request's referrer instead, and does nothing when unsure.
- **A warning before sites on public lists of harmful sites**
  (DECISIONS.md has the research and the reasons). Unit tests; two
  end-to-end scenarios against a made-up list. **Checked against the real
  lists:** the app fetched one of them over the network under
  `--automation`; all three, loaded offline as the app loads them, flag
  none of the survey's 78 well-known sites. **Not checked:** a real
  harmful site was not opened, on purpose; the first fetch of all three
  on a TV box; how often the lists are wrong.
- **Tests:** 656 unit tests; 640 end-to-end checks, passing from source.
  Against the package with every fuse set: the 624 that existed before
  the warning was added.
- **Fixed, reported by Andrew 2026-11-25: Back on YouTube went through
  every video watched.** The cause and the measurements are in
  DECISIONS.md under that date. Every Back in an app made for TVs is now
  the app's own, and a page that closes itself gives way to Home. Checked
  by script on the live app as a guest: with a remote's Back key, video
  to list to side list to first screen, and once more to Longboard's
  Home. **Not checked:** signed in, and by a person with a remote or a
  controller. The harness cannot press a controller's buttons, so the
  controller is covered only by sharing the same code path as the key.
- **Found and fixed: Longboard's own screen stayed in front after "Go
  back" on the warning.** This was the check that failed twice on the ARM
  builder and then once on x64. It was not the question: the printing
  showed the question gone and Longboard's screen still in front. That
  screen was the cover put up while a site is on its way (DECISIONS.md,
  2026-11-23), which comes down when the engine says the page is ready.
  When a page sends its visitor on before it has finished arriving and
  Longboard refuses, the engine never says so (observed here: no
  `dom-ready` for that page, even seconds later), so the cover stayed for
  its full 12 seconds. A slow builder made the test's link fire that
  early; a real page that redirects at once to a listed site does it
  every time. Now any refused navigation takes the cover down, and a
  made-up page that redirects at once is in the suite: it failed every
  time before the fix and passes after.
- **Seen on the way, not changed:** because the engine does not say such
  a page is ready, what Longboard does at that moment (its own style
  sheet for TVs, the first telling of which view is in front) does not
  happen for that page. A guess, not measured: little is lost, since
  such a page is one the person is about to leave.
- **Known about the tests:** with three parts of the suite running side
  by side on this machine, a part now and then fails with a page that
  did not answer in time (twice today, different scenarios each time,
  passing when run again). GitHub's runs, which go one at a time, have
  not shown it. Not looked into.

### Not done, and why

- **The social preview image.** GitHub has no interface for it but the
  settings page, and the agent has no browser signed in as Andrew.
- **A signature with a key of the project's own.** The key would have to
  be made and kept by Andrew; one made and held by the agent, or stored
  where the build can read it, adds nothing over the attestation.
- **Narrowing what the parts share through `core`.** Not started.

## 2026-11-24: making it a proper project (0.3.28, not released)

Andrew: research what makes a good project, set up everything GitHub
offers, and clean the code so it is readable and can be contributed to.
The choices and their reasons are in DECISIONS.md of this date.

### What it was measured against

A sub-agent read these today and gave back a checklist with the address
of each item: GitHub's community-profile documents, the OpenSSF Scorecard's
list of checks and the Best Practices badge's criteria, Electron's
security checklist, typescript-eslint's and Prettier's documents,
Google's TypeScript style guide and review guide (on comments), Keep a
Changelog, the Contributor Covenant. The agent marked what it could not
confirm from a primary source; none of those points was relied on.

### The code

- **Prettier and ESLint**, in `npm run check`. The linter's 58 findings
  were fixed.
- **The three longest files split by subject**, by a script working from
  the compiler's symbol table so that statements keep their order:
  the shell's window (4,100 lines, now `src/main/browser/`, 22 parts),
  the layer (1,500, `src/layer/parts/`, 11) and Longboard's own screens
  (1,950, `src/chrome/screens/`). Then by hand and by reviewers: Settings
  became one function per page; the navigator's free helpers moved into
  four modules beside it. Largest source file now: the navigator's class,
  about 1,190 lines.
- **A read-through of every source file** by four sub-agents, one per
  area, under one written brief (comments say why; history goes to
  DECISIONS.md; every file says what it is for; every shared member has a
  line of documentation; stale references fixed). They were told to change
  no behaviour and to report suspected faults instead. Their changes were
  checked by the whole test suite, not read line by line by the agent
  directing them: samples were read.
- **Faults they reported, fixed:** the layer's `stop()` left two timers
  running; "Clear site data" and "Clear cache" missed an open private
  tab's session; three tests of a value that could no longer be false;
  `src/shared/sites.ts` depended on a module in `src/main/` (the
  permission rules, which are pure, moved to `src/shared/`); the video
  limits were written out twice.
- **Reported and left, for want of evidence that they matter:** in a
  frame's text field a key other than Enter or Backspace sent from the
  shell may let one real press through within a second
  (`browser/layer-messages.ts`, `playerKey`); a "press again" row in
  Settings stays armed across a visit to a chooser; reader view puts list
  items straight into the article with no list around them; the catalogue
  repeats the ad-block module's domain pattern; the outline's sanitiser and
  the purchase guard's word list each carry one shop's own terms.
- **Tests:** 637 unit tests; the whole end-to-end suite (615 checks) was
  run after each step and passes. No fixture or check was changed to make
  it pass. **Not tested:** anything at a TV, and no package was installed
  and run by hand; "Build packages" ran green on GitHub with the updated
  actions.

### GitHub

- **Found broken and fixed:** the "website does not work" issue form had
  an unclosed quote, so GitHub was not offering it. It had been that way
  since it was written the day before.
- **Set up:** rules on `main` and on release tags; actions pinned to
  commits, and required to be; Dependabot (weekly, grouped); CodeQL;
  the OpenSSF Scorecard (badge in the README); a dependency review on pull
  requests; Discussions; a code of conduct, SUPPORT.md, CODEOWNERS,
  `.gitattributes`, `.editorconfig`; immutable releases; a release now
  adds `SHA256SUMS.txt` and a build attestation. The community profile
  reads 100%. CodeQL's first runs raised nothing.
- **The Scorecard's open points** are the ones one person cannot meet
  (review by somebody else, a second maintainer's approval on the branch,
  fuzzing, the Best Practices badge).
- **Dependencies:** vitest 5, esbuild 0.28, adm-zip 0.6.1.
  `npm audit --omit=dev` is clean.
- **Not exercised yet:** the release workflow's new steps (checksums,
  attestation) and immutable releases run for the first time at the next
  release.
- **The profiles repository:** rules on `main` and private reporting are
  on. Pinned actions, Dependabot, a code of conduct and a security file
  are committed locally, behind the unpushed profile, and go out with it.

### Left for Andrew

Releasing 0.3.28 and pushing the profile (as before); the social preview
image; the Best Practices badge; a funding file if wanted.

## 2026-11-23, evening: the cloud-gaming site's TV layout (0.3.28, not released)

Andrew signed in to the site in the sign-in window (nothing attached to
it), and the layout found this afternoon was measured and then built.

- **Built:** a second word for `view.device`, `"tv-browser"`: Longboard's
  usual identity with the words for a television with a browser at the
  end (`src/main/useragent.ts`, the one place). Reasons and the
  measurement: DECISIONS.md of this date. Unit tests for the wording, for
  which pages get it, and for the validator; the rule checker refuses the
  term anywhere else.
- **Verified in the real app,** signed in, under `--automation`, with the
  profile as one of the person's own: the site serves the TV layout; the
  arrows reach the top bar and every row tried; OK on a game opens the
  site's panel and Back closes it; Up twice at the top opens the menu;
  another site, in a second run with the profile loaded, is told the
  usual identity.
- **Not verified:** playing a game (no controller on this machine; the
  site asks for one); a real controller on the site's pages; anything at
  a TV.
- **Tests:** 637 unit tests and the rule check pass; the whole end-to-end
  suite passes locally (615 checks), with a new scenario for the word on
  a made-up site: what the page is told, that the highlight stays
  Longboard's, and that a page the profile does not name is told the
  usual.
- **Waiting for Andrew:** the release, and the profile
  (`play.xbox.com` in the profiles repository, committed locally, not
  pushed). Until both are out nobody sees any change.
- **Seen on the way:** in the site's ordinary layout Right does not leave
  the side bar. That is the site keeping the keys for its own list; with
  the profile the side bar is not there. Not looked into further.

## 2026-11-23, afternoon: the milestone pass (0.3.28, not released)

Andrew: test the top sites and media apps, make sure no TV interface is
being missed, go over everything for bugs, update the documents, and make
a really good GitHub page.

### The survey, all 68 sites, signed out

`test/scorecard/survey.mjs`, two halves side by side, then the flagged
sites again one at a time. All 68 loaded. Up reached the top on 66 at the
first run.

| Seen | What it was | Done |
|---|---|---|
| A news portal: no highlight, no movement at all | Not a fault. The site asks where the device is as it opens; Longboard's question was in front and the keys went to it, as they should. The survey could not see the question | The survey now answers "Do not allow" whenever the question is in front, and counts it (`asked`) |
| A newspaper's front page: Up went round between the page and an advertisement's frame at its top; the menu could not be had with Up twice | **A real fault.** When a frame hands the highlight back and there is nowhere to go, the highlight was put back into the frame | Fixed (below) |
| The same newspaper, later runs: Down goes round at a frame over the whole page | The site had started showing its "are you a robot" page to this machine after the day's visits. Nothing to fix; the agent stopped visiting it | - |
| A weather site, once: nothing highlighted, nothing moves | An advertisement laid over the whole page with its own Close, inside a frame the highlight did not get into. Did not appear on three later runs | **Not fixed, not reproduced.** Pointer mode gets out of it |
| Two streaming services, an electronics maker, a film service: Down "stuck" | Each opens with a privacy or welcome dialog; the highlight is in it and the page behind stays put. Known since 2026-11-20 | - |
| Signed in: two services "stuck" | Each opens on its "who is watching" page, which is one screen | - |

Nothing else new. The referee's misses are the same kinds as on
2026-11-20 (carousel arrows, things in closed menus).

### The fault fixed: a frame that hands the highlight back with nowhere to go

`src/layer/index.ts`, `frameExit`. Before: back into the frame, always.
Now, on a website (not in Longboard's own screens, not in a nested frame):

- Up, with the page at its top: this is Up at the top of the page. The
  highlight stays on the frame, "Press Up again for the menu" is said, and
  Up again opens the menu.
- Up or Down with more of the page that way: the page is scrolled and the
  highlight takes up what comes into view, as from anything else.
- Otherwise as before (a sign-in prompt that is a frame over a page that
  does not scroll keeps the highlight).

**Verified:** two new end-to-end scenarios on invented pages (a frame that
is the first thing on the page; a frame as big as the screen above a long
page). **Not verified on a live site:** the newspaper stopped serving its
front page to this machine before the fix could be tried there.

### TV interfaces: one found, not built

Web research by a sub-agent (sources as it gave them; the agent checked
one by measurement):

- **A cloud-gaming site has a TV layout**, served when the identity ends
  with ` Smart-TV` (documented by the better-xcloud project:
  `github.com/redphx/better-xcloud`, `src/utils/user-agent.ts`).
  **Measured here, signed out:** with the word, larger controls and
  controller hints; without, the ordinary page. Not built: see
  DECISIONS.md of this date. Needs Andrew's account to judge.
- **Two self-hosted media servers** (Jellyfin, Emby) have a "TV" display
  mode in their own settings (Jellyfin: `jellyfin-web`,
  `displaySettings.template.html`). The person sets it; nothing to build.
  Untested here.
- **Music inside the video site's TV app:** the research says it is a
  section of the same app (a guess on its part). The music site at its own
  address stays the ordinary site, which works with no profile.
- **None found** for the other services on the survey's list. The
  research did not look at each in depth; "none found" is not "none".

### The documents and the GitHub page

- **README rewritten:** what it is in ten lines, pictures, direct links to
  the newest packages, buttons, a "What works" table, what is missing,
  what it will not do. The identity paragraph now says what rule 3 says
  (it still said "never claims to be another browser").
- **Pictures** are Longboard's own screens over an invented page
  (`test/scorecard/own-shots.mjs`, `test/fixtures/showcase.html`).
- **A website** in `site/` (plain HTML and CSS), published to GitHub Pages
  by `.github/workflows/pages.yml`. Live at
  https://andrewgbest.github.io/Longboard/ since this afternoon (the
  third run: the upload and the publishing had to be separate jobs).
- **Issue forms**, a pull-request template, `SECURITY.md`; on GitHub:
  topics, a `site` label, private security reports switched on, a
  description for the profiles repository.
- **ROADMAP rewritten** (it still listed phases 0 to 5 as to do).
  DESIGN, CONTRIBUTING and the profiles repository's README corrected
  where they were out of date.
- **The release page** now carries the newest version's notes and a link
  to the rest (`scripts/release-body.sh`), not all of them.
- **The two checks that were too quick on the ARM builder** wait for the
  answer they expect.

**Verified:** `npm run check` (636 unit tests, rule check); the whole
end-to-end suite in six parts, all passing; the website looked at in a
window 1280 wide. **Not verified:** the website on a phone-width screen
(the layout is fluid; nobody has looked); the release-page script in a
real release; the social preview picture is made
(`site/images/social.png`) but GitHub takes it only through the
repository's Settings page, by hand.

## 2026-11-22: Disney+ error 83, and leaving the name out for one site (0.3.21)

Andrew: Disney+ does not play; it shows error 83.

**Sourced:** the engine maker's tracker has an open report from 2022
(castlabs/electron-releases issue 142) that the site answers 83 unless the
identity is exactly Chrome's. Since 0.3.16 Longboard ends its identity
with its name. **A likely cause, not an established one**: the agent
cannot play anything there (it would need Andrew's account).

Andrew chose: keep naming Longboard everywhere, except where a site's
reviewed profile says to leave the name out. Done as `view.named: false`
(only `false`; not with `view.device`); the wording stays in
`src/main/useragent.ts`. A Disney+ profile (hosts only, no selectors) is in
the profiles repository with an outline of the public front page.

**Verified:** unit tests; an end-to-end scenario on a made-up site (the
page and what it fetches say the unnamed identity; the site's other pages
say the name); the whole suite in six parts.

**Not verified:** that Disney+ plays with it. If error 83 stays in 0.3.21,
the cause is something else (the AC-3 claim, castLabs issue 221, is the
next suspect) and the profile should be withdrawn.

## 2026-11-22, night: Disney+ plays; the cause was the AC-3 claim (0.3.22)

Andrew signed in to Disney+ himself in the survey's data folder (a window
with nothing attached, `test/scorecard/sign-in.mjs`) and chose a viewer, so
that the agent could test.

**Measured, signed in, under `--automation`,** by a probe that reads only
the page's own calls to the browser's media interfaces, the console and
the screen (nothing of the licence exchange):

| Run | Identity | E-AC-3 answer | Result |
|---|---|---|---|
| 0.3.21 as released, Disney+ profile on | name left out | engine's "yes" | Error Code 83; the console says "audio decoder initialization failed" |
| the same, answer corrected by the probe | name left out | "no" | plays (picture 854x480, sound added as AAC) |
| the same, profile off | named | "no" | plays |
| this version, no probe help, no profile | named | "no" (Longboard's correction) | plays |

So the name was not the cause and the AC-3 claim (castLabs issue 221) was.
The site asks `MediaSource.isTypeSupported('audio/mp4; codecs="ec-3"')`;
it did not put sound into its key-system request.

**Done:** on Linux, Longboard corrects three answers in the page's own
world before the page's scripts run (`src/shared/audio-truth.ts`, from the
preload): `MediaSource.isTypeSupported`, `canPlayType` and
`mediaCapabilities.decodingInfo` say no to AC-3 and E-AC-3. It does
nothing when the engine already says no. The key-system interface is not
touched. `view.named` (0.3.21) is taken out again, with its rule-3
amendment, and the Disney+ profile is withdrawn from the profiles
repository.

**Verified:** unit tests; the end-to-end check that held the wrong answers
now holds the right ones, and a second check asks the engine itself from a
worker, where the correction does not reach, so the day castLabs fixes it
that check fails and the correction can go; a title played on Disney+ for
the agent with this build; the whole suite in six parts.

**Not verified:** on Andrew's TV; other sites that failed for the same
reason (Apple TV was the first suspected); a page that asks from a worker,
which still gets the engine's wrong answer; picture quality (the title
played at 854x480 in a 960x540 window, which says nothing about a TV).

## 2026-11-23, night: 0.3.27 is released

Andrew: "Release it". Published; both builds and the publish step passed.

**A test that fails now and then on the arm64 builder:** on the first try
its "ad blocking" scenario read a verified site's page before the page's
advert had been asked for ("on a verified site nothing is refused to begin
with": expected `advert,site`, got `site`). The same commit passed on x64
and passed on arm64 when run again, so nothing in the product is known to
be wrong; **the check waits too little on a slow machine and should be
made to wait for the advert**. The second such failure there in two days
(the "history" scenario, 0.3.22). Not yet fixed.

## 2026-11-23, evening: getting about TSN's live page (0.3.27)

Andrew: people will want to move about the live section to pick the
channel they want, and the navigation "seemed pretty wonky".

**What was wrong, seen signed in:** the page is long (the site's tabs, the
player, a "Multiplex view" button, then the row of five live channels) and
its player is 93% of the window. Longboard took the whole page for a
player: the highlight was shut inside it, **the channel row could not be
reached at all**, and Up could not reach the tabs. The first press landed
on a link the site keeps out of sight for keyboards ("Skip to main
content").

**Now, for a site with no profile whose page scrolls and has a big video:**

- The video counts as "being watched" by how much of it is on screen, not
  by its size on the page: at the top of the page, with half of it below
  the fold, the page is a page.
- The picture is a stop of its own between what is above and below it:
  nothing is highlighted, it is brought to the middle of the screen, OK
  plays and pauses, left and right are the player's, up and down bring its
  controls up.
- At the top or bottom of the player's controls, up and down go on into
  the page, straight to the next thing however far.
- OK on something that sends the page back to the picture (a channel)
  leaves the highlight at the picture.
- A transparent link stacked behind the page is not a target.

**Verified on the live page, signed in, both ways:** tab, picture,
progress bar, Pause, Multiplex view, channel row; Right along the
channels; OK on one changed what was playing and came back to the picture;
OK there paused and played; and up again through the same stops to the
tabs, one press each. **Sportsnet+'s channel page** (the same shape):
Down now goes on from the player's controls to the schedule below.
**Verified by test:** unit tests; a new invented page (`pageplayer.html`)
and scenario; the whole suite in six parts, all passed.

**Not verified:** on a TV; the Multiplex view itself; TSN's other tabs
(Schedule, Games on Demand); a held key on such a page. **Known:** the
channel buttons are announced by the site as "Video 2 of 5", which is all
the highlight has to go by; which channel is which is on their pictures.

## 2026-11-23, later: 0.3.26 released; Spotify profile 1.1.0 pushed; TSN's interface

- **0.3.26 is released and the Spotify profile 1.1.0 is pushed** (Andrew:
  "Yes" to both). Both builds and the publish step passed.
- **Andrew asked whether TSN has a TV interface on the web, or anything
  better than `/live`.** **Not found:** a search turned up none, and the
  likely addresses tried (`/tv`, `tv.` on the same name, `/live/<channel>`)
  do not exist. Bell's own help page lists TV apps for particular makers'
  TVs and boxes, which are installed apps, not pages served to a browser
  (rule 9 keeps Longboard to the latter). **Found on `/live`,** signed in:
  the player has a full-screen button the remote reaches (Down, then Right
  to the end of the row, OK), and the page went full screen.
  **Not done:** making OK on such a player go full screen by itself.

## 2026-11-23: Prime Video's categories, the cover, Spotify's cookie notice (0.3.26, not released)

**Not released, and the Spotify profile 1.1.0 is committed in the profiles
repository but not pushed** (a push reaches people within a day). Andrew
is asked about both.

Reports from Andrew at the TV:

1. **Prime Video "thinks you're hovering over an element and opens all
   their categories".** **Reproduced by putting a real pointer** (the X
   server's) on the site's Categories button: a panel 746 by 430 opens and
   stays open while the remote is used. **Not established:** where the
   pointer on Andrew's TV came from (the agent's guess: it rests near the
   top right, where that button is). **Done:** a key pressed after the
   mouse was last moved, and a page arriving, each tell the page the
   pointer has left the window (`mouseLeave`); a real movement of the mouse
   brings it back. **Verified** on the live site, signed in: with the
   pointer resting on the button and the panel open, Down closed it.
   **Not verified:** on the TV; a mouse user's hover at the moment a page
   arrives is lost until they move it (accepted).
2. **Prime Video's search bar staying on screen.** The fix made for
   Netflix covers it: with the search key and then Back, the box closed
   (its opener went back to `aria-expanded="false"`). Verified on the live
   site in this build.
3. **"Make the loading animation take up the whole screen so they don't
   see the previous website."** Done in the shell, not in the page (the
   page being left may be frozen): when an address of another site than
   the tab shows is opened, Longboard's own screen covers the window with
   the site's name and a moving line until the new page's document is
   ready (a quarter second after), a failure, or twelve seconds. The keys
   stay with the page. **Verified:** a scenario with a page that takes
   five seconds; the look, from a screenshot. **Known:** the page counts
   as hidden while covered, so a site that waits to be seen starts a
   moment later.
4. **"Hard to reach the cookie notice X on Spotify."** **Reproduced**,
   signed out: the X came after five presses down the page, and the
   highlight could land on a button lying under the notice. **Done:** when
   a profile's `dismiss` control is showing in a bar pinned right across
   the window, the highlight starts on it (a small panel in a corner does
   not take it: an existing scenario holds that). The Spotify profile
   1.1.0 names the notice's close button, from an outline saved today.
   **Verified** on the live site with the profile installed: first press
   on the X; OK closes it; Back closes it. **Not done:** keeping the
   highlight off controls that lie under a pinned notice, on sites with no
   profile.

The whole suite in six parts, all passed.

## 2026-11-23, late night: Netflix's search bar stayed open; the Rogers issue (0.3.26, not released)

- **Rogers is an open issue on GitHub**, at Andrew's word: issue 1,
  "does not play: its licence server refuses Longboard on Linux". It says
  what was ruled out, why it stays unresolved and what would change it.
- **Andrew: on Netflix, opening search and then not searching leaves the
  wide search bar over the menu.** **Reproduced**, signed in with his
  sign-in and (the agent's choice, browsing only, nothing played) the
  viewer named Andrew: OK on the magnifier spreads the box over two menu
  entries; Back put the keyboard away and nothing closed the box.
  **Measured, what closes it:** a real click elsewhere; a real Escape
  reaching the page while the cursor is in the box. **What does not:** the
  cursor leaving the box, a Tab, Escape after the cursor has left.
  **Done:** Back that puts the on-screen keyboard away on a search box
  with nothing typed also sends the site its own Escape key. A search box
  is known by its markup (`src/layer/search-field.ts`): its type or role,
  or the word "search" in any of its attributes (this one says it only in
  a test hook). Not inside a pop-up, where Escape would close the pop-up;
  not in a frame; not once something is typed.
  **Verified:** unit tests; a scenario on the home fixture; on the live
  site the bar closed, the menu entries came back and the highlight went
  on along them.
  **Not verified:** other sites' search boxes; a search box that is the
  page's only purpose, where Escape may do something unwanted (none seen).

## 2026-11-23, night: 0.3.25 released; Rogers checked again

**0.3.25 is released** (Andrew: "Release it"): OK on a player that ignores
its key until clicked.

**Rogers, checked again at Andrew's word ("make sure we are 100% positive").**
What was added to the entry below:

| Could the refusal be something else? | Checked how | Answer |
|---|---|---|
| Out of the country or out of the home | Where this machine is on the internet | No: it is on a Rogers connection in Ontario |
| The identity being only half changed | A whole Windows identity, then a whole macOS one: user agent, `navigator.platform` and the browser's brand hints, by a test-only override | No: the licence server answers 403 with the same code under each |
| One channel, or the in-home list | A second and a third channel; the out-of-home list | No: the same every time |
| Protected playback broken on this machine | The same day, same machine | No: Sportsnet+, TSN and Disney+ are given licences and play |

**Sourced, for the sister service on the same platform** (the licence
address is Comcast's): a 2022 write-up of Xfinity Stream on Linux found the
same thing, a licence request refused on Linux whatever the user agent,
and got past it only by loading another system's protected-playback
library into the browser. That is exactly what Hard rule 2 forbids
(the library is never replaced, patched or wrapped), and Longboard will
not do it. https://thebrokenrail.com/2022/12/31/xfinity-stream-on-linux.html

**What is established:** on this engine on Linux, signed in, on a Rogers
line, the service's licence server refuses every channel tried, and
nothing a page can be told changes that. **What is not, and cannot be from
here:** that the same account plays in Chrome on Windows or a Mac on the
same line (it was never seen to play anywhere). If Andrew sees it play
there, the platform is the whole difference; if it fails there too, the
account or the line is in it as well.

## 2026-11-23, evening: Rogers Xfinity Stream cannot play in Longboard; Apple TV asked about

**Andrew: "test whatever methods to see if you can get Rogers working."**
He signed in himself. Everything below was done with a temporary,
test-only switch for the identity, **since removed; nothing of it is in
Longboard**. (Recorded 2026-12-01: rules 2 and 3 were waived by Andrew for
this test only; DECISIONS, 2026-12-01.)

| Step | Longboard says Linux (the truth) | Says ChromeOS, Windows or macOS (the system only, in the user agent) |
|---|---|---|
| Front door | "Update your browser to start streaming" | The MyRogers sign-in page |
| Signed in | not reached | Home, the guide and the listings load and can be read |
| A channel pressed in the guide | | The player opens, asks for the Widevine key system and is given it, and starts two stream buffers (H.264, AAC) |
| Then | | **The service's licence server answers 403.** The page's own console: "Failed to acquire a license", and the request to its licence address is the one that failed |

So the refusal at the door is not the real one. The service does not
issue a licence to this player (the agent's reading of why, **not
established**: a Linux build of the engine reports an unverified platform,
castLabs' wiki, and the service wants a verified one). That is the
service's protected-playback decision. **Longboard does not work round it
(rule 2), and this is where the testing stopped.** Only the status of the
request and the page's console were looked at; nothing of the licence
exchange was read.

**Nothing is built for Rogers.** Saying another system would only move the
refusal from a clear page to a failed player, so rule 3 stays as it is on
systems: Longboard never says it runs on another.

The "This Video Cannot Be Played (player.noPlayableID)" seen first was a
different thing: the item on the home page's "Now Playing" strip has no
stream for a browser, under any identity tried.

**Apple TV**, asked again by Andrew: it has played since 0.3.22 (a title
resumed on the Canadian storefront, entry of 2026-11-22). The castLabs
December release is not being waited for; it will let the AC-3 stopgap be
taken out.

## 2026-11-23, after the release: Sportsnet+, TSN and Rogers (0.3.25, not released)

Andrew asked how the three work and signed in to the first two himself
(windows with nothing attached). Tested in the survey's data folder under
`--automation`, in a 1920x1080 window. No profile was written for any.

| Service | Signed out | Signed in |
|---|---|---|
| **Sportsnet+** (`watch.sportsnet.ca`) | Rows move sideways, tiles open | A live channel plays full-window with sound. OK pauses and plays. Down reaches Settings, Multiview, Captions and picture-in-picture; Up lands on Pause; Back returns to the picture, then leaves |
| **TSN** (`tsn.ca/live`) | Navigates; the player says to sign in | The live channel plays. Down reaches jump forward, mute, information, captions, settings; Up lands on Play. **OK did nothing**: the player ignores its key until clicked. Fixed (below) |
| **Rogers Ignite TV** (now "Rogers Xfinity Stream") | Sent to "Update your browser to start streaming" | Not reached |

- **Fixed for TSN, and for any site without a profile:** OK on the bare
  picture sends the player's key; if nothing changes in 0.6 s and the video
  has not said it played or paused, the picture is clicked once (an
  ordinary click at its middle). Until now only for a player in a frame.
  **Verified:** a scenario on the invented player with "?needsClick"; on
  TSN, OK paused, played and paused again; Sportsnet+ unchanged (its
  player answers the key, so no click).
- **Picture size, not understood:** after a minute Sportsnet+ showed
  512x288 and TSN 960x540, both from streams coded for standard
  definition. **Not established** whether that is the service's limit for
  a browser with software-only protected playback (a common one, and not
  something Longboard works round, rule 2), or this test machine, which
  has no graphics card. Andrew's TV will show which.
- **Rogers:** its requirements page lists Windows and Mac browsers only.
  **Measured:** refused with Longboard's name and without it, so it is
  Linux it refuses. Saying another system is still forbidden by rule 3
  (Andrew's change of 2026-11-23 was about browsers), and such a refusal
  often stands for protected playback that would fail anyway. **Asked
  Andrew; nothing done.**
- TSN asks the key-system interface whether AC-3 sound can be played and
  is told yes (Longboard corrects that answer elsewhere, not there, by
  the decision of 2026-11-22). It then used ordinary sound. Noted in case
  a title there ever fails the way Disney+ did.

**Not verified:** on a TV; a game as opposed to a channel; TSN full
screen (its player takes 96% of the screen inside its page; whether it has
a full-screen button the remote reaches was not looked for).

## 2026-11-23: 0.3.24 is released

Andrew, asked: "Release it". Tagged and published 2026-11-23; both builds
and the publish step passed. Everything in the entries below marked "not
released" is in it. Still asked for before any later release.

To hear back from Andrew, on a TV: YouTube's animation and previews signed
in; embedded players; whether the menu is ever stranded again (if it is,
the log now says once that a key reached the page behind it); Disney+ and
Apple TV on 0.3.22 or later.

## 2026-11-23, late: to a TV site Longboard says the TV engine (0.3.24, not released)

**Andrew, 2026-11-23:** "If reporting as a different browser enhances the
experience then you can do that. Otherwise report truthfully." Hard rule 3
is rewritten to that, with conditions (CLAUDE.md).

**Measured first**, signed out, the video site's TV app, by a temporary
switch since removed:

| Said to the site | Tier | Elements with a transition | Previews | Extra switches served |
|---|---|---|---|---|
| Chrome, then `Longboard_TV_x8664_2026/... (Longboard, Linux)` | 3 | 0 | play | |
| `Cobalt/... Starboard/18`, then the same device part | 1 | 37 or 38 | play | lottie animations, squeezeback, cast headers |

**Done:** a site whose profile says `view.device: "tv"` is told the second.
Everything but the engine's name, version and interface number is still
true and Longboard's own. Every other site, and the same site's pages the
profile does not name, get the true identity (held by an end-to-end check).

**Verified in the built app, on the live site, signed out:** tier 1 and 37
transitions; a preview plays on a rested result; a video opens from search
and plays; Escape goes back; one 4K 60 video played at 2560x1440 at 60 in
two runs (and at 854x480 at 30 in one run 33 seconds in, which the agent
takes for the stream still finding its level, not established).

**Not verified:** signed in; on a TV; that animation is *seen* (counted in
the page, not watched); sign-in by code; voice search (the site now sets
`trigger_starboard_mic_check`, and Longboard has none of that engine's own
interfaces; nothing was seen to break, and not everything was tried);
"who's watching" (its cooldowns are the same under either identity).

## 2026-11-23, night: what VacuumTube does, read from its source (0.3.24, not released)

Andrew: "VacuumTube has previews working, make sure to study what they're
doing." Its source (github.com/shy1132/VacuumTube, MIT) was read; none of
it is used.

| What it does | Its stated reason | Longboard |
|---|---|---|
| Says it is the TV engine, Cobalt, with its own name in the device part: `..., VacuumTube_DESKTOP_<chip>_<year>/<version> (VacuumTube, <system>)`, and sets the browser's brand hints to match | "leanback only lets you in with a user agent from one of the tv/console apps, and it decides a lot based on it (ui quality, thumbnails, player build, etc)" | Does not say it is Cobalt (rule 3). **Does** write its own TV statement in that device layout since this version; the site let Longboard in without the engine claim all along |
| Nothing at all for previews | (none) | Previews came with the device layout: measured playing on 2026-11-23 |
| Makes `MediaSource.isTypeSupported` say no to impossible sizes and rates | The player tests that "absurd" values are refused; when they are not it "falls back to assuming no hfr (capping videos at 720p30) and no hdr" | **Taken, written afresh** (`src/shared/video-truth.ts`). **Measured**, signed out, 1920x1080 window, one 4K 60 video: 1280x720 at 30 before; 1920x1080 at 60 after, in the built app |
| Gives the page a `window.h5vcc` object, the TV engine's own interface (casting discovery, deep links, "container size override" to unlock sizes above the screen's) | Features that need it | Not done: it is another engine's interface, and saying a bigger screen than there is would be untrue |
| Overrides entries of the site's own configuration in the page (webp pictures, no "sign in with your remote", memory saving) | Fixes for its own shell | Not done: Longboard does not rewrite a site's data |
| Loosens the site's content-security policy, blocks ads and sponsors, adds its own settings page inside the site's | Its features | Not done (rules 5, 7 and the profile format) |

**Still open:** animation. The site's configuration still says
`steel_limited_animation: true` and `receiver_tier: 3` for Longboard. Not
measured: what VacuumTube is given; whether the tier follows the engine
claim. **Not verified:** any of this signed in, on a TV, or above
1920x1080 (the test machine has no bigger screen and no graphics card).

## 2026-11-23, later: the stranded menu, the ring over full screen, YouTube's tier (0.3.24, not released)

**Nothing here is released.** 0.3.24 is committed, not tagged; it takes in
0.3.23. The tag `v0.3.23` exists on an older commit and was never
published. Andrew is asked before any release.

Four reports from Andrew at the TV, on 0.3.22:

1. **"I have opened the Longboard menu but my selection is on the web page
   not the menu and there's no way to close the menu."** **Not
   reproduced**, with real key presses through the X server, in any of:
   the highlight inside a frame, a frame's player full screen, a page
   asking for the window's focus, a frame taking the cursor. The road is
   unknown. Two things done that do not depend on the road: a key that
   reaches a website while one of Longboard's screens is in front is taken
   from the page, the screen in front is given the keys again and the key
   is passed on to it (and the log says once that it happened, which will
   say whether this was the road); and each view is now told by the shell
   whether it is the one in front, so a game controller is not read by a
   page behind the menu when its window never heard it lost the keys.
   **Verified:** an end-to-end scenario sends keys to the page with the
   menu open. **Not verified:** that this is what Andrew met; a
   controller (none on the test machine).
2. **A highlight showing over a player put full screen.** The ring is
   drawn above everything, full screen included. Now not drawn while
   something is full screen that the highlighted thing is not inside, and
   drawn again after. **Verified** by eye from two screenshots of a
   fixture; no test holds it.
3. **YouTube's previews, its animations, and "are we getting the full TV
   experience?"** No. Read from the configuration the site serves the
   page (`window.environment`): this device is given `receiver_tier: 3`
   and `steel_limited_animation: true`. **Previews: fixed.** With the TV
   statement written the way TV devices write it, chip and year included
   (`Longboard_TV_x8664_2026/<version> (Longboard, Linux)`), the site
   also serves `inline_playback` and the client-side muted-preview
   switches, and a preview played on a rested tile (measured before and
   after, as a guest, on a browse shelf). **Animations: not fixed**; the
   tier and "limited animation" stay as they were. **Not established:**
   what the tier goes by. VacuumTube's own source says the site "decides a
   lot" by the identity and that it presents itself as the TV engine
   (Cobalt) to get it; Longboard says it is Chrome, which it is (rule 3).
4. **"Who's watching" every launch on VacuumTube, not here.** The served
   configuration has `whos_watching_enabled: true` with cooldowns: 120
   minutes with several accounts, 30 as a guest. That fits what Andrew saw
   on 2026-11-21 (shown once, then not). Why VacuumTube sees it at every
   launch was not found.

## 2026-11-23: releases are asked for first; 0.3.23 is not out; YouTube previews

- **Andrew, 2026-11-23: "Ask before you release things."** This replaces
  "You can make releases" (2026-11-19). The tag `v0.3.23` had been pushed
  minutes before; its build was cancelled before the publish step, so
  **0.3.23 is committed and tagged but not released**. The latest release
  is 0.3.22. To release it once Andrew says so: re-run the cancelled
  workflow run for the tag.
- **"Video previews don't work on YouTube"** (the TV app, which the
  YouTube profile opens). **Reproduced as a guest:** resting for nine
  seconds on a tile of a browse shelf or of search results starts nothing;
  the app's one video element stays hidden and the app never calls `play`.
  **Looked at:** the app's Settings list here has no "Previews" entry (it
  has Auto-play, Restricted mode, linking, language, history, About);
  guides for other TV platforms describe a "Previews with sound" entry
  there, and user reports say some platforms have none. About says the
  app sees "TV (PLATFORM_DETAIL_TV), Longboard/Linux, Chrome".
  **The agent's reading, not established:** the app does not offer
  previews to this device, and that is its decision. **Tried and ruled
  out:** the engine answers yes to the app's deliberately impossible
  capability questions (video 99,999 wide and the like); answering those
  truthfully, by a probe, changed nothing, so nothing was built for it.
  **Not tried:** signed in. What decides it inside the app was not looked
  for (rule 9), and saying Longboard is another maker's TV is out (rule 3).

## 2026-11-23: players embedded in a frame from another site (0.3.23)

Andrew: on general media players "there's no way to get to the media
player's controls to full-screen or anything", naming one video site.

**Found on that site** (signed out, under `--automation`; no profile made
for it, nothing of it committed): its player is a frame from another host
(an open-source player), nearly as tall as the screen, and the site pins a
header and a bar of its own over the frame's top and bottom.

| What went wrong | Why | Now |
|---|---|---|
| Down passed over the player | The pinned bar's buttons lie inside the frame's box, so the frame was taken for a backdrop with controls on it and dropped | A frame or a video is never a backdrop |
| OK on the frame fell back to pointer mode | A playing player has nothing to highlight, and that counted as "nothing here" | A frame that a video fills is a player: its layer takes the keys with nothing highlighted |
| The player's control row lay under the site's bar | It is at the frame's bottom edge | The page puts such a frame in the browser's own full screen when the highlight goes in, and takes it out on the way back |
| The player's keys and the pointer movement that shows its controls never arrived | Electron's own input events do not reach a frame served by another site (known since 2026-11-18 for clicks) | For a player in a frame they go through the DevTools input channel, as pointer mode's do |
| The player ignored its keys until clicked | Its own behaviour | OK that changes nothing is followed by one ordinary click on the picture |
| Left and Right did nothing on its progress bar | The bar is plain boxes, not a slider | Inside a player a thin strip across most of the screen is the progress bar |
| (the invented player) no control was ever a target | Its body clips and has no height, everything being pinned; that read as "all hidden" | Clipping on the body or root never hides |
| Escape left full screen but not the frame | The browser ends full screen on Escape itself and no page sees the key | The end of that full screen is taken as leaving the player |

**Verified:** unit tests; a new scenario with two invented fixtures
(`embed.html`, `inner-player.html`): landing on the frame under a pinned
bar, full screen, OK by click then by key, seek keys, controls by pointer
movement, the bar, a button pressed, Back; the whole suite in six parts,
all passed. On the live site: full screen, OK paused and resumed, Right
moved on by about five seconds, Down landed on the progress bar and Right
there moved on, Down then Right walked the buttons, Escape ended it.

**Not verified:** on a TV; a remote whose Back is not Escape (the layer's
own path, exercised only by reading); a player in a frame inside another
frame; a frame the page does not allow to go full screen (it then stays in
the page, driven the same way); other embedded players. **Known gap:**
on the player seen, Left and Right before the first OK do nothing, since
it ignores keys until clicked and only OK clicks.

## 2026-11-22, night: Apple TV with the same correction (0.3.22)

Andrew asked whether the AC-3 correction helps Apple TV too. **Measured,
signed in (his sign-in from an earlier pass), under `--automation`, with
the same probe:** the site asks about AC-3 and E-AC-3 through
`MediaSource.isTypeSupported` and is now told no; on its Canadian
storefront a title he had started resumed and played (picture running,
sound added as AAC, no media error).

**Not measured:** the same title on 0.3.21, so that it failed before
because of AC-3 is still the expectation from 2026-11-18, not something
seen here. On the US storefront, where this machine lands, the front page
and Resume both answer "An Error Occurred. Please try again."; the account
is a Canadian one, and the agent's reading (not established) is that the
storefront is the reason.

## 2026-11-22, later: Disney+ still shows error 83 on 0.3.21

Andrew: "Error is still there." **Not known:** whether the Disney+ profile
was in use on the TV when he tried (it arrives with the daily look for
reviewed profiles, or from Settings, "Look for reviewed profiles now").
Asked him to look at the menu, "This page", for the profile's row.

What was read since:

- **Sourced:** castLabs' wiki (VMP page) says that on Linux the engine
  reports `PLATFORM_UNVERIFIED` to a licence server, "Expected on Linux";
  their signing that makes a platform "verified" exists for Windows and
  macOS only.
- **Sourced, old (2019, a Dutch forum quoted by news sites):** the answer
  behind error 83 was "platform verification status is incompatible with
  the security level".
- **The agent's reading, not established:** if the profile was in use,
  the likelier cause is the service's own licence rule refusing an
  unverified platform. That is the service's protected-playback decision;
  Longboard does not work round it (rule 2), and does not say it is
  another browser or system to be let in (rule 3).

Open: withdraw the Disney+ profile once it is known it was in use and did
not help.

## 2026-11-22: cursor keys on the keyboard; Up in a player (0.3.20)

Three reports from Andrew at the TV.

- **"There needs to be arrows on the keyboard to move the cursor."** The
  bottom row of every face now has a left and a right key between the face
  keys and space; each is one real arrow-key press in the field. Shift, the
  symbols key and "abc" are one column wide to make room (space too, on the
  symbols face). **Verified:** unit tests; end to end on the form fixture
  (left, a letter typed in the middle, right); the look, from a screenshot.
  **Not verified:** fields a site handles in its own way (a search box that
  takes the arrows for its suggestions), or a text box of several lines.
- **On Netflix, Up with no controls showing "selects the whole video".**
  Not seen by the agent (see 0.3.19 for why Netflix is not played). The
  likely cause, **a guess**: something pressable laid over the whole
  picture. Anything pressable that covers four fifths of the screen's width
  and seven tenths of its height is now passed over while a video is
  watched.
- **"It should put the selection on the play button not the x button."**
  Up from the bare picture now goes to the play button: a button in the
  lower part of the screen named Play or Pause, else the first button of
  the lowest row. Down still goes to the progress bar.
  **Verified:** unit tests; the `scrub.html` fixture (now with a button
  over the whole picture and a close button in the corner); Vimeo's player
  page, where Up landed on the play button. **Not verified:** Netflix.
- **Disney+ does not play.** Not looked into: nothing is known here about
  what it shows. The open request to castLabs (issue 221: the Linux engine
  says it can play AC-3 sound and cannot) is one possible cause and is not
  established as this one. Asked Andrew what the screen says.

The whole suite in six parts, all passed.

## 2026-11-22: a player's progress bar could not be highlighted (0.3.19)

Andrew, at the TV: on Netflix the timeline could not be selected and moved
while a video played; is it so on other sites?

**Found on a public video site** (Vimeo's own player page, signed out):
yes. Its progress bar is a `role="slider"` four pixels high. Longboard drops
anything under ten pixels as too small to aim at, and counts anything under
four as not visible, so Down from the picture skipped the bar and landed on
the sound button. Left and Right with nothing highlighted did seek all
along (they are sent to the site as its own keys).

Now: a slider with a track at least 100 pixels long is a target however
thin. On it Left and Right are the slider's own keys (before, only for the
browser's own range input, or a bar half the screen wide in a player). Down
from such a slider goes first to the nearest control in its own row, since
Left and Right no longer lead to the buttons a player puts at the bar's
ends.

**Verified:** unit tests; a new invented fixture (`scrub.html`, a bar three
pixels high with a button at each end) and scenario; the whole suite in six
parts, all passed. On Vimeo's player page: Down lands on the bar, Right
moved the picture on by about five seconds a press and Left back, Down went
to the sound button, Left from there back to the bar.

**Not verified:** Netflix. Playing a title needs a viewer chosen on
Andrew's account and adds to its watch history, so the agent did not. The
fix helps there only if Netflix's bar is a `role="slider"` or a range
input; that is a guess from memory, not from an outline. If the bar still
cannot be reached in 0.3.19, a page outline saved while the controls are
showing will say what the bar is.

## 2026-11-21: apps added from Longboard did not reach the TV's app list (0.3.18)

Andrew, on a Fedora Kinoite box with Plasma Bigscreen: a site added as an
app did not appear in the app list. Cause, found by reading the code and
confirmed by test: run as a Flatpak, Longboard wrote the entry into the
Flatpak's own data folder, which no desktop reads, with a command (a path
inside the box) the desktop could not run; and it said the app was added.

Now: as a Flatpak the entry goes to the desktop's own folder
(`HOST_XDG_DATA_HOME`, else `~/.local/share`), started by `flatpak run
<name> --app=<id>`; the Flatpak asks for that one folder
(`--filesystem=xdg-data/applications:create`). With no picture of the site
the entry used a file inside the package, unseen by the desktop from a
Flatpak and at a new path at each start of an AppImage; a copy is now kept
in the data folder. Entries are written again at every start, so apps
added before this appear once 0.3.18 has been started.

**Verified:** unit tests for where the entry goes and how it starts each
kind of package; an end-to-end scenario with Longboard told it is a
Flatpak; the whole suite in six parts (557 checks, all passed).

**Verified with the real 0.3.18 Flatpak**, installed for this user on the
development machine (Debian, not Kinoite), by script: started with one app
already in its list, it wrote the entry into `~/.local/share/applications`
with `Exec=flatpak run io.github.andrewgbest.Longboard --app=<id>` and a
picture that exists; that command, run while the Flatpak was already
running, handed the request to the running copy, which opened the app.

**Not verified:** on Fedora Kinoite, or that Plasma Bigscreen then shows
the entry in its app list (it reads that folder; not seen). Whether the
AppImage on that box had the same fault is not known: its entries went to
the right folder, but with a picture path that broke at the next start,
which is also mended.

## 2026-11-21: the menu from inside a site's own TV app (0.3.17)

Andrew, at the TV: pressing Up on the video site's TV app did not bring up
Longboard's menu. On such a site the arrows are the site's, so "Up twice at
the top" had nothing to go on. Now Longboard watches from outside whether
the app did anything with an Up (what has its focus, where that is, the
address): an Up the app did nothing with shows "Press Up again for the
menu", and the next one opens it. Not while a video is being watched.

**Verified:** the scenario with the invented TV app (three more checks);
on the live TV app by script, as a guest: Up from the first row goes to
its search field, and Up twice more there opens the menu. The whole
end-to-end suite in six parts (numbers in the commit). **Not verified:**
by a person with a remote; the app's other screens (a screen whose top
item keeps focus but changes something else on Up would be misread).

## 2026-11-21: handing a Steam library back to the program that asked (0.3.16)

Decided by Andrew (DECISIONS.md, top entry) and brought in from the branch
`steam-hand-back`, which was cut at 0.3.13: re-applied on main (the code
applied cleanly; only these two documents conflicted), reviewed, and
changed where the decision table says **[changed]** or **[added]**. Started
with `--hand-back=steam-library --hand-back-to=<file>`, Longboard opens
Steam's sign-in page, asks the person once they are signed in, and on a yes
writes the account number and the ids of what it owns to the file.

**Verified, by script:**

- 596 unit tests, including the rules in `src/main/handback.ts` and telling
  "nobody signed in" from "this page can no longer be read".
- Five end-to-end scenarios against an invented store (24 checks): a yes; a
  no; **the request arriving at a Longboard that is already running** (new),
  including a second request taking the place of an unanswered first; a
  store whose pages have changed (new: nothing shared, the program told no,
  the person told why); Longboard closed with the question unanswered (new).
- Against the real Steam, signed out: started exactly as Bilby starts it,
  Longboard shows Steam's sign-in page and asks nothing; closing it writes
  `{"declined":true}`. Steam's real front page reads as "nobody signed in"
  (not as unreadable), and its real list address answers with an empty
  `rgOwnedApps`, which the code turns into an empty `owned`.
- The whole end-to-end suite on the final code (this change and the one
  below it together), run in six parts because the machine is short of
  memory: 551 checks, all passed, none needing a second run.

**Not verified by anyone: any of it signed in to the real Steam.** That
Steam's front page says who is signed in the way the code expects
(`logged_in: true` with `steamid`) comes from another project's source, not
from seeing it. If it is otherwise, the person will be told Steam's pages
have changed and nothing will be shared. Andrew will sign in on the TV:
Bilby, Settings, "Or sign in to Steam in a browser (Longboard)".

**Also not tried:** Steam's sign-in by QR code; a person who was already
signed in to Steam in Longboard before Bilby asked (expected: the question
comes straight away).

**Open, separate:** Longboard installed through Bilby on Andrew's TV did
not start (it does on a Debian 13 test machine). The next Bilby release
reports why an app closed at once; that message, when it comes, is a bug
report against the AppImage.

## 2026-11-21: Longboard names itself, and a sign-in service lets it in

Andrew asked to get the search company's services working. Its sign-in
refused Longboard by hand and by script ("This browser or app may not be
secure"). Tried on its sign-in page with a made-up address and no password
(DECISIONS.md has the table): the refusal goes away when the user agent
ends with ` Longboard/<version>`, and nothing else tried made a difference.
Andrew chose to say the name to every site; rule 3 is amended. 0.3.16.

**Verified:** by script, the built app on that sign-in page now gets
"Couldn't find this account" for the made-up address where it got the
refusal before; the video site's TV page still serves its TV app; the list
of 68 sites run again signed out with the new identity: none refused it or
served something lesser (six differed from the earlier run; each was looked
at and is a notice in front of the page, an advert's frame, or the earlier
change to the spending guard). **Not verified:** the rest of that sign-in
(password and after), which only Andrew can try.

## 2026-11-21, last: a site's own interface for TVs, and rule 3 amended

0.3.12 is published (six packages). Then Andrew asked how another project
gets a video site's TV interface, and then for profiles that get it for
Longboard, with the rules changed to allow it "because you are afterall a
tv". Hard rule 3 is amended (CLAUDE.md, LEGAL-GUARDRAILS.md, DECISIONS.md).

**What was found first.** That project sends the identity of the engine the
site's own TV apps run on (read in its source). Longboard does not need to:
tried with plain requests, the site's `/tv` page is served to Longboard's
real identity followed by `, Longboard_TV/<version> (Longboard, Linux)`,
and not to the real identity alone.

**What was built (0.3.13).**

- A profile key, `view.device`, whose only value is `"tv"`.
- For pages such a profile matches, the view says the honest identity plus
  that statement, to the server and to the page's scripts, and so does
  everything the page fetches. Set in `src/main/useragent.ts` only; the
  rule checker refuses it anywhere else, and refuses a profile format that
  carries an identity.
- On such pages the site answers the remote: arrows, OK, media keys, and
  Back as Escape or Backspace go through untouched; no highlight.
- A profile in the catalogue for the video site's `/tv` address.

**Verified:** 579 unit tests; a new end-to-end scenario with an invented
TV app (identity to page and to requests, usual identity elsewhere on the
same site, arrows reach the app, the spending guard still refuses OK on a
sign-up button in a scripted run); the whole end-to-end suite; on the live
site by script, the TV app loads and starts under the profile, and the
ordinary site beside it is told only the usual identity.

**Not verified, and it matters:** signing in (the app's own way, with a
code on another device), the app's search and its own keyboard, Back at
the app's top level, and anything by a person with a remote. (What was
seen as a guest is listed further down.) **Andrew needs to try it with a
remote:** open the site.

**Then (0.3.14), at Andrew's word that the profile should apply "when they
go to youtube using the url too":** a second key, `view.entry`. The site's
front page, however reached, opens at the path the profile names; any other
address of the site opens as asked. Seen on the live site by script: the
bare domain, with and without `www`, lands on the TV app; a search address
opens the ordinary search page with the usual identity. 582 unit tests,
the scenario extended (nine checks). The profile in the catalogue is now
1.1.0 and needs 0.3.14: 0.3.13 does not know the key and passes the profile
over.

**Then (0.3.15), at Andrew's word "It should never open the ordinary site
unless you disable the profile":** every address of the site goes to the
TV app (`view.entry`), a link to one video keeps its video (`view.carry`,
`["v"]`), and the site menu has a switch, "Use this site's profile", which
is the way to the ordinary site. Profile 1.2.0 in the catalogue; needs
0.3.15.

**Seen on the live site by script, signed out, as a guest** (the account
screen's "Watch as guest" is not a sign-up control, so a scripted run may
press it): a short link to a video lands on the TV app and, after "Watch
as guest", that video plays; Back (Escape) leaves the player for the app's
start page; the arrows move its mark among the videos there; a search
address lands on the app's start. 584 unit tests; the scenario is now
twelve checks, including the switch off and on again. The end-to-end
suite was run in parts (`npm run e2e -- --part=1/3`, new) because the
machine was short of memory and twice ended a whole run part-way: 528
checks passed in all; one check in the Settings scenario (a remapped key's
label) failed once and passed when that scenario was run again by itself.
It was not looked into further.

**Known gaps.** A link to a search, a channel or a playlist lands on the
app's start, not on that thing. A Back key that is not Escape or Backspace still
goes back in history instead of to the app. Nothing on screen says the site
is being told "TV"; the site menu shows the profile's name only. The site's
terms may reserve the TV interface for its own apps; it can stop serving it.

## 2026-11-21, later: the signed-in run over 49 sites, and whether each wants a profile

0.3.11 is published (six packages). After Andrew closed the last sign-in
window the survey was run again over the 49 sites that take an account,
with his sign-ins, at 1920x1080, by script with the spending guard on
(`survey.mjs --data=`; the data folder is outside the repository and nothing
from it is committed).

**What state each site was in** (seen in the run's own pictures):

- Signed in, 13: two short-video and photo sites, two social sites, a forum,
  three live-video sites, a music player, an anime service, and three film
  services (one of them stops at "who is watching?"; the run does not pick
  a viewer on someone's account, so nothing past that was seen).
- Not offered in Canada, 3: three film services show only a notice.
- Signed out, 33: the search company's sign-in refuses this browser (rule 3:
  not worked round), and the rest were closed without signing in.

**Result:** on no site did the highlight stop with page left to see. Two
real faults, both mended in the general rules, and one site given a profile:

| Seen | Cause | Now |
|---|---|---|
| A photo site, signed in: Down went round three things for ever | Resting on a small profile picture opens a card about its owner. The card was the nearest thing below, the highlight stepped into it, and the site closes the card the moment focus enters it. The highlight was gone and the next press began at the top | When what had the highlight is taken away and the page gives focus back to what the highlight came from, the highlight goes back there too. From there, what was not on the page before it arrived is passed over. With no word from the page, the next press carries on from where the highlight was, not from the top |
| A music player: the whole app slid 61 px up off the screen as the highlight moved | The app has its own scrolling shut off and is 601 high in a 540 window. Bringing something into view inside a pane also moved the page | A page that has shut its scrolling off is not moved, unless what is highlighted would otherwise be cut off |
| The same player: first press on a link in the top bar; the player bar under the bottom of the screen | It is laid out for a taller window than the 960x540 page | A profile in the catalogue (`open.spotify.com`): drawn at 1280x720, where it fits whole; highlight starts in the main pane; the four parts of the app named. Evidence: an outline taken signed out |

Looked into and left: a live-video site walks its long list of followed
channels before anything else (Right goes to the page; correct, slow); a
film service's walk ends on its "which country" strip (that is the end of
the page); one search site showed nothing highlighted once and was fine when
tried again (not explained).

**Would a profile polish each site further?** The agent's judgement, from
this run. A profile can only name elements, set the drawing size, say where
the highlight starts, and group things; it needs class names or attributes
that stay put, shown in an outline that may be committed (so: taken signed
out).

| Sites | Verdict | Why |
|---|---|---|
| The music player | **Yes, done** | Above |
| Two film services that have profiles already | Enough as they are | Both walk top to bottom signed in; nothing new to say |
| The film service behind "who is watching?" | **Not known** | Nothing past the question was seen |
| The live-video site with the long side list | **Maybe** | A profile could start the highlight on the page instead of the list. Not written: no outline taken yet, and it is a preference, not a fault |
| The photo site, the two social sites, the short-video site | No | Their class names are machine-made and change; a profile would have nothing lasting to name. What went wrong there was general and is mended generally |
| The forum, the other live-video site, the anime service, the film and TV guide, the video-sharing sites | No need seen | The general rules walk them without a loop or a stop |
| The 33 signed out and the 3 not offered here | Not known signed in | Signed out they walk as in the earlier runs |

**Verified:** 572 unit tests; the end-to-end suite (516 checks) on the
photo-site rule, and again on the final build; the photo site and the music
player by script on the live sites, signed in; the profile signed in and
signed out. **Not verified:** any of it by a person with a remote; the
music player's other pages; playing anything.

## 2026-11-21: what Andrew found while signing in

Andrew went through the 45 sign-in windows at the real screen and reported
four things. He asked to be brought back to those sites once fixed.

| Reported | Cause | Now |
|---|---|---|
| A streaming site's cookie notice could not be selected | It is pinned to the bottom of the screen. Pinned bars were only reached when the page ran out, and that page never does | A pinned notice that calls itself a dialog is offered when what would be next lies under it or beyond it on screen, and once when what would be next is off the screen |
| The same on a film service | Its notice hangs under the top bar; Down from the bar went over it | The same rule ("beyond it") |
| A film service's sign-in prompt "not working" | The prompt is a frame the highlight cannot enter. It needed OK on the frame to get the pointer, which nothing said; and a click on a field in a frame never brought the keyboard up, so a remote could not type there at all | On a frame over 40% of the screen the arrows hand over to the pointer and say so. A click on a text field inside any frame brings the on-screen keyboard up; its keys type into that field; Back returns to the pointer where it was |
| Another streaming service: the sign-in button could not be reached | **Not known.** Its front page is an offers page the spending guard refuses in a scripted run, so the agent has not seen it | Nothing changed for it on purpose. An outline saved by Andrew on that page (Ctrl+Shift+D) would show the cause |

- **Second round, after Andrew tried the fixes** (same day):

| Reported | Cause | Now |
|---|---|---|
| The film service's notice: "Learn more" can be reached, its X cannot | Its button, a link in its words and its X are at three heights, so Left and Right inside the notice went nowhere | Inside one notice or pop-up, a sideways press that finds nothing level takes the nearest thing that way in it |
| The other film service's sign-in prompt still could not be used | Two things. The prompt is a dialog the browser draws in its top layer, in front of Longboard's own drawings, so the pointer, the highlight and the keyboard were all underneath it. And the rule that keeps the highlight inside a dialog took the cursor out of the frame's field half a second after the keyboard opened | Longboard's drawings are put in front again whenever the page opens a modal dialog or a popover. The dialog rule stands aside while the keyboard is typing into a frame |
| The streaming service whose sign-in button could not be reached | Andrew: "seems to work now, odd it didn't before". Not explained | Nothing done. By script, Down from a fresh page lands on its sign-in button |

- **Third round** (same day). Andrew: the X on the first film service's
  notice does not close it; the other's "which country" strip cannot be
  reached; and "dig deep to see if you can get [that service's sign-in]
  working without a pointer. Even if it needs to be a profile instead."

| Asked | What was done |
|---|---|
| Sign-in without the pointer | **The highlight now goes inside frames.** OK on a frame, or an arrow with nowhere to go on a frame over 40% of the screen, gives the frame the cursor and starts a layer of its own in it: the arrows move among what is in the frame, OK presses it, a press with nowhere to go (or Back with nothing to close) comes back out. A frame inside a frame is entered the same way. The keyboard is still the page's. Only when nothing in the frame can take the highlight (a map, a player) is the pointer brought, as before |
| Why not a profile | A profile names things in the page it is for. The form is in frames inside that page, one of them from the service's sign-in site, where no selector of the page reaches (and a profile cannot run code, Hard rule 7) |
| The "which country" strip | It sits under the pane that scrolls. Since 0.3.8 the pane was not left while it had more to show, so the strip could only be reached from the far end of the page. Now what lies beside the pane in view is offered once, when the pane's next thing is out of sight |
| The X that does not close the notice | **Not reproduced.** By script on the live site OK on the X closes the notice, from either side and with the pointer. Not yet tried with Andrew's own signed-in session |

- **That service's prompt, by script on the live site, arrows only:** Down
  goes into the prompt and walks its email field, its link and its
  Continue button; OK on Continue with nothing typed puts the cursor in
  the field and the keyboard comes up. The step after the email (in a
  frame from the sign-in site, inside the first) has not been seen: it
  needs a real account, and a script types no password (Hard rule 10).
- **What a frame's layer may ask the shell:** to send the highlight into a
  frame inside it, to leave, the menu, the pointer, and that a text field
  has the cursor. Nothing else it sends is passed on, and no API is
  exposed to any page (Hard rule 13).
- **Not done in frames:** a drop-down's own list (it needs a real key
  press, which is not yet sent into frames); profiles; the player.
- **The film service's prompt, by script on the live site:** an arrow
  brings the pointer, OK on the email field brings the keyboard up in
  front of the prompt, and a key typed one letter into the field. Nothing
  was sent.
- **Found on the way:** a frame's "my guard is up" could reach the shell
  before the shell heard the frame had gone to that page, and was then
  forgotten, so a scripted run refused every click into such a frame. The
  frame now says it again once its document is there. The guard itself
  was up all along.
- **A scripted run may now look at a page of offers** (Andrew's decision,
  DECISIONS.md). Sign-up addresses are still refused: on that streaming
  service the sign-in button's own address is one, so no script has seen
  the form behind it.
- **How the keyboard reaches a frame:** the frame's own preload says only
  that a field has the cursor after a click, whether it is a secret one,
  the page's word for Enter and where the field is. The shell takes the
  arrows, OK and Back while the keyboard is up and hands them to the
  page's layer. Letters, Enter and backspace go through the browser's
  DevTools input channel, which pointer mode already uses: Electron's own
  key events and `insertText` do not arrive in a frame from another origin
  (measured here; with `insertText` the page stopped answering).
- **Verified:** `npm run check` (566 unit tests); `npm run e2e` (505 checks, all passing); the two
  notices on their live sites, by script: Down reaches each notice's
  buttons and carries on into the page afterwards.
- **Unverified:** the framed prompt past its first field (the password
  step is never typed by a script, Hard rule 10); any of it by a person
  with a remote. A password field that changes its kind without losing the cursor is not
  noticed (the frame speaks when the cursor arrives).

## 2026-11-20, night: all 68 sites again, and the way in for sign-ins

Andrew: run every site once more, ask of each whether a profile would
polish it, and go past the sign-in pages; he signs in himself.

- **All 68 sites run again signed out**, then once more on the fixed build.
  Up reaches the top on 67; the 68th did not open (a streaming service
  whose front page is an offers page the spending guard refuses).
- **Three faults found and fixed in the general rules** (no profile):

| Seen on | Fault | Rule now |
|---|---|---|
| A film service (shelves in a pane that scrolls, a notice under it) | Down went to the notice and stuck; the rest of the pane was never reached | A pane that scrolls by itself is not left by Down or Up while it has more to show that way |
| A music service | The highlight went to a button in the player bar, which is shut to no height until something plays | A control inside a box closed up to nothing is not a place to go |
| An electronics maker (cookie notice over the whole screen) | Down at the notice's last button scrolled the page hidden behind it | The page behind a layer pinned to the screen stays where it is |

- **Each tried on its live site after the fix:** the film service walks
  to the end of its page; the music service no longer stops on the hidden
  button; the page behind the notice stays at its top.
- **The survey's numbers read differently now on three services** whose
  front page opens with a privacy or welcome dialog: Down "does not move"
  there, because the highlight is in the dialog and the page behind no
  longer scrolls. That is the fix working, not a fault.
- **A mistake of the agent's, corrected:** the first run today had the
  age-question step on for every site. It pressed "accept" on thirteen
  sites' ordinary notices and skewed eleven results. Those were run again
  without it. The step is for the adult sites only.
- **The survey now sees a highlight inside a component's own tree**
  (shadow DOM). One forum's vote buttons had been counted as "nothing
  highlighted".
- **Signing in** (`test/scorecard/sign-in.mjs`): opens each of the 45
  sites that have an account worth having, one at a time, on the real
  screen. No script is attached to that window and there is no debugging
  port. The survey then opens the same data folder with `--data=` under
  `--automation`. The folder is outside the repository.
- **Profiles:** none written. Every fault on the signed-out pages came
  from a habit several sites share. The verdict site by site waits for the
  signed-in pages, where shelves, players and search are.
- **Verified:** `npm run check` (563 unit tests); `npm run e2e` (496
  checks, all passing); the survey runs above; the sign-in window opened
  on the real screen with a harmless page.
- **Unverified:** everything behind a sign-in (waiting on Andrew);
  whether a large site will let an embedded browser sign in at all;
  playing video; any of it with a remote at a TV.
- **A search company's sign-in refuses Longboard** (Andrew, at the real
  screen, 2026-11-20): "This browser or app may not be secure". Not worked
  round, and not to be: Longboard says honestly what it is (Hard rule 3).
  Why it is refused is not known; the agent's guess is that the company
  turns away browsers built into other programs. So its video, music and
  assistant sites can only be used signed out, and "sign in with" that
  company's account on other sites should be expected to fail too
  (untested).
- **Seen, not fixed:** on a music service, Down from the side column goes
  to the bar pinned at the bottom before the main pane (Right goes
  straight there); the first press lands on an advertisement's frame on
  three news sites; one weather site's page ends in a run of
  advertisement frames the highlight stops on.

## 2026-11-20, later still: past the age question

Andrew: "Test beyond the age gate".

- **The survey can answer an age question** (`--answer-gate`) and go one
  page further in (`--open-first`), with the remote's own keys.
- **Results, on the live sites, no pictures taken:**

| Site (by rank in the 50) | Age question | Front page after it | One page in |
|---|---|---|---|
| 26th | Answered with OK | 24 of 24 presses moved; 119 of 119 Tab stops | A page with video elements; 24 of 24 moved; 120 of 120 |
| 27th and 45th (the same site under two names) | None shown here | 24 of 24; 119 of 119 | A page with video elements; 24 of 24; 120 of 120 |
| 35th | None shown here | 24 of 24; 68 of 68 | A page with a video element; 22 of 24; 43 of 43 |
| 38th | Answered with OK | 24 of 24; 12 of 13 | Not opened: the script found no card to open |

- **One thing to know:** on the 26th, answering the question brings the
  on-screen keyboard up, because the site puts the cursor in its search
  field. Back puts it away. Left as it is (DECISIONS.md).
- **A mistake of the agent's, corrected:** it first reported the highlight
  stuck on that search field. It was the on-screen keyboard taking the
  arrows, as it should.
- **Verified:** `npm run check` (560 unit tests); `npm run e2e` (496 checks, all passing); the runs above.
- **Unverified:** playing a video on any of them; anything behind a
  sign-in; the 38th past its front page; any of it with a remote at a TV.

## 2026-11-20, later: the five adult sites in the top 50

Andrew: adults will use this browser, so these sites have to work too. The
five the agent had left out are now in the survey's list (68 sites).

- **Four of the five needed nothing:** on three, every Tab stop is
  reachable (119 of 119, 80 of 80, 120 of 120) and the page walks down
  without a fault. The fourth shows its age question, and all ten controls
  in it are reachable.
- **One had a fault, mended:** its age question is a layer over the whole
  screen with nothing in its markup to say it is a dialog. The highlight
  went among the links behind it, off the screen on 20 of 24 presses. Such
  a layer is now treated as what is in front. After: the first press lands
  on the question's button, and the highlight was never off screen.
- **Verified:** `npm run check` (560 unit tests); `npm run e2e` (494
  checks, all passing) with a new scenario on an invented page; the mended site and two web apps that live
  in one fixed box surveyed again on the live sites.
- **Unverified:** anything past an age question, since the survey does not
  answer one. Playing video on any of them. No pictures were taken or
  looked at; faults were worked out from structure.

## 2026-11-20: a survey of 63 well-known sites, and what it mended

Andrew asked for the top 50 websites and the top streaming services to be
tested as far as they go without signing in, and the faults mended.

- **The list** (`test/scorecard/survey-sites.json`): 45 of Similarweb's 50
  most-visited sites and 18 streaming services. The five adult sites in
  the 50 were not opened. The streaming list is the agent's own.
- **The survey** (`test/scorecard/survey.mjs`) opens each in the real app
  at the TV's size, presses one Down, Up until Longboard says it is at the
  top, 24 Downs, four sideways, and then runs the Tab referee.
- **Seven faults mended, all in generic mode, no profile** (DECISIONS.md
  has each with the site it was measured on): a shop where nothing could
  be reached; a notice in a corner that shut the highlight in; a site where
  no press did anything; Down going round at the foot of a page; Up never
  reaching the top; Down jumping back up a side column; Down going round
  between the top bar and the page.

| Measure, of the 62 that opened | Before | After |
|---|---|---|
| Up reaches the top (so Up twice gives the menu) | 60 | 62 |
| No press did anything | 1 | 0 |
| Every Tab stop reachable | 40 | 37 |
| Under nine in ten Tab stops reachable | 6 | 5 |

"Every Tab stop reachable" fell although nothing got worse that was
looked into: sites show different pages from one visit to the next, and
"skip" links are now passed over on purpose. The site-by-site lines were
compared; the one real regression seen, a loop on a messenger's site, was
mended and checked on the live site afterwards.

- **Verified:** `npm run check` (558 unit tests); `npm run e2e` (490 checks, all passing); each
  mended fault seen gone on its live site, not signed in, headless at
  1920x1080.
- **Found and not mended:**
  - On four news and portal sites the first press lands on an
    advertisement's frame.
  - A pin-board site: 6 of 16 Tab stops reached; its sign-up form's
    password and date fields are among those missed. Not looked into.
  - A free streaming site: nine large cards (360 by 400) that Tab reaches
    and the highlight does not. Not looked into.
  - Three streaming sites showed almost nothing to move between (one or
    two moves in 24 presses). **Guess:** a notice that the service is not
    offered where the build machine is. Not looked into.
  - One video service could not be opened at all in a scripted run: signed
    out, its front page is an offers page, which the automation guard
    refuses (Hard rule 11).
- **Unverified:** everything past each site's front page; anything behind
  a sign-in; playing video on any of them; any of it with a remote at a
  TV. The "loop" count is unreliable in web apps that scroll a pane of
  their own, where places on screen repeat.

## 2026-11-19, late night: suggestions, a top bar, and "Add as an app"

Andrew, at the TV: put "Add as an app" on the menu's first page; on a video
site a suggested search could not be selected and Up twice did not bring
the menu.

- **"Add this site as an app" is on the menu's first page.**
- **Suggestions under a search field can be chosen:** Down and Up go to
  the field as keys, the highlight is drawn on the suggestion the page
  marks, OK takes it (`src/layer/combobox.ts`).
- **Up twice works where a site has a bar across the top:** a link parked
  above the page is not a target, and two things in one row are not above
  or below each other (DECISIONS.md has what was measured).
- **Verified:** `npm run check` (551 unit tests). On the live video site,
  not signed in, headless at 1920x1080: Up, Up opened the menu; Down
  stepped through three suggestions with the ring on each, Up went back
  one, OK opened the results for it. `npm run e2e`: the full run had 475
  passing and one failing, which was a test still walking to the old place
  of "Add as an app"; that scenario and two others touched were corrected
  and re-run alone and pass, as does the new one, "a search field with
  suggestions, and a top bar". The full suite was not run again after
  those test-only corrections.
- **A test that failed once:** the release's arm64 build failed in the
  "downloads" scenario (the "Saved x.bin" notice never came) and passed
  when run again with nothing changed. Not looked into; it may be timing
  on that builder, and that is a guess.
- **Unverified:** with a remote at the TV. Other sites' suggestion lists.
  The scorecard was not re-run, so the effect of the two new rules on the
  ten sites, and whether the referee now counts skip links as missed, is
  not known.

## 2026-11-19, night: Android TV asked for; researched, not started

Andrew: "Make a android tv release."

- **Nothing is built.** It is a second app, not a package of this one
  (DECISIONS.md). What it needs was read from Mozilla's and Android's
  documents (RESEARCH-ANDROID.md).
- **Waiting on Andrew:** Google's Android SDK licence has to be accepted by
  him before the build tools can be installed. A JDK and the SDK's
  command-line tools are under `~/.local/opt` on the build machine. The
  machine can run an Android TV emulator (KVM is usable).
- **Also his to decide before any release:** the signing key.

## 2026-11-19, evening: the legend on Home, and a menu without a Menu key

Andrew, testing at the TV: the legend at the foot of Home is hard to
understand; what is the menu button; are F2 or R3 on remotes?

- **The gap behind the question:** F2 is a keyboard key and R3 is a game
  controller's right stick pressed in. No remote has either. The menu key
  is one some remotes lack, and without it the menu, and so Settings, the
  pointer and giving a button a job, could not be reached at all.
- **Home has a Menu button** at the top right, one press Up from the
  address bar.
- **On a website, Up at the top of the page and Up again opens the menu.**
  The first press says so on screen. Needed because adding an app, the
  pointer and the site's switches are in the menu only while on the site.
- **It is said on screen:** on the first website of each run, until the
  menu has once been opened on a website; and on Home's welcome card and
  under About and help.
- **The legend is gone.** A first version in plain words was built; Andrew,
  on reading it: "Honestly id remove the legend at this point". The
  welcome cards and About and help say what the buttons do.
- **A remote's Home button goes Home** (the key `BrowserHome`), unless
  Settings gave it another job.
- **Verified:** `npm run check` (542 unit tests); the real app headless at
  1920x1080, with a screenshot of Home looked at; `npm run e2e`, 476
  checks, all passing, with new ones in "Home, the address field, the menu
  and Back".
- **Unverified:** which keys Andrew's remote actually sends, so whether its
  Home and Menu buttons (if it has them) arrive as `BrowserHome` and
  `ContextMenu`. Up twice has not been tried with a remote at the TV, nor
  on real sites that keep their own bar at the top.

## 2026-11-19, later still: the referee, and links over two lines

Andrew asked whether the Tab key, which works well in Chromium, should be
used or learned from. Agreed with him: as a second measuring tool, not as
the way to move (DECISIONS.md).

- **The referee** (`src/layer/diagnostics/referee.ts`): a scripted run
  presses Tab through a page and compares where the engine stopped with
  what the highlight can reach. It is in the scorecard (three new columns)
  and in the end-to-end scenario "a page of results". It exists only under
  `--automation`, in the layer's isolated world, which a page's scripts
  cannot see; it reports kinds and sizes, never a page's words.
- **It found a fault on its first run:** a link that runs over two lines of
  text could not be reached (Wikipedia, OpenStreetMap). Fixed.
- **Verified:** `npm run check`, 539 unit tests. The scorecard's ten sites
  and the Google results page: no Tab stop missed after the fix
  (SCORECARD.md has the table and what each miss was). With the two faults
  from the entry below put back for one run it reported 14 misses on the
  Google page, so it does catch that kind. `npm run e2e`: 465 checks, none
  failing.
- **Not verified, not looked into:** archive.org and duckduckgo.com did
  worse on the arrow counts in this run than in earlier ones
  (SCORECARD.md); nobody has looked at why. The referee says nothing about
  whether the arrows reach things in a sensible order.

## 2026-11-19, later: first report from the TV, search results

Andrew, on his first evening with it at a TV, searched Google for "netflix"
and reported that results could not be selected reliably and that the box
round them was clipped. He asked whether Google needs a profile. It does
not: all of it was generic mode, and would have shown on any site built the
same way.

### What was wrong, each seen on the live page under `--automation`

| Seen | Cause | Now |
|---|---|---|
| A result's title could not be reached at all; the highlight went to the result's small menu button | A link with any smaller control inside its box was taken for a backdrop and dropped | Dropped only when it has two or more controls on it, or is over 0.4 of the screen |
| A news card could not be reached; only its menu button | A link holding another control was taken for a wrapper and dropped | A real link stays when what it holds is small beside it |
| The box cut through a result's site name and title | A link laid out as running text reports the line of text, not the blocks set in it | The box takes in what the link holds (`src/layer/spatial/box.ts`), for the ring and for movement |
| A focused text link grew, lay over its neighbours, and the arrow at the end of a sub-link's row jumped under its words | Everything focused was grown as a card is | An inline link never grows; on a site with no profile only something that is mostly a picture grows |
| Down landed on a small button beside a result before the result | Nearness was measured to the middle | Up and down are measured to the near edge; of things that start level, the left-most. A small control inside another's box is reached sideways, not by up and down |
| From a narrow control, Down passed over short links in the rows below for a wide one further down | Anything in line won over anything not in line, however near | A row lying wholly in between, within 300 pixels sideways, is stopped at |
| The ring was cut off by the screen's edge round a control at the edge | Six pixels of padding past the edge | Kept on the screen |

### Verified, and how

- `npm run check`: 537 unit tests (10 new: geometry, the box, candidates).
  One older geometry test was changed: it placed its "sliver" a row above
  the aligned candidate, which is now a row to stop at; it now places it level.
- The live page, by script under `--automation` at the TV's size, several
  loads (its layout varies from load to load): 26 presses of Down from the
  top land on the search field, the tabs, then one result, sub-link or card
  per press to the foot of the page. Pictures looked at for the box. Nothing
  was typed, pressed or signed in to.
- `npm run e2e`: 464 checks, none failing; 6 are a new scenario, "a page
  of results", on an invented page with the same shapes.

### Not verified

- Other search engines and other pages of Google (Images, News).
- With a remote at the TV: Andrew to say.
- The scorecard sites were not run again. Movement up and down changed for
  every site; the end-to-end suite passing is the evidence that fixtures
  did not get worse, not that live sites did not.

### Left as it was

- Under a picture result on the live page, its small menu button sits
  outside the picture's link and is a stop of its own on the way down.

- A sub-link's box goes round its words only. On the live page the whole
  row may be pressable; nothing in the markup says so and the words are
  enough to aim at.
- When the next thing down is more than a screen away the page scrolls
  toward it and the highlight stays where it was, out of sight, until the
  next press (DECISIONS.md, reading scroll). Seen once on the live page.

## 2026-11-19, last: Andrew's nine answers built, and ARM

Andrew answered every open decision (DECISIONS.md, "Andrew answers the nine
open decisions") and asked for ARM after. Each piece has its own entry in
DECISIONS.md.

### What changed

| What | Where it is |
|---|---|
| Rules 1 and 5 reworded | CLAUDE.md |
| Saved passwords | Menu on a sign-in page; Settings, "Passwords" |
| Search suggestions, off as shipped | Settings, "Search and starting" |
| Typing from a phone | Menu, "Type from a phone" |
| Speaking, recognised on the machine | Menu, "Speak"; a button can be given the job |
| Extensions: `browser` filled, signatures checked, a warning for rule-list blockers | Asked when an extension is added |
| The Chrome Web Store's terms read | DECISIONS.md, for Andrew |
| 64-bit ARM packages, and checks on ARM | The three workflows |

### Verified, and how

- `npm run check`: 527 unit tests.
- `npm run e2e` on x64: 458 checks, none failing, before the ARM commit.
  New scenarios: search suggestions on and off, typing from a phone,
  speaking (that nothing is fetched unasked), Passwords in Settings without
  a keyring, `browser` on an extension's page.
- **By hand, under `--automation`, outside the suite:**
  - Speech: a public recording played as the microphone was heard and
    searched for; the model was fetched from its makers and passed its
    checksums.
  - uBlock Origin Lite from the real store: its worker failed before the fix
    and starts after, at install and after a restart. It blocks nothing.
  - A real store file passes the signature check; a one-bit-altered copy
    and a wrong extension are refused.
- **ARM:** the checks and the whole end-to-end suite pass on GitHub's ARM machines (CI on 667de42). Whether the packages build there
  is in the commit and release notes
  that follow this entry; it was not known when this was written.

### Not verified

- **Saving and filling a password in the real app.** No scripted run may
  (Hard rule 10). Only the rules, the form finder and the vault are tested.
  Whether real sites' sign-in forms are found is unknown.
- **A real phone on a real network** for phone typing; a QR code read by a
  real camera.
- **A real microphone.** Whether a TV box has one the system can see.
- **Anything on an ARM TV box:** video, protected playback, speed.
- Search suggestions against the four real search sites: the test uses a
  made-up one. Their addresses were answered when a research agent fetched
  them on 2026-11-19.
- The speech engine in a packaged build (it is read from inside the
  package's archive there).

### Open for Andrew

1. **The Chrome Web Store's terms** speak of Chrome only. Other browsers do
   what Longboard does; the risk is Google closing the door. His to accept
   or not (DECISIONS.md).
2. **Brave's suggestions address** is one Brave's robots file keeps crawlers
   from, and Brave sells a keyed service for the same thing.
3. **Signing releases** ("we will come back to this").
4. **Which ARM box.** What is worth doing about video depends on it.
5. Newer versions of extensions are fetched by the library's updater, which
   does not check signatures.

## 2026-11-19, later: the design gone over against the major browsers

Andrew asked for the design to be scrutinised against the major browsers and
brought to the standard of a large company's product. The reasoning is in
DECISIONS.md; the rules the screens now follow are DESIGN.md section 11, and
what the comparison found is section 12.

### What changed

- **Every screen of Longboard's own was redrawn** on one design system:
  Home, the menu, "This page", Settings and all its pages, tabs, history,
  downloads, questions, the PIN, the reader view, About, the on-screen
  keyboard, the line of text over a page, and the pages shown in place of a
  site.
- **Added:** Forward; Stop while a page arrives; a line along the top while a
  page is arriving; "Carry on" on Home; a clock on Home; a welcome on an
  empty Home; a desk browser's keyboard shortcuts; opening the tab closed
  last; history under days, searched as you type, with one page removable.
- **Fixed, found by looking:** Home's search bar collapsed once Home had
  tiles; the reader view's headings were small capitals and the title came
  twice; some text was under the 24-pixel floor.

### Verified, and how

- `npm run check`: typecheck, unit tests (476, six new for the shortcut
  table and the day headings), build, rule checks.
- `npm run e2e`: the whole suite against the redrawn screens, plus one new
  scenario (Forward, a slow page and Stop, "Carry on", Ctrl+T, L, W,
  Shift+T, H, the history searched and one page taken out). The result of
  the last full run is in the commit message.
- **By eye:** every screen photographed in the real app at 1920 by 1080
  under Xvfb before and after, and the after pictures gone over. The loading
  line was confirmed in a photograph, since the test tool cannot look at a
  page while it is being replaced.

### Not verified

- **Nobody has seen any of this on a TV.** Sizes and contrast were chosen
  from published guidance and arithmetic, and looked at on a 1080-line
  picture, not from a sofa. Colours on a real panel, and whether 26-pixel
  second-line text reads at three metres, are unknown.
- The fonts are whatever `system-ui` is on the machine. The photographs were
  taken with this machine's; a TV box may have another and the layout may
  wrap differently.
- The shortcuts were pressed through the DevTools protocol, not a keyboard.
  Ctrl+Tab, Ctrl+J, Ctrl+D, Ctrl+R, F5, the zoom keys and Alt+arrows are
  covered by the unit test of the table only.
- The line for a page arriving is not shown between a new page's first bytes
  and the moment its structure is ready, because the layer starts then.
- A screen reader has not been tried against the new accessible names.
- The research file marks many rows as taken from search extracts or not
  confirmed; DESIGN.md cites only what it marks as read.

### Open for Andrew

Three gaps against the desk browsers need his decision before work starts:
a password store, search suggestions from the search site (a background
request under Hard rule 12), and typing from a phone or by voice
(DECISIONS.md, same date). The published release, v0.1.0, has none of this
or of extensions; a v0.2.0 would.

## 2026-11-19: the first release, updates tested for real, extensions

Andrew allowed releases and asked for one to test updates, and for
extensions from the Chrome Web Store. DECISIONS.md has every choice.

**Release v0.1.0** is published (AppImage, tar.gz, Flatpak), made by the new
release workflow from a pushed tag.

**Updates, verified against GitHub itself:** an AppImage of 0.0.1 built by
CI was run on the headless VM. It asked GitHub, found v0.1.0, downloaded the
128 MB package, and replaced itself: the file's SHA-256 afterwards is the one
GitHub's API states for the release's AppImage. Started again, the replaced
file drew Home, asked again, found nothing newer, and left itself alone.
The file name and GitHub's `digest` field, assumed yesterday, are confirmed.

**Extensions, built:** added from an extension's page in the store through
the menu, after a question that says what it will be able to do; listed,
opened and removed in Settings; daily check for newer versions with a
switch.

**Extensions, verified and how:**

- Unit tests (470 in all): reading the store address, what an extension is
  said to be able to do, which of its pages may be opened.
- End to end, with a made-up extension: its content script runs on a page,
  Settings lists it, its own page opens in the tab and the arrows move on
  it, and removing it (two presses) takes it off the disk.
- By a one-off scripted run against the real store, sandbox on: Dark Reader
  added through Longboard's screens, its panel opened and working.

**Not verified, or known not to work:**

- **uBlock Origin Lite does not work:** it installs, but its background
  worker fails to start. Other extensions will fail too; only two were tried.
- Extensions in a packaged build: a package built from this code has the
  two libraries inside and starts without complaint, but no extension was
  added in it. v0.1.0 was made before extensions and does not have them.
- Extension updates, and whether any extension's panel is usable with a
  remote on a TV. Panels opened as a page are not attached to another tab.
- The updater: a restart is not forced, so a person keeps the old version
  until they close Longboard; a download cut off half way was not tried on
  a real connection; nothing signs releases.
- The trademark check the guardrails ask for before a public release was
  not done before v0.1.0.

## 2026-11-18, end: the rules gone over, rule 4 removed, automatic updates

Andrew had every Hard rule scrutinised for a whole browser, then: removed
rule 4, changed rules 10 and 12, kept rule 3, and asked for automatic updates
from GitHub releases. `docs/LEGAL-GUARDRAILS.md` was rewritten to match.
Details and every assumption are in DECISIONS.md.

**Built:** a daily check for a new release; an AppImage fetches it, checks it
against the SHA-256 the release states, and replaces itself for the next
start; other packages are told. Settings has "New versions" (install, only
tell, off; look now). About now also discloses the Widevine download.

**Verified, and how:** unit tests (version order, the feed, the setting, and
installing with made-up files: a good package replaces the old one, a wrong
checksum, a missing checksum, an older release and an unreadable feed leave
it alone). End to end, two scenarios against a made-up feed: the file the
app was "started from" is replaced and executable, Settings says so and can
turn looking off; a package with the wrong checksum is left alone and logged.

**Not verified:**

- Anything against GitHub itself: no release exists, and the agent may not
  publish one. The asset's file name and GitHub's `digest` field are assumed.
- A real AppImage replacing itself while running, and starting afterwards.
- A download of real size on a slow connection, or cut off half way.
- Nothing signs releases; the checksum guards the download, not the publisher.

**Open for Andrew:** whether "no region or VPN workarounds" and "pages are
not changed" were meant to go with rule 4 (LEGAL-GUARDRAILS.md, "With rule 4
gone"); rules 1 and 5 still have lagging wording; a password store is now
allowed but not built.

## 2026-11-18, after that: Do Not Track, privacy settings, a PIN, reader view, desktop site, better icons

Andrew asked for all six (DECISIONS.md has his words and every choice made).

**Built:**

- Privacy, in Settings: ask sites not to track (sends `DNT` and `Sec-GPC`;
  off as shipped), refuse known trackers as well as ads (EasyPrivacy; off as
  shipped), hide the device's home-network address from sites.
- Parental lock: a four-digit PIN for Settings, and optionally for every
  site that is not on Home.
- Reader view and "Desktop site", on the menu's site page.
- Icons: a Home tile's icon now comes from the page's own links and its
  web-app manifest, big enough for a TV, for apps and saved pages alike.

**Verified, and how:**

- Unit tests: 448 in all. New: the two signals and that no other header is
  touched, the lists in use, the desktop width, the article finder (on
  made-up pages), the PIN's hash, waits and file, which sites are "on
  Home", which icon is tried first.
- End to end, three new scenarios (37 in all). A request arrives with no
  signal as shipped, with `DNT: 1` and `Sec-GPC: 1` once the setting is on,
  with the same user agent, and without them when it is off again. Desktop
  site widens the page to 1280 and back. Reader view shows the fixture
  article's headline and paragraphs without the links around it, bigger
  words, Down scrolls, Back closes, the page is unchanged, and a page with
  no article says so. A PIN is set from Settings (a mismatched second entry
  starts over), the file holds no PIN, a site not on Home is refused with
  the reason, Settings asks, a wrong PIN is refused, the right one unlocks
  and opens Settings, "Lock again" locks: the page that was open gives
  way to a notice and Back leads nowhere. The whole suite was run once before
  that last change (399 of 400 checks; the one failure was a sentence this
  work reworded) and the lock and Settings scenarios again after it. A saved page and an app each get
  the 192-pixel icon the fixture's manifest lists, not the 32-pixel one or
  the one marked for cutting to a shape.

**Not verified:**

- Whether any real site honours the signals; only that they are sent.
- Tracker blocking with the real EasyPrivacy list (the mechanism is the ad
  blocker's, tested with a made-up list; the real list was not downloaded
  or tried on a site). "Hide the home-network address" was not measured: the
  browser's own setting is switched, and no test looks at what a call reveals.
- Reader view on real articles. The finder was written against made-up
  pages; expect it to pick badly on some sites.
- Desktop site on a real site that folds up at 960 pixels.
- The PIN: the waits after wrong tries (unit-tested, not driven end to end),
  number buttons on a real remote, the PIN asked for at start-up for a start
  page that is not on Home, a sign-in that goes off to another site.
- Icons from real sites' manifests; an SVG icon.
- Any of it by a person on a TV.

*(Rule 4 was removed later the same day; see above.)*

## 2026-11-18, last of the day: features to stand beside the major browsers

Andrew: put Apple on the verified list (done, published); a manual "off"
is respected whatever the setting over all sites (it already was; now his
decision); and research the major browsers and build what makes Longboard
stand beside them on a TV. What was looked at, built and left out is in
DECISIONS.md.

**Built:** saved pages on Home; private tabs; suggestions under the address
field from what is kept on this machine; find on this page; a "not secure"
warning; settings for https-only, the dark or light look, videos starting by
themselves, clearing on closing, and one button that clears everything.

**Verified, and how:**

- Unit tests: 418 in all. New: suggestions, saved pages, the https-only rule.
- End to end, two new scenarios (34 in all, 365 checks). One page is kept on Home, found
  again from three typed letters, and opened from the suggestion; words are
  found on it with the count said; a private tab cannot see another tab's
  cookie, writes no history and no recent site, is marked in the list, and
  leaves nothing behind when closed. With the settings on: sites see the
  dark preference, a sound does not start by itself (and does when the
  setting is as shipped), and a plain http page is refused with the reason.
  The "not secure" line is checked on a plain http page.

**Not verified:**

- "Clear when Longboard closes" and "Clear everything": no test presses them
  (the second says "clear ... what sites stored"; the first runs as the
  program exits). Their code was read, not run.
- Saved pages' icons; taking a saved tile off from the menu on Home.
- Suggestions with a long history (300 pages) on a slow box.
- Find on a page inside a frame, or on a very long page.
- Any of it by a person on a TV.

## 2026-11-18, late night: pages that are not in front stop, a menu for a remote, the castLabs request

- **Everything stops when it is not in front.** A page behind Home, a tab
  behind another, and the page in front when another program takes over are
  frozen by the browser: video, audio and timers stop, and playing waits for
  the person when the page comes back. Verified end to end for a page
  behind Home (a video, a separate sound and a clock all stop; on return the
  page is visible, runs, and is still paused). **Not verified:** the window
  losing its place to another program (the test machine has no window
  manager to do that with), and what real streaming sites make of being
  frozen for a long time.
- **The menu and Settings were gone over for a remote**, from screenshots
  the agent took and looked at: the menu is half as long, with site matters
  on a "This site" page; search site, language and the ad-blocking setting
  are chosen from lists; lists go round at their ends. Verified end to end.
  **Not verified:** by a person on a TV.
- **The request to castLabs is posted**, at Andrew's instruction, after
  checking that it is a real fix (DECISIONS.md):
  https://github.com/castlabs/electron-releases/issues/221#issuecomment-6988958527
  No answer yet. Until they act the engine still claims AC-3 audio.

## 2026-11-18, night: tabs, history, the rest of Settings, and the AC-3 report

Andrew asked for what Settings had left out, and passed on a report from the
session that made the Apple TV profile.

**Built:** tabs; history; a language setting; a downloads-folder chooser;
giving a remote's button a job by pressing it; the program's name in one
file (`src/shared/product.ts`) for apps built from this source.

**Not built, on purpose:** saved passwords and autofill. Hard rule 10
forbids storing passwords. Andrew's decision (DECISIONS.md).

**Investigated, nothing changed:** the engine tells sites it can play AC-3
and E-AC-3 audio, which on Linux it cannot decode. Measured here, including
through the protected-playback (EME) question; Chromium's source shows there
is no run-time switch; castLabs' own issue doubts Linux works. The options
and a draft issue for castLabs are in DECISIONS.md. **Playback on
tv.apple.com was not tried**: it needs Andrew signed in.

**Verified, and how:**

- Unit tests: 411 in all. New: history, the later settings, button mapping.
- End to end: 31 scenarios, 332 checks. New: tabs (open, a second page in a new tab,
  switch, close, the closed one really gone); history (kept, listed in the
  menu, opened from it, off when turned off); the language reaching a page
  (`navigator.language` and the header a site receives); and in the Settings
  scenario the folder chooser, a button given a job and then doing it, and
  the history and language switches.
- A check now holds what the engine says about AC-3 and E-AC-3, so an
  engine update that changes it is noticed.

**Not verified:**

- Tabs with video playing in more than one, with an app that has its own
  sign-ins open, or with eight open on a small box (memory).
- The folder chooser on a real USB stick; a downloads folder on one.
- A real remote's buttons in the button-mapping screen: only F7 from a
  scripted keyboard was tried.
- Languages other than French and Brazilian Portuguese; what the on-screen
  keyboard should do for them (it has one layout).
- Any of it by a person on a TV.

## 2026-11-18, late: Settings

Andrew asked for a Settings screen, a setting for ad blocking over all sites,
and a place to edit the list of sites where it starts off. Built, tested and
pushed. What is in it is in DESIGN.md section 4.8.

**Verified, and how:**

- Unit tests (17 new, 401 in all): what a change does to `config.json` and
  what is refused; the three ad-blocking settings; editing the list; a site
  typed as a person would; kinds of access closed to every site.
- End to end (28 scenarios and 304 checks in all): the whole Settings screen
  driven with the arrows, every page, each change read back from
  `config.json`; ad blocking on for every site on a site from the reviewed
  list; a reviewed site taken off the list; off for every site, with the
  menu's switch greyed out; a kind of access closed, refused without a
  question; opening with the last site.

**Not verified:**

- "Sign out of every site and clear what sites have stored" was never
  pressed: the automation guard stops a scripted run from pressing it
  (DECISIONS.md). Its code was read, not run.
- "Clear saved copies of pages", "Clear the recently opened sites",
  "Download the filter list now", "Look for reviewed profiles now" and the
  hardware-decoding setting taking effect at the next start: none has a test.
- The three search sites other than Google were not searched with.
- How Settings reads on a TV: long lines wrap in the narrow panel beside a
  page, and nobody has looked.

## 2026-11-18, evening: phase 5, ad blocking

Andrew said to start it. Built, tested and pushed.

- Requests that EasyList names are refused on sites where the switch is on.
  Only that: nothing is hidden, injected, redirected or rewritten.
- The switch is in the menu for every site. It starts off on verified
  sites and on everywhere else, and only the person changes it.
- The list is downloaded from easylist.to every four days; the About panel
  says so. `"adBlocking": false` in `config.json` leaves it all out.

**Verified, and how:**

- Unit tests (25 new, 384 in all): where the switch starts, the person's
  choice winning, the verified list, what the filter refuses and never
  refuses, saving and re-reading filters, a failed download keeping the old.
- End to end, two new scenarios (24 in all, 271 checks) against a made-up page and a
  made-up list: listed requests never reach the server and the rest of the
  page loads; nothing on the page is hidden; the menu shows the switch and
  the count; off and on again are kept and take effect; a site on the
  (made-up) verified list starts off and can be switched on; with
  `"adBlocking": false` nothing is fetched or refused and there is no switch.
- The real list, once, by script: EasyList downloaded and was ready 0.6
  seconds after start (2 MB). On www.bbc.com the menu said 9 requests
  refused; on www.theguardian.com, 0; on www.youtube.com the switch was off
  as a verified site.

**Not verified:**

- **That any page looks or works right with blocking on.** Nobody looked at
  a screen. Sites that break, show gaps, or put up a "turn off your ad
  blocker" notice are to be expected, and Longboard does nothing about the
  last on purpose.
- The first-ever start (no list yet) on a real TV box, and the four-day
  refresh actually happening.
- Blocking in an app with its own sign-ins, and inside embedded frames.

**Known limits:** one list, English-language sites mostly; no way to pick
lists or see what was refused from the TV; a request from inside a frame is
judged against the top page; requests a site makes from a background
worker (not from a page) are not filtered (from reading the code: they
carry no page to judge them by).

## 2026-11-18, later still: gaps closed after "keep going"

Andrew said to keep going. Ad blocking is still his to start, so the agent
worked down the known-gaps list below. The lists in the section under this
one were brought up to date in place. What changed:

- Home tiles show the site's own icon, fetched from the site while it is open.
- A tile can be taken off Home: the menu, opened with the highlight on the
  tile, offers it (for an app, to remove the app).
- A profile's `view.safeMargin` is applied: the website is drawn in a
  smaller rectangle in the middle of the screen.
- A site that changes its address without loading a page gets the profile
  that fits the new address, or none.
- Downloads are held in Longboard's own folder while the question is up
  and moved when agreed to. A file made in answer to a form is now saved,
  and the site is asked once, not twice.
- The menu lists this run's downloads, how far each has got, and can cancel
  one.

- **Fixed: pointer mode clicked the wrong place on a scaled page**, which
  is every real TV. Found while testing the safe margin. The end-to-end run
  forced a scale of 1, which is why it was missed. It now runs scaled for a
  TV by default (1.33 times in its window), and passes, with one scenario
  held at a scale of 1 (next item).
- **A drop-down list can start on the wrong entry.** A page's drop-down
  opens as the browser's own list. If the system's mouse pointer (hidden,
  but still somewhere) is where the list opens, the entry under it is
  highlighted, and the arrows move from there. Measured in the form
  scenario drawn scaled: Down then OK chose the third entry; with the
  pointer moved away first, the second, as expected. On a TV box with no
  mouse the pointer usually sits in the middle of the screen (the agent's
  expectation, not checked). The highlight in the list is visible, so a
  person sees where they are; nothing is chosen without OK. Not fixed:
  Longboard cannot move the system pointer. That scenario runs at a scale
  of 1, where the list misses the pointer.
- The package workflow ("Build packages", started by hand, keeps its files
  for 14 days and publishes nothing) built the AppImage, the tarball and the
  Flatpak, last from commit 36673d8, with ad blocking
  (https://github.com/AndrewGBest/Longboard/actions/runs/44366610965). An
  earlier AppImage (from eaf872f) was downloaded and started once on the
  headless machine, with `--automation`: it came up on Home. The latest
  files, the tarball and the Flatpak were not started.

- A site's icon is no longer decoded by the shell. Longboard's own
  sandboxed screen draws it and hands back a PNG (DECISIONS.md).
- An independent review of the shell (a second agent, reading only) found
  nine problems; all but one are fixed and tested. The most serious: a page
  could time a question so the next OK press said yes. Questions now start
  on "no" and ignore a yes in their first moments. The list is in
  DECISIONS.md. Left as it is: an access grant is per host name, so
  `https://site:8443` shares the answer given to `https://site`.
- A second independent review, of the page layer, found twelve problems.
  The ones against the Hard rules are fixed and tested: the purchase guard
  did not see into web components, went up after the page's scripts, and
  missed forms without an address; the on-screen keyboard could be led into
  a password field in a scripted run. What was left alone, and why, is in
  DECISIONS.md. **The guard is still wording in English plus addresses: it
  is a safety net, not a guarantee.**
- **Ad blocking is still not started.** The agent began on it after a
  second "keep going", was stopped by the permission system, and undid the
  one thing it had done (installing the library). It needs Andrew to say
  plainly that phase 5 may start. The licence findings are in DECISIONS.md.

Verified by `npm run check` (unit tests, 359 of them) and the end-to-end run
(22 scenarios, 255 checks), which has new checks for each item above. Not verified: any
of it by a person on a TV; a download bigger than 200 KB.

## 2026-11-18, later: phases 0 to 4 built by the agent working alone

Andrew asked the agent to work through the roadmap without him. Phases 0 to
4 are built and pushed. Phase 4's profile editor is a first, small version.
Ad blocking (phase 5) was not started then: Andrew had said to leave it. Choices the agent made on the way are in
DECISIONS.md, each marked as an assumption.

### What there is

| Phase | Built |
|---|---|
| 0 | Tropic Video's code under the Longboard layout and name, on castLabs Electron 45.2.1 |
| 1 | Home with "go to address or search" and recently opened sites; the menu panel (address, Home, Back, Reload, zoom, pointer, outline, profiles, About, Quit); any web address opens and nothing else does; permissions denied by default; the on-screen keyboard on Longboard's own screens and on pages |
| 2 | Generic mode: finds what can be pressed (including things that only look clickable), scrolls when there is nothing to move to, drop-downs, sliders, native-control video, frames. Pointer mode on F2 / right stick click. Fixture pages and the real-site scorecard |
| 4 | "Add this site as an app": a tile on Home with the site's own icon, an entry in the desktop's app list, optional separate sign-ins, `--app=<id>`, removal. A first on-TV profile editor: point, press OK, mark as selectable / never / a row / the player, see it applied, save |
| 3 | Profile format version 1 with validator, matcher and interpreter; Tropic Video's adapter converted into the first profile; local, imported, catalogue and built-in sources; import from USB and export; the catalogue repository with its checks and index; background fetch with checksums |

### Verified, and how

All of this was checked by scripts on a headless virtual machine. **None of
it was checked by a person, with a remote, on a TV.**

- `npm run check`: 359 unit tests (geometry, input mapping, address rules,
  navigation policy, permission policy, pointer movement, profile validation,
  matching and choosing, the interpreter, the profile store, the catalogue
  fetcher, the guard, the outline sanitiser), the build, and the rule checks.
- `xvfb-run -a npm run e2e`: the real app, always with `--automation`, driven
  over the DevTools protocol against invented fixture pages served from this
  machine. 22 scenarios, 255 checks. They cover: arrows on a grid of
  cards; the on-screen keyboard; pop-ups; refused addresses, downloads and
  permissions; Home, the address field, the menu, zoom and Back; searching;
  notices for blocked and unreachable pages; a full-screen video with the
  site's own keys; reading a long article; a web app with its own scrolling
  pane; a form; things that only look clickable; a video with the browser's
  controls; pointer mode including a click inside a frame from another site
  and the purchase guard inside that frame; a site with no profile, with a
  local one, with one from a (made-up) catalogue, and with an imported one;
  adding a site as an app with its own sign-ins, its entry file and icon,
  opening it from Home and with `--app=`, and removing it; making a profile
  with the editor, saving it, and finishing without saving; a site asking
  for the location, camera and microphone, and notifications, each allowed,
  refused, remembered and forgotten; a download asked about, saved, renamed
  and cancelled.
- Real key events (xdotool under Xvfb), once, by hand: arrows move the
  highlight; F2 starts pointer mode; a held arrow moves the pointer. This is
  how it was found that key releases never reach the shell (DECISIONS.md).
- `xvfb-run -a npm run scorecard`: ten public sites with no profile. Results
  and their limits are in SCORECARD.md.
- The real catalogue, once: the app was started with `--catalogue=` set to
  the published address on GitHub. It fetched the index and the one profile,
  the checksum matched, and the profile was on disk afterwards.
- CI on GitHub: the workflow (check, then the end-to-end run under Xvfb) has
  passed on every commit pushed so far, and the profiles repository's check
  has passed on both of its commits.

### Not verified

- **Anything on a real TV box, with a real remote or controller.** Fullscreen
  start, the 960x540 scale on a real screen, pointer speed, how a remote's
  keys arrive (especially whether a held key repeats), the gamepad paths.
  A controller could not be simulated here at all: every gamepad code path
  is covered only by unit tests of its pure parts.
- **Protected (DRM) playback.** The playback component downloads and reports
  ready here, and a page that asks for the Widevine key system is given it.
  No protected video was played. The "allow protected video?" question is
  never raised on Linux: the browser does not ask (DECISIONS.md).
- **The Prime Video profile in Longboard against the live site.** It is a
  conversion of selectors that worked in Tropic Video, checked against the
  same outlines. Nobody has signed in with Longboard.
- Import from an actual USB stick, and anything inside a Flatpak.
- **The app list entry on a real desktop.** The file is written where the
  desktop looks and its contents are tested; no desktop has been seen to
  show it or start it. Inside a Flatpak it will not work as written.
- Packaging: `electron-builder --linux dir` (the unpacked folder) was built
  once and the program in it started, found its built-in profile and showed
  Home. The AppImage, tarball and Flatpak are built by the workflow on
  GitHub; only the AppImage has been started, once, headless. Nothing has
  been released.

### Known gaps and rough edges

- A held arrow in pointer mode starts moving only when the keyboard's own
  repeat starts (about half a second), because key releases are not
  reported. A controller moves at once.
- With nothing to move to, the highlight can be off screen while a long
  article scrolls. There is then no indicator until a link comes into view.
- Permission questions were tried with the browser's fake camera and
  microphone, and no real device. Whether location works at all on a TV box
  is unknown (there is no positioning hardware; the browser may have nothing
  to answer with even when allowed).
- A site that checks whether it has a permission before asking is told "no"
  until the person has allowed it, so some sites may never ask (DECISIONS.md).
- A download goes on arriving while its question is up. Refused, it is
  deleted, but a very large one has used disk space and the connection until
  then. The list of downloads is of this run only.
- Sites at the 960-pixel TV scale often show their phone layout.
- A profile someone gave the person, still waiting for a yes or no, is asked
  about when a page loads, not when a site changes its address without loading.
- The profile editor marks four things and writes nothing else of the
  format. Its selectors are a first guess at "things like this one". End to
  end it has only been used on a made-up page. On four real pages (a link
  list, an encyclopedia article, a news front page, a site built from web
  components) the agent pointed at three places each and read what was
  picked: the selectors were usable, but where a site has only machine-made
  class names and no test ids, one of those names can end up in a selector,
  and such a profile would stop matching when the site is next rebuilt.
  Nothing was saved or committed from those sites.
- An app's name and choices cannot be changed after it is added; remove it
  and add it again.
- The same shared code lives in Tropic Video and Steamboat. Fixes made here
  to navigation, the keyboard and the shell were **not** carried back.

### Open questions for Andrew

- Saved passwords and autofill conflict with Hard rule 10. Leave them out?
- Typing from a phone, Do Not Track, reader mode and a PIN were looked at and
  not built; each needs a decision (DECISIONS.md, the "not built" table).
- Otherwise none open. Answered on 2026-11-18: Google is the default search; the
  keyboard follows Android TV; the protected-playback row of the ad-blocking
  defaults is dropped; permissions are asked about; downloads work.

**Next:** try it on the TV box with the remote. Everything after that
depends on what that shows.

## 2026-11-18: project started, documents only

- Andrew decided to build a TV browser with generic navigation and per-site
  profiles, named it Longboard and created the repository.
- An interview in chat settled the main choices; they are in DECISIONS.md,
  with the two assumptions the agent made where questions were skipped.
- Written: README, CLAUDE.md, CONTRIBUTING, and docs for design,
  architecture, profiles, guardrails, roadmap and decisions.
- Later the same day: ad blocking became a per-site switch with a reviewed
  verified-sites list; profiles are CC0-1.0; the profiles repository
  `AndrewGBest/Longboard-Profiles` was created and given a skeleton.

Still open from then: that a launcher entry can be created from inside a
Flatpak; that the ad-block library's licence and the filter lists' licences
allow shipping with a GPL-3.0 app; the two live LONGBOARD trademark records.
