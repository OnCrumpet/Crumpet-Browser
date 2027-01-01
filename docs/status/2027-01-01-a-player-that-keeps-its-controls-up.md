# 2027-01-01: a player's controls leave the picture (not released)

- **Mended:** a streaming site's controls stayed on the picture in full screen for good,
  and OK could not start a paused live stream again. Reasons and figures in
  `docs/decisions/2027-01-01-a-player-that-keeps-its-controls-up.md`.
- **Verified on the sites** (signed out, on a Lab machine): the controls go in full
  screen, after Back and after 25 seconds without a key; OK pauses and plays a live
  stream on two sites and a video on a third.
- **Tests:** a unit test and eight scenarios on an invented page (`heldcontrols.html`), each
  seen to fail with its fault put back.
- **Tried again on two sites after the review's mends**, which had brought the fault back
  on one of them until its layout was added to the tests. On the other the controls go
  too, but the highlight stayed on a link over the picture after 25 seconds. The third
  site was tried with the first version only.
- **Not verified:** Andrew's TV and remote; signed in; Android; an advertisement.
