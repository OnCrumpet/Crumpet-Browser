# 2027-01-01: the phone page follows the TV, and has sign-in fields

Andrew: "the phone remote that you scan with the keyboard needs some help on the
design, it can be a little confusing", mostly "the sending text feature", and
"deeper support for logging in like a username and password field". He saw the
drawings, asked that the remote keep the same layout on every screen and that the
button say "Send to TV", and chose Browser first. The rest is the agent's.

- **The phone is told what is selected**: the field's label, its kind, a number for
  it, and the site. Never what is in it. It asks about once a second while its page
  is in front; the TV asks the one frame with the cursor then, and nothing otherwise.
  The site's name comes from the shell, not from the page; a page served so that it has
  no origin is named by its address.
- **The TV answers each message**, sealed with the same key and naming the message
  it answers, so an old answer cannot be replayed. Before, the phone was told "taken"
  before anything was typed, and emptied its box when the TV had refused the text.
- **Text goes only into the field the phone named.** Another selected since: refused.
- **A sign-in** is offered only while the cursor is in a form with one password field
  (layer/logins.ts) on a page sent privately, and filled only in that form at that
  exact site, asked by the shell and once more in the page. It is not sent off: the
  person presses the site's button. On a page not sent privately each field is
  typed into by itself, as before. The name may go without a password: some sites send a
  link instead. A page too busy to fill it in time does not fill it later.
- **Only what the TV shows is asked for.** Netflix holds its next step's password field
  already, folded to no height: the phone asks for the name there, and for the password
  once it shows. And where a cookie question takes the cursor (Crunchyroll), the box the
  highlight is on is the one told of, and gets the cursor when text comes.
- **Nothing keeps it.** The TV drops it once filled in; the phone empties its fields
  when the TV took it, when a field of another site is selected, when the page is left,
  and a minute after that field stopped showing or the page was put away. "Keep the password" in the menu is as it was.
- **A field nobody can see is not asked for or filled.** Folded to a pixel, transparent,
  slid out of its card or parked beside the window all count as out of sight, for the
  name as for the password. What can be reached by scrolling down counts as in sight.
- **A scripted run fills in no sign-in** (Hard rule 10). So the filling is tested in
  unit tests, and has not been seen in the real app.
- **The code goes away once a phone is there**, also when it was opened from the menu:
  the phone's arrows would otherwise move in that panel.
- **Still open, as before:** the page itself comes over plain http, so someone who can
  change traffic on the home network could take a password. A page kept on the web over
  https, as Crumpet Market has for its store sign-ins, would close that, at the cost of
  needing the internet. Proposed to Andrew as a later step.
- **Password apps** see the TV's address and not the site's, so the sign-in is picked by
  hand there. 1Password (its staff, January 2026) and Bitwarden (its users, June 2026)
  were reported to have trouble filling plain http pages on an iPhone. Not tried.
