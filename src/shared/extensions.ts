import { l, msg } from './i18n'; // Browser extensions from the Chrome Web Store. Pure, so the rules are
// unit-tested; main/extensions.ts does the downloading and loading.
//
// An extension is someone else's program, run with the person's say-so: it
// is downloaded only when they ask for it by name, and it is described to
// them, with what it will be able to do, before it is switched on.

import { covered, onSites, readSitePattern, type SitePattern } from './extension-sites';

/** An extension's name in the store: 32 letters from a to p. */
const ID = /^[a-p]{32}$/;
export function isExtensionId(text: unknown): text is string {
  return typeof text === 'string' && ID.test(text);
}

/** The extension a Chrome Web Store page is about, from its address; null for any other page. */
export function storeExtensionId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || (u.hostname !== 'chromewebstore.google.com' && u.hostname !== 'chrome.google.com'))
      return null;
    const parts = u.pathname.split('/').filter(Boolean);
    const at = parts.indexOf('detail');
    if (at < 0) return null;
    const id = parts.slice(at + 1).find((p) => ID.test(p));
    return id ?? null;
  } catch {
    return null;
  }
}

/** The extension a page of an extension's own belongs to; null for any other address. */
export function extensionOfPage(url: string): string | null {
  const m = /^chrome-extension:\/\/([a-p]{32})\//.exec(url);
  return m ? m[1]! : null;
}

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
/** A page inside the extension's own folder, as its manifest names it; null when it names none or points outside. */
const ownPage = (value: unknown): string | null => {
  const page = text(value, 300).replace(/^\/+/, '');
  return page && !page.includes('..') && !/^[a-z][a-z0-9+.-]*:/i.test(page) ? page : null;
};

/** True for a pattern that names no site: every site then, whatever path or port follows, since access goes by the site. */
const allSites = (pattern: string): boolean => pattern === 'file:///*' || readSitePattern(pattern)?.host === '';

