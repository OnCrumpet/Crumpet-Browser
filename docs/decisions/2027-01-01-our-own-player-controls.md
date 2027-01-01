# 2027-01-01: Crumpet Browser's own controls over videos

Andrew, 2026-12-31: "is there a way we can reliably interact with media player controls
using our own ui? Since it can be awkward to interact with desktop media ui on tv", then
"we need the user to be able to switch the normal ui back on too as a failsafe. We also
should think of our standards with handling media players", and, of the proposal: "For
player controls we should default to ours on desktop sites, but for sites like youtube
where we get the full tv experience we should use theirs. Otherwise it looks like a good
first edition so lets build that."

The rules are in [PLAYERS.md](../PLAYERS.md). This is why they are as they are.

## Measured

Ten sites (live television, live streams, films, talks, a broadcaster, an archive, an
open-source player), signed out, on a Lab machine, before the change:

- **The first OK did six different things.** On four sites it filled the screen. On others
  it opened the search box, went to the site's logo and then left the video, went to the
  amount of a donation, went to a link, or shut the trailer.
- **Moving the video directly breaks players.** Setting the place on one film service
  ended in an error; on a live site it stopped the stream; `play()` after a pause was
  refused on two. On a site of talks it ended an advertisement, which rule 5 forbids.
- **What a site tells the browser its player can do works**: play, pause and skipping on
  the three sites tried. Six of the ten tell the browser something, four nothing.
- **Subtitles are nearly never in the video element**: on one player of twelve. So the
  site's own list is opened, not drawn again.

## Decided

- **The bar, on from the start** on every site (Andrew), and never where a site gives its
  version for TVs (`ownRemote`): there every key is the site's.
- **The site is asked, in this order:** its media session, its keys, its own button,
  a click on its picture or bar; each only when the one before did nothing in 600 ms (a second for the media
  session, which some answer slowly). This changes the entry of 2026-12-19, which said the media session's handlers cannot be reached. They can:
  a go-between runs in the page's own world before the page's scripts, beside the
  corrections already there, and notes what the page sets
  (`src/shared/media-handlers.ts`). It is one event each way. A page that sends the event
  calls its own handler, and a page that answers it falsely leaves the remote unanswered
  on itself. Nothing of Crumpet Browser's is exposed (rule 13).
- **A player that does not answer two presses gets its own controls back**, with a word
  said, until something of another length plays. An advertisement answers nothing and the
  film after it does.
- **The ways back** are on the bar, in the menu and in Settings. What is kept is the
  choice for a site, in the same file as a site's other settings, on this machine.
- **A muted video with a button for the full screen is a player** (`isBackground`). A
  live channel and an advertisement before a talk start without sound and show no bar.
- **OK with nothing highlighted fills the screen with the page's big video**, playing or
  not, on a page of any length, and starts one that waits to be started. In a pop-up that
  is there for its video nothing is highlighted, so OK does the same.

## The agent's choices (assumptions)

| Choice | Why | To undo |
|---|---|---|
| Keys before the site's buttons | Players answer their keys without showing their controls. The proposal had it the other way round | the order of `ways` in `site-player.ts` |
| The next video: the site's button before its media session | A press of it is what the site expects most | `act` in `layer/parts/player-bar.ts` |
| A waiting video counts for the first OK | The page is open for it. Somebody who wants a link below presses an arrow first | `videoInSight` in `page.ts` |
| 5 seconds, 20 for the question, 2 presses | As on TVs; a question has to be read | the constants in `shared/player-bar.ts` |
| No sound, speed or quality | The TV's remote has the sound; speed would shorten an advertisement | |
| Off on Android | That app has nowhere to keep the choice against it | `playerBar` in `src/android/` |

## Left as it is

**A player that takes longer than that to do what it was asked** may do it twice, once:
asked again by its key, and then answering both (a skip after 750 ms, a pause after a
second). After that it is asked by its key at once.

**A player that takes no key while it looks for a place** may lose the second of two quick
skips, as it did before. Nothing waits for it, since no such site has been seen yet.

**Escape in full screen ends full screen at once**, with the bar up too, on a keyboard and
on a remote whose Back is Escape. The engine takes the key before Crumpet Browser hears it.
The one way round is the Keyboard Lock, which asks for a permission sites would then have
as well. `BrowserBack`, Backspace and a controller's B put the bar away first.
