# 2026-12-25: what an audience on a TV ran into (0.6.1)

Five findings on 0.6.0 from Crumpet OS's round of AIs in the place of people.
Each was looked for in main first, and each was still there.

- **Black on black.** Mended (decision: white behind a bare page).
- **Letters instead of pictures** for the sites to try. A button on Home and a
  switch in Settings fetch them (decision of its own).
- **YouTube in a child's place.** Asked for its Restricted Mode while the
  parental lock is on (decision of its own).
- **A video begun again after closing.** Goes on, and Home offers it first
  (decision of its own).
- **A microphone that is not there.** A site that listens through the browser's
  speech recognition gave up without a word. Crumpet Browser now looks first, and
  says "No microphone could be used on this machine" in place of a question.

**Verified:** in the real app on Linux, on invented pages
(`test/e2e/scenarios/first-evening.mjs`), one of YouTube's names included, answered by
a made-up server.

**Read by three Claudes that did not write it.** What they found was mended, and
the new tests were seen to fail with the faults put back. Three things have no
test of their own: a site shown as an app for TVs keeping black behind it, the
once a week of the pictures, and a page left while the microphone is looked for.

A fourth read the last of those mends on 2026-12-26 and found, mended since: a
film's place lost when YouTube was locked before its page had come; skips of the
wrong length after a film had gone on by a click on its bar; pictures still asked
for after the sites to try had been switched off or locked away; and pictures
not asked for when those sites came back another way than by the menu. Each has a
test now, seen to fail with the fault put back.

Joined with main's changes to the parental lock the same day, and read once more.
Mended: a page on its way when the lock went on or off gave way to the one before
it, and a kept tab whose site is an app of its own was no longer kept once opened.
A page still on its way when the lock goes on is looked at when it comes.

**An older fault, mended with it.** A check failed on GitHub and showed it: after
Back had closed a pop-up, the highlight could go to what lay nearest instead of
to what had opened it, depending on the moment (4 of 12 tries here, none of 12
since).

**Tried on YouTube itself**, signed out, on Linux in a cloud container that can
reach www.youtube.com but not the servers its videos come from:

- **Restricted Mode, website:** with the lock on, the page says that it is on;
  without the lock it does not.
- **Restricted Mode, TV interface:** one search ("horror film trailer"), three
  times with the lock and three times without. The full-length results differed
  each time in the same way: trailers of new horror films without the lock,
  mostly milder ones with it. Horror Shorts were still offered with the lock on,
  and the interface does not say that the mode is on.
- **Microphone, TV interface:** YouTube asks for sound itself (`getUserMedia`).
  With a made-up microphone, the first press brings YouTube's own question, and
  after "Allow" another press brings Crumpet Browser's. With none, YouTube shows
  no microphone button at all.

**Not verified, or not done:**

- **The silent microphone on the audience's TV was not seen again.** YouTube hid
  its button here, so that TV probably listed some sound input that gave nothing
  **[guess]**. The new message would not come then: it is shown only when no
  input is listed.
- After "No" to Crumpet Browser's question, YouTube's TV interface says nothing.
- YouTube's website never asks for the microphone. It says to allow it in the
  browser's settings, probably because a permission not yet asked about is
  reported to pages as "denied" **[inferred: `permissions.query` answers so]**.
  Left as it is: the engine's check can only say yes or no, and yes would be
  untrue.
- Carrying on a video on YouTube itself, a real TV, and anything signed in.
- A site that asks for sound itself on a machine without a microphone is told so
  by the engine before the shell hears of it, so nothing is said then.
- A site's speech recognition cannot work here even with a microphone, as far as
  is known **[guess: the engine has no speech service]**.
- Android has none of this: its first screen has neither the button nor the
  offer to carry on.
- No native speaker has read the ten new texts.
