# 2026-12-24: a player that starts without sound, and a clip that is no player

The Crumpet OS project tried its TV edition in German: on arte.tv, one of the
"Sites to try", an episode stayed small and silent whatever was pressed.
Everything below is the agent's own choice, an assumption until Andrew has
said yes to it.

- **Measured on arte.tv** (German, signed out, optional cookies declined,
  2026-12-24): the episode starts muted, in a player a little smaller than
  the window; the start page has a muted trailer as wide as the window, which
  does not loop. Every muted video used to be passed over as dressing, so OK
  never filled the screen with the episode.
- **A muted video counts as a player when it has a player's controls**: the
  browser's own, or a progress bar that stands where the video stands. One
  that loops never does. "Any muted video the highlight is on" was the other
  idea; it would have made players of trailers behind a page's links.
- **OK on the page just opened fills the screen**, before anything is
  highlighted, while the page's video plays with half its picture or more in
  sight. OK used to go to the first link.
- **Filling the screen turns the sound on, once.** This sets the video's own
  `muted`, where the layer otherwise only presses keys and buttons: the
  site's sound button has a name in every language and there is no common key.
  A video that has been heard before and was silenced since stays silent.
- **The site's full-screen button is known by its name in Crumpet Browser's
  twelve languages**, not in English alone.
- **What can be heard is told to the system.** On YouTube, an upright clip
  is too small to count as the page's player, so the desktop had no pause for
  it. The Play/Pause key and the desktop's button now stop such a clip with
  the video's own `pause()`: a key press would go to whatever the page has
  highlighted. A site's player still gets the site's key.
