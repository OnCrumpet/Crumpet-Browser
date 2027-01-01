# 2027-01-01: Crumpet Browser's own controls over videos (not released)

- **New:** Up or Down over a video shows Crumpet Browser's own controls, on every site but
  those that give their version for TVs; the site's own are one choice away on the bar, in
  the menu and in Settings. The first OK on a video's page fills the screen on every site.
  The standard is `docs/PLAYERS.md`, the reasons
  `docs/decisions/2027-01-01-our-own-player-controls.md`.
- **Tests:** unit tests and scenarios on an invented player (`ownbar.html`). Older scenarios
  about a site's own controls set `playerBar: false`.
- **Tried on the sites** (signed out, a Lab machine, 1920x1080, `--automation`, so with no
  site's profile): the first OK, OK, right, the bar, Back, and the site's own controls
  after "Just for this video".

  | Site | First OK | OK, and Pause on the bar | 10 seconds on | The site's own controls |
  |---|---|---|---|---|
  | YouTube's website, PeerTube, ARTE | fills the screen | yes | yes | come, highlight on them |
  | TED | fills the screen, advertisement and all | yes | refused during the advertisement, and said | come |
  | Twitch, Kick (live) | fills the screen; on Kick after its question | yes | a live stream, said | come |
  | Netflix, a trailer | fills the screen (it closed the trailer) | yes | yes | come |
  | Prime Video, a trailer | fills the window by itself, so it pauses | yes | yes | come |
  | Pluto TV (live) | fills the screen | its Pause is off during advertisements: said, and its own controls come | the same | come |
  | Internet Archive | a donation banner has pushed the video off the screen: the highlight goes there | not tried | not tried | not tried |
- **Tried again after the review**, seven of those sites. Two more faults showed and are mended, each
  with a test: a trailer lost the bar on Pause when the site played silent pictures behind it
  (that did not come back in three more tries, but the pictures stood still in those), and a
  talk that had not started was not found.
- **Read by three reviewers**, and the mends read again. Mended, each with a scenario seen to
  fail without it: a player that answers nothing was not found out when it was pressed fast;
  two quick skips at one that only says it can skip went ten seconds; OK held on our controls
  went on to the site's buttons.
- **Not verified:** Andrew's TV and remote; signed in; a site's real advertisement; Windows.
  Android has the first OK, untried, and not the bar.
