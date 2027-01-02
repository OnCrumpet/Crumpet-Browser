// Where the shell starts: reads the command line and config.json, sets up the
// profile store, ad blocking, the catalogue and updates, and hands them to
// `createBrowser` (browser.ts), which builds the window from the parts in
// browser/ (ARCHITECTURE.md section 2.1).
import { existsSync, readlinkSync, renameSync, rmSync } from 'node:fs';
import { constants, hostname } from 'node:os';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import * as electron from 'electron';
import { app, nativeTheme, protocol, safeStorage, session } from 'electron';
import { blockingMode, DEFAULT_FILTER_LISTS, effectiveVerified, parseVerified } from '../shared/adblock';
import { resolveAddress } from '../shared/address';
import { DEFAULT_INDEX_URL } from '../shared/catalogue';
import { parseConfig, SYSTEM_SIZE_NAME, systemSize, type UserConfig } from '../shared/config';
import { askForKeyring } from './keyring-ask';
import { desktopKeyring } from './keyring-unlock';
import { KEYRING_SKIP_FILE, KEYRING_WAIT_MS, answeredWithin, passwordStoreSwitch } from '../shared/keyring';
import { listLogins, parseVault } from '../shared/passwords';
import { listsInUse } from '../shared/privacy';
import { bringForward } from '../shared/bring-forward';
import { waylandImeOff } from '../shared/osk';
import { PRODUCT } from '../shared/product';
import { type ProtectedVideo, protectedVideoAt } from '../shared/protected-video';
import { changeSetting, resetSettings } from '../shared/settings';
import { TEST_ONLY_SWITCHES, testSwitchesCount } from '../shared/switches';
import { FORMER, mayTakeOver } from '../shared/takeover';
import {
  attestationsAddress,
  buildRecordsFor,
  RELEASE_FEED,
  releaseSigner,
  howToUpdate,
  packagingOf,
  updateMode,
  updateWords,
  WINDOWS_UNINSTALLER,
  WORKFLOW_ISSUER,
  installerArgs,
  type UpdateState,
} from '../shared/update';
import { FilterStore } from './adblock';
import { HARMFUL_KEPT_MS, HARMFUL_LISTS, warnsOfHarm } from '../shared/harmful';
import { createBrowser } from './browser';
import { speak } from './words';
import { dataFolder, osRelease, ownAppImage } from '../platform';
import { engineMediaKeysOff, startMediaControls, windowMediaCommands } from './media-controls';
import { refreshCatalogue } from './catalogue';
import { clearCopies, clearStored, keptSessions, owedClearing } from './clear-sites';
import { handBackFrom } from './handback';
import { appRequestAlone } from './app-requests';
import { appRequestFrom, parseApps } from '../shared/apps';
import { ProfileStore } from './profiles';
import { readJson, writeJson } from './store';
import { saveStream, Updater } from './update';
import { browserUserAgent } from './useragent';

// Addresses of Crumpet Browser's own: the listening page (main/voice.ts) and its
// own screens (main/browser/shell.ts). They have to be declared before the
// app is ready. Each is answered in one session only, never in a website's.
protocol.registerSchemesAsPrivileged([
  { scheme: 'voice', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'longboard', privileges: { standard: true, secure: true } },
]);

/** What the engine's lock in a settings folder points at: null when there is none, "" when it cannot be read. */
function lockOf(folder: string): string | null {
  try {
    return readlinkSync(join(folder, 'SingletonLock'));
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? null : '';
  }
}
/** Whether a program with this number is running. One that may not be asked about is running. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

// A fault nobody caught is written down and the browser goes on. The engine
// would do the same behind an error box of its own, with everything waiting
// until the box is answered: nothing on a remote can do that.
process.on('uncaughtException', (err) => {
  console.error(
    `[longboard] an error was not dealt with: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
  );
});

// The command line: `--name` is a switch, `--name=value` carries a value.
const argv = process.argv.slice(1);

// Where everything is kept: a folder of the program's own name in the person's
// settings folder. It was "Longboard" there before the browser took Crumpet's
// name; that folder is taken over, once, unless a Longboard is running from
// it (shared/takeover.ts). (A run told where to keep its data, as the tests
// are, is left to it; a Flatpak has a settings folder to itself.)
if (!argv.some((a) => a.startsWith('--user-data-dir'))) {
  const kept = dataFolder(app.getPath('appData'));
  if (!existsSync(kept)) {
    const before = FORMER.folders.map((name) => join(app.getPath('appData'), name)).find((p) => existsSync(p));
    try {
      if (before && mayTakeOver(lockOf(before), hostname(), running)) renameSync(before, kept);
      else if (before) console.log('[longboard] the folder of settings from before is in use; left where it is');
    } catch {
      // Left where it is: a fresh start is better than none.
    }
  }
  app.setPath('userData', kept);
}
// On Windows, the name the installer's shortcuts carry (electron-builder
// gives them the appId): Windows then knows the window, its taskbar button,
// its notices and its entry in the media controls as the program in the
// Start menu, by its name and picture.
if (process.platform === 'win32') app.setAppUserModelId(PRODUCT.appId);
const flag = (name: string): boolean => argv.includes(`--${name}`);
const options = {
  dev: flag('dev'),
  automation: flag('automation'),
};

// Switches that point Crumpet Browser at a made-up feed or list work only where
// shared/switches.ts says: a scripted run from source, or of a package the
// end-to-end harness started. In a person's copy, an edited launcher entry
// that adds `--automation` cannot point the updater, the profile catalogue
// or the block lists elsewhere.
const testSwitches = testSwitchesCount({
  automation: options.automation,
  packaged: app.isPackaged,
  underTest: Boolean(process.env['LONGBOARD_APP']),
});
const value = (name: string): string | undefined =>
  TEST_ONLY_SWITCHES.has(name) && !testSwitches
    ? undefined
    : argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

// castLabs builds add `components` (the Widevine component updater). Stock
// Electron lacks it, and then protected playback cannot work.
interface Components {
  whenReady(): Promise<unknown>;
  status(): unknown;
  /** The engine's own switch for downloading and updating. Kept in the data folder from one run to the next. */
  updatesEnabled: boolean;
}
const components = (electron as unknown as { components?: Components }).components;

