# Privacy

What Crumpet Browser sends, to whom, and what it keeps. This is the same
list Settings shows under Privacy ("What Crumpet Browser fetches by itself",
from `src/shared/about.ts`), written out with what each request tells the
one who receives it. If this file and that text ever disagree, the text in
the program is the one that was tested, and the difference is a bug: please
[report it](https://github.com/OnCrumpet/Crumpet-Browser/issues/new/choose).

## In short

- **The people who make Crumpet Browser receive nothing.** There is no
  telemetry, no analytics, no crash upload, no account and no server of
  ours. Nothing you do in the browser is reported to anyone by it.
- **What you browse stays on your machine**: history, sign-ins, kept
  passwords, settings and the list of your apps are files in the browser's
  own folder (Settings' first page says where). Nothing is synced.
- **Websites learn what any browser tells them**, and one thing more: that
  you use Crumpet Browser. See "What every website is told".
- **A short list of things is fetched in the background**, each from its
  own publisher, each whole, so none of them says which sites you visit.
  All but one can be turned off in Settings.

## What every website is told

Every site you open is sent the browser's user agent: the engine's real
name, version and system, with `CrumpetBrowser/<version>` at the end. The
publishers of the lists below are sent the same.

Very few people use Crumpet Browser. A name this rare narrows down who you
might be far more than "Chrome" does: together with your network address
it can be enough for a site, or several sites comparing notes, to tell your
visits from everyone else's. The name is there because a browser should
say what it is, and because a sign-in service refused the browser without
it (`docs/DECISIONS.md`, 2026-11-21). There is no setting to hide it.

For two kinds of site, chosen by a reviewed profile and never by the site
or by you, a different fixed identity is sent; both still carry the name.
`docs/LEGAL-GUARDRAILS.md`, rule 3, says exactly what and why.

If you turn on "Ask sites not to track", two standard headers (`DNT` and
`Sec-GPC`) are added to every request. While the parental lock keeps to the sites on
Home, or its own switch for this is on, YouTube is asked for its Restricted
Mode with a header of its own (`YouTube-Restrict`), so it can tell that this
is asked. Otherwise nothing is added.

## What it fetches by itself

Each of these goes straight from your machine to the publisher named, who
sees your network address and the user agent above, as any web server
does. The lists, the profiles, the release checks and search suggestions
are asked for without cookies. A site's icon is fetched as a page of that
site would fetch it, with the cookies that site has set here. [Whether the
speech model and the extension checks carry cookies was not looked into;
neither publisher is one you sign in to through them.]

| What | From whom | How often | Turn it off |
|---|---|---|---|
| The list of reviewed profiles and verified sites, whole | GitHub (the Crumpet-Browser-Profiles repository) | Once a day | Settings, Profiles and apps |
| The filter list for ad blocking (EasyList; EasyPrivacy too if you ask for trackers to be refused), whole. Lists of your own, from their addresses, if `config.json` names any | easylist.to | Every four days | Settings, Ad blocking: "Off for every site" |
| Three lists of sites that may be harmful, each whole. No address you open is sent anywhere | malware-filter.gitlab.io, ublockorigin.github.io, phishing.army | Twice a day | Settings, Privacy |
| Whether there is a newer release | GitHub (the release feed of this repository) | Once a day | Settings, New versions |
| Before installing one: its build record, and the public list of signing keys when the copy kept here is out of date | GitHub (attestations), Sigstore (tuf-repo-cdn.sigstore.dev) | Only when installing | Settings, New versions |
| Newer versions of extensions you added. This tells Google which extensions you have | Google (the Chrome Web Store) | Once a day, only if you added any | Settings, Extensions |
| The icon of each site on Home | The site itself | When you open the site, and again after a week | Settings, Privacy |
| The picture of each of the "Sites to try" on Home, before you have been there, without cookies | Each of those sites | Once a week, only if you ask for them (off as shipped) | Settings, Privacy |
| Search suggestions: **what you type in the address field, as you type it** | Your search site | Only if you turn it on (off as shipped) | Settings, Search and starting |
| The speech model | download.moonshine.ai | Once, and only after you agree, the first time you use "Speak" | Do not agree |
| The component that plays protected video (Widevine). The browser engine fetches it and keeps it up to date | Google | Only after you choose "Install from Google", which you are asked at the first start; then when the engine decides. A copy of Crumpet Browser from before this question goes on without asking | Say no, or Settings, Privacy. A copy already downloaded stays, and still plays, but is no longer updated |

What you say to "Speak" is worked out on your machine and never sent
anywhere. The dictionaries a browser would download for spell-checking are
not fetched: spell-checking is off.

## On Android

The first Android version (built from source, not released yet) does none
of what the table lists: it has no lists, profiles, suggestions, icons,
speech or update check of its own, and no Settings. Its engine, Mozilla's
GeckoView, asks for a few things by itself:

| What | From whom | How often | Turn it off |
|---|---|---|---|
| Lists that keep the engine safe, each whole: website certificates that have been withdrawn, extensions that are blocked, and the like | Mozilla (its Remote Settings service) | Every 6 to 24 hours | **Cannot be turned off**: without the withdrawn certificates, a false website could pass for a real one |
| What the device needs to play protected video | Android, and whom it asks | When Android decides | In Android, if at all |

Mozilla sees your network address and that this engine asks, not the sites
you visit. Two more things the engine would do are switched off: fetching
lists of harmful sites and of trackers (Mozilla, Google), and testing the
connection against addresses of others' (`firefox-portal-detection.com`,
`example.org`, `cloudflare-dns.com`); at the very first start one such test
may leave before that takes hold. [Read in the engine's source on
2026-12-24. Nobody has watched the network to confirm it.]

From Android 17, Android asks you before Crumpet Browser may reach devices
on your home network, the first time a page there is opened.

## What it keeps

- **History, open tabs, recent sites**: on your machine, until you clear
  them (Settings, Privacy). Switching history off stops pages being added;
  what is there already stays until you clear it. Private tabs keep none.
  An open tab is kept with how far its video had got, so that it can go on
  after closing; clearing the history forgets that.
- **Cookies and what sites store**: on your machine, as in any browser;
  "Clear what sites stored when Crumpet Browser closes" removes them each
  time, or at the next start if it was ended before it could.
- **Passwords**: only when you ask for one to be kept, encrypted with your
  system's keyring, on this machine only. A name and password given to a
  router or the like, on Crumpet Browser's own "Sign in" screen, are never
  kept.
- **Page outlines** (Ctrl+Shift+D): the structure of a page with its words
  and addresses taken out, written to a file on your machine. Nothing sends
  it; you may attach one to a report yourself.

## What is outside its control

Websites, and extensions you add, do what they do: a site you sign in to
knows what you do there, and an extension can see the pages it asked for.
Typing from a phone travels over your home network, sealed against someone
listening but not against someone able to change what travels on it.
Crumpet Browser listens for a phone when you ask it to, and by itself in one
case: another program on your machine (Crumpet Market, say) asked for a
sign-in, and this machine is on a home network. Then the code for your
phone comes up over the sign-in page. Listening ends when that code leaves
the screen with no phone connected, or when that sign-in is over, at the
latest after ten minutes. A switch in Settings, under "Privacy and site
data", turns this off.
GitHub, which hosts this project's releases, profiles and website, keeps
its own logs of requests, as its privacy statement says.

## Changes

Adding a background request needs a recorded decision and a line in
Settings (Hard rule 12 in `CLAUDE.md`). This file was written on
2026-12-11 from the program's own text at version 0.4.0, by reading the
code; nobody watched the network to confirm it.
