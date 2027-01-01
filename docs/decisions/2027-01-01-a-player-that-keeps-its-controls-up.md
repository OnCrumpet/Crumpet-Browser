# 2027-01-01: a player that keeps its controls up

Andrew: "For browser i dont see a way to get rid of the kick video ui after full
screening". Measured on live channel pages of two streaming sites and on a video
site's watch page (signed out, throw-away data, `--automation`, a 1920x1080
screen), 0.6.2 against the change.

- **Cause.** One site's player keeps its controls on the picture for as long as the
  page's cursor is on one of them. OK on its full-screen button put the cursor there,
  and nothing took it away: 12 controls were still shown 26 seconds later, and after
  Back. Taking the cursor off let them go in under six seconds. The two other sites'
  players hide theirs either way.
- **Decided: when the highlight leaves a player's control, the page's cursor leaves it
  too.** It goes to the player, where that takes the cursor, or else nowhere. Not out
  of an open menu, panel, list or question, nor a text field. Only a cursor that the
  highlight or a key of Crumpet Browser's put there is moved: one put there with a
  keyboard or a mouse stays, and so does a TV app's own.
- **The highlight leaves by itself** when a control has just filled the screen, and
  after 20 seconds without a key while the video plays. Only what lies over the
  picture: on a chat beside it the highlight stays. 20 seconds is how long the
  controls were already meant to stay (`CONTROLS_LINGER_MS`).
- **OK after Back plays and pauses.** It went to the control that still had the cursor:
  on the full-screen button it left full screen.
- **In full screen only what is in the full-screen element is the player's.** Up went
  to a button of the chat, behind the picture.
- **Back from full screen, the highlight is on the control that filled the screen
  again**, where the picture has no ring of its own.
- **A video in full screen that has played is a player though it seems never to have
  started.** Two sites empty a live video when it is paused, and OK could not start it again.

For every site and not in a profile: no site is named, and another player that does the
same is mended too. The agent's choices (assumptions): that the highlight goes once the
screen is filled, and that it is for every site. To undo the first, take the
`fullscreenchange` listener out of `src/layer/parts/player-controls.ts`.

Left: a small menu with no role that says so, less than a fifth of the window high, is
not known for an open menu, and the highlight leaves it after the 20 seconds too. What
counts as a panel (`PANEL_LEAST_HEIGHT`, and a bar along an edge being none
up to `BAR_MOST_HEIGHT`) is an
assumption. Across the picture a tall box is a panel only if it has a ground of its
own: Kick's controls lie in two clear boxes, each half the picture high, and a mend that
went by height alone brought the fault back there (seen on the site, 2027-01-01). So a
list across the picture with no ground of its own (or one that is a
gradient, a picture or a layer behind it) still loses the highlight.

The 20 seconds count for a player that takes part of the window too: a highlight left on
a control for that long goes to the picture, where OK fills the screen.
