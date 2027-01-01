// The parental lock: which sites are allowed and when a PIN is asked for (shared/lock.ts decides).
import { join } from 'node:path';
import type { WebContents } from 'electron';
import { noticePageUrl } from '../navigation';
import { readLock, writeLock } from '../lock';
import { readJson } from '../store';
import { hasPin, homeSites, onHomeSite, type Lock } from '../../shared/lock';
import { harmKey, warnsOfHarm } from '../../shared/harmful';
import { isYoutube } from '../../shared/privacy';
import { restrictsYoutube } from '../../shared/lock';
import type { Core } from './core';
import { isNotice } from './core';
import { l } from '../../shared/i18n';
import { PRODUCT } from '../../shared/product';

/** What this part adds to the browser for the other parts to use. */
export interface LockPart {
  /** The lock as saved in lock.json, LOST_PIN when that is damaged, or null when no PIN is set. */
  lock: Lock | null;
  /** True once the PIN has been given for browsing; until "Lock again" or the end of this run. */
  unlocked: boolean;
  /** Wrong PINs in a row. */
  pinFailures: number;
  /** The time before which no PIN is accepted, after wrong ones (milliseconds since 1970). */
  pinNotBefore: number;
  /** What the PIN on screen is being asked for. `set` is the two entries of a new PIN. */
  pinFor:
    { title: string; note: string; then: () => void; back?: 'settings' } | { set: true; first: string | null } | null;
  /** Keeps the lock as it now is. Says so on the screen when that fails, and answers false. */
  saveLock: () => boolean;
  /** What blockReason (main/navigation.ts) needs to decide whether an address may open. */
  navRules: () => {
    automation: boolean;
    httpsOnly: boolean;
    onlySites: string[] | null;
    extensions: string[];
    harmful: (url: string) => boolean;
  };
  /** The sites the person said to open in spite of the warning, for this run (shared/harmful.ts). */
  openedAnyway: Set<string>;
  /**
   * Locking: a page that is not on one of Home's sites gives way to the
   * notice saying so, in every tab, and Back leads to nothing opened while
   * it was unlocked.
   */
  lockViews: () => void;
  /** Whether the lock keeps an address shut now, one opened before it was locked too. */
  shut: (url: string) => boolean;
  /** Loads the pages of YouTube again: what they show was asked for with or without its Restricted Mode, which has just changed. */
  matchYoutube: () => void;
  /** Does `then` at once when there is no PIN to ask for, and after the PIN has been given when there is. */
  withPin: (title: string, then: () => void) => void;
  /** The same, for changes to what is on Home: asked for only while Home decides which sites open. */
  withPinForHome: (then: () => void) => void;
}

