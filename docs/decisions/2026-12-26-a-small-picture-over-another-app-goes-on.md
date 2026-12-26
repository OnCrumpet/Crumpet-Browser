# 2026-12-26: a small picture over another app goes on playing

A TV shows one thing at a time, so Crumpet Browser pauses, goes silent and leaves the screen when another
app comes in front (DECISIONS.md, 2026-11-18). Crumpet OS now can show one app small in a corner, over a
film or a game. That window has lost the keys, but somebody watches it. So there it goes on.

- **How it is known:** by the window's own size, at most half of the screen in both directions, and only on
  the TV home screen of Crumpet OS (`XDG_SESSION_DESKTOP`). The home screen makes the window small before
  it gives the keys to another app, so the size is there first. Asking the home screen over D-Bus was the
  other way; it needs an answer in the moment when the keys go, and another program to be there.
- **Large again without the keys:** when the two change places, the keys come only once the other one is small.
  So it waits six and a half seconds before it takes itself for covered, and stops then as ever.
- **What stays:** a controller's buttons are for the app in front only. Which of the two is heard is the home
  screen's to say, not this browser's. On every other desktop nothing changes.

[The agent's choice, to undo: `small()` in `src/main/browser/away.ts`.]
