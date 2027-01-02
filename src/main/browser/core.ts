// The browser is one object, built from the parts in this folder. Each part's
// file says what it adds; this file puts those together as one type, and
// holds what every part may need: what the shell hands in, and a few constants.
import type { MediaAsk } from '../../shared/mpris';
import type { BaseWindow } from 'electron';
import { type HandBack } from '../handback';
import { type UserConfig } from '../../shared/config';
import { type AppRequest } from '../../shared/apps';
import { type ProfileStore } from '../profiles';
import { type FilterSet } from '../adblock';
import { type UpdateMode } from '../../shared/update';
import { type BlockingMode } from '../../shared/adblock';
import type { ShellPart } from './shell';
import type { StatePart } from './state';
import type { LockPart } from './lock';
import type { TextEntryPart } from './text-entry';
import type { ChromeStatePart } from './chrome-state';
import type { HandBackPart } from './hand-back';
import type { LayoutPart } from './layout';
import type { GoingPlacesPart } from './going-places';
import type { StandstillPart } from './standstill';
import type { PointerModePart } from './pointer-mode';
import type { KeysPart } from './keys';
import type { AwayPart } from './away';
import type { SmallPagePart } from './small-page';
import type { PermissionsPart } from './permissions';
import type { SiteAsksPart } from './site-asks';
import type { PrivacyPart } from './privacy';
import type { DownloadsPart } from './downloads';
import type { LayerMessagesPart } from './layer-messages';
import type { PlayerControlsPart } from './player-controls';
import type { FramesPart } from './frames';
import type { ProfileEditorPart } from './profile-editor';
import type { IconsPart } from './icons';
import type { AppsPart } from './apps';
import type { MenuPart } from './menu';
import type { ChromeMessagesPart } from './chrome-messages';

/** What main/index.ts hands the browser when it makes it. */
export interface BrowserDeps {
  /** The page in front started or stopped playing a video; `site` is its host name. For the desktop's media controls. */
  playback?: (playing: boolean, site: string) => void;
  /** The --dev and --automation options. Automation is a scripted run (Hard rules 10 and 11). */
  options: { dev: boolean; automation: boolean };
  /** The person's settings (config.json). */
  config: UserConfig;
  /** config.json is there and could not be read; the settings are then the usual ones. */
  configUnreadable: boolean;
  /** An address given on the command line; Home is shown when there is none. */
  startUrl: string | null;
  /** An app named on the command line with --app=, to open instead. */
  startApp: string | null;
  /** Where typing from a phone listens, when it is not the home-network address. */
  phoneAt?: string | undefined;
  /** A scripted run cannot scan the code on the screen, so it brings its own key. Never set outside one. */
  phoneKey?: string | undefined;
  /** A folder that already has the speech model, so a scripted run fetches nothing. */
  voiceModel?: string | undefined;
  /** Milliseconds by which the shell's own key presses are made late, to test a slow shell (--late-own-keys=, test only). */
  lateOwnKeys?: number | undefined;
  /** The --starter-pictures= option (test only): a made-up site that stands for every site to try when they are asked for pictures. */
  picturesFrom?: string | undefined;
  /** The --controllers= option (test only): the folder looked into for game controllers, in place of /dev/input. */
  controllers?: string | undefined;
  fullscreen: boolean;
  /** The --size=WIDTHxHEIGHT option: the window's size when it is not full screen. */
  size: [number, number] | undefined;
  /** Where downloaded files are saved unless Settings says otherwise: the desktop's Downloads folder. */
  downloads: string;
  /** The --downloads= option, which wins over Settings. */
  downloadsFlag: string | undefined;
  /** The text size chosen on the TV's own home screen (shared/config.ts, systemSize): used where the person has chosen none here. */
  systemSize: number;
  /** The --zoom= option, which wins over everything. */
  zoomOverride: string | undefined;
  /** Resolves when the protected-playback component is ready (or has been given up on, or done without). */
  ready: Promise<void>;
  /** The component that plays protected video, which is downloaded only once the person has agreed (shared/protected-video.ts). */
  protectedVideo: {
    /** False in an engine that has no such component. */
    available: boolean;
    /** True when this start has to ask. */
    ask: boolean;
    /** What is chosen now, for Settings. */
    on: () => boolean;
    /** Whether a yes closes and opens the browser by itself. */
    restarts: boolean;
    /** Carries out the answer; null is "not now", which asks again at the next start. False when it could not be written down. */
    answer: (allow: boolean | null) => boolean;
  };
  /** The profiles on this machine. */
  profiles: ProfileStore;
  /** The lists of harmful sites: whether an address is on one. False until they have been fetched. */
  harmful: {
    listsPage: (url: string) => boolean;
    /** True when not every list came the last time. */
    someMissing: () => boolean;
  };
  /** Ad blocking: whether it is there at all, the filters (null until downloaded), and the verified sites. */
  adBlock: {
    /** The person's setting over all sites. */
    mode: () => BlockingMode;
    /** The filters, or null until a list has been downloaded. */
    filters: () => FilterSet | null;
    /** The sites where blocking starts off, after the person's own changes. */
    verified: () => readonly string[];
    /** The reviewed list as it came, before those changes. */
    reviewed: () => readonly string[];
    /** When the filters were last downloaded, or null when they never were. */
    fetchedAt: () => number | null;
    /** True when not every list came the last time. */
    someMissing: () => boolean;
    /** Downloads the list now. */
    refresh: () => Promise<boolean>;
  };
  /** The Settings screen's way to config.json. `set` is false when the value is not one the setting can take. */
  settings: {
    set: (name: string, value: unknown) => boolean;
    reset: () => void;
    refreshCatalogue: () => Promise<boolean>;
    /** New versions: where things stand in words, the setting, and whether this copy can replace itself. */
    update: () => { words: string; mode: UpdateMode; canInstall: boolean; withSystem: boolean; howTo: string };
    lookForUpdate: () => Promise<unknown>;
  };
}

