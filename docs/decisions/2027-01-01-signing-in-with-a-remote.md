# 2027-01-01: signing in for another program, with a remote

Andrew asked for a better way to sign in to a game shop from Crumpet Market, and chose
"Yes, Market and Browser" on the proposal that described both changes below.

What was measured, with 0.6.2 at a game shop's own sign-in page, signed out, over a VPN:
Down from the password went past the box "Verify you are human" to "Password reset". The
sign-in button stays switched off until that box is ticked. Links that are buttons with a
script and no address ("sign in with…") could not be reached either.

- **The arrows stop at the box, and OK on it puts the pointer on its tick box.** The box is
  drawn in a closed shadow root, which stays closed. It is found by the field its maker
  documents for the answer. The person presses OK once more to tick it: Crumpet Browser
  never ticks it, reads its answer or gets round it. The box keeps the keys once it has
  been pressed, so they are taken back when the pointer is put away: without that the
  remote did nothing any more.
- **A link without an address is a stop where it shows the hand cursor,** as any other
  element that only a script makes clickable already was.
- **The code for typing from a phone comes up by itself** once the page of a sign-in that
  another program asked for is there, and nobody is typing already. Only on a home network:
  not on a public address, a tunnel's or a virtual machine's. Listening begins with that
  code. It ends when the code leaves the screen, by whichever key, with no phone connected,
  and in any case when that sign-in is over, after ten minutes at the latest, unless the
  person turned typing from a phone on themselves. The code says that it came by itself.
  A switch in Settings, "Privacy and site data", turns it off, and ends one that is being
  answered (Andrew, 2027-01-01, chose "Yes, with a switch in Settings"). The older rule was
  "off until the person turns it on", and outside of such a sign-in it still is.
- **Android has no pointer yet,** so there the arrows go past the box, as before.
