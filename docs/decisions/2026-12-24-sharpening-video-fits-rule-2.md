# 2026-12-24: sharpening video as the desktop draws it does not break rule 2

Asked on a card whether sharpening protected video on the screen fits rule 2
("work around a resolution or output restriction"), Andrew chose "Yes, it
fits".

It is about CrumpetOS, not about code in this repository. CrumpetOS can have an
effect in its window manager (KWin) that takes the browser's window as it is
about to be drawn and enlarges 1080p video to a 4K screen better than the
browser does (https://github.com/OnCrumpet/Crumpet-OS/pull/9, a proposal when
this was written; off until someone switches it on).

Why it fits, as put to Andrew: nothing is decrypted, recorded or unlocked. The
service still sends the 1080p it chose to send, and the browser, the CDM and the
licence are not touched. What changes is how the enlarging that happens anyway
is done.

What stays forbidden: asking a service for a higher resolution than it gives this
browser, by a false identity or otherwise; keeping or copying the picture; and
reading protected video that the system keeps out of the window manager's reach.
If hardware-protected playback ever comes to a Crumpet device, the picture may
not pass through the window manager at all, and the effect then does without
**[Guess: not tested]**. These limits are the agent's reading of rule 2.

Not legal advice. A service's terms were not checked for this.