export function createLock(
  core: Core,
): Omit<LockPart, 'lock' | 'unlocked' | 'pinFailures' | 'pinNotBefore' | 'pinFor'> {
  core.lock = readLock(core.dataDir, (why) => {
    core.complain('lock.json')(why);
    core.unreadable.push('lock.json');
  });
  /** True once the PIN has been given for browsing; until "Lock again" or the end of this run. */
  core.unlocked = false;
  // Wrong PINs are counted across starts: closing Crumpet Browser from the TV's
  // app list and starting it again must not give three more free guesses.
  const waitFile = join(core.dataDir, 'pin-wait.json');
  const waited = readJson(waitFile) as { failures?: unknown; notBefore?: unknown } | null;
  core.pinFailures =
    typeof waited?.failures === 'number' && Number.isSafeInteger(waited.failures) && waited.failures > 0
      ? Math.min(waited.failures, 1000)
      : 0;
  core.pinNotBefore =
    typeof waited?.notBefore === 'number' && Number.isFinite(waited.notBefore)
      ? Math.min(waited.notBefore, Date.now() + 60 * 60_000)
      : 0;
  /** What the PIN on screen is being asked for. `set` is the two entries of a new PIN. */
  core.pinFor = null;
  const saveLock = (): boolean => {
    if (writeLock(core.dataDir, core.lock)) return true;
    core.notify(l('The parental lock could not be saved. This change ends when {app} closes', { app: PRODUCT.name }));
    return false;
  };
  /** The sites that open without the PIN, or null when every site does. */
  const onlySites = (): string[] | null =>
    core.lock?.homeOnly && !core.unlocked ? homeSites([...core.apps, ...core.saved]) : null;
  const navRules = (): {
    automation: boolean;
    httpsOnly: boolean;
    onlySites: string[] | null;
    extensions: string[];
    harmful: (url: string) => boolean;
  } => ({
    automation: core.options.automation,
    httpsOnly: core.config.httpsOnly === true,
    onlySites: onlySites(),
    extensions: core.extensions.ids(),
    harmful: (url) =>
      warnsOfHarm(core.config) && !openedAnyway.has(harmKey(url) ?? '') && core.deps.harmful.listsPage(url),
  });
  const openedAnyway = new Set<string>();
  /** Views whose earlier pages are still to be taken off: the engine does not do it while a page is on its way. */
  const uncleared = new WeakSet<Electron.WebContents>();
  const clearEarlier = (wc: Electron.WebContents): void => {
    // Unlocked again meanwhile: what was opened is the person's to go back to.
    if (!onlySites()) return void uncleared.delete(wc);
    wc.navigationHistory.clear();
    if (wc.navigationHistory.getAllEntries().length > 1) uncleared.add(wc);
    else uncleared.delete(wc);
  };
  /** Whether the lock keeps an address shut now. */
  const shut = (url: string): boolean => {
    const sites = onlySites();
    return sites !== null && /^https?:/i.test(url) && !onHomeSite(url, sites);
  };
  const giveWay = (wc: Electron.WebContents, url: string): void => {
    void wc
      .loadURL(noticePageUrl('locked', url))
      .catch(() => undefined)
      .then(() => {
        if (!wc.isDestroyed()) clearEarlier(wc);
      });
  };
  const lockViews = (): void => {
    const sites = onlySites();
    if (!sites) return;
    for (const view of core.views.values()) {
      const wc = view.webContents;
      if (wc.isDestroyed()) continue;
      const url = wc.getURL();
      if (isNotice(url) || onHomeSite(url, sites)) clearEarlier(wc);
      else giveWay(wc, url);
    }
    // Last: the tab that comes to the front instead may be loaded again (matchYoutube).
    core.closePrivate();
  };
  /** Whether the page in each view was asked for in Restricted Mode. */
  const askedRestricted = new WeakMap<Electron.WebContents, boolean>();
  /** Views with another page on its way: loading again now would bring back the one before it. It is looked at when it has come. */
  const coming = new WeakSet<Electron.WebContents>();
  /** Views whose page of YouTube is being loaded again by matchYoutube. */
  const matching = new WeakSet<Electron.WebContents>();
  core.eachPage((wc) => {
    // As it was when the page was asked for, which on a slow site is not how it is when the page comes.
    let was = false;
    const note = (d: { isMainFrame: boolean; isSameDocument: boolean }): void => {
      if (!d.isMainFrame || d.isSameDocument) return;
      was = restrictsYoutube(core.lock, core.unlocked);
      coming.add(wc);
    };
    const soon = (): void => {
      setImmediate(() => {
        if (!core.win.isDestroyed()) matchYoutube();
      });
    };
    wc.on('did-start-navigation', note);
    wc.on('did-redirect-navigation', note);
    wc.on('did-navigate', (_e, url) => {
      askedRestricted.set(wc, was);
      coming.delete(wc);
      matching.delete(wc);
      // Asked for before the lock went on.
      if (shut(url)) {
        setImmediate(() => {
          if (!wc.isDestroyed() && shut(wc.getURL())) giveWay(wc, url);
        });
        return;
      }
      if (uncleared.has(wc)) clearEarlier(wc);
      soon();
    });
    // It never came, and the page before it stays.
    wc.on('did-stop-loading', () => {
      if (!coming.delete(wc)) return;
      if (uncleared.has(wc)) clearEarlier(wc);
      if (!matching.delete(wc)) return soon();
      // YouTube, loaded again to be restricted, and stopped or sent elsewhere: not asked over and over, nor left as it is.
      if (isYoutube(wc.getURL()) && restrictsYoutube(core.lock, core.unlocked)) giveWay(wc, wc.getURL());
    });
  });
  const matchYoutube = (): void => {
    if (core.surface === 'page') matchIn(core.page);
    // One that is small beside it goes on too.
    const small = core.smallPage();
    if (small) matchIn(small);
  };
  const matchIn = (wc: WebContents): void => {
    if (wc.isDestroyed() || coming.has(wc) || !isYoutube(wc.getURL())) return;
    if (askedRestricted.get(wc) === restrictsYoutube(core.lock, core.unlocked)) return;
    // One that gives way to the notice (lockViews) is on its way out: loading it again would keep it.
    const sites = onlySites();
    if (sites && !onHomeSite(wc.getURL(), sites)) return;
    matching.add(wc);
    core.reloadInPlace(wc);
  };
  const withPin = (title: string, then: () => void): void => {
    if (!hasPin(core.lock)) return then();
    core.pinFor = { title, note: '', then };
    core.panel = 'pin';
    core.layout();
  };
  const withPinForHome = (then: () => void): void =>
    core.lock?.homeOnly && !core.unlocked ? withPin(l('Enter the PIN to change what is on Home'), then) : then();
  return { saveLock, navRules, openedAnyway, lockViews, shut, matchYoutube, withPin, withPinForHome };
}
