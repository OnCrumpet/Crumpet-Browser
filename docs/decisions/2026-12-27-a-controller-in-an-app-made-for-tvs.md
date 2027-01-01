# 2026-12-27: a controller in an app made for TVs

Reported by Crumpet OS in four rounds of its audience and tried there by hand
with a virtual Xbox 360 controller: on YouTube's interface for TVs a
controller's A drew Crumpet Browser's ring round a button and could not press it,
and Down could not reach "Watch as guest". The remote's OK pressed it at once.

- **Cause.** On a site shown as an app for TVs (`view.device: "tv"`) a remote's
  keys are left to the site, which moves a highlight of its own. A controller's
  buttons are no keys: they went to Crumpet Browser's highlight instead, over the
  site's.
- **Decided: there, a controller's arrows and A are pressed as the keys they
  stand for** (the arrow keys and Enter, by the shell, as its B already was). The
  on-screen keyboard, an open list and the pointer come first, as before.
- **In such an app's player too.** The stick and the arrows no longer skip by
  themselves and A no longer plays and pauses by itself: each does what the
  remote's key does, which is what the app shows on the screen. X still plays and
  pauses, and LB and RB still skip.
- **A on a text field of the app's own still brings up the on-screen keyboard**, which
  the remote's OK does not do there: it is the field's own key.
- Up again where the app has nowhere further up opens the menu, as from a remote.
- The automation guard still refuses a sign-up or purchase button that has the page's
  focus, pressed this way (tested), as it does from a remote.

Andrew asked for the controller to work there (2026-12-27). How it behaves in the
player is an assumption of the agent's; to undo it, give `startPolling` in
`src/layer/index.ts` `core.mode` again.
