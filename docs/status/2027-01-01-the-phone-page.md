# 2027-01-01: the phone page follows the TV

Built as in `docs/decisions/2027-01-01-the-phone-page-follows-the-tv.md`.

**Verified:** unit tests for the sealed answers, what the phone is told, the page's
script against a made-up TV, and the filling of a form; end to end, the real app with a
made-up phone; and the page in Chromium at a phone's size talking to the real app
(text, the sign-in screen, a refusal, text kept, opening an address).

**Real sign-in pages**, signed out, on a Lab machine with arrows from the phone's page. The
box and the site are named on Netflix, Prime Video (Amazon), YouTube (Google), Apple TV (in
its frame), Hulu, HBO Max, Twitch, Spotify, Crunchyroll, Paramount+, BBC, Tubi and GitHub. On
Netflix and Apple TV a made-up address was typed into the box and not sent off. Not
reached from there: Disney+ (an error of its own), Peacock (not in that country) and Plex
(went to its front page).

**Not verified:** the second step of any of them, which needs an account; a real phone, any password app, a phone's own keyboard over the page,
and a sign-in filled in by the real app, which no scripted run may do (Hard rule 10).
