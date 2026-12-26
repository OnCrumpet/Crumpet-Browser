// The window losing the screen to another program, and getting it back.
import { crumpetTv, tvShell } from '../../platform';
import { screen, type WebContents } from 'electron';
import { isSmallPicture } from '../../shared/small-picture';
import type { Core } from './core';

/** What this part adds to the browser for the other parts to use. */
export interface AwayPart {
  /** Minimises a full-screen window a moment after it loses the screen. */
  awayTimer: NodeJS.Timeout | undefined;
  /** The window has the screen again: sound returns and the page wakes. */
  returned: () => void;
  /** True while the window is off the screen or minimised because it lost the screen in full screen. */
  awayFromFullScreen: () => boolean;
  /** True while the window is a small picture over another app, which has the keys. */
  besideAnother: () => boolean;
  /** True while the window is as small as that picture, whoever has the keys. */
  windowSmall: () => boolean;
}

export function createAway(core: Core): Omit<AwayPart, 'awayTimer'> {
  // A TV shows one thing at a time. When another app comes in front: what is
  // playing is paused, by the layer, with the site's own key; the app is
  // silenced; a fullscreen window is minimised (on a TV's desktop, hidden). Sound returns with the
  // window; playback waits for the person.
  core.awayTimer = undefined;
  // A page's own message box ("Are you sure?") is a window of this same
  // program, which the desktop gives the focus to. That is not leaving: with
  // the window taken off the screen for it, the browser was gone and the
  // question with it. Electron has no public event for such a box; this one
  // is its own, by which it puts the box up. Should a later engine not have
  // it, the browser behaves as it did before (the end-to-end test "a page
  // that asks to confirm" would say so). The page stands still while its box
  // is up, so that it runs again is how the end of it is known.
  const asking = new Set<WebContents>();
  core.eachPage((wc) => {
    const answered = (): void => {
      if (!asking.delete(wc)) return;
      // The desktop gives the focus back in a moment; if it went to another program meanwhile, that is leaving.
      setTimeout(() => {
        if (!core.win.isDestroyed() && !core.win.isFocused() && core.win.isFullScreen() && core.awayAt === 0) away();
      }, 700);
    };
    (wc as NodeJS.EventEmitter).on('-run-dialog', (box: { frame?: Electron.WebFrameMain; dialogType?: string }) => {
      // (`prompt()` has no box: Electron answers it with nothing.)
      if (!box?.frame || box.dialogType === 'prompt') return;
      asking.add(wc);
      void box.frame.executeJavaScript('0').then(answered, answered);
    });
    wc.on('did-navigate', answered);
    wc.on('render-process-gone', answered);
    wc.once('destroyed', answered);
  });
  // On a TV with Crumpet OS the window can be a small picture in a corner, over
  // another app: seen and perhaps heard, only without the keys. What plays goes on
  // (docs/decisions, 2026-12-26). The size says so, and is there before the keys go.
  const small = (): boolean => {
    if (!crumpetTv() || core.win.isDestroyed() || !core.win.isVisible() || core.win.isMinimized()) return false;
    const bounds = core.win.getBounds();
    return isSmallPicture(bounds, screen.getDisplayMatching(bounds).bounds);
  };
  /** Watched without the keys: awake and with its sound, but a controller's buttons are for the app in front. */
  let beside = false;
  /** It was so since it last had the keys: what came in front meanwhile was not given them (layout.ts). */
  let owed = false;
  const goOnBeside = (): void => {
    beside = true;
    owed = true;
    clearTimeout(core.awayTimer);
    core.awayAt = 0;
    core.windowAway = true;
    core.windowIsSmall();
    core.tellFront();
    if (core.page.isDestroyed() || core.surface !== 'page') return;
    core.thaw(core.page);
    core.page.setAudioMuted(false);
  };
  core.win.on('resize', () => {
    if (core.win.isFocused()) return;
    if (small()) {
      if (!beside) goOnBeside();
      return;
    }
    if (!beside) return;
    // Large again. If the two change places, the keys come only once the other
    // one is small, which may take it seconds (Crumpet OS waits up to six); else this one is covered now.
    clearTimeout(core.awayTimer);
    core.awayTimer = setTimeout(() => {
      if (beside && !core.win.isDestroyed() && !core.win.isFocused() && !small()) away();
    }, 6500);
  });
  const away = (): void => {
    if (core.page.isDestroyed() || asking.size > 0) return;
    if (small()) {
      goOnBeside();
      return;
    }
    beside = false;
    core.page.send('longboard:away');
    core.page.setAudioMuted(true);
    // Everything else on the page stops too, once the window has really lost
    // its place (not for a moment, as when one of its own lists opens).
    if (core.surface === 'page') core.freezeSoon(core.page);
    core.awayAt = Date.now();
    core.windowAway = true;
    core.tellFront();
    clearTimeout(core.awayTimer);
    // With a page small over another one, the home screen makes this window small now, which may take a moment.
    const kept = core.smallPage() !== null;
    core.awayTimer = setTimeout(
      () => {
        if (
          core.win.isDestroyed() ||
          !core.win.isFullScreen() ||
          core.win.isFocused() ||
          !core.win.isVisible() ||
          small()
        )
          return;
        const left = core.smallPage();
        if (left) {
          core.freezeSoon(left);
          core.smallSeen(false);
        }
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
      },
      kept ? 7000 : 700,
    );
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
    // Back on the screen, but small and beside another app.
    if (small() && !core.win.isFocused()) {
      goOnBeside();
      return;
    }
    beside = false;
    core.awayAt = 0;
    core.windowAway = false;
    core.tellFront();
    const kept = core.smallPage();
    if (kept) {
      core.thaw(kept);
      core.smallSeen(true);
    }
    if (owed && core.win.isFocused()) {
      owed = false;
      const front = core.active();
      if (!front.isDestroyed()) front.focus();
    }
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
  return {
    returned,
    awayFromFullScreen: () => fromFullScreen,
    // Also in the moment when it has the size and nothing here has heard of it yet: what is put in front
    // would take the keys.
    besideAnother: () => !core.win.isFocused() && (beside || small()),
    windowSmall: small,
  };
}