/** Where Crumpet Browser's own screens live. Answered only in their own view's session (shell.ts). */
export const SCREENS_URL = 'longboard://screens/chrome.html';
/** How long after a page is left it is frozen: time for the site's own pause key to be dealt with. */
export const FREEZE_DELAY_MS = 600;
/** How long a question has to have been on screen before "yes" is accepted. */
export const PROMPT_SETTLE_MS = 600;
/** How long a Home tile's icon is used before it is fetched from the site again. */
export const ICON_KEPT_MS = 7 * 24 * 60 * 60 * 1000;
/** How long before a site to try that gave no picture is asked again. */
export const ICON_RETRY_MS = 24 * 60 * 60 * 1000;
/** How long a site is given to send its icon. */
export const ICON_WAIT_MS = 8000;
/** True for one of Crumpet Browser's own notice pages (they are data: addresses) and for a view with no page yet. */
export const isNotice = (url: string): boolean => url.startsWith('data:') || url === 'about:blank' || url === '';

/**
 * The frames inside a view's page that can be spoken to. None in a page whose
 * process has ended: reading its frames throws, and that error, raised while
 * the views were laid out, once left a screen that no key could change.
 */
export function framesIn(wc: Electron.WebContents): Electron.WebFrameMain[] {
  if (wc.isDestroyed() || wc.isCrashed()) return [];
  const top = wc.mainFrame;
  return top.framesInSubtree.filter((f) => f !== top && !f.isDestroyed());
}

/** What the rest of the shell can ask of the window once it is up. */
export interface Browser {
  /** True while the window is off the screen because it lost it in full screen (browser/away.ts). */
  awayFromFullScreen: () => boolean;
  win: BaseWindow;
  /** Opens an app by its id. Nothing happens when there is none. */
  openApp: (id: string) => void;
  /** Opens an address as if the person had asked for it: it is put on Home. */
  openAddress: (url: string) => void;
  /** Shows Home over a site in front, which stays loaded: what a start that asks for nothing does when Crumpet Browser is already running. */
  showHome: () => void;
  /** Opens the menu where it steers the page that is small over another one, if there is one. */
  openSmallMenu: () => void;
  /** Opens the sign-in page for something another program asked to be handed back (main/handback.ts). */
  handBack: (ask: HandBack) => void;
  /** Adds or removes a web app another program asked for on the command line (main/app-requests.ts). */
  appRequest: (req: AppRequest) => void;
  /** Clears what every site has stored, for "clear when Crumpet Browser closes". False when some of it would not go. */
  clearSiteData: () => Promise<boolean>;
  /** A key the desktop's media controls stand for, pressed in the page (main/media-controls.ts). */
  mediaAsk: (what: MediaAsk) => void;
}

/** Everything the parts share. It is filled in part by part, in the order createBrowser lists them. */
export type Core = { deps: BrowserDeps } & ShellPart &
  StatePart &
  LockPart &
  TextEntryPart &
  ChromeStatePart &
  HandBackPart &
  LayoutPart &
  GoingPlacesPart &
  StandstillPart &
  PointerModePart &
  KeysPart &
  AwayPart &
  SmallPagePart &
  PermissionsPart &
  SiteAsksPart &
  PrivacyPart &
  DownloadsPart &
  LayerMessagesPart &
  PlayerControlsPart &
  FramesPart &
  ProfileEditorPart &
  IconsPart &
  AppsPart &
  MenuPart &
  ChromeMessagesPart;
