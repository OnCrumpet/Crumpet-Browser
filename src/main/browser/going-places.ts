// Opening pages: Home, tabs, Back, and what happens when a page arrives,
// fails or tries to go somewhere (every address is checked by blockReason in
// main/navigation.ts, and there are no pop-up windows). Also here: the tip
// about the menu, adding to history and to Home's recent sites, tv.css going
// into each page, keeping the chrome view where it is, and the window's resize.
import { powerSaveBlocker, type WebContents } from 'electron';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { hasPin } from '../../shared/lock';
import { searchUrl, siteName } from '../../shared/address';
import { addRecent, titleRecent } from '../../shared/home';
import {
  blockReason,
  blockedMessage,
  certificatePageUrl,
  crashedPageUrl,
  describeBlockedUrl,
  isCertificateError,
  isLoadFailure,
  isRefusedHere,
  mayLeadTo,
  noticePageUrl,
  offlinePageUrl,
  refusedPageUrl,
  retriesFor,
  retryDelaySeconds,
} from '../navigation';
import { readJson, writeJson } from '../store';
import { MENU_TIP } from '../../shared/about';
import { addVisit, titleVisit } from '../../shared/history';
import { wantsTv } from '../../shared/profile';
import { PRODUCT } from '../../shared/product';
import {
  keepsTabs,
  parseTabs,
  tabForApp,
  tabsToKeep,
  nextPlace,
  type KeptTab,
  type VideoPlace,
} from '../../shared/tabs';
import { appFor, appPartition } from '../../shared/apps';
import type { Core } from './core';
import { isNotice, SCREENS_URL } from './core';
import { goesWithPage } from './site-asks';
import { l, ln } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface GoingPlacesPart {
  /** Loads a page that failed once more, after a wait. */
  retryTimer: NodeJS.Timeout | undefined;
  /** The link the highlight is on, on a notice that is up (the layer says); null for none. */
  noticeLink: string | null;
  /** The menu has been opened on a website: the tip about how to open it is not shown again. */
  menuLearned: () => void;
  /** Puts the website view in front, awake and with its sound on. */
  showPage: () => void;
  /** Tabs: a new one (which starts on Home), bringing one in front, or closing one. */
  tabAction: (op: unknown, id: unknown) => void;
  /** Puts Home in front. The page stays loaded, silent and frozen. */
  showHome: () => void;
  /** The tab most recently in front: where an address opens when an app's own view is in front, or none is. */
  lastTab: string;
  /** The places of the open tabs, in the order they were opened; those kept from the last run and not yet looked at come last. */
  tabPlaces: () => string[];
  /** Whether there is a page after this one, and one that may open. */
  canGoForward: () => boolean;
  goForward: () => void;
  /** Closes every private tab: part of locking. */
  closePrivate: () => void;
  /** A tab kept from the last run that has not been opened yet: what it will show. Undefined for any other tab. */
  keptTab: (place: string) => KeptTab | undefined;
  /** The page in a view says how far its video has got; 0 of 0 for none. Kept with the tab. */
  videoAt: (wc: WebContents, at: unknown, length: unknown) => void;
  /** The place a kept tab's video was at, for the page now starting in its view at that address. Given once. */
  takeVideo: (wc: WebContents, url: string) => VideoPlace | undefined;
  /** Forgets how far every video had got: part of clearing what was opened. A page still open is not listened to again until it shows another address. */
  forgetVideos: () => void;
  /** Loads the page in a view again, with its video going on where it was. */
  reloadInPlace: (wc: WebContents) => void;
  /** The tab that was in front when Crumpet Browser was last closed, while it has not been opened and nothing else has. */
  leftTab: () => { place: string; tab: KeptTab } | null;
  /** Offers the tabs kept from the last run again, behind the tab Crumpet Browser starts in. Called once, at the start. */
  restoreTabs: () => void;
  /**
   * Opens an app that lives in the session everything shares: in the tab
   * that already shows it, as it is, or afresh in the first tab; tabs of
   * it kept from the last run go (shared/tabs.ts, `tabForApp`).
   */
  openAppInTab: (url: string, isApps: (url: string) => boolean) => void;
  /**
   * Makes the view for a place the page in front. A tab's view is kept
   * behind the one in front; an app's own view is closed when another
   * takes its place.
   */
  usePartition: (next: string) => void;
  /** The place of a tab that is not there yet. */
  newTabPlace: () => string;
  /** Opens an address the person asked for. `remember` puts it on Home. `inSession` is the place it opens in: a tab, or an app's own session. */
  open: (asked: string, remember: boolean, inSession?: string) => void;
  /** Opens a page in a tab of the session everything shares: where extensions live. Not put on Home. */
  openInSharedTab: (url: string) => void;
  /**
   * An extension's toolbar button, chosen in the menu for the tab in front:
   * its panel opens in a strip beside the tab, which stays the tab in front
   * for extensions; a button with no panel just tells its extension.
   */
  pressExtensionButton: (id: string) => void;
  /**
   * An extension opens its own panel. Only over a website with nothing of
   * Crumpet Browser's in front; false when it was not opened. `page` gives
   * the panel's address for the tab in front.
   */
  openExtensionPanel: (id: string, page: (tab: WebContents) => string | null) => boolean;
  /** An extension closes a tab. The only one stays open, behind Home. */
  closeTabOf: (tab: WebContents) => void;
  /** Shuts an extension's panel, if one is open, and puts the tab under it in front again. */
  closeExtensionPanel: () => void;
  /**
   * Where Back leads in the view's history, or -1 when it leads Home.
   * - Crumpet Browser's own notices are never gone back to.
   * - From a notice, the page it is about is passed over too: stepping onto
   *   it would only bring the notice back.
   * - Entries with the address being left are passed over. Some pages add a
   *   second history entry for themselves as they load (seen on the title
   *   pages of the service Steamboat was written for), and one step back
   *   would then change nothing the person can see.
   */
  backIndex: () => number;
  /** Back: to where backIndex says, or to Home. */
  goBack: () => void;
  /** True when the page in front may go to an address. A refusal is always logged and shown, never silent. */
  allowed: (url: string) => boolean;
  /** Everything opened lately has just been cleared: the page in front stays on screen, and coming back is not written down again. */
  forgetVisitTo: (wc: WebContents) => void;
}

