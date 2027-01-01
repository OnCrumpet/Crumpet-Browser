# How a video behaves, on every site

What the remote does while a video is watched, so that it is the same from one
site to the next. Andrew, 2026-12-31: "We also should think of our standards with
handling media players, it seems to function differently site to site at times."

A change to how players are handled is held against this page. The rules have
tests on a made-up player (`test/e2e/scenarios/player-bar.mjs`,
`test/player-bar.test.ts`, `test/player-bar-look.test.ts`, `test/media-handlers.test.ts`); that of
rule 7 is in `frames.mjs` and `pages.mjs`, that of rule 9 in `profiles.mjs`. Where a rule is not
kept yet, it says so here.

## The keys

They follow what Google asks of apps on Android TV
([playback controls](https://developer.android.com/training/tv/playback/controls)),
which is what somebody with a remote in their hand has learnt elsewhere.

| Key | Nothing over the video | On Crumpet Browser's controls |
|---|---|---|
| OK | Pauses or plays, nothing else | Presses the highlighted button |
| Left, right | 10 seconds back or on; held, faster and faster | Goes along the buttons; on the line, skips |
| Up, down | Shows the controls with the highlight on Play; the video plays on | Between the buttons and the line |
| Back | Ends full screen, then goes to the page before | Puts the controls away |

"Nothing over the video" is a video that fills the screen. A player that is one
part of a longer page is a stop on the page: the arrows go past it, and OK fills
the screen with it.

## The rules

1. **The first OK on a video's page fills the screen.** Not a search box, a
   donation field or a link, while the video is in sight and nothing is highlighted.
   A question the site has in front of it (cookies, a better picture) comes before that,
   and so does what has pushed the video off the screen. A video that fills the window
   already is paused.
2. **One Back, one step**: the question, the controls, full screen, the page.
   *Not kept for a keyboard's Escape in full screen*: the engine ends full screen on
   it before Crumpet Browser hears the key, and the controls go with it. A remote's
   Back (`BrowserBack`), Backspace and a game controller's B keep the rule.
3. **The site is asked; the video is never moved.** In this order, each only when the
   one before did nothing: what the site told the browser its player can do (the
   media session), its own keys, its own button, a click on its progress bar or its picture. The
   player then decides, as it does during an advertisement.
   (`player.seek: "video"` in a reviewed profile stays the one exception: see
   DECISIONS, 2026-12-19.)
4. **It is seen whether it happened.** When it did not, that is said; after two
   presses in a row that the player does not answer, the site's own controls are shown.
5. **Only what works is offered.** No skips on a live stream, no "Next video" where the
   site has none.
6. **An advertisement is never skipped, shortened or hidden.** The one way is the
   site's own "Skip" button, pressed while the site shows it, in the site's words.
   No control of the speed, for the same reason.
7. **The highlight and the page's cursor leave the site's buttons** once they are
   done with, so that the site hides them
   ([2027-01-01](decisions/2027-01-01-a-player-that-keeps-its-controls-up.md)).
8. **The controls go after five seconds without a key** while the video plays, and
   stay while it is paused.
9. **A site made for TVs keeps its own player.** Where a site gives Crumpet Browser
   its version for TVs (a profile's `view.device: "tv"`, as on YouTube), none of this
   applies: the remote is the site's.
10. **The site's own controls are always one choice away.** Below.

## Crumpet Browser's own controls

The title, a line that shows how far the video is, and a row of large buttons: Back 10
seconds, Play, Forward 10 seconds, the site's own Skip, Next video, Subtitles, Site's
controls. Subtitles opens the site's own list with the highlight in it, since what
each site offers there differs too much to be drawn again. They are on from the
start, on every site but those of rule 9 (Andrew, 2026-12-31: "we should default to
ours on desktop sites").

Ways back to the site's own controls:

- "Site's controls" on the bar: for this video, always on this site, or on every site;
- "Crumpet Browser's video controls" in the menu, for the site in front. It works
  whatever the bar does;
- the same words in Settings, Size and video, for every site, with the sites that
  were chosen otherwise below it;
- with a parental lock, "on every site" asks for the PIN first, as Settings does;
- by itself, when the player answers nothing (rule 4), until something else plays.

Not on Android yet: that app has nowhere to keep a choice against them, so sites keep
their own controls there.

## Before a release that changes any of this

Try ten sites of different makers, signed out, with the arrows, OK and Back, and write
down for each what the first OK, Up, Left, Back and "Site's controls" do. The sites and
what they did on 2027-01-01 are in the
[status of that day](status/2027-01-01-our-own-player-controls.md).
