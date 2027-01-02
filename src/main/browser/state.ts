// What is on screen and what is waiting: the surface, the panel, the question
// asked, downloads, history, the profile editor's draft. Also the small
// questions the other parts ask about an address or the page in front: which
// profile applies (profileFor), its site (pageSite), whether its requests
// are filtered (blockingAt, Hard rule 5), where it is drawn and at what zoom.
import { type WebContents } from 'electron';
import { type HandBack } from '../handback';
import { rmSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { siteKey } from '../../shared/address';
import { changeSettings, type SiteSettings } from '../../shared/sites';
import { type Panel } from '../../shared/chrome';
import { type PickedStep } from '../../shared/editor';
import { type Askable } from '../../shared/permissions';
import { readJson, writeJson } from '../store';
import { canvasOf, type Profile, type ProfileSource } from '../../shared/profile';
import { desktopZoom, pageBounds, tvZoom } from '../zoom';
import { type DownloadedExtension } from '../extensions';
import { blockingOn } from '../../shared/adblock';
import { parseHistory, type Visit } from '../../shared/history';
import type { Core } from './core';
import { isNotice } from './core';
import { panelWidth, sizeOf } from '../../shared/config';
import type { Download } from './types';

/** What this part adds to the browser for the other parts to use. */
export interface StatePart {
  /** What fills the window: Home, or a website. */
  surface: 'home' | 'page';
  /** Which of Crumpet Browser's own screens is open over that (the menu, Settings, a question), or null. */
  panel: Panel | null;
  /** The panel one of the lists or About was opened from (the menu or Settings): Back goes back to it. */
  panelBack: 'menu' | 'settings' | null;
  /** True while pointer mode is on (pointer-mode.ts). */
  pointerOn: boolean;
  /** The question waiting for an answer, or null. One at a time: see dropQuestion (hand-back.ts) and answerPrompt (permissions.ts). */
  pending:
    | { what: 'permission'; site: string; names: Askable[]; answer: Array<(granted: boolean) => void> }
    | { what: 'profile'; profile: Profile }
    | { what: 'extension'; extension: DownloadedExtension }
    | { what: 'download'; download: Download }
    | { what: 'password'; place: string; user: string; password: string }
    | { what: 'voiceModel' }
    | { what: 'protectedVideo' }
    | { what: 'harmful'; url: string; remember: boolean }
    /** The page (or a frame in it) wants to open another site, and no press of the person's asked for it. */
    | { what: 'window'; from: WebContents; url: string; open: () => void }
    /** A site wants to see a certificate that says who the person is. */
    | {
        what: 'certificate';
        site: string;
        from: WebContents;
        choices: Electron.Certificate[];
        answer: (chosen: Electron.Certificate | null) => void;
      }
    /** A site asks for a name and password in the way that has no page of its own. `again`: it did not take the last ones. */
    | {
        what: 'login';
        site: string;
        from: WebContents;
        secure: boolean;
        again: boolean;
        answer: (login: { user: string; password: string } | null) => void;
      }
    | {
        what: 'handBack';
        ask: HandBack;
        steamid: string;
        from: Electron.Session;
        /** For a sign-in: the site's one-time code, held here until the answer and never written anywhere else. */
        code?: string;
      }
    | null;
  /** What the program that started Crumpet Browser asked to be handed back, until it is answered. */
  wanted: HandBack | null;
  /** True while hand-back.ts is asking the site who is signed in, so it is not asked twice at once. */
  lookingForAccount: boolean;
  /** The downloads the person agreed to in this run, newest first. */
  downloads: Download[];
  /** How many downloads that list keeps. */
  MAX_LISTED: 30;
  /** The id given to the newest download. */
  lastDownload: number;
  /** Where a download is held until it is whole and agreed to. */
  waitingDir: string;
  /** The profile editor, while it is in use: the draft, and what was last pointed at. */
  edit: { site: string; draft: Profile; chain: PickedStep[]; level: number; saving: boolean } | null;
  /** The place a website view is in ("" for the first tab, and for a view that has gone). */
  placeOf: (wc: WebContents) => string;
  /**
   * What the person chose for a site, as it holds in a place (the one in
   * front unless named): a private tab's own changes come before what is saved.
   */
  siteSettings: (key: string | null, place?: string) => SiteSettings | undefined;
  /** Changes what is chosen for a site from the page in front, and saves it; in a private tab it is kept in memory and goes with the tab. */
  changeSite: (key: string, change: (site: SiteSettings) => void) => void;
  /** The changes made in each private tab, by its place. Never written to disk. */
  privateSites: Map<string, Record<string, SiteSettings>>;
  /** True when the person switched the profile of the site at this address off (the site menu). */
  profileOffAt: (url: string, place?: string) => boolean;
  /** The profile that applies to an address now, without asking about one that still needs an answer. */
  profileFor: (url: string, place?: string) => { profile: Profile; source: ProfileSource } | null;
  /** Where files are saved: the command line's folder, else the one chosen in Settings, else the desktop's. */
  downloadsDir: () => string;
  historyFile: string;
  /** History: the pages opened, newest first (shared/history.ts). */
  visits: Visit[];
  saveHistory: () => void;
  /** The folder the folder chooser is looking in, while it is open. */
  pickAt: string | null;
  /** The action waiting for a button to be pressed for it, on the Settings screen. */
  capturing: string | null;
  /** The site of the page in front, as the key its settings are kept under; null when it is not a website. */
  pageSite: () => string | null;
  /** Whether requests are filtered for the site at this address (Hard rule 5): the person's choice, else where the switch starts. */
  blockingAt: (url: string, place?: string) => boolean;
  /** How many requests were refused for the page each view is showing. */
  refused: WeakMap<Electron.WebContents, number>;
  /** True when the view in front has a real page in its history, not only notices. */
  pageLoaded: () => boolean;
  /** Where the page in front is drawn: the whole window, less the edge its profile asks to be kept clear. */
  pageArea: () => { x: number; y: number; width: number; height: number };
  /** The zoom that fits the page in front to this screen, before the person's own zoom for the site. */
  autoZoom: () => number;
  /** The person's own zoom for the site in front; 1 when they have not changed it. */
  siteZoom: () => number;
}

export function createState(
  core: Core,
): Omit<
  StatePart,
  | 'surface'
  | 'panel'
  | 'pointerOn'
  | 'pending'
  | 'wanted'
  | 'lookingForAccount'
  | 'lastDownload'
  | 'edit'
  | 'visits'
  | 'pickAt'
  | 'capturing'
  | 'panelBack'
> {
  core.surface = 'home';
  core.panel = null;
  core.panelBack = null;
  core.pointerOn = false;
  /** The question waiting for an answer, or null. One at a time. */
  core.pending = null;
  /** What the program that started Crumpet Browser asked to be handed back, until it is answered. */
  core.wanted = null;
  core.lookingForAccount = false;
  /** The downloads the person agreed to in this run, newest first. */
  const downloads: Download[] = [];
  const MAX_LISTED = 30;
  core.lastDownload = 0;
  // Where files are held until they are whole and agreed to. Anything left from a run that ended badly is thrown away.
  const waitingDir = join(core.dataDir, 'downloads-waiting');
  rmSync(waitingDir, { recursive: true, force: true });

  /** The profile editor, while it is in use: the draft, and what was last pointed at. */
  core.edit = null;

  const placeOf = (wc: WebContents): string => [...core.views].find(([, view]) => view.webContents === wc)?.[0] ?? '';
  const privateSites = new Map<string, Record<string, SiteSettings>>();
  const siteSettings = (key: string | null, place = core.partition): SiteSettings | undefined =>
    key === null ? undefined : (privateSites.get(place)?.[key] ?? core.sites[key]);
  const changeSite = (key: string, change: (site: SiteSettings) => void): void => {
    let own: Record<string, SiteSettings> | null = null;
    if (core.isPrivate(core.partition)) {
      own = privateSites.get(core.partition) ?? {};
      privateSites.set(core.partition, own);
    }
    if (changeSettings(core.sites, own, key, change)) core.saveSites();
  };
  const profileOffAt = (url: string, place?: string): boolean => siteSettings(siteKey(url), place)?.profile === false;
  const profileFor = (url: string, place?: string): { profile: Profile; source: ProfileSource } | null => {
    if (profileOffAt(url, place)) return null;
    const choice = core.deps.profiles.choose(url);
    return choice.kind === 'use' ? choice : choice.kind === 'ask' ? choice.fallback : null;
  };

  // (A path of another system's, from a config.json carried over, is no folder here.)
  const downloadsDir = (): string => {
    const chosen = core.config.downloads;
    return core.deps.downloadsFlag ?? (chosen !== undefined && isAbsolute(chosen) ? chosen : core.deps.downloads);
  };
  /** History: the pages opened, newest first (shared/history.ts). */
  const historyFile = join(core.dataDir, 'history.json');
  core.visits = parseHistory(readJson(historyFile, core.complain('history.json')));
  const saveHistory = (): void => {
    writeJson(historyFile, { visits: core.visits });
  };
  /** The folder the folder chooser is looking in, while it is open. */
  core.pickAt = null;
  /** The action waiting for a button to be pressed for it, on the Settings screen. */
  core.capturing = null;
  const pageSite = (): string | null => siteKey(core.page.getURL());
  const blockingAt = (url: string, place?: string): boolean => {
    const key = siteKey(url);
    return blockingOn(
      key,
      siteSettings(key, place)?.adBlocking,
      core.deps.adBlock.verified(),
      core.deps.adBlock.mode(),
    );
  };
  const refused = new WeakMap<WebContents, number>();
  const pageLoaded = (): boolean => core.page.navigationHistory.getAllEntries().some((e) => !isNotice(e.url));
  const pageArea = (): { x: number; y: number; width: number; height: number } => {
    const [width = 0, height = 0] = core.win.getContentSize();
    // An extension's panel is a strip down the right of the window, as Crumpet Browser's own menu is.
    if (core.isPanel(core.partition)) {
      const strip = Math.round(width * panelWidth(sizeOf(core.config, core.deps.systemSize)));
      return { x: width - strip, y: 0, width: strip, height };
    }
    return pageBounds({ width, height }, profileFor(core.page.getURL())?.profile.view?.safeMargin);
  };
  const autoZoom = (): number => {
    const { width, height } = pageArea();
    // An extension's panel is drawn for a pop-up some 400 wide and at most 600 high: it is scaled so that fits the strip.
    if (core.isPanel(core.partition)) return Math.max(0.5, Math.min(width / 400, height / 600));
    // A profile may say what size the site should be drawn at.
    const canvas = canvasOf(profileFor(core.page.getURL())?.profile ?? null);
    const usual = tvZoom(
      { width, height },
      core.deps.zoomOverride ?? (core.config.zoom === undefined ? undefined : String(core.config.zoom)),
      canvas ?? undefined,
    );
    // "Desktop site": the person asked for this site at the width of a desk screen.
    return (
      (siteSettings(pageSite())?.desktop ? desktopZoom({ width, height }, usual) : usual) *
      sizeOf(core.config, core.deps.systemSize)
    );
  };
  const siteZoom = (): number => siteSettings(pageSite())?.zoom ?? 1;
  return {
    downloads,
    MAX_LISTED,
    waitingDir,
    placeOf,
    siteSettings,
    changeSite,
    privateSites,
    profileOffAt,
    profileFor,
    downloadsDir,
    historyFile,
    saveHistory,
    pageSite,
    blockingAt,
    refused,
    pageLoaded,
    pageArea,
    autoZoom,
    siteZoom,
  };
}