export function createGoingPlaces(core: Core): Omit<GoingPlacesPart, 'retryTimer' | 'noticeLink' | 'lastTab'> {
  core.retryTimer = undefined;
  core.noticeLink = null;
  let retryAttempt = 0;
  let lastNoticeAt = 0;
  /** True once a real page has been shown. Until then a refused navigation would leave the view blank. */
  let pageShown = false;
  /** The address the person asked for, until its page has given its title. */
  let titleFor: string | null = null;

  // How to get the menu on a website with a remote that has no key for it:
  // said on the first website of each run, until the menu has once been
  // opened on a website. A scripted run is told only when it asks to be.
  const tipsFile = join(core.dataDir, 'tips.json');
  let menuTip =
    (readJson(tipsFile) as { menu?: unknown } | undefined)?.menu !== true &&
    // Not in the run that asks about protected video: what is said after the answer would be gone before it is read.
    !core.deps.protectedVideo.ask &&
    (!core.options.automation || process.env['LONGBOARD_TIPS'] === '1');
  let menuTipTimer: NodeJS.Timeout | undefined;
  const menuLearned = (): void => {
    clearTimeout(menuTipTimer);
    if ((readJson(tipsFile) as { menu?: unknown } | undefined)?.menu !== true) writeJson(tipsFile, { menu: true });
    menuTip = false;
  };
  /** The page in front runs again, with its sound; one that stopped working while it was behind is loaded again. */
  const wakePage = (): void => {
    core.thaw(core.page);
    core.page.setAudioMuted(false);
    if (core.page.isCrashed()) core.page.reload();
    core.matchYoutube();
  };
  const showPage = (): void => {
    core.surface = 'page';
    core.panel = null;
    wakePage();
    core.layout();
    if (menuTip) {
      menuTip = false;
      const to = core.page;
      menuTipTimer = setTimeout(() => {
        if (core.surface === 'page' && !core.panel && core.page === to && !to.isDestroyed())
          to.send('longboard:notice', l(MENU_TIP));
      }, 2500);
    }
  };

  const tabAction = (op: unknown, id: unknown): void => {
    if (core.edit) core.endEdit(false);
    const again = op === 'reopen' ? core.closedTabs[core.closedTabs.length - 1] : undefined;
    if (op === 'reopen' && !again) return;
    if (op === 'new' || op === 'private' || op === 'reopen') {
      if (tabPlaces().length >= MAX_TABS) {
        core.notify(ln(MAX_TABS, '{n} tab is open. Close it first', '{n} tabs are open. Close one first'));
        return;
      }
      // A private tab starts with nothing stored, so also without what a parent chose on a site: it needs the PIN.
      if (op === 'private' && core.lock?.homeOnly && !core.unlocked) {
        if (!hasPin(core.lock)) return core.notify(blockedMessage('locked'));
        core.withPin(l('Enter the PIN to unlock every site'), () => {
          core.unlocked = true;
          void core.refreshStarterIcons();
          tabAction('private', undefined);
        });
        return;
      }
      if (core.surface === 'page') core.setPointer(false);
      usePartition(`${op === 'private' ? 'private' : 'tab'}:${++tabCount}`);
      core.surface = 'home';
      core.panel = null;
      core.layout();
      if (again) {
        core.closedTabs.pop();
        open(again, true);
      } else
        core.notify(
          op === 'private'
            ? l('A private tab. Nothing opened here is kept')
            : l('A new tab. Open an address or a tile'),
        );
      return;
    }
    if (typeof id !== 'string' || !core.isTab(id) || !tabPlaces().includes(id)) return;
    if (op === 'switch') {
      const kept = waiting.get(id);
      if (kept) {
        // Kept from the last run and not looked at until now: this is when it loads.
        // Behind the PIN it stays in the list until the PIN is given.
        // One that opens in an app of its own stays too: what opens there is no tab.
        if (blockReason(kept.url, core.navRules()) !== 'locked' && placeFor(kept.url, id) === id) waiting.delete(id);
        returning = kept;
        open(kept.url, false, id);
        returning = null;
        return;
      }
      usePartition(id);
      if (core.pageLoaded()) showPage();
      else {
        core.surface = 'home';
        core.panel = null;
        core.layout();
      }
      return;
    }
    if (op !== 'close') return;
    const others = tabPlaces().filter((t) => t !== id);
    if (!others.length) {
      core.notify(l('The only tab cannot be closed'));
      return;
    }
    let next: KeptTab | undefined;
    if (core.partition === id) {
      // Another tab comes in front first; the nearest one in the list.
      const nearest = others[Math.min(others.length - 1, tabPlaces().indexOf(id))] ?? others[0]!;
      usePartition(nearest);
      core.surface = core.pageLoaded() ? 'page' : 'home';
      if (core.surface === 'page') wakePage();
      // One kept from the last run loads now, as when it is chosen. One that
      // may not open without asking (the PIN, a listed site), or that opens in
      // an app of its own, stays in the list, with Home in front.
      next = waiting.get(nearest);
      if (next && (blockReason(next.url, core.navRules()) || placeFor(next.url, nearest) !== nearest)) next = undefined;
      if (next) {
        waiting.delete(nearest);
        core.surface = 'page';
        const url = entryAt(next.url) ?? next.url;
        if (next.video) resumed.set(core.page, { url, video: next.video, until: Date.now() + RESUME_MS });
        core.coverFor(url);
        void core.page.loadURL(url).catch(() => undefined);
      }
    }
    const gone = core.views.get(id);
    core.views.delete(id);
    if (core.lastTab === id) core.lastTab = core.isTab(core.partition) ? core.partition : (others[0] ?? '');
    const was = waiting.get(id)?.url ?? gone?.webContents.getURL() ?? '';
    waiting.delete(id);
    if (!core.isPrivate(id) && /^https?:/i.test(was) && !isNotice(was)) {
      core.closedTabs.push(was);
      if (core.closedTabs.length > 10) core.closedTabs.shift();
    }
    if (gone) {
      const left = gone.webContents.session;
      core.win.contentView.removeChildView(gone);
      gone.webContents.close();
      // What a private tab's sites stored goes with the tab.
      if (core.isPrivate(id)) void left.clearStorageData().catch(() => undefined);
    }
    // So does what was changed for a site in it.
    core.privateSites.delete(id);
    saveTabs();
    core.layout();
  };

  /** Closes every private tab; when there is no other tab, an empty one is left. */
  const closePrivate = (): void => {
    const open = tabPlaces().filter(core.isPrivate);
    if (!open.length) return;
    // Made behind whatever is in front, which may be an app's own view.
    if (open.length === tabPlaces().length) core.makeView(`tab:${++tabCount}`);
    for (const place of open) tabAction('close', place);
  };

  const showHome = (): void => {
    if (core.isPanel(core.partition)) usePartition(core.lastTab);
    core.covering = null;
    clearTimeout(core.coverTimer);
    if (core.edit) core.endEdit(false);
    if (core.surface === 'page') {
      // The site stays loaded, silent and still: what was playing is paused by
      // the site's own key, and then the whole page is frozen.
      core.setPointer(false);
      core.page.send('longboard:away');
      core.page.setAudioMuted(true);
      core.freezeSoon(core.page);
    }
    core.surface = 'home';
    core.panel = null;
    core.layout();
  };

  /**
   * While a video plays the display is kept awake and the desktop's media
   * controls say so; this ends both. A page that has gone, or is no longer in
   * front, cannot say itself that its video has stopped.
   */
  const releaseDisplay = (): void => {
    if (core.blocker === undefined) return;
    powerSaveBlocker.stop(core.blocker);
    core.blocker = undefined;
    core.deps.playback?.(false, '');
  };
  // Before anything the new page says of itself: that comes once it is there.
  core.eachPage((wc) =>
    wc.on('did-navigate', () => {
      if (wc === core.page) releaseDisplay();
    }),
  );
  /** The tab most recently in front: where an address opens when an app's own view is in front, or none is. */
  core.lastTab = '';
  let tabCount = 0;
  const MAX_TABS = 8;
  /** Tabs kept from the last run and not opened yet. They have no view until they are chosen. */
  const waiting = new Map<string, KeptTab>();
  const tabPlaces = (): string[] => [
    ...[...core.views.keys()].filter(core.isTab),
    ...[...waiting.keys()].filter((place) => !core.views.has(place)),
  ];
  const keptTab = (place: string): KeptTab | undefined => waiting.get(place);

  /** How far the video in each view has got, and at which address. */
  const videos = new Map<WebContents, { url: string; video: VideoPlace }>();
  /** Pages whose video's place was cleared while they were open, by address. */
  const forgotten = new WeakMap<WebContents, string>();
  let videosWrittenAt = 0;
  /** The place last written down for each view, so that a video standing still is written once. */
  const writtenAt = new WeakMap<WebContents, number>();
  const videoAt = (wc: WebContents, at: unknown, length: unknown): void => {
    const url = wc.getURL();
    if (forgotten.get(wc) === url) return;
    forgotten.delete(wc);
    const kept = videos.get(wc);
    const had = kept?.url === url ? kept : undefined;
    const video = nextPlace(had?.video, at, length);
    if (!video) {
      videos.delete(wc);
      if (had) saveTabsSoon();
      return;
    }
    videos.set(wc, { url, video });
    // Written as the window closes, and once a minute for a power cut; and when it has stopped, which is when people
    // leave. Once then: the page goes on saying the same, and a write put off again each time would never come.
    const stopped = had?.video.at === video.at;
    if (stopped ? writtenAt.get(wc) === video.at : Date.now() - videosWrittenAt < 60_000) return;
    videosWrittenAt = Date.now();
    writtenAt.set(wc, video.at);
    saveTabsSoon();
  };
  core.eachPage((wc) => wc.once('destroyed', () => videos.delete(wc)));
  const videoOf = (wc: WebContents | undefined): VideoPlace | undefined => {
    const said = wc && videos.get(wc);
    return said && said.url === wc.getURL() ? said.video : undefined;
  };
  /** Videos to go on with, by view: until the page they are on has started, or for as long as a site's own questions before it may take. */
  let resumed = new WeakMap<WebContents, { url: string; video: VideoPlace; until: number }>();
  const RESUME_MS = 10 * 60_000;
  /** Views whose page is being loaded again: the one on its way out is not given what the next is to go on with. */
  const reloading = new WeakSet<WebContents>();
  core.eachPage((wc) => wc.on('did-navigate', () => reloading.delete(wc)));
  const takeVideo = (wc: WebContents, url: string): VideoPlace | undefined => {
    if (reloading.has(wc)) return undefined;
    const to = resumed.get(wc);
    if (!to || to.url !== url) return undefined;
    resumed.delete(wc);
    if (Date.now() >= to.until) return undefined;
    // Still its place until the page says another: closed again before the video has begun, nothing is lost.
    videos.set(wc, { url, video: to.video });
    return to.video;
  };
  /** The kept tab being opened, for the length of that call. */
  let returning: KeptTab | null = null;
  /** The video of a kept tab that a question (the PIN, a listed site) came before: for when that address opens after all. */
  let asked: { url: string; video: VideoPlace } | null = null;
  const reloadInPlace = (wc: WebContents): void => {
    const video = videoOf(wc);
    if (video) resumed.set(wc, { url: wc.getURL(), video, until: Date.now() + RESUME_MS });
    reloading.add(wc);
    wc.reload();
  };
  const forgetVideos = (): void => {
    for (const view of core.views.values())
      if (!view.webContents.isDestroyed()) forgotten.set(view.webContents, view.webContents.getURL());
    videos.clear();
    resumed = new WeakMap();
    asked = null;
    for (const [place, tab] of waiting) {
      const { video: _gone, ...rest } = tab;
      waiting.set(place, rest);
    }
    saveTabs();
  };
  const leftTab = (): { place: string; tab: KeptTab } | null => {
    // Once a page has been opened, that is the one to go back to.
    if (tabPlaces().some((place) => /^https?:/i.test(core.views.get(place)?.webContents.getURL() ?? ''))) return null;
    const left = [...waiting].find(([, tab]) => tab.front);
    return left ? { place: left[0], tab: left[1] } : null;
  };

  // The open tabs are written down as they change, so that they can be
  // offered again at the next start (shared/tabs.ts). Private tabs never are.
  const tabsFile = join(core.dataDir, 'tabs.json');
  let tabsTimer: NodeJS.Timeout | undefined;
  const saveTabs = (): void => {
    clearTimeout(tabsTimer);
    if (!keepsTabs(core.config)) {
      rmSync(tabsFile, { force: true });
      return;
    }
    const open = tabPlaces()
      .filter((place) => !core.isPrivate(place))
      .map((place): KeptTab & { place: string } => {
        const wc = core.views.get(place)?.webContents;
        const kept = waiting.get(place);
        if (kept) return { place, ...kept };
        const video = videoOf(wc);
        return { place, url: wc?.getURL() ?? '', title: wc?.getTitle() ?? '', ...(video ? { video } : {}) };
      });
    // The tab in front, once it has a page: until then the one that was in front before it still is.
    const web = open.filter((tab) => /^https?:/i.test(tab.url));
    const front = web.find((tab) => tab.place === core.lastTab) ?? web.find((tab) => tab.place === frontPlace);
    if (front) {
      frontPlace = front.place;
      for (const tab of open) delete tab.front;
      front.front = true;
    }
    writeJson(tabsFile, tabsToKeep(open));
  };
  /** The tab last written down as the one in front. */
  let frontPlace: string | null = null;
  /** A page's title comes a moment after its address, and some pages change theirs often: one write for the lot. */
  const saveTabsSoon = (): void => {
    clearTimeout(tabsTimer);
    tabsTimer = setTimeout(saveTabs, 2000);
  };
  core.eachPage((wc) => {
    wc.on('did-navigate', saveTabsSoon);
    // Another page: what was cleared with the one before it is over.
    wc.on('did-navigate', (_e, url) => forgotten.get(wc) !== url && forgotten.delete(wc));
    wc.on('did-navigate-in-page', (_e, _url, isMainFrame) => isMainFrame && saveTabsSoon());
    wc.on('page-title-updated', saveTabsSoon);
  });
  // The last word before the window goes, while the pages can still be asked where they are.
  let windowClosing = false;
  core.win.on('close', () => {
    saveTabs();
    windowClosing = true;
  });
  // A page can close itself. An app made for TVs does, when Back is pressed
  // at its top level: that is how such an app is left. (Seen on a video
  // site's TV app, 2026-11-25: the view was gone and the window was left
  // showing nothing.) A new, empty view takes the place of the one that
  // went, and Home is shown if that one was in front.
  core.eachPage((wc) =>
    // 'close' is what the engine says when the page asked to be closed; the view is gone a moment after.
    (wc as NodeJS.EventEmitter).once('close', () => {
      // A view Crumpet Browser closes is taken off the list first, so one still on it closed itself.
      const place = [...core.views].find(([, view]) => view.webContents === wc)?.[0];
      if (place === undefined) return;
      const gone = core.views.get(place);
      setImmediate(() => {
        if (windowClosing || core.win.isDestroyed() || core.views.get(place) !== gone) return;
        core.views.delete(place);
        if (gone) core.win.contentView.removeChildView(gone);
        if (place === core.partition && core.isPanel(place)) {
          // An extension's panel shut itself, as they do when their work is done: the tab under it is in front again.
          core.pageView = core.views.get(core.lastTab) ?? core.makeView(core.lastTab);
          core.page = core.pageView.webContents;
          core.partition = core.lastTab;
          pageShown = core.pageLoaded();
          showPage();
        } else if (place === core.partition) {
          console.error('[longboard] the page closed itself: Home is shown');
          releaseDisplay();
          core.pageView = core.makeView(place);
          core.page = core.pageView.webContents;
          pageShown = false;
          core.surface = 'home';
          showHome();
        } else core.layout();
        saveTabs();
      });
    }),
  );
  const restoreTabs = (): void => {
    if (!keepsTabs(core.config)) {
      rmSync(tabsFile, { force: true });
      return;
    }
    for (const tab of parseTabs(readJson(tabsFile))) waiting.set(`tab:${++tabCount}`, tab);
  };
  const newTabPlace = (): string => `tab:${++tabCount}`;
  const usePartition = (next: string): void => {
    if (next === core.partition) return;
    const wasSmall = next === core.smallPlace;
    core.notSmall(next);
    // From an extension's panel to anywhere but the tab under it: by way of that tab, so that it is left as a tab is.
    if (core.isPanel(core.partition) && next !== core.lastTab) usePartition(core.lastTab);
    core.setPointer(false);
    clearTimeout(core.retryTimer);
    if (goesWithPage(core.pending)) core.answerPrompt(false, false);
    // An extension's panel opens over the tab in front, which goes on as it was beneath it.
    const over = core.isPanel(next) && core.isTab(core.partition);
    // One that goes on small over the next one is not left either (small-page.ts).
    const goesOn = core.partition === core.smallPlace;
    if (!core.page.isDestroyed() && !over && !goesOn) {
      core.page.send('longboard:away');
      core.page.setAudioMuted(true);
      // A tab left behind stands still until it is in front again.
      if (core.isTab(core.partition)) core.freezeSoon(core.page);
    }
    if (!over) {
      if (!goesOn) core.pageView.setVisible(false);
      releaseDisplay();
    }
    const leaving = core.partition;
    const left = core.pageView;
    core.pageView = core.views.get(next) ?? core.makeView(next);
    core.page = core.pageView.webContents;
    core.partition = next;
    // A tab stays open behind the one in front. An app's own view is closed when it is left.
    if (!core.isTab(leaving) && !goesOn) {
      core.views.delete(leaving);
      core.win.contentView.removeChildView(left);
      left.webContents.close();
    }
    if (core.isTab(next)) core.lastTab = next;
    retryAttempt = 0;
    titleFor = null;
    lastNoticeAt = 0;
    pageShown = core.pageLoaded();
    if (wasSmall) core.applyZoom();
  };

  /** Where an address of a site is opened instead, when the site's profile says its interface for a TV is elsewhere and the person has not switched the profile off. */
  const entryAt = (url: string, place?: string): string | null =>
    core.profileOffAt(url, place) ? null : core.deps.profiles.entry(url);
  /**
   * Puts the question "this site may be harmful: open it anyway?". False
   * when another question is already waiting; the address is then refused
   * like any other and said so.
   */
  const askAboutHarm = (url: string, remember: boolean): boolean => {
    if (core.pending) return false;
    console.error(`[longboard] on a list of harmful sites: ${describeBlockedUrl(url)}`);
    core.pending = { what: 'harmful', url, remember };
    core.panel = 'prompt';
    core.layout();
    return true;
  };
  /**
   * Where an address opens. While only Home's sites do, one that is an app
   * with sign-ins of its own opens in that app and nowhere else: what a
   * parent chose on the site is stored there.
   */
  const placeFor = (url: string, place: string): string => {
    const item = core.lock?.homeOnly && !core.unlocked ? appFor(core.apps, url) : null;
    return item?.ownSession ? appPartition(item) : place;
  };
  const open = (address: string, remember: boolean, session = core.lastTab): void => {
    const inSession = placeFor(address, session);
    // A site whose profile says its interface for a TV starts elsewhere: its front page opens there.
    const url = entryAt(address, inSession) ?? address;
    const video = returning?.video ?? (asked?.url === url ? asked.video : undefined);
    const reason = blockReason(url, core.navRules());
    const asksPin = reason === 'locked' && hasPin(core.lock);
    if (video && (asksPin || reason === 'harmful')) asked = { url, video };
    // (With the PIN lost there is none to ask for: it is refused like any other, and the menu unlocks.)
    if (asksPin) {
      // Asked for by the person: the PIN opens it, and every other site until Crumpet Browser is locked again.
      core.withPin(l('{site} is not on Home. Enter the PIN to unlock every site', { site: siteName(url) }), () => {
        core.unlocked = true;
        void core.refreshStarterIcons();
        open(url, remember, inSession);
      });
      return;
    }
    if (reason === 'harmful' && askAboutHarm(url, remember)) return;
    if (reason) {
      console.error(`[longboard] blocked navigation (${reason}): ${describeBlockedUrl(url)}`);
      if (pageShown || core.surface === 'home') {
        core.notify(blockedMessage(reason));
        return;
      }
      showPage();
      void core.page.loadURL(noticePageUrl(reason, url)).catch(() => undefined);
      return;
    }
    if (core.edit) core.endEdit(false);
    usePartition(core.besideSmall(inSession));
    // Opened in the place of a tab kept from the last run: this is what the tab shows now.
    waiting.delete(core.partition);
    if (remember && !core.isPrivate(core.partition)) {
      core.recents = addRecent(core.recents, url, Date.now());
      titleFor = url;
      core.saveRecents();
    }
    clearTimeout(core.retryTimer);
    core.setPointer(false);
    // Another site than the one this tab shows, or the tab's first: covered until it has come.
    if (core.otherSite(core.page.getURL(), url)) core.coverFor(url);
    // A tab kept from the last run: its video goes on where it was. Anything else opened here has nothing to go on with.
    showPage();
    asked = null;
    if (video) resumed.set(core.page, { url, video, until: Date.now() + RESUME_MS });
    else resumed.delete(core.page);
    void core.page.loadURL(url).catch(() => undefined);
  };

  const openAppInTab = (url: string, isApps: (url: string) => boolean): void => {
    const { use, drop } = tabForApp(
      // A private tab is left out: an app is not opened into one by its tile.
      tabPlaces()
        .filter((place) => !core.isPrivate(place))
        .map((place) => ({
          place,
          url: waiting.get(place)?.url ?? core.views.get(place)?.webContents.getURL() ?? '',
          waiting: waiting.has(place),
        })),
      isApps,
      core.partition,
    );
    for (const place of drop) waiting.delete(place);
    if (drop.length) saveTabs();
    if (use === null) open(url, false, '');
    else tabAction('switch', use);
  };

  const openInSharedTab = (url: string): void =>
    open(url, false, core.isTab(core.lastTab) && !core.isPrivate(core.lastTab) ? core.lastTab : '');

  const canGoForward = (): boolean => {
    const history = core.page.navigationHistory;
    const next = history.getAllEntries()[history.getActiveIndex() + 1]?.url;
    return next !== undefined && !core.shut(next);
  };
  const goForward = (): void => {
    if (!canGoForward()) return;
    clearTimeout(core.retryTimer);
    core.page.navigationHistory.goForward();
  };
  const backIndex = (): number => {
    const history = core.page.navigationHistory;
    const entries = history.getAllEntries();
    const at = history.getActiveIndex();
    const here = entries[at]?.url ?? '';
    const notice = (url: string | undefined): boolean =>
      url === undefined || isNotice(url) || url.startsWith('chrome-error:') || core.shut(url);
    let i = at - 1;
    const skip = notice(here) ? entries[i]?.url : here;
    while (i >= 0 && (notice(entries[i]?.url) || entries[i]?.url === skip)) i -= 1;
    return i;
  };
  const goBack = (): void => {
    clearTimeout(core.retryTimer);
    // An app made for TVs has its own idea of Back, and keeps a history that
    // is no guide to it: it adds a page each time a video is left, so going
    // back through them opens the videos again. It is given its own Back key.
    if (wantsTv(core.profileFor(core.page.getURL())?.profile ?? null)) {
      core.ownKeys.push({ to: core.page, key: 'Escape', until: Date.now() + 600 });
      core.page.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
      core.page.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
      return;
    }
    const i = backIndex();
    if (i >= 0) core.page.navigationHistory.goToIndex(i);
    else if (core.isPanel(core.partition)) closeExtensionPanel();
    else showHome();
  };

  const closeExtensionPanel = (): void => {
    if (!core.isPanel(core.partition)) return;
    usePartition(core.lastTab);
    showPage();
  };
  const pressExtensionButton = (id: string): void => {
    // The tab the button is pressed for: the one in front, or the one under a panel already open.
    const place = core.isPanel(core.partition) ? core.lastTab : core.partition;
    const tab = core.views.get(place)?.webContents;
    if (core.surface !== 'page' || !tab || !core.isTab(place) || core.isPrivate(place)) return;
    const item = core.extensions.buttons(tab).find((b) => b.id === id);
    if (!item) return;
    const url = core.extensions.pressButton(id, tab);
    if (core.edit) core.endEdit(false);
    if (!url) {
      // A button with no panel of its own: the extension has been told, and does what it does to the page.
      closeExtensionPanel();
      core.panel = null;
      core.layout();
      core.notify(l('"{name}" was pressed', { name: item.name }));
      return;
    }
    showPanel(id, url);
  };
  const showPanel = (id: string, url: string): void => {
    usePartition(`panel:${id}`);
    core.surface = 'page';
    core.panel = null;
    pageShown = true;
    core.layout();
    core.applyZoom();
    void core.page.loadURL(url).catch(() => undefined);
  };
  const openExtensionPanel = (id: string, page: (tab: WebContents) => string | null): boolean => {
    if (core.surface !== 'page' || core.panel || core.pending || core.edit) return false;
    if (!core.isTab(core.partition) || core.isPrivate(core.partition)) return false;
    const url = page(core.page);
    if (url) showPanel(id, url);
    return url !== null;
  };
  const closeTabOf = (tab: WebContents): void => {
    const place = [...core.views].find(([, view]) => view.webContents === tab)?.[0];
    if (place === undefined || !core.isTab(place)) return;
    // A panel over the tab goes with it.
    if (place === core.lastTab) closeExtensionPanel();
    if (tabPlaces().length > 1) tabAction('close', place);
    else if (core.surface === 'page' && !core.pending) showHome();
  };

  core.eachPage((wc) =>
    wc.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
      if (wc !== core.page || !isMainFrame || !isLoadFailure(code, url)) return;
      console.error(`[longboard] page failed to load (${code} ${description}): ${describeBlockedUrl(url)}`);
      if (blockReason(url, core.navRules())) return;
      clearTimeout(core.retryTimer);
      if (isCertificateError(code)) {
        void core.page.loadURL(certificatePageUrl(description)).catch(() => undefined);
        return;
      }
      if (isRefusedHere(code)) {
        void core.page.loadURL(refusedPageUrl(url)).catch(() => undefined);
        return;
      }
      retryAttempt += 1;
      const more = retryAttempt <= retriesFor(code);
      const wait = retryDelaySeconds(retryAttempt);
      const name = siteName(url);
      // Nothing is held over to the first notice about an address: the person has not seen it yet.
      const held = retryAttempt > 1 ? core.noticeLink : null;
      core.noticeLink = null;
      void core.page
        .loadURL(
          offlinePageUrl(
            description,
            more ? wait : null,
            {
              retry: url,
              ...(code === -105 && name ? { search: searchUrl(name, core.config.search) } : {}),
            },
            held,
          ),
        )
        // A notice replaced by the next thing the person opened was not wanted any more.
        .catch(() => undefined);
      if (!more) return;
      core.retryTimer = setTimeout(() => {
        // Only while the notice is still what is shown: the person may have moved on.
        if (!core.page.isDestroyed() && core.page.getURL().startsWith('data:'))
          void core.page.loadURL(url).catch(() => undefined);
      }, wait * 1000);
    }),
  );
  core.eachPage((wc) =>
    wc.on('did-navigate', (_e, url) => {
      if (wc !== core.page) return;
      if (!isNotice(url)) {
        retryAttempt = 0;
        pageShown = true;
      }
      // A profile may keep the edges of the screen clear, so where the page is drawn can change with the address.
      const area = core.pageArea();
      const now = core.pageView.getBounds();
      if (core.panel || area.x !== now.x || area.y !== now.y || area.width !== now.width || area.height !== now.height)
        core.layout();
      core.applyZoom();
    }),
  );
  // History: every page that arrives in the view in front, while the setting is on.
  /** Pages on screen when everything was cleared, by view: loading again, they are not written down (menu.ts, `clearAll`). */
  const cleared = new WeakMap<WebContents, string>();
  const forgetVisitTo = (wc: WebContents): void => void cleared.set(wc, wc.getURL());
  const visited = (wc: WebContents, url: string): void => {
    if (cleared.has(wc)) {
      if (cleared.get(wc) === url) return;
      cleared.delete(wc);
    }
    if (wc !== core.page || isNotice(url) || core.config.history === false || core.isPrivate(core.partition)) return;
    // The address a sign-in ends at, which may carry its code, is no page to come back to.
    if (core.showsCode(url)) return;
    core.visits = addVisit(core.visits, url, Date.now());
    core.saveHistory();
  };
  core.eachPage((wc) => wc.on('did-navigate', (_e, url) => visited(wc, url)));
  core.eachPage((wc) =>
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame) visited(wc, url);
    }),
  );
  core.eachPage((wc) =>
    wc.on('page-title-updated', (_e, title) => {
      if (
        wc === core.page &&
        !isNotice(core.page.getURL()) &&
        core.config.history !== false &&
        !core.isPrivate(core.partition) &&
        core.visits[0]?.url === core.page.getURL()
      ) {
        core.visits = titleVisit(core.visits, core.page.getURL(), title);
        core.saveHistory();
      }
    }),
  );
  core.eachPage((wc) =>
    wc.on('page-title-updated', (_e, title) => {
      if (wc !== core.page || !titleFor || isNotice(core.page.getURL())) return;
      core.recents = titleRecent(core.recents, titleFor, title);
      titleFor = null;
      core.saveRecents();
    }),
  );
  core.eachPage((wc) =>
    wc.on('render-process-gone', (_e, details) => {
      console.error(`[longboard] page renderer exited: ${details.reason}`);
      // After this event, once it is certain the page has gone for good and not to make way for another.
      setImmediate(() => {
        if (windowClosing || core.win.isDestroyed() || wc.isDestroyed() || !wc.isCrashed() || wc !== core.page) return;
        releaseDisplay();
        core.setPointer(false);
        // Behind Home: loaded again when it is next in front (wakePage), as a tab behind another is.
        if (core.surface !== 'page') return;
        const url = wc.getURL();
        // A view with no page in it hears no keys, so something is put there at once: a notice, or Home when even that will not stay.
        if (isNotice(url)) {
          showHome();
          return;
        }
        void wc.loadURL(crashedPageUrl(siteName(url), url)).catch(() => undefined);
        core.layout();
      });
    }),
  );

  const NOTICE_GAP_MS = 5000;
  /** Returns true when `url` may load. A refusal is always logged and shown, never silent. `byRule`: an extension's rule sends the page there, not the page itself. */
  const allowed = (url: string, byRule = false): boolean => {
    const reason = byRule || mayLeadTo(core.page.getURL(), url) ? blockReason(url, core.navRules()) : 'not-web';
    if (!reason) return true;
    // A page can send its visitor on before it has finished arriving, and
    // after a refusal there the engine never says the page is ready. The
    // cover would wait for that until it gave up; what is behind it is what stays.
    core.uncover();
    // A link or a redirect to a listed site: the page stays where it is and the person is asked.
    if (reason === 'harmful' && askAboutHarm(url, false)) return false;
    console.error(`[longboard] blocked navigation (${reason}): ${describeBlockedUrl(url)}`);
    if (pageShown) {
      // Said once, not for every try: a page that keeps asking would keep the message up.
      if (Date.now() - lastNoticeAt > NOTICE_GAP_MS) core.page.send('longboard:notice', blockedMessage(reason));
      lastNoticeAt = Date.now();
    } else {
      // Deferred so the refused navigation is fully cancelled first.
      setImmediate(() => {
        if (!core.page.isDestroyed() && !pageShown)
          void core.page.loadURL(noticePageUrl(reason, url)).catch(() => undefined);
      });
    }
    return false;
  };
  // The front page of a site whose profile names another way in (view.entry)
  // is opened there, however it was reached: a link, or the site's own redirect.
  const byEntry = (wc: WebContents, e: { preventDefault: () => void }, url: string): void => {
    const entry = wc === core.page ? entryAt(url) : null;
    if (!entry || !allowed(entry)) return;
    e.preventDefault();
    setImmediate(() => {
      if (!core.page.isDestroyed()) void core.page.loadURL(entry).catch(() => undefined);
    });
  };
  core.eachPage((wc) =>
    wc.on('will-navigate', (e, url) => {
      if (core.smallMayGo(wc, url)) return;
      if (wc !== core.page || !allowed(url)) e.preventDefault();
      else if (isNotice(wc.getURL())) {
        // "Try again" and the like on one of Crumpet Browser's own notices: the
        // person's own choice, opened as an address they typed is. Followed as
        // a link it would come from a stranger, and a site that keeps its
        // sign-in from strangers would show them signed out.
        e.preventDefault();
        setImmediate(() => {
          if (!wc.isDestroyed()) void wc.loadURL(entryAt(url) ?? url).catch(() => undefined);
        });
      } else byEntry(wc, e, url);
    }),
  );
  // Frames inside a page are the site's own business, but for one thing: a
  // frame is never let go to a site on the harmful-site lists. (The lock is
  // not applied to frames: sites on Home embed players and sign-in boxes
  // from other names, and would break.)
  const keepFrameFrom = (e: { preventDefault: () => void }, url: string): void => {
    if (!core.navRules().harmful(url)) return;
    e.preventDefault();
    console.error(`[longboard] a frame was kept from a listed site: ${siteName(url)}`);
  };
  core.eachPage((wc) =>
    wc.on('will-frame-navigate', (e) => {
      if (!e.isMainFrame) keepFrameFrom(e, e.url);
    }),
  );
  // A page may ask to be kept ("Leave this page? What you typed is lost").
  // There is no one to put that question to the person here, and unasked the
  // page would simply win: another site, a link and Reload did nothing, and
  // "Lock again" left it open. What the person chose is what happens.
  core.eachPage((wc) => wc.on('will-prevent-unload', (e) => e.preventDefault()));
  // Only where the view itself goes is checked otherwise.
  core.eachPage((wc) =>
    wc.on('will-redirect', (e, url, _isInPlace, isMainFrame) => {
      if (!isMainFrame) {
        // Sent on from an address that is on no list to one that is.
        keepFrameFrom(e, url);
        return;
      }
      if (core.smallMayGo(wc, url)) return;
      if (wc !== core.page || !allowed(url, core.extensions.sentByRule(wc, url))) e.preventDefault();
      else byEntry(wc, e, url);
    }),
  );
  // (What a page asks a new window for: site-asks.ts.)

  const tvCss = readFileSync(join(__dirname, 'tv.css'), 'utf8');
  core.eachPage((wc) =>
    wc.on('dom-ready', () => {
      void wc.insertCSS(tvCss, { cssOrigin: 'user' });
    }),
  );

  // The chrome view shows one file and goes nowhere else.
  core.chrome.on('will-navigate', (e) => e.preventDefault());
  core.chrome.setWindowOpenHandler(() => ({ action: 'deny' }));
  core.chrome.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  core.chrome.session.setPermissionCheckHandler(() => false);
  // Their process can die like any other: a fault of its own, or a machine
  // out of memory. Without it there is no menu, no Home and no question, and
  // with a remote no way even to quit. So they are loaded again. What they
  // show is the shell's to know: they come back where they were, a PIN still
  // asked for among it.
  const deaths: number[] = [];
  core.chrome.on('render-process-gone', (_e, { reason }) => {
    if (core.win.isDestroyed()) return;
    const now = Date.now();
    deaths.push(now);
    // Dying again and again, they are given longer each time, so as not to keep the machine busy with it.
    const lately = deaths.filter((at) => now - at < 60_000).length;
    const wait = Math.min(30_000, 200 * 2 ** (lately - 1));
    console.error(`[longboard] the process of ${PRODUCT.name}'s own screens ended (${reason}); loading them again`);
    // An icon it was drawing is not coming.
    for (const done of [...core.drawing.values()]) done(null);
    setTimeout(() => {
      if (windowClosing || core.win.isDestroyed() || core.chrome.isDestroyed()) return;
      // Once for each time they end: loaded again they would lose what the person has begun to type.
      if (core.chrome.isCrashed()) core.chrome.loadURL(SCREENS_URL).catch(() => undefined);
    }, wait);
    core.chrome.once('dom-ready', () => core.layout());
  });

  core.win.on('resize', () => {
    core.applyZoom();
    core.layout();
  });
  core.win.on('enter-full-screen', core.applyZoom);
  core.win.on('leave-full-screen', core.applyZoom);
  return {
    menuLearned,
    showPage,
    tabAction,
    showHome,
    tabPlaces,
    canGoForward,
    goForward,
    closePrivate,
    keptTab,
    videoAt,
    takeVideo,
    forgetVideos,
    reloadInPlace,
    leftTab,
    restoreTabs,
    openAppInTab,
    usePartition,
    newTabPlace,
    open,
    openInSharedTab,
    pressExtensionButton,
    openExtensionPanel,
    closeTabOf,
    closeExtensionPanel,
    backIndex,
    goBack,
    allowed,
    forgetVisitTo,
  };
}