/** The sites patterns name, as they are shown; those that name none are left out. */
const siteNames = (patterns: readonly string[]): string[] =>
  [
    ...new Set(
      patterns
        .filter((h) => !allSites(h))
        .map((h) =>
          h
            .replace(/^[^:]+:\/\//, '')
            .replace(/\/.*$/, '')
            .replace(/^\*\./, ''),
        ),
    ),
  ].filter(Boolean);
const NOTHING = msg('Nothing on the pages you open');

/** What an extension's manifest says about it, in the form Crumpet Browser shows. */
export interface ExtensionFacts {
  /** The page it shows from a browser's toolbar, and its settings page, inside its own folder. */
  popup: string | null;
  options: string | null;
  /** What it will be able to do, in plain words, most serious first. */
  can: string[];
  /** What it is made to do and will not manage in this browser, in plain words. Usually empty. */
  cannot: string[];
}

/** Reads a manifest. Never throws; an unreadable one can do nothing and has no pages. */
export function extensionFacts(manifest: unknown): ExtensionFacts {
  const m = manifest && typeof manifest === 'object' ? (manifest as Record<string, unknown>) : {};
  const action = (m['action'] ?? m['browser_action']) as Record<string, unknown> | undefined;
  const optionsUi = m['options_ui'] as Record<string, unknown> | undefined;
  const permissions = [...list(m['permissions']), ...list(m['optional_permissions'])];
  const hosts = [
    ...list(m['host_permissions']),
    ...list(m['optional_host_permissions']),
    ...permissions.filter((p) => p.includes('://') || p === '<all_urls>'),
  ];
  const scripts = scriptsOf(m);
  const everywhere = [...hosts, ...scripts].some(allSites);
  const sites = siteNames([...hosts, ...scripts]);
  const can: string[] = [];
  if (everywhere) can.push(l('Read and change every page you open'));
  else if (sites.length)
    can.push(
      sites.length > 4
        ? l('Read and change pages on {sites} and {more} more', {
            sites: sites.slice(0, 4).join(', '),
            more: sites.length - 4,
          })
        : l('Read and change pages on {sites}', { sites: sites.join(', ') }),
    );
  const has = (...names: string[]): boolean => names.some((n) => permissions.includes(n));
  if (has('webRequest', 'declarativeNetRequest', 'declarativeNetRequestWithHostAccess'))
    can.push(l('See or block what pages ask the network for'));
  if (has('cookies')) can.push(l('Read and change what sites have stored about you'));
  if (has('history', 'tabs', 'webNavigation', 'activeTab')) can.push(l('See which pages you open'));
  if (has('downloads')) can.push(l('Download files'));
  if (has('clipboardRead')) can.push(l('Read what you copy'));
  if (has('nativeMessaging')) can.push(l('Talk to programs on this machine'));
  if (!can.length) can.push(l(NOTHING));
  const cannot: string[] = [];
  // Measured 2026-11-19 on castLabs Electron 45.2.1: the engine keeps such rules and never acts on them.
  // Since 2026-12-03 Crumpet Browser acts on those that block or allow (shared/dnr.ts); the rest stay unacted on.
  if (has('declarativeNetRequest', 'declarativeNetRequestWithHostAccess') || m['declarative_net_request'])
    cannot.push(
      l(
        'It works by handing the browser a list of rules. Rules that block a request or send it elsewhere are acted on here; rules that change what a request says are not',
      ),
    );
  return {
    popup: ownPage(action?.['default_popup']),
    options: ownPage(optionsUi?.['page'] ?? m['options_page']),
    can,
    cannot,
  };
}

/** An extension's name as its manifest gives it. A name that is a placeholder for a translation ("__MSG_name__") is given as empty. */
export function extensionName(manifest: unknown): string {
  const m = manifest && typeof manifest === 'object' ? (manifest as Record<string, unknown>) : {};
  const name = text(m['name'], 80);
  return /^__MSG_.+__$/.test(name) ? text(m['short_name'], 80).replace(/^__MSG_.+__$/, '') : name;
}

// What an extension may use of the interfaces the extension library gives
// every extension. The library hands every one of them the cookie and tab
// interfaces whatever its manifest says (seen in electron-chrome-extensions
// 4.10: no permission is asked for), so these are Crumpet Browser's own rules,
// as Chrome's are: what the person was told at install is what it gets.

/** The permissions and site access a manifest asks for, optional ones included (the install prompt names those too). */
function asked(manifest: unknown): { permissions: Set<string>; hosts: string[] } {
  const m = manifest && typeof manifest === 'object' ? (manifest as Record<string, unknown>) : {};
  const permissions = [...list(m['permissions']), ...list(m['optional_permissions'])];
  const hosts = [
    ...list(m['host_permissions']),
    ...list(m['optional_host_permissions']),
    ...permissions.filter((p) => p.includes('://') || p === '<all_urls>'),
  ];
  return { permissions: new Set(permissions), hosts };
}

/** The sites an extension asked for access to (shared/extension-sites.ts). */
export function sitesOf(manifest: unknown): SitePattern[] {
  return asked(manifest)
    .hosts.map(readSitePattern)
    .filter((p) => p !== null);
}

/**
 * The permission one of the library's interfaces needs, or null for one
 * any extension may use. Cookies need "cookies"; frame-by-frame navigation
 * needs "webNavigation". The tab interfaces are for every extension, but
 * what they say about pages is not (seesPages).
 */
export function permissionFor(name: string): string | null {
  if (name.startsWith('cookies.')) return 'cookies';
  if (name.startsWith('webNavigation.')) return 'webNavigation';
  // The library asks for neither; Chrome asks for both.
  if (name.startsWith('contextMenus.')) return 'contextMenus';
  if (name.startsWith('notifications.')) return 'notifications';
  return null;
}

/** True when an extension's manifest asks for `permission`. */
export function mayUse(manifest: unknown, permission: string): boolean {
  return asked(manifest).permissions.has(permission);
}

/**
 * Which tabs an extension may be told the address, title and icon of: all of
 * them when it asked for "tabs"; otherwise those showing a site it asked for,
 * and `pressed`, the tab an extension that asked for
 * "activeTab" had its button pressed for. As in Chrome:
 * https://developer.chrome.com/docs/extensions/reference/api/tabs
 */
export function tabsSeenBy(manifest: unknown, pressed?: number): (tab: unknown) => boolean {
  if (mayUse(manifest, 'tabs')) return () => true;
  const sites = sitesOf(manifest);
  return (tab) => {
    const t = tab as { id?: unknown; url?: unknown };
    if (pressed !== undefined && t.id === pressed) return true;
    return onSites(sites, t.url);
  };
}

/** True when the frame-by-frame navigation notices an extension gets may carry addresses: it asked for "tabs" or for access to sites. */
export function seesFrames(manifest: unknown): boolean {
  return mayUse(manifest, 'tabs') || asked(manifest).hosts.length > 0;
}

/** Interfaces that only an extension's own pages and worker may call, never a script it puts into a website. */
export function ownPagesOnly(name: string): boolean {
  return /^(cookies|tabs|windows|webNavigation)\./.test(name);
}

const PAGE_KEYS = ['url', 'pendingUrl', 'title', 'favIconUrl'];
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * What the tab and window interfaces say, with the address, title and icon
 * taken out of every tab but those `sees` answers true for (tabsSeenBy).
 */
export function withoutPages(value: unknown, sees: (tab: unknown) => boolean = () => false): unknown {
  if (Array.isArray(value)) return value.map((v) => withoutPages(v, sees));
  if (!isObject(value)) return value;
  const out = { ...value };
  if (Array.isArray(out['tabs'])) out['tabs'] = withoutPages(out['tabs'], sees);
  if (sees(value)) {
    // Where the tab is on its way to is another page than the one it shows.
    if ('pendingUrl' in out && !sees({ url: out['pendingUrl'] })) delete out['pendingUrl'];
    return out;
  }
  for (const key of PAGE_KEYS) delete out[key];
  return out;
}

/** The same for a notice, by its name and what it carries. */
export function noticeWithoutPages(name: string, args: unknown[], sees: (tab: unknown) => boolean): unknown[] {
  // What changed in a tab is said beside the tab itself, which says whose page it is about.
  if (name === 'tabs.onUpdated') {
    const [id, change, tab] = args;
    return [id, isObject(tab) && sees(tab) ? change : withoutPages(change), withoutPages(tab, sees)];
  }
  // The page whose menu entry was chosen is told, as in Chrome; the tab beside it only when it may be seen.
  if (name === 'contextMenus.onClicked') return [args[0], ...args.slice(1).map((a) => withoutPages(a, sees))];
  return args.map((a) => withoutPages(a, sees));
}

/** True when version `b` is later than version `a` (dotted numbers, as extensions use). */
export function isNewer(a: string, b: string): boolean {
  const x = a.split('.').map((n) => Number(n) || 0);
  const y = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (y[i] ?? 0) - (x[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}

/**
 * The newer versions the store's update service says exist, from its
 * answer (JSON after a ")]}'" line). Only well-formed ids and versions are
 * kept; anything else in the answer is ignored. Never throws.
 */
export function updatesFromAnswer(text: string): { id: string; version: string }[] {
  const body = text.startsWith(")]}'") ? text.slice(text.indexOf('\n') + 1) : text;
  try {
    const apps = (JSON.parse(body) as { response?: { app?: unknown } })?.response?.app;
    if (!Array.isArray(apps)) return [];
    const out: { id: string; version: string }[] = [];
    for (const a of apps as Record<string, unknown>[]) {
      const check = a?.['updatecheck'] as Record<string, unknown> | undefined;
      const version = (check?.['manifest'] as Record<string, unknown> | undefined)?.['version'];
      if (check?.['status'] !== 'ok' || !isExtensionId(a['appid']) || typeof version !== 'string') continue;
      if (/^[0-9]{1,9}(\.[0-9]{1,9}){0,3}$/.test(version)) out.push({ id: a['appid'], version });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Permissions that give an extension nothing of what the person does or has:
 * room to keep its own things, clocks, and places to put its own words. With
 * "scripting" it runs code only on the sites it asked for. Chrome does not
 * ask about these either:
 * https://developer.chrome.com/docs/extensions/reference/permissions-list
 */
const HARMLESS = new Set([
  'storage',
  'unlimitedStorage',
  'alarms',
  'idle',
  'power',
  'contextMenus',
  'menus',
  'notifications',
  'offscreen',
  'sidePanel',
  'scripting',
]);

/** Where an extension's scripts run by themselves, as its manifest writes it. */
const scriptsOf = (manifest: unknown): string[] => {
  const scripts = (manifest as { content_scripts?: unknown } | null | undefined)?.content_scripts;
  return Array.isArray(scripts) ? scripts.flatMap((c) => list((c as Record<string, unknown> | null)?.['matches'])) : [];
};

/** Every page of the sites patterns name: access goes by the site, whatever path they give. */
const wholeSites = (patterns: readonly string[]): SitePattern[] =>
  patterns
    .map(readSitePattern)
    .filter((p) => p !== null)
    .map((p) => ({ ...p, path: '/*' }));

/**
 * What a new version of an extension would be able to do that the one
 * installed cannot, in the install prompt's words where those say it. The
 * permissions and sites themselves are compared, not the words: the prompt
 * names only four sites, and one line of it stands for several permissions.
 */
export function widerAbilities(installed: unknown, update: unknown): string[] {
  const before = asked(installed);
  const after = asked(update);
  const said = new Set(extensionFacts(installed).can);
  const out: string[] = [];
  const hadSites = wholeSites(before.hosts);
  const ranOn = scriptsOf(installed)
    .map(readSitePattern)
    .filter((p) => p !== null);
  const written = new Set([...before.hosts, ...scriptsOf(installed)]);
  // A pattern that cannot be read here counts as more, unless it was there already.
  const beyond = (had: readonly SitePattern[], pattern: SitePattern | null | undefined, text: string): boolean =>
    pattern ? !covered(had, pattern) : !written.has(text);
  const hosts = after.hosts.filter((h) => beyond(hadSites, wholeSites([h])[0], h));
  const scripts = scriptsOf(update).filter((h) => beyond([...hadSites, ...ranOn], readSitePattern(h), h));
  // Access to a site its scripts already ran on says the same in the prompt, and is more.
  const known = hosts.filter((h) => !beyond(ranOn, wholeSites([h])[0], h));
  const fresh = [...hosts.filter((h) => !known.includes(h)), ...scripts];
  if (fresh.length) out.push(extensionFacts({ host_permissions: fresh }).can[0] ?? '');
  if (known.length)
    out.push(
      known.some(allSites)
        ? l('Have full access to every site')
        : l('Have full access to the sites it works on: {sites}', { sites: siteNames(known).join(', ') }),
    );
  // Rules for the sites it may reach are part of rules for every site.
  const had = new Set(before.permissions);
  if (had.has('declarativeNetRequest')) had.add('declarativeNetRequestWithHostAccess');
  for (const permission of after.permissions) {
    if (had.has(permission) || HARMLESS.has(permission) || after.hosts.includes(permission)) continue;
    const words = extensionFacts({ permissions: [permission] }).can[0] ?? '';
    out.push(
      words === l(NOTHING) || said.has(words)
        ? l('Use "{permission}"', { permission: permission.slice(0, 60) })
        : words,
    );
  }
  return [...new Set(out)].filter(Boolean);
}
