# 2027-01-01: the phone page follows the TV

Built as in `docs/decisions/2027-01-01-the-phone-page-follows-the-tv.md`.

**Verified:** unit tests for the sealed answers, what the phone is told, the page's
script against a made-up TV, and the filling of a form; end to end, the real app with a
made-up phone; and the page in Chromium at a phone's size talking to the real app
(text, the sign-in screen, a refusal, text kept, opening an address).

**Not verified:** a real phone, any password app, a phone's own keyboard over the page,
and a sign-in filled in by the real app, which no scripted run may do (Hard rule 10).
