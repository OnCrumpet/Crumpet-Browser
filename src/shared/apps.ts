// Web apps: sites the person added so they open like apps (DESIGN.md 4.2).
// An app is a small record; the Home tile, the entry in the TV's app list and
// the optional separate session all follow from it. Pure, so the rules are
// unit-tested; the shell and the platform layer do the reading and writing.
import { siteKey } from './address';
import { PRODUCT } from './product';

export interface WebApp {
  /** Stable name for files and the command line: lower-case letters, digits and hyphens. */
  id: string;
  url: string;
  name: string;
  /** True when the app keeps its own sign-ins, apart from the rest of Crumpet Browser. */
  ownSession: boolean;
  /** True when it was also put in the TV's app list. */
  launcher: boolean;
}

export const MAX_APPS = 60;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const cleanName = (text: unknown): string =>
  typeof text === 'string'
    ? text
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60)
    : '';

/** Validates the saved list. Anything unusable is dropped. */
export function parseApps(raw: unknown): WebApp[] {
  const list = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)['apps'] : null;
  if (!Array.isArray(list)) return [];
  const out: WebApp[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r['id'] !== 'string' || !ID.test(r['id']) || r['id'].length > 80 || out.some((a) => a.id === r['id']))
      continue;
    if (typeof r['url'] !== 'string' || r['url'].length > 2000 || !siteKey(r['url'])) continue;
    out.push({
      id: r['id'],
      url: r['url'],
      name: cleanName(r['name']) || siteKey(r['url'])!,
      ownSession: r['ownSession'] === true,
      launcher: r['launcher'] === true,
    });
    if (out.length >= MAX_APPS) break;
  }
  return out;
}

/** An id for a new app, made from its site's name and unlike any in `taken`. */
export function newAppId(url: string, taken: readonly string[]): string {
  const base =
    (siteKey(url) ?? 'app')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'app';
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) if (!taken.includes(`${base}-${n}`)) return `${base}-${n}`;
}

/** The list with a new app at the end, and the app. Null when the address is not a web address or the list is full. */
export function addApp(
  list: readonly WebApp[],
  wanted: { url: string; name: string; ownSession: boolean; launcher: boolean },
): { list: WebApp[]; app: WebApp } | null {
  const site = siteKey(wanted.url);
  if (!site || list.length >= MAX_APPS) return null;
  const app: WebApp = {
    id: newAppId(
      wanted.url,
      list.map((a) => a.id),
    ),
    url: wanted.url,
    name: cleanName(wanted.name) || site,
    ownSession: wanted.ownSession,
    launcher: wanted.launcher,
  };
  return { list: [...list, app], app };
}

export function removeApp(list: readonly WebApp[], id: string): WebApp[] {
  return list.filter((a) => a.id !== id);
}

/** The app an address belongs to: the one for the same site. */
export function appFor(list: readonly WebApp[], url: string): WebApp | null {
  const site = siteKey(url);
  return site ? (list.find((a) => siteKey(a.url) === site) ?? null) : null;
}

/**
 * What the window is called while `url` is in front: the app's name (and
 * its id, for its icon) when it is an app's page, Crumpet Browser's own otherwise.
 * Null for Home and Crumpet Browser's own screens.
 */
export function windowIdentity(list: readonly WebApp[], url: string | null): { title: string; appId: string | null } {
  const item = url ? appFor(list, url) : null;
  return item ? { title: item.name, appId: item.id } : { title: PRODUCT.name, appId: null };
}

/** The session an app's pages live in: its own, kept on disk, or "" for the one everything shares. */
export function appPartition(app: WebApp): string {
  return app.ownSession ? `persist:app-${app.id}` : '';
}

/** The file name of an app's entry in the desktop's app list. */
export function launcherFileName(id: string): string {
  return `${PRODUCT.appId}.app-${id}.desktop`;
}

/** One argument of an Exec line, quoted as the desktop entry specification asks. */
function execArg(arg: string): string {
  const doubled = arg.replace(/%/g, '%%');
  if (/^[A-Za-z0-9_\-+=./:@%,]+$/.test(doubled)) return doubled;
  return `"${doubled.replace(/(["`$\\])/g, '\\$1')}"`;
}

/**
 * The text of a desktop entry that opens an app. `command` is how this copy
 * of Crumpet Browser is started (the platform layer knows); `icon` is a file path
 * or an icon name.
 */
export function launcherEntry(app: WebApp, command: readonly string[], icon: string): string {
  const value = (text: string): string => text.replace(/\\/g, '\\\\').replace(/[\r\n]+/g, ' ');
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    `Name=${value(app.name)}`,
    `Comment=${value(`Opens ${siteKey(app.url) ?? 'a website'} in Crumpet Browser`)}`,
    `Exec=${[...command, `--app=${app.id}`].map(execArg).join(' ')}`,
    `Icon=${value(icon)}`,
    'Categories=Network;',
    'Terminal=false',
    // Every app shows in Crumpet Browser's one window: saying whose window it is
    // lets the launcher tell that what it started has arrived.
    `StartupWMClass=${PRODUCT.appId}`,
    '',
  ].join('\n');
}

