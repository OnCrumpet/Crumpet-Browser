# 2027-01-01: a sideways row at the top of a page goes along with the highlight (0.7.0)

- **Mended:** Left and Right in a row that scrolls sideways bring the card
  into view also where the row lies on the first screenful, or in a page that
  scrolls in a pane. The highlight went on to cards off the screen's edge and
  the row stayed where it was. Found by the weekly test of streaming sites on
  Apple TV's page of plans; 0.5.2 to 0.6.2 do it on a made-up page too.
- **Cause:** what fits on the first screenful by its height was only brought
  into view up and down (`focus()` in `src/layer/spatial/navigator.ts`).
- **Chosen without asking:** the row moves only when the card is cut off by
  more than 4 pixels, so a row that shows everything stays still; a row that
  only clips (`overflow: hidden`) is still moved by its own arrows alone, and
  the pane around it is not pushed aside for it.
- **Tried** in unit tests and, in the real app on made-up pages, with
  `a row at the top that scrolls sideways` and `a guide that scrolls both ways`,
  each seen to fail without its mend.
- **Not verified:** a real remote or TV, Android, signed in. A page that is
  itself wider than the window, or a pane as tall as the window, is not moved
  sideways, as before.
