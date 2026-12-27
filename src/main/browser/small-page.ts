// A page that goes on small over another one, inside this window. On a TV
// with Crumpet OS the window itself can be the small second picture (away.ts).
// There is one window for every website, so another one opened from the home
// screen would take the small one's place. It does not: the page that was in
// the corner stays there, now as a view of its own over the page that opens,
// and when this window goes small once more, it is that page it shows
// (docs/decisions, 2026-12-26).
import { app, powerSaveBlocker, type WebContents } from 'electron';
import { crumpetTv } from '../../platform';
import { nextCorner, smallPageBounds, type Corner } from '../../shared/small-picture';
import { panelWidth, sizeOf } from '../../shared/config';
import { direction, pickLanguage, uiLanguage } from '../../shared/i18n';
import { createTvHome } from '../tv-home';
import { tvZoom } from '../zoom';
import type { Core } from './core';
import { blockReason, isLoadFailure, mayLeadTo, retryDelaySeconds } from '../navigation';
import { isNotice } from './core';

/** What this part adds to the browser for the other parts to use. */
export interface SmallPagePart {
  /** The place of the page that is shown small over the one in front, or null. */
  smallPlace: string | null;
  /** The menu is open because the home screen asked for what can be done with the small page. */
  menuAtSmall: boolean;
  /** Opens it. */
  openSmallMenu: () => void;
  /** The page itself, for as long as there is one. */
  smallPage: () => WebContents | null;
  /** Another program opens something here, with `open`: what this window shows small stays, unless `same` says that it is just that. */
  openBesideSmall: (same: (url: string, place: string) => boolean, open: () => void) => void;
  /** This place comes in front, so it is small no longer. */
  notSmall: (place: string) => void;
  /** Where something opens that was meant for `place`: never in place of the small page. */
  besideSmall: (place: string) => string;
  /** The small page becomes the page in front, and the one there stands still behind it. */
  onlySmall: () => void;
  /** The two change places. */
  swapSmall: () => void;
  /** The small page is heard too. */
  hearSmall: () => void;
  smallHeard: () => boolean;
  /** Whether the small page may go to this address by itself, as one that loads itself again does. Only within its site: nobody is asked about it. */
  smallMayGo: (wc: WebContents, url: string) => boolean;
  moveSmall: () => void;
  /** Takes the small page away and closes it. */
  closeSmall: () => void;
  /** Puts the small page where it belongs, over everything else in the window. */
  layoutSmall: () => void;
  /** The window has left the screen with the small page in it, or is back: nobody needs the screen for one that is not seen. */
  smallSeen: (seen: boolean) => void;
  /** This window has just become the home screen's small picture. */
  windowIsSmall: () => void;
}

/** Longer than a slow TV needs to make a window large (away.ts). */
const STAYS_SMALL_MS = 15_000;

