# 2026-12-25: what an audience on a TV ran into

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

**Not verified, or not done:**


- Nothing here has been tried on YouTube itself, on a TV, or signed in.
- A site that asks for sound itself (`getUserMedia`) on a machine without a
  microphone is told so by the engine before the shell hears of it, so nothing
  is said then. Which of the two ways YouTube uses is not known.
- A site's speech recognition cannot work here even with a microphone, as far as
  is known **[guess: the engine has no speech service]**.
- Android has none of this: its first screen has neither the button nor the
  offer to carry on.
- No native speaker has read the ten new texts.
