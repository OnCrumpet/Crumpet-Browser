// The window losing the screen to another program, and getting it back.
import { tvShell } from '../../platform';
import type { Core } from './core';

/** What this part adds to the browser for the other parts to use. */
export interface AwayPart {
  /** Minimises a full-screen window a moment after it loses the screen. */
  awayTimer: NodeJS.Timeout | undefined;
  /** The window has the screen again: sound returns and the page wakes. */
  returned: () => void;
  /** True while the window is off the screen or minimised because it lost the screen in full screen. */
  awayFromFullScreen: () => boolean;
}

export function createAway(core: Core): Omit<AwayPart, 'awayTimer'> {
  // A TV shows one thing at a time. When another app comes in front: what is
  // playing is paused, by the layer, with the site's own key; the app is
  // silenced; a fullscreen window is minimised (on a TV's desktop, hidden). Sound returns with the
  // window; playback waits for the person.
  core.awayTimer = undefined;
  const away = (): void => {
    if (core.page.isDestroyed()) return;
    core.page.send('longboard:away');
    core.page.setAudioMuted(true);
    // Everything else on the page stops too, once the window has really lost
    // its place (not for a moment, as when one of its own lists opens).
    if (core.surface === 'page') core.freezeSoon(core.page);
    core.awayAt = Date.now();
    core.windowAway = true;
    core.tellFront();
    clearTimeout(core.awayTimer);
    core.awayTimer = setTimeout(() => {
      if (core.win.isDestroyed() || !core.win.isFullScreen() || core.win.isFocused() || !core.win.isVisible()) return;
      // On a TV's desktop the window is taken off the screen altogether, not
      // minimised. Plasma Bigscreen, choosing an entry whose window is still
      // there, only brings that window back as it was, and it counts this
      // one as whichever entry names it: Crumpet Browser's own or a web
      // app's. So Crumpet Browser came back showing the app last used, or an
      // app's entry came back showing Home. A minimised window cannot bring
      // itself back under Wayland either (tried on KDE, 2026-12-13: it
      // stayed minimised). With no window there, every entry starts Crumpet
      // Browser again, and what was asked for is what is shown.
      fromFullScreen = true;
      if (tvShell()) {
        hidden = true;
        core.win.hide();
      } else if (!core.win.isMinimized()) core.win.minimize();
    }, 700);
  };
  // Shown again, the window does not come back full screen by itself (seen
  // on KDE under Wayland): it is put back as it was taken off.
  let hidden = false;
  let fromFullScreen = false;
  const returned = (): void => {
    if (core.win.isVisible() && !core.win.isMinimized()) fromFullScreen = false;
    if (hidden && core.win.isVisible()) {
      hidden = false;
      if (!core.win.isFullScreen()) core.win.setFullScreen(true);
    }
    clearTimeout(core.awayTimer);
    core.awayAt = 0;
    core.windowAway = false;
    core.tellFront();
    if (!core.page.isDestroyed() && core.surface === 'page') {
      core.thaw(core.page);
      core.page.setAudioMuted(false);
    }
  };
  core.win.on('blur', away);
  core.win.on('minimize', away);
  core.win.on('hide', away);
  core.win.on('focus', returned);
  core.win.on('restore', returned);
  core.win.on('show', returned);
  return { returned, awayFromFullScreen: () => fromFullScreen };
}
