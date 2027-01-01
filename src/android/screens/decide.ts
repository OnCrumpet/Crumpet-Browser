// What the Android shell decides, as pure functions so they are unit-tested
// (test/android.test.ts): how much of the screen Crumpet Browser's own
// screens take, what Back does, and the state the screens are drawn from.
import { siteName } from '../../shared/address';
import { PANEL_WIDTH, type ChromeState, type MenuAction, type Panel } from '../../shared/chrome';
import type { RecentSite, SavedPage } from '../../shared/home';
import { startersFor } from '../../shared/starters';
import type { PageInfo, Showing } from '../native';
import { l, uiLanguage } from '../../shared/i18n';

/**
 * The menu entries the Android shell carries out. The menu shows these and
 * no others (ChromeState.shell): an entry that did nothing would be a
 * promise the TV breaks.
 */
export const ANDROID_OFFERS: readonly MenuAction[] = [
  'open',
  'home',
  'resume',
  'back',
  'forward',
  'stop',
  'reload',
  'savePage',
  'unsavePage',
  'about',
  'quit',
  'close',
];

/** What the Android app fetches by itself, for About (Hard rule 12). */
export const androidFetches = (): string =>
  l(
    "From Mozilla, who make the engine: lists that keep it safe, such as the websites' certificates that have been withdrawn and the extensions that are blocked, a few times a day. Mozilla sees your network address, not the sites you visit. These cannot be switched off. The engine's lists of harmful sites and of trackers, and its tests of the connection, are switched off, and this first Android version fetches no filter lists, profiles or new versions by itself. Protected video uses the device's own decoder, which Android looks after.",
  );

/** What the Android shell holds; everything on its screens is drawn from this. */
export interface AndroidModel {
  surface: 'home' | 'page';
  panel: Panel | null;
  page: PageInfo | null;
  recents: RecentSite[];
  saved: SavedPage[];
  /** The sites taken off "Sites to try". */
  notOffered: string[];
  version: string;
  /** The screen is higher than it is wide: a panel then has no room beside the page and lies over it (MainActivity.kt, show). */
  upright: boolean;
}

/** True for an address that is a website, the only kind kept on Home. */
const isWeb = (url: string): boolean => /^https?:\/\//i.test(url);

/** Where the screens start. After their process ended, or Android ended the app, a website may be what is in front: the app says so in their address. */
export const startSurface = (hash: string): AndroidModel['surface'] => (hash === '#page' ? 'page' : 'home');

/**
 * Whether the page the app now tells of is one the person has just come to,
 * to be kept among Home's recent sites. An address that could not be opened
 * is not; opened at a second try, it is.
 */
export function arrivedAt(before: PageInfo | null, now: PageInfo): boolean {
  if (now.failed || !isWeb(now.url)) return false;
  return before?.url !== now.url || before.failed;
}

/** Home fills the screen; a panel over a website is a strip at its side; a website alone has the screen to itself. */
export function showingFor(model: Pick<AndroidModel, 'surface' | 'panel'>): Showing {
  if (model.surface === 'home') return 'home';
  return model.panel ? 'strip' : 'page';
}

/**
 * Back pressed while Crumpet Browser's own screens are in front. The layer on
 * them closes what is open (the keyboard first, then a panel, then Home over
 * a page); on Home with nothing open and no page behind, Back leaves the app,
 * as Back from an app's first screen does on a TV.
 */
export function backOnScreens(at: {
  surface: 'home' | 'page';
  panel: Panel | null;
  typing: boolean;
  keyboardUp: boolean;
  hasPage: boolean;
}): 'layer' | 'leave' {
  if (at.keyboardUp || at.typing || at.panel || at.surface === 'page' || at.hasPage) return 'layer';
  return 'leave';
}

/** The state Crumpet Browser's own screens draw, from what the Android shell holds. */
export function chromeStateFor(model: AndroidModel): ChromeState {
  const page = model.page && isWeb(model.page.url) ? model.page : null;
  return {
    surface: model.surface,
    panel: model.panel,
    cover: null,
    size: 1,
    stripShare: model.upright ? 1 : PANEL_WIDTH,
    version: model.version,
    // The Android app is never started with the desktop engine's `--no-sandbox`, the only thing this reports.
    unsandboxed: false,
    shell: { offers: ANDROID_OFFERS, fetches: androidFetches() },
    home: {
      apps: [],
      recents: model.recents.map((r) => ({ ...r, profile: null, icon: null })),
      saved: model.saved.map((s) => ({ ...s, icon: null })),
      privateTab: false,
      starters: startersFor({
        language: uiLanguage(),
        onHome: [...model.recents, ...model.saved].map((x) => x.url),
        removed: model.notOffered,
      }).map(({ url, name, line }) => ({ url, name, line, icon: null })),
      left: null,
      offerPictures: false,
    },
    page: page
      ? {
          site: siteName(page.url),
          title: page.title,
          canGoBack: page.canGoBack,
          canGoForward: page.canGoForward,
          loading: page.loading,
          icon: null,
          zoomPercent: 100,
          pointer: false,
          profile: null,
          answers: null,
          adBlocking: null,
          secure: page.url.toLowerCase().startsWith('https:'),
          storeExtension: false,
          extensionButtons: [],
          extensionEntries: [],
          logins: [],
          keepPassword: null,
          saved: model.saved.some((s) => s.url === page.url),
          desktop: false,
          playerBar: null,
          profileOff: false,
          app: null,
          canAddToAppList: false,
          appListName: '',
        }
      : null,
    downloads: [],
    pastDownloads: [],
    edit: null,
    settings: null,
    tabs: [],
    history: null,
    phoneOn: false,
    phone: null,
    closedTabs: 0,
    lock: null,
    pin: null,
    reader: null,
    prompt: null,
  };
}

/** True when the Android shell carries out this menu entry. */
export const androidOffers = (action: MenuAction): boolean => ANDROID_OFFERS.includes(action);