// ---- The apps file as other programs read it, and what they may ask for ----
//
// Crumpet Market (Crumpet Store until its 0.10) installs web apps too.
// There is one list of them, this browser's: the Market reads the apps file
// and asks for changes on the command line, and never writes the file
// itself (DECISIONS, 2026-12-13). Nothing here asks which program is
// asking, so the Market under either name is answered alike.

/** The apps file's format, written into it so that a reader knows what it has. Raised only when a reader would misread the file. */
export const APPS_FORMAT = 1;

/** One app as the apps file holds it: the record, and where its picture and its entry in the app list are. */
export interface SavedApp extends WebApp {
  /** The app's picture, a PNG file, when it has one of its own. */
  icon?: string;
  /** The file name of its entry in the desktop's app list, when it has one. */
  launcherFile?: string;
}

/** What is written to the apps file. `iconPath` says where an app's picture is, or null when it has none. */
export function appsFileContent(
  list: readonly WebApp[],
  iconPath: (id: string) => string | null,
): { format: number; apps: SavedApp[] } {
  return {
    format: APPS_FORMAT,
    apps: list.map((a) => {
      const icon = iconPath(a.id);
      return {
        ...a,
        ...(icon ? { icon } : {}),
        ...(a.launcher ? { launcherFile: launcherFileName(a.id) } : {}),
      };
    }),
  };
}

/** A change to the list asked for on the command line by another program. */
export type AppRequest =
  | {
      op: 'add';
      url: string;
      name: string;
      ownSession: boolean;
      /** A PNG the asking program has for the site, to be the app's picture. */
      icon: string | null;
      answerTo: string | null;
    }
  | { op: 'remove'; which: string; answerTo: string | null };

const absoluteFile = (path: string | undefined, ext: string): string | null =>
  path && path.startsWith('/') && path.toLowerCase().endsWith(ext) && !path.includes('\0') && path.length < 1000
    ? path
    : null;

/**
 * The change asked for: `--add-app=<address>` (with `--app-name=`,
 * `--app-icon=<a .png>` and `--app-own-session`) or `--remove-app=<id or
 * address>`, either with `--app-answer-to=<a .json>` for the answer. Null
 * when the arguments ask for neither, or ask for it wrongly.
 */
export function appRequestFrom(args: readonly string[]): AppRequest | null {
  const value = (name: string): string | undefined =>
    args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const answerTo = absoluteFile(value('app-answer-to'), '.json');
  const adding = value('add-app');
  if (adding !== undefined) {
    if (!siteKey(adding) || adding.length > 2000) return null;
    return {
      op: 'add',
      url: adding,
      name: cleanName(value('app-name')),
      ownSession: args.includes('--app-own-session'),
      icon: absoluteFile(value('app-icon'), '.png'),
      answerTo,
    };
  }
  const removing = value('remove-app');
  if (removing && removing.length <= 2000) return { op: 'remove', which: removing, answerTo };
  return null;
}

/** What a request did to the list. */
export interface AppRequestResult {
  list: WebApp[];
  /** The app added, found, or removed; null when there was none. */
  app: WebApp | null;
  /** True when the list changed and must be saved. */
  changed: boolean;
  /** Why nothing could be done, in a sentence; null when it was done. */
  problem: string | null;
}

/**
 * Carries out a request on the list. Adding a site that is already an app
 * gives that app (its name and its sign-ins stay as the person has them),
 * and puts it in the app list if it was not. Removing takes an id or any
 * address of the app's site.
 */
export function applyAppRequest(list: readonly WebApp[], req: AppRequest): AppRequestResult {
  if (req.op === 'add') {
    const there = appFor(list, req.url);
    if (there) {
      if (there.launcher) return { list: [...list], app: there, changed: false, problem: null };
      const app = { ...there, launcher: true };
      return { list: list.map((a) => (a.id === there.id ? app : a)), app, changed: true, problem: null };
    }
    const added = addApp(list, { url: req.url, name: req.name, ownSession: req.ownSession, launcher: true });
    if (!added) return { list: [...list], app: null, changed: false, problem: `There are already ${MAX_APPS} apps` };
    return { list: added.list, app: added.app, changed: true, problem: null };
  }
  const app = list.find((a) => a.id === req.which) ?? (siteKey(req.which) ? appFor(list, req.which) : null);
  if (!app) return { list: [...list], app: null, changed: false, problem: null };
  return { list: removeApp(list, app.id), app, changed: true, problem: null };
}

/** The answer written for the asking program. */
export function appAnswer(
  req: AppRequest,
  result: AppRequestResult,
): { format: number; op: AppRequest['op']; ok: boolean; app: SavedApp | null; problem: string | null } {
  const app = result.app
    ? { ...result.app, ...(result.app.launcher ? { launcherFile: launcherFileName(result.app.id) } : {}) }
    : null;
  return { format: APPS_FORMAT, op: req.op, ok: result.problem === null, app, problem: result.problem };
}