export function createSmallPage(core: Core): SmallPagePart {
  const home = createTvHome(crumpetTv());
  let corner: Corner = 'bottom right';
  let heard = false;
  /** The place of the page beside it, where the next address opens too. */
  let large: string | null = null;
  let awake: number | undefined;
  /** What was asked for is to be seen large, so becoming small is no reason to put the small page in front: that was asked for before. */
  let opening = false;

  const smallPage = (): WebContents | null => {
    const wc = core.smallPlace === null ? undefined : core.views.get(core.smallPlace)?.webContents;
    return wc && !wc.isDestroyed() ? wc : null;
  };
  /** Somebody watches it: the screen stays on, whatever the page in front does. */
  const smallSeen = (seen: boolean): void => {
    if (seen && core.smallPlace !== null) awake ??= powerSaveBlocker.start('prevent-display-sleep');
    if (seen || awake === undefined) return;
    powerSaveBlocker.stop(awake);
    awake = undefined;
  };
  /** No page is small any more; what becomes of it is the caller's to say. */
  const forget = (): void => {
    core.smallPlace = null;
    heard = false;
    smallSeen(false);
  };

  // A page that loads itself again, as many cameras' do, can meet a network that is gone for a moment. In front it
  // would have a notice with a way on; small it has no room for one, so it is only tried again.
  let failed: { wc: WebContents; url: string; tries: number } | null = null;
  let again: NodeJS.Timeout | undefined;
  /** It is in front now: what did not load is loaded there, where a failure is said. */
  const loadLarge = (wc: WebContents | null): void => {
    if (!wc || failed?.wc !== wc) return;
    const { url } = failed;
    failed = null;
    clearTimeout(again);
    setImmediate(() => {
      // Not where something else has been opened in it meanwhile.
      if (!core.win.isDestroyed() && !wc.isDestroyed() && wc === core.page && !wc.isLoading())
        void wc.loadURL(url).catch(() => undefined);
    });
  };

  let waitsLarge: NodeJS.Timeout | undefined;
  // Should the window stay small after all, as when somebody goes back before it is large, it shows the small page alone again.
  const staysSmall = (): void => {
    clearTimeout(waitsLarge);
    waitsLarge = setTimeout(() => {
      if (!opening || core.win.isDestroyed() || core.win.isFocused() || !core.windowSmall()) return;
      opening = false;
      windowIsSmall();
    }, STAYS_SMALL_MS);
  };

  const keepSmall = (same: (url: string, place: string) => boolean): void => {
    // The window may be on its way to the corner while somebody opens the next thing. One that has the keys is not.
    if (smallPage()) {
      opening = !core.win.isFocused() || core.windowSmall();
      staysSmall();
      return;
    }
    const url = core.page.isDestroyed() ? '' : core.page.getURL();
    if (!core.windowSmall() || core.surface !== 'page' || core.isPanel(core.partition) || isNotice(url)) return;
    if (same(url, core.partition)) return;
    const place = core.partition;
    core.smallPlace = place;
    heard = false;
    smallSeen(true);
    opening = true;
    staysSmall();
    // Home is beside it until what was asked for is there, and stays if that needs a PIN or an answer first.
    core.usePartition(placeBeside());
    core.surface = 'home';
    core.panel = null;
    core.layout();
    // The media controls are about the page in front.
    core.playsStill();
    home.tell('keeps');
    void home.corner().then((at) => {
      if (!at || core.win.isDestroyed()) return;
      corner = at;
      core.layout();
    });
  };

  const openBesideSmall = (same: (url: string, place: string) => boolean, open: () => void): void => {
    // Just what is small already: it becomes large, as it does when the whole window is small.
    const small = smallPage();
    if (small && core.smallPlace !== null && same(small.getURL(), core.smallPlace)) {
      onlySmall();
      home.tell('none');
    } else keepSmall(same);
    if (core.smallPlace === null) {
      open();
      return;
    }
    const empty = large;
    open();
    // It had a tab of its own already.
    if (empty !== null && empty !== core.partition && empty !== core.smallPlace && core.isTab(core.partition)) {
      const wc = core.views.get(empty)?.webContents;
      if (wc && !wc.getURL()) core.tabAction('close', empty);
      large = core.partition;
    }
  };

  const placeBeside = (): string => {
    // Never an app's own session, nor a private tab: what opens next is not meant for those.
    const fits = large !== null && large !== core.smallPlace && core.views.has(large) && core.isTab(large);
    if (large === null || !fits || core.isPrivate(large)) large = core.newTabPlace();
    return large;
  };
  // An app with a session of its own is itself there and nowhere else: opened again, it is small no longer.
  const besideSmall = (place: string): string =>
    core.smallPlace === null || place !== core.smallPlace || !core.isTab(place) ? place : placeBeside();

  const onlySmall = (): void => {
    const place = core.smallPlace;
    if (place === null) return;
    if (!smallPage()) {
      closeSmall();
      return;
    }
    forget();
    core.usePartition(place);
    core.showPage();
    core.applyZoom();
    core.playsStill();
    loadLarge(core.page);
  };

  const windowIsSmall = (): void => {
    if (opening) return;
    onlySmall();
    // Said of one that did not load too: the home screen would go by the word before it, that two are kept.
    if (core.surface === 'page' && !core.isPanel(core.partition) && !isNotice(core.page.getURL())) home.tell('can');
  };

  const swapSmall = (): void => {
    // An extension's panel belongs to the page under it.
    core.closeExtensionPanel();
    const place = core.smallPlace;
    if (place === null || !smallPage()) return;
    // With nothing beside it but Home there is nothing to put in its corner.
    if (!core.pageLoaded() || isNotice(core.page.getURL())) {
      onlySmall();
      home.tell('none');
      return;
    }
    // Named first: usePartition leaves the small one running and on the screen.
    core.smallPlace = core.partition;
    core.usePartition(place);
    large = place;
    core.showPage();
    core.applyZoom();
    core.playsStill();
    loadLarge(core.page);
  };

  const closeSmall = (): void => {
    const place = core.smallPlace;
    if (place === null) return;
    forget();
    home.tell('none');
    const gone = core.views.get(place);
    if (core.isTab(place) && core.tabPlaces().length > 1) core.tabAction('close', place);
    else if (gone) {
      // An app's own view; or the only tab, under an app with a view of its own.
      core.views.delete(place);
      core.win.contentView.removeChildView(gone);
      if (core.isPrivate(place)) void gone.webContents.session.clearStorageData().catch(() => undefined);
      gone.webContents.close();
    }
    core.layout();
    core.playsStill();
    // Two pages of one site share their zoom in the engine.
    core.applyZoom();
  };

  const layoutSmall = (): void => {
    // The browser's own screens are over every page but the small one, also over one that was small until now.
    const order = core.win.contentView.children;
    if (order.indexOf(core.chromeView) < order.indexOf(core.pageView))
      core.win.contentView.addChildView(core.chromeView);
    if (core.smallPlace === null) return;
    const view = core.views.get(core.smallPlace);
    const wc = smallPage();
    if (!view || !wc) {
      // It closed itself, or was closed as a tab.
      forget();
      core.applyZoom();
      home.tell('none');
      return;
    }
    const [width = 0, height = 0] = core.win.getContentSize();
    const beside =
      (core.panel !== null && core.panel !== 'reader') || (core.surface === 'page' && core.isPanel(core.partition));
    const strip = beside ? Math.round(width * panelWidth(sizeOf(core.config, core.deps.systemSize))) : 0;
    // Beside a website a panel's keyboard is as narrow as the panel, and in nobody's way.
    const keyboard = beside && core.surface === 'page' ? null : (core.keyboardUp.get(core.active()) ?? null);
    const mirrored = direction(pickLanguage([app.getLocale()])) === 'rtl';
    // Beside a website a panel is a view at the right, which the engine may mirror; over Home it is where the lines end (chrome.html).
    const side = (core.surface === 'home' ? direction(uiLanguage()) === 'rtl' : mirrored) ? 'left' : 'right';
    const at = smallPageBounds({ width, height }, corner, { strip, side, keyboard, mirrored });
    view.setBounds(at);
    view.setVisible(true);
    const all = core.win.contentView.children;
    if (all[all.length - 1] !== view) core.win.contentView.addChildView(view);
    const zoom = tvZoom(at);
    if (Math.abs(wc.getZoomFactor() - zoom) > 0.001) wc.setZoomFactor(zoom);
    wc.setAudioMuted(!heard);
  };

  core.eachPage((wc) => {
    // It has no use for the keys: a click on it, or the page itself, may take them.
    wc.on('focus', () => {
      if (wc !== smallPage() || core.besideAnother()) return;
      const front = core.active();
      if (!front.isDestroyed()) front.focus();
    });
    wc.on('render-process-gone', () => {
      setImmediate(() => {
        if (!core.win.isDestroyed() && wc === smallPage() && wc.isCrashed()) closeSmall();
      });
    });
    wc.on('did-fail-load', (_e, code, _text, url, isMainFrame) => {
      if (wc !== smallPage() || !isMainFrame || !isLoadFailure(code, url)) return;
      const tries = (failed?.wc === wc ? failed.tries : 0) + 1;
      failed = { wc, url, tries };
      clearTimeout(again);
      again = setTimeout(
        () => {
          if (core.win.isDestroyed() || wc !== smallPage() || failed?.wc !== wc) return;
          if (blockReason(url, core.navRules())) closeSmall();
          else void wc.loadURL(url).catch(() => undefined);
        },
        retryDelaySeconds(tries) * 1000,
      );
    });
    wc.on('did-navigate', () => {
      if (failed?.wc === wc) failed = null;
    });
    // Put behind a notice, as when the browser is locked, it is nothing to watch.
    wc.on('did-navigate', (_e, url) => {
      if (wc === smallPage() && isNotice(url)) closeSmall();
    });
  });
  const isLarge = (): void => {
    if (!core.windowSmall()) opening = false;
  };
  core.win.on('resize', isLarge);
  core.win.on('focus', isLarge);

  return {
    smallPlace: null,
    menuAtSmall: false,
    openSmallMenu: () => {
      if (!smallPage() || core.panel === 'prompt') return;
      // The on-screen keyboard would lie over it, and has the keys: Back puts it away, as from a remote (keys.ts).
      const front = core.active();
      if (core.keyboardUp.has(front) && !front.isDestroyed())
        for (const type of ['keyDown', 'keyUp'] as const) front.sendInputEvent({ type, keyCode: 'Escape' });
      // Drawn as opened anew, also when it is open.
      core.panel = null;
      core.layout();
      core.menuAtSmall = true;
      core.panel = 'menu';
      core.layout();
      core.menuAtSmall = false;
    },
    smallPage,
    openBesideSmall,
    notSmall: (place) => {
      if (place !== core.smallPlace) return;
      const wc = smallPage();
      forget();
      home.tell('none');
      loadLarge(wc);
    },
    besideSmall,
    onlySmall,
    swapSmall,
    hearSmall: () => {
      heard = !heard;
      core.layout();
    },
    smallHeard: () => heard,
    smallMayGo: (wc, url) =>
      wc === smallPage() &&
      !core.otherSite(wc.getURL(), url) &&
      mayLeadTo(wc.getURL(), url) &&
      !blockReason(url, core.navRules()),
    moveSmall: () => {
      corner = nextCorner(corner);
      core.layout();
    },
    closeSmall,
    layoutSmall,
    smallSeen,
    windowIsSmall,
  };
}