/** Reads <user data>/config.json. A missing file is normal; a broken one is reported and ignored. */
function loadConfig(): { config: UserConfig; raw: unknown; broken: boolean } {
  let broken = false;
  const raw = readJson(join(app.getPath('userData'), 'config.json'), (why) => {
    broken = true;
    console.error(`[longboard] config.json could not be read: ${why}`);
  });
  const { config, problems } = parseConfig(raw);
  for (const problem of problems) console.error(`[longboard] config.json: ${problem}`);
  return { config, raw, broken };
}

/** The address to open at start: `--url=` or a bare address on the command line. Null shows Home. */
function startUrl(config: UserConfig): string | null {
  const given = value('url') ?? argv.find((a) => /^https?:\/\//i.test(a));
  return given ? resolveAddress(given, config.search) : null;
}

/**
 * The component that plays protected video is downloaded only once the person
 * has agreed (shared/protected-video.ts). The engine looks at its switch a
 * moment after it is ready and not again in the same run (measured on 45.5.0,
 * docs/decisions, 2027-01-02): so this is called as soon as it is ready, before
 * anything else is waited for, in every kind of start, and a yes given later
 * needs a new start.
 *
 * "ask" is kept in config.json (and in `loaded`) before the question is on
 * screen, so that a start cut short is not taken for a yes. A file with a
 * mistake in it is left for the person to mend: the engine's own switch covers
 * that start.
 */
function holdProtectedVideo(loaded: ReturnType<typeof loadConfig>, usedBefore: boolean): ProtectedVideo {
  if (!components) return 'no';
  const { config } = loaded;
  const now = protectedVideoAt({
    setting: config.protectedVideo,
    usedBefore,
    engineFetches: components.updatesEnabled,
  });
  components.updatesEnabled = now === 'yes';
  if (now === 'ask' && config.protectedVideo !== 'ask' && !loaded.broken) {
    const next = changeSetting(loaded.raw, 'protectedVideo', 'ask');
    if (next) {
      loaded.raw = next;
      config.protectedVideo = 'ask';
      writeJson(join(app.getPath('userData'), 'config.json'), next, { irreplaceable: true });
    }
  }
  return now;
}

/**
 * The same before the engine is ready, wherever config.json and a fresh data
 * folder say enough: without this Chromium's own switch the engine still tells
 * Google's update service at each start that the component is not wanted
 * (measured on 45.5.0, docs/decisions, 2027-01-02). A copy already on the disk
 * goes on playing.
 */
function askNothingOfGoogle(config: UserConfig, usedBefore: boolean): void {
  if (protectedVideoAt({ setting: config.protectedVideo, usedBefore, engineFetches: true }) !== 'yes')
    app.commandLine.appendSwitch('disable-component-update');
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  // No spell-checking: on Linux the engine would download dictionaries from
  // Google by itself (Electron's documentation, spellchecker), a background
  // request Crumpet Browser does not disclose. Typing on a TV is short: an address,
  // a search, a sign-in. Switched off alone it still fetched one for every
  // session at every start; with no language to check it fetches none
  // (measured on 45.5.0, docs/decisions, 2027-01-02).
  const noSpellCheck = (s: Electron.Session): void => {
    s.setSpellCheckerLanguages([]);
    s.setSpellCheckerEnabled(false);
  };
  // Before anything below makes a session, in every kind of start.
  app.on('session-created', noSpellCheck);

  // Started by another program to add or remove a web app, and for nothing
  // else: done without a window, and Crumpet Browser goes again.
  const appAsk = appRequestFrom(argv);
  // Whether this data folder has been used before; asked now, before the engine writes to a fresh one.
  const usedBefore = existsSync(join(app.getPath('userData'), 'Local State'));
  if (appAsk) {
    // The engine would fetch the component for protected video in this run too, before anyone was asked.
    const asIs = loadConfig();
    askNothingOfGoogle(asIs.config, usedBefore);
    await app.whenReady();
    holdProtectedVideo(asIs, usedBefore);
    await appRequestAlone(appAsk);
    app.quit();
    return;
  }

  // Before the browser starts: its switches cannot be changed afterwards.
  const loaded = loadConfig();
  const config = loaded.config;
  let rawConfig = loaded.raw;
  let configBroken = loaded.broken;
  askNothingOfGoogle(config, usedBefore);
  // The language sites are asked for, when the person chose one in Settings.
  // On Linux the browser takes its language from the environment, as every
  // program does, and reads it after this point; its own --lang switch is
  // not honoured there (both measured 2026-11-18, docs/DECISIONS.md).
  if (config.language) process.env['LANGUAGE'] = config.language;
  if (config.hardwareDecode) {
    // Chromium's own switches for decoding video on the graphics chip on
    // Linux, which it does not promise to support. Off unless asked for.
    app.commandLine.appendSwitch(
      'enable-features',
      'AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL',
    );
  }

  // The desktop's keyring is asked for the key cookies and kept passwords
  // are encrypted with only when the person wants it, or keeps passwords
  // (shared/keyring.ts): a locked one answers with a window the remote
  // cannot reach, and pages wait for it.
  const store = passwordStoreSwitch({
    platform: process.platform,
    given: app.commandLine.hasSwitch('password-store'),
    setting: config.keyring,
    keptPasswords: listLogins(parseVault(readJson(join(app.getPath('userData'), 'passwords.json')))).length,
  });
  // Asked for on the waiting screen the last time (main/keyring-ask.ts): this start leaves the keyring alone, once.
  const skip = join(app.getPath('userData'), KEYRING_SKIP_FILE);
  const skipped = existsSync(skip);
  if (skipped) {
    rmSync(skip, { force: true });
    console.log('[longboard] keyring: left alone for this start, as asked');
  }
  if (store) app.commandLine.appendSwitch('password-store', store);
  else if (skipped && !app.commandLine.hasSwitch('password-store'))
    app.commandLine.appendSwitch('password-store', 'basic');
  // The desktop's media keys come to Crumpet Browser's own media controls, not the engine's (main/media-controls.ts).
  engineMediaKeysOff();
  // The browser's own keyboard is the one on screen; the desktop's stays away (shared/osk.ts).
  if (
    waylandImeOff({
      platform: process.platform,
      enableGiven: app.commandLine.hasSwitch('enable-wayland-ime'),
      disableGiven: app.commandLine.hasSwitch('disable-wayland-ime'),
    })
  )
    app.commandLine.appendSwitch('disable-wayland-ime');
  // Kept from the keyring means kept from it by every road. The engine has a
  // second one, the desktop's portal for secrets, which it takes inside a
  // Flatpak whatever the switch above says; a locked keyring then asked in
  // its own window all the same, and pages waited on it (measured
  // 2026-12-04, docs/DECISIONS.md).
  if (app.commandLine.getSwitchValue('password-store') === 'basic')
    app.commandLine.appendSwitch(
      'disable-features',
      [app.commandLine.getSwitchValue('disable-features'), 'DbusSecretPortal'].filter(Boolean).join(','),
    );

  await app.whenReady();
  const protectedVideo = holdProtectedVideo(loaded, usedBefore);
  rawConfig = loaded.raw;
  noSpellCheck(session.defaultSession);
  // From here on everything said on screen is in the person's language.
  speak(config.language ? [config.language] : app.getPreferredSystemLanguages());
  // With the desktop's keyring in use, it is opened before there is a browser.
  // A locked keyring answers the engine with a window of its own, which a
  // remote cannot type into; so when it is one Crumpet Browser can open itself,
  // the password is asked for on a screen of Crumpet Browser's own first
  // (main/keyring-ask.ts). Then the engine's key is waited for, so that a
  // keyring Crumpet Browser could not open has the screen and the keys to itself
  // (shared/keyring.ts).
  if (process.platform === 'linux' && app.commandLine.getSwitchValue('password-store') === 'basic')
    console.log('[longboard] keyring: not in use (Settings, Privacy: off, and no passwords kept)');
  if (process.platform === 'linux' && !app.commandLine.hasSwitch('password-store')) {
    const keyring = await desktopKeyring();
    const screen = {
      options: { dev: options.dev, automation: options.automation, keys: config.keys, buttons: config.buttons ?? {} },
      fullscreen: flag('fullscreen') || !options.dev,
    };
    const kind = keyring?.status.kind ?? null;
    // One line at every start saying what was found, so a start that asks nothing can be told from one that could not ask.
    console.log(
      `[longboard] keyring: ${keyring ? `${keyring.status.kind}, ${keyring.status.state}` : 'none Crumpet Browser can open'}`,
    );
    if (keyring) {
      let { state } = keyring.status;
      // One with an empty password opens without anyone being asked.
      if (state === 'locked' && (await keyring.open('', true)) === 'ok') state = 'open';
      if (state === 'locked' || state === 'none') {
        console.log(`[longboard] keyring: ${state === 'none' ? 'none yet' : 'locked'}; asking on screen`);
        const opened = await askForKeyring({ keyring, ...screen });
        console.log(`[longboard] keyring: ${opened ? 'opened' : 'left to ask for itself'}`);
      }
      keyring.close();
    }
    // A keyring Crumpet Browser could not open asks in a window of its own: it has
    // the screen and the keys to itself for a while. Still unanswered, no
    // website could load (each waits for the key), so Crumpet Browser says so on
    // its own screen and offers the ways on, until the key comes.
    const key = safeStorage.isAsyncEncryptionAvailable();
    if (!(await answeredWithin(key, KEYRING_WAIT_MS))) {
      console.log(`[longboard] keyring: no answer after ${KEYRING_WAIT_MS / 1000} seconds; saying so on screen`);
      await askForKeyring({ keyring: null, kind, until: key, ...screen });
      console.log('[longboard] keyring: answered');
    }
  }
  // Said once in the terminal, so "is the graphics chip decoding?" has an answer.
  void app
    .getGPUInfo('basic')
    .then(() => {
      const status = app.getGPUFeatureStatus() as unknown as Record<string, string>;
      console.log(
        `[longboard] video decode: ${status['video_decode'] ?? 'unknown'}${config.hardwareDecode ? ' (hardwareDecode is on)' : ''}`,
      );
    })
    .catch(() => undefined);
  app.userAgentFallback = browserUserAgent(app.userAgentFallback, PRODUCT.agent, app.getVersion());

  // Only the shell makes views: a page cannot embed another browser inside itself.
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  const data = app.getPath('userData');
  // Windows: the folder of a copy that the installer installed (beside it, its uninstaller); null for one from the zip.
  const installedIn =
    process.platform === 'win32' && app.isPackaged && existsSync(join(dirname(process.execPath), WINDOWS_UNINSTALLER))
      ? dirname(process.execPath)
      : null;
  const profiles = new ProfileStore({
    builtin: join(app.getAppPath(), 'profiles'),
    catalogue: join(data, 'catalogue'),
    local: join(data, 'profiles'),
    imported: join(data, 'imported'),
    exports: join(data, 'exports'),
    answers: join(data, 'imported-answers.json'),
  });
  console.log(`[longboard] profiles: ${profiles.count}`);

  // The window opens before the component is ready, never after: on a first
  // run the component is a download, and a slow one must not look like an
  // app that did not start. If it is still not ready after a while sites are
  // loaded anyway, so browsing works and the terminal says what is missing.
  const COMPONENT_WAIT_MS = 45_000;
  const componentsReady = (async (): Promise<void> => {
    let widevine: unknown = 'unavailable: not a castLabs Electron build';
    if (components && protectedVideo !== 'yes') {
      widevine =
        protectedVideo === 'ask'
          ? 'not downloaded: the person has not been asked yet'
          : 'not downloaded: the person said no';
    } else if (components) {
      try {
        const timedOut = await Promise.race([
          components.whenReady().then(() => false),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(true), COMPONENT_WAIT_MS)),
        ]);
        widevine = timedOut
          ? `not ready after ${COMPONENT_WAIT_MS / 1000} seconds; protected playback may fail`
          : components.status();
      } catch (err) {
        widevine = `component error: ${String(err)}`;
      }
    }
    console.log('[longboard] widevine component:', JSON.stringify(widevine));
  })();

  // Ad blocking (DESIGN.md section 5). The reviewed list of sites where it
  // starts off comes from the catalogue once that has been fetched, and until
  // then from the copy that ships with Crumpet Browser, so such a site never starts
  // with blocking on. The person's own changes to the list are in config.json.
  const readReviewed = (): string[] => {
    const fetched = readJson(join(data, 'catalogue', 'verified-sites.json'));
    return parseVerified(fetched ?? readJson(join(app.getAppPath(), 'profiles', 'verified-sites.json')));
  };
  let reviewed = readReviewed();
  let startsOff = effectiveVerified(reviewed, config.adBlockingStartsOff, config.adBlockingStartsOn);
  // Its own session, kept in memory: no cookies go out and none are kept.
  const fetcher = session.fromPartition('longboard-catalogue');
  const fetchBytes = async (url: string, maxBytes: number): Promise<Buffer> => {
    const response = await fetcher.fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error' });
    if (!response.ok) throw new Error(`${response.status} for ${new URL(url).pathname}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new Error(`${new URL(url).pathname} is larger than expected`);
    return bytes;
  };
  const note = (line: string): void => console.log(`[longboard] ${line}`);
  // A scripted run uses the lists it is pointed at with --filters=, and fetches none otherwise.
  const filterStore = new FilterStore({
    folder: join(data, 'filters'),
    // Read each time: the person can ask in Settings for trackers to be refused too.
    get lists() {
      return value('filters')
        ? [value('filters') as string]
        : listsInUse(DEFAULT_FILTER_LISTS, config.filterLists, config.blockTrackers === true);
    },
    fetchBytes,
    now: () => Date.now(),
    note,
  });
  /** False in a scripted run that was not pointed at lists of its own. */
  const mayFetchLists = (): boolean => !options.automation || value('filters') !== undefined;
  /** Gets the filters ready when ad blocking is in use: from disk, then from the publisher if the copy is old or `force`. */
  const readyFilters = async (force = false): Promise<boolean> => {
    if (blockingMode(config.adBlocking) === 'off') return false;
    if (!filterStore.filters) filterStore.load();
    return mayFetchLists() ? filterStore.refresh(force) : false;
  };
  if (blockingMode(config.adBlocking) !== 'off') filterStore.load();

  // The lists of harmful sites, for the warning before one is opened
  // (shared/harmful.ts). Fetched whole from their publishers, like the
  // filter lists and by the same means. A scripted run uses the list it is
  // pointed at with --harmful=, and fetches none otherwise.
  const harmfulStore = new FilterStore({
    folder: join(data, 'harmful'),
    get lists() {
      return value('harmful') ? [value('harmful') as string] : HARMFUL_LISTS.map((list) => list.url);
    },
    fetchBytes,
    now: () => Date.now(),
    note,
    label: 'harmful sites',
    keptMs: HARMFUL_KEPT_MS,
  });
  const readyHarmful = async (force = false): Promise<boolean> => {
    if (!warnsOfHarm(config)) return false;
    if (!harmfulStore.filters) harmfulStore.load();
    return !options.automation || value('harmful') !== undefined ? harmfulStore.refresh(force) : false;
  };
  if (warnsOfHarm(config)) harmfulStore.load();

  // The reviewed catalogue, fetched in the background and never in the way
  // of starting (DESIGN.md section 9). A scripted run does not fetch it
  // unless it is pointed at a catalogue of its own.
  const indexUrl = value('catalogue') ?? DEFAULT_INDEX_URL;
  const fetchCatalogue = async (force: boolean): Promise<boolean> => {
    if (options.automation && !value('catalogue')) return false;
    const changed = await refreshCatalogue(
      {
        folder: join(data, 'catalogue'),
        indexUrl,
        appVersion: app.getVersion(),
        now: () => Date.now(),
        note,
        fetchBytes,
      },
      force,
    );
    if (!changed) return false;
    profiles.load();
    reviewed = readReviewed();
    startsOff = effectiveVerified(reviewed, config.adBlockingStartsOff, config.adBlockingStartsOn);
    return true;
  };

  /** What a change on the Settings screen starts from. A file that could not be read at start is looked at again: it may have been mended meanwhile. */
  const configNow = (): unknown => {
    if (configBroken) rawConfig = readJson(join(data, 'config.json')) ?? rawConfig;
    return rawConfig;
  };
  /** Whether what sites stored is still to be cleared (below, before the window is made). */
  const clearing = owedClearing(join(data, 'clear-owed.json'));
  const CLEAR_WAIT_MS = 10_000;

  /** Writes config.json after a change made on the Settings screen, and puts the change into effect. False when it could not be written: then it holds for this run only. */
  const saveConfig = (next: Record<string, unknown>): boolean => {
    rawConfig = next;
    configBroken = false;
    // One with a mistake in it is kept beside the new one: it is a file to edit by hand, and parts of it can be set nowhere else.
    const written = writeJson(join(data, 'config.json'), next, { irreplaceable: true });
    const parsed = parseConfig(next).config;
    // The same object the rest of the shell holds, so everything sees the change.
    for (const key of Object.keys(config) as (keyof UserConfig)[]) delete config[key];
    Object.assign(config, parsed);
    startsOff = effectiveVerified(reviewed, config.adBlockingStartsOff, config.adBlockingStartsOn);
    nativeTheme.themeSource = config.theme ?? 'system';
    keepLoginItem();
    clearing.owe(config.clearOnExit === true);
    // Switched on in Settings: the lists are wanted now, not at the next start.
    void readyHarmful();
    void readyFilters();
    return written;
  };
  // The look sites are asked for (their dark or light one), when the person chose.
  nativeTheme.themeSource = config.theme ?? 'system';
  // Windows: opening at sign-in is Windows' own login item, kept the same as
  // the setting at every start and every change. Only an installed copy:
  // one from the zip may be moved or deleted, and would leave a login item
  // pointing at nothing. Never from a scripted run, which would change the
  // test machine's sign-in.
  const keepLoginItem = (): void => {
    if (!installedIn || options.automation) return;
    app.setLoginItemSettings({ openAtLogin: config.openAtLogin === true, path: process.execPath, args: [] });
  };
  keepLoginItem();

  // New versions (shared/update.ts). `--updates=` points a scripted run at a release feed of its own.
  const feed = value('updates') ?? RELEASE_FEED;
  // Never one that another program named to everything it starts.
  const appImage = ownAppImage(process.execPath);
  const packaging = packagingOf(
    { FLATPAK_ID: process.env['FLATPAK_ID'], APPIMAGE: appImage ?? undefined },
    process.platform,
    { program: process.execPath, osRelease: osRelease() },
  );
  const updater = new Updater({
    current: app.getVersion(),
    feed,
    // Packages come from GitHub's release pages; a scripted run may also use the made-up host it points at.
    hosts: value('updates') ? ['github.com', new URL(feed).host] : ['github.com'],
    folder: data,
    // An AppImage says where its file is. On Windows a copy the installer put
    // in place is updated by the next installer, kept here until it runs.
    target: appImage ?? (installedIn ? join(data, 'update', `Crumpet-Browser-Setup-${process.arch}.exe`) : null),
    kind: installedIn ? 'installer' : 'appimage',
    installedIn,
    arch: process.arch,
    fetchJson: async (url) => JSON.parse((await fetchBytes(url, 2_000_000)).toString('utf8')) as unknown,
    download: async (url, to, maxBytes) => {
      const response = await fetcher.fetch(url, { credentials: 'omit', cache: 'no-store' });
      if (!response.ok || !response.body) throw new Error(`${response.status} for the package`);
      return saveStream(response.body, to, maxBytes);
    },
    prove: async (file, version) => {
      // A scripted run pointed at a release feed of its own has made-up packages, which nothing signed.
      if (options.automation && value('updates')) {
        note('update: a scripted run with its own feed: the build proof is not looked for');
        return;
      }
      const answer = JSON.parse(
        (await fetchBytes(attestationsAddress(file.sha256), 4_000_000)).toString('utf8'),
      ) as unknown;
      const records = buildRecordsFor(answer, file.name, file.sha256);
      if (!records.length) throw new Error('GitHub has no build record for this file');
      // Read only now: it is a large part of the program, and is wanted once in a while.
      const { verify: verifyBuildRecord } = await import('sigstore');
      let why: unknown = null;
      for (const record of records) {
        try {
          await verifyBuildRecord(record as Parameters<typeof verifyBuildRecord>[0], {
            certificateIssuer: WORKFLOW_ISSUER,
            certificateIdentityURI: releaseSigner(version),
            tufCachePath: join(data, 'sigstore'),
          });
          return;
        } catch (err) {
          why = err;
        }
      }
      throw new Error(`its build record does not hold (${String(why).slice(0, 120)})`);
    },
    now: () => Date.now(),
    note,
  });

  // Windows: an installer that was checked and kept while Crumpet Browser ran
  // is run once it has closed, silently, and leaves it closed. One kept
  // from a run that never closed (the computer was switched off with
  // Crumpet Browser open, as a TV's often is) is run now, once, and opens
  // it again when it is done. A scripted run never installs anything.
  // False when Windows would not start it: a program guarding the computer
  // may refuse, or have taken the file away in this very moment.
  const runInstaller = (found: { file: string; version: string }, reopen: boolean): Promise<boolean> => {
    note(`update: running the installer for version ${found.version}${reopen ? ', then opening again' : ''}`);
    return new Promise<void>((resolve, reject) => {
      const child = spawn(found.file, installerArgs(reopen), { detached: true, stdio: 'ignore', windowsHide: true });
      child.once('spawn', resolve).once('error', reject);
      child.unref();
    }).then(
      () => true,
      (err) => {
        note(`update: the installer could not be started (${String(err).slice(0, 160)})`);
        updater.couldNotRun(found.version);
        return false;
      },
    );
  };
  /** Closing only to open again, after a yes to the component for protected video. */
  let startingAgain = false;
  if (process.platform === 'win32' && !options.automation) {
    const found = await updater.staged();
    if (found && updater.state.ranAtStart !== found.version) {
      updater.ranAtStart(found.version);
      if (await runInstaller(found, true)) {
        app.quit();
        return;
      }
    }
    let ran = false;
    app.on('will-quit', (event) => {
      // Opening again by itself: the new start runs the installer, which would otherwise run beside it.
      if (ran || startingAgain) return;
      ran = true;
      event.preventDefault();
      void updater
        .staged()
        .then((waiting) => waiting && runInstaller(waiting, false))
        .catch(() => undefined)
        .finally(() => app.quit());
    });
  }

  // "Clear what sites stored when Crumpet Browser closes", for a run that never
  // closed: the plug was pulled, it was ended outright, or Windows shut down
  // (which does not tell Electron's programs). A clearing is owed from the
  // start of every run with the setting on until it has been done; still owed
  // now, it is done before any page opens.
  if (config.clearOnExit === true && clearing.owed()) {
    const sessions = keptSessions(parseApps(readJson(join(data, 'apps.json'))));
    const done = await Promise.race([
      Promise.all([clearStored(sessions), clearCopies(sessions)]).then((went) => went.every(Boolean)),
      // Never kept from starting by it for good.
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), CLEAR_WAIT_MS)),
    ]);
    note(`what sites stored was not cleared the last time; ${done ? 'cleared now' : 'it could not all be cleared'}`);
  }
  clearing.owe(config.clearOnExit === true);

  const startAsk = handBackFrom(argv, options.automation);
  // Started only to hand something back: another program is waiting for that
  // answer, so the question about protected video is left for the next start.
  const askProtectedVideo = protectedVideo === 'ask' && !startAsk;
  let protectedVideoAnswered = (): void => undefined;
  const settled = askProtectedVideo
    ? new Promise<void>((resolve) => (protectedVideoAnswered = resolve))
    : Promise.resolve();
  // A Flatpak's sandbox ends with the program, and would take the new start with it.
  const canRestart = packaging !== 'flatpak';
  // A media key the desktop took for itself is pressed in the page in front, as the key would be there.
  const media = startMediaControls((what) => browser.mediaAsk(what));
  const browser = createBrowser({
    playback: (playing, site) => media.playing(playing, site),
    options,
    config,
    configUnreadable: loaded.broken,
    // Started to hand something back: its sign-in page is opened below, in place of any address.
    startUrl: startAsk ? null : startUrl(config),
    startApp: value('app') ?? null,
    // For a scripted run on a machine with no network: the phone page is served on this machine's own address.
    phoneAt: value('phone-at') === '127.0.0.1' ? '127.0.0.1' : undefined,
    // A scripted run cannot scan the code on the screen, so it brings its own key. Never outside one.
    phoneKey: value('phone-key'),
    // A folder that already has the speech model, so a scripted run fetches nothing.
    voiceModel: value('voice-model'),
    // The folder that stands for /dev/input, so that a test's made-up controller is there on every machine.
    controllers: value('controllers'),
    // A made-up site that stands for every site to try.
    picturesFrom: value('starter-pictures'),
    // A slow shell, for a test: its own key presses are made this late.
    lateOwnKeys: Math.min(Number(value('late-own-keys')) || 0, 10_000) || undefined,
    // Windowed while developing, so the desktop stays reachable.
    fullscreen: flag('fullscreen') || !options.dev,
    // Where files are saved: the desktop's Downloads folder, unless told otherwise.
    downloads: app.getPath('downloads'),
    downloadsFlag: value('downloads') || undefined,
    systemSize: systemSize(process.env[SYSTEM_SIZE_NAME]),
    zoomOverride: value('zoom'),
    size: /^\d{3,5}x\d{3,5}$/.test(value('size') ?? '')
      ? ((value('size') as string).split('x').map(Number) as [number, number])
      : undefined,
    ready: Promise.all([componentsReady, settled]).then(() => undefined),
    protectedVideo: {
      available: components !== undefined,
      ask: askProtectedVideo,
      on: () => (typeof config.protectedVideo === 'boolean' ? config.protectedVideo : protectedVideo === 'yes'),
      restarts: canRestart,
      answer: (allow) => {
        const next = allow === null ? null : changeSetting(configNow(), 'protectedVideo', allow);
        const written = next ? saveConfig(next) : allow === null;
        // A yes that is not on the disk would only bring the same question back.
        if (allow !== true || !canRestart || !written) {
          protectedVideoAnswered();
          return written;
        }
        console.log('[longboard] protected video: agreed to; starting again to download the component');
        // An AppImage is started by its own file: the folder it runs from goes
        // when it closes. The arguments are always given: without them the
        // new copy got none (measured on 45.5.0), nor the site it was to open.
        // And the engine puts this in its own environment: a copy that starts
        // with it already there ends at once, "GPU process isn't usable"
        // (measured on 45.5.0; its helper starts a thread too early).
        delete process.env['CHROME_DESKTOP'];
        app.relaunch({ execPath: appImage ?? process.execPath, args: argv });
        startingAgain = true;
        app.quit();
        return true;
      },
    },
    profiles,
    harmful: {
      listsPage: (url) => harmfulStore.filters?.listsPage(url) === true,
      someMissing: () => harmfulStore.missing > 0,
    },
    adBlock: {
      mode: () => blockingMode(config.adBlocking),
      filters: () => filterStore.filters,
      verified: () => startsOff,
      reviewed: () => reviewed,
      fetchedAt: () => filterStore.fetchedAt,
      someMissing: () => filterStore.missing > 0,
      refresh: () => readyFilters(true),
    },
    settings: {
      set: (name, value) => {
        const next = changeSetting(configNow(), name, value);
        if (next) saveConfig(next);
        // Switched off, the updates stop at once; switched on, the engine needs a new start.
        if (components && config.protectedVideo === false) components.updatesEnabled = false;
        return next !== null;
      },
      reset: () => void saveConfig(resetSettings(configNow())),
      refreshCatalogue: () => fetchCatalogue(true),
      update: () => ({
        words: updateWords(app.getVersion(), updater.state, updateMode(config.updates), {
          canInstall: updater.canInstall(),
          passedOver: updater.passedOver,
        }),
        mode: updateMode(config.updates),
        canInstall: updater.canInstall(),
        withSystem: packaging === 'system',
        howTo: howToUpdate(packaging, updater.canInstall()),
      }),
      lookForUpdate: () => lookForUpdate(true),
    },
  });
  void readyFilters(value('filters') !== undefined);
  void readyHarmful(value('harmful') !== undefined);
  if (config.catalogue !== false) void fetchCatalogue(value('catalogue') !== undefined);
  // Looked at every hour; each is fetched only when the copy on disk is old
  // (twice a day, every four days, once a day). A browser on a TV is left
  // running for weeks: looked at only at start, its lists would be as old as
  // its last start, whatever Settings says about how often they are fetched.
  setInterval(
    () => {
      void readyHarmful();
      void readyFilters();
      if (config.catalogue !== false) void fetchCatalogue(false);
    },
    60 * 60 * 1000,
  ).unref();

  const { win } = browser;
  // Windows sends a remote's fast forward and rewind to the window as commands, not keys (main/media-controls.ts).
  windowMediaCommands(win, (what) => browser.mediaAsk(what));
  // (Started for this alone: it closes again once the person has answered.)
  if (startAsk) void componentsReady.then(() => browser.handBack({ ...startAsk, alone: true }));
  // Started again while already running (an entry in the TV's app list was
  // chosen): the window comes forward and opens what was asked for. Asked
  // for nothing, it shows Home, as a fresh start does: Crumpet Browser's own entry
  // means Crumpet Browser, and the site left open is one press away on Home.
  app.on('second-instance', (_event, args) => {
    // Another program adding or removing a web app (Crumpet Market): the list
    // changes, and the window stays as it is.
    const appAsk = appRequestFrom(args);
    if (appAsk) {
      browser.appRequest(appAsk);
      return;
    }
    const wantedApp = args.find((a) => a.startsWith('--app='))?.slice(6);
    const given =
      args.find((a) => a.startsWith('--url='))?.slice(6) ?? args.slice(1).find((a) => /^https?:\/\//i.test(a));
    const address = given ? resolveAddress(given, config.search) : null;
    const ask = handBackFrom(args, options.automation);
    if (ask) browser.handBack(ask);
    else if (wantedApp) browser.openApp(wantedApp);
    else if (address) browser.openAddress(address);
    // The home screen of a TV with Crumpet OS, whose quick menu steers any other small picture itself.
    else if (args.includes('--small-picture')) browser.openSmallMenu();
    else browser.showHome();
    // Then the window comes up, already showing what was asked for: a window
    // a TV's desktop took off the screen (away.ts) does not first show what
    // it showed before. Asked for in full every time: on Wayland a window
    // does not always know it is minimised, and the launcher that started
    // this again waits until the window it asked for has come up. A window
    // that is minimised under Wayland stays so (tried on KDE, 2026-12-13);
    // on a TV's desktop it is hidden instead, and showing it again works.
    // [Tried on KDE's desktop with Plasma Bigscreen's own way of choosing an
    // entry; not on a Plasma Bigscreen itself.] A full-screen window stays
    // so (shared/bring-forward.ts).
    const steps = bringForward({
      minimized: win.isMinimized(),
      fullScreen: win.isFullScreen(),
      awayFromFullScreen: browser.awayFromFullScreen(),
    });
    for (const step of steps)
      if (step === 'restore') win.restore();
      else if (step === 'show') win.show();
      else if (step === 'fullscreen') {
        if (!win.isFullScreen()) win.setFullScreen(true);
      } else win.focus();
  });
  // New versions are looked for at start and once a day, unless Settings
  // says not to. The timer runs every hour and `updater.check` decides
  // whether a day has passed. A scripted run looks only when pointed at a
  // release feed of its own.
  const lookForUpdate = (force = false): Promise<UpdateState> => {
    // Part of the system's image: its updates bring the newer version.
    if (packaging === 'system') return Promise.resolve(updater.state);
    const mode = updateMode(config.updates);
    if (mode === 'off' || (options.automation && !value('updates'))) return Promise.resolve(updater.state);
    return updater.check(mode === 'install', force);
  };
  void lookForUpdate(value('updates') !== undefined);
  setInterval(() => void lookForUpdate(), 60 * 60 * 1000).unref();

  // "Clear what sites stored when Crumpet Browser closes": done before the program goes, once.
  let cleared = false;
  app.on('before-quit', (event) => {
    if (cleared || config.clearOnExit !== true) return;
    event.preventDefault();
    cleared = true;
    void Promise.race([
      // What has not gone in time, or at all, is still owed at the next start.
      browser.clearSiteData().then((all) => all && clearing.owe(false)),
      new Promise((r) => setTimeout(r, 3000)),
    ]).finally(() => app.quit());
  });
  app.on('window-all-closed', () => app.quit());
  // A service manager ends every process of a program at once. The engine
  // then can't start its graphics process again, and takes that for a machine
  // that can show nothing: it stops with "GPU process isn't usable. Goodbye."
  // before the browser has closed. This switch, read at each such failure,
  // tells it to go on. Only then: it also ends the change to software drawing
  // on a machine whose graphics driver keeps failing.
  app.on('child-process-gone', (_event, { reason, exitCode }) => {
    if (reason === 'killed' && exitCode === constants.signals.SIGTERM) {
      app.commandLine.appendSwitch('disable-gpu-process-crash-limit');
    }
  });
  // Asked to end (SIGTERM: a session ending, a service manager, kill): it
  // closes as Quit does, and if that has not finished in a few seconds it
  // ends anyway. A copy in a Flatpak was seen to start closing and hang
  // until killed outright (Plasma Bigscreen, 2026-12-19; not seen again).
  process.once('SIGTERM', () => {
    console.log('[longboard] asked to end (SIGTERM)');
    setTimeout(() => app.exit(0), 5000).unref();
    app.quit();
  });
}

void main();
