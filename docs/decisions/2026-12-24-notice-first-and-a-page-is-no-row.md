# 2026-12-24: a notice's X still comes first, and a page is not a row

Found by the weekly test of streaming sites, on Spotify's web player, signed
out, in 0.5.3. The fixes were the agent's proposal.

| What | Decided | Why |
|---|---|---|
| Where the highlight starts by itself | On the profile's `dismiss` control when a notice across the window shows it, before `focus.initial`; and also when the notice comes later, for as long as the page is looked at (12 seconds) and no key has been pressed | Since 0.5.3 the highlight starts without a key press. On Spotify it was on the first "Show all" within a second or so, and the cookie notice slid in after that; in 0.5.2 the first press went to the notice's X (decision of 2026-11-23) |
| How often | Once for each such button | Someone who went past a notice is not sent back to it on every page |
| Which rows are turned by their own arrow | None taller than nine tenths of the window | `rowOf` has the same limit. Spotify's body hides what overflows and a list on the page had cards past the window's edge, so the whole page counted as a row, and any button near that edge as its arrow |

**Measured** on 0.5.3 and 0.5.2, with a virtual remote: with the highlight on
the "Sign up free" bar, Right closed the cookie notice and then opened an album;
from a link at the foot of the page it opened a playlist. Nobody had pressed OK.

**Cost:** a banner that fills the window, hides what overflows and names no
arrows in a profile is no longer turned by Left and Right.
