// Icons for Home's tiles and for apps: fetched from the site at run time and
// kept on this machine, never in the repository (Hard rule 6). What a site
// sends is never decoded by the shell: see drawIcon.
import { session, type WebContents } from 'electron';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteKey } from '../../shared/address';
import { appFor } from '../../shared/apps';
import {
  ICON_SIZE,
  iconCandidates,
  iconDataUrl,
  iconLinksIn,
  manifestIcons,
  manifestLink,
  MAX_ICON_BYTES,
  type IconLink,
} from '../../shared/icons';
import { l, uiLanguage } from '../../shared/i18n';
import { startersFor, type Starter } from '../../shared/starters';
import type { Core } from './core';
import { ICON_KEPT_MS, ICON_RETRY_MS, ICON_WAIT_MS, isNotice } from './core';

/** What this part adds to the browser for the other parts to use. */
export interface IconsPart {
  /** The icon links each page's layer found in the page. */
  iconLinks: WeakMap<Electron.WebContents, IconLink[]>;
  /**
   * The addresses to try for the icon of the page in `wc`, best first. When
   * the page names a web-app manifest that is read too: it is where a site
   * lists the big icons it made for being put on a home screen.
   */
  iconsFor: (wc: WebContents) => Promise<string[]>;
  /**
   * Fetches the icon for whatever on Home the page in front belongs to (an
   * app, a saved page, a recent site) when there is none yet or it is old.
   * Called when the page says what its icons are, and when something is put on Home.
   */
  refreshIcons: (wc: WebContents) => void;
  /** Icons handed to Crumpet Browser's own screen to be drawn, waiting to come back as a PNG. */
  drawing: Map<number, (png: Buffer | null) => void>;
  /** The sites to try that Home shows now. */
  startersNow: () => Starter[];
  /**
   * Asks the sites to try for their pictures, where the person has chosen
   * that, one after another: those that have none yet, or an old one.
   * Without cookies, from a session of its own that is kept in memory. False
   * when there were some to ask and not one gave a picture.
   */
  refreshStarterIcons: () => Promise<boolean>;
  /** The same, asked for by the person, who is told when none came. */
  askForPictures: () => void;
  /** Saves the first of the candidates that can be read as a picture, under `id`. False when none can. */
  saveIcon: (id: string, candidates: readonly string[], from: Electron.Session) => Promise<boolean>;
}

export function createIcons(core: Core): IconsPart {
  /** The icons each page says are its own: what the browser found, and what the page's own links name. */
  const favicons = new WeakMap<WebContents, string[]>();
  const iconLinks = new WeakMap<WebContents, IconLink[]>();
  /** Icons being fetched now, by the name they are kept under. */
  const fetchingIcons = new Set<string>();
  const iconsFor = async (wc: WebContents): Promise<string[]> => {
    const url = wc.getURL();
    const links = iconLinks.get(wc) ?? [];
    const manifestUrl = manifestLink(links);
    let listed: Array<{ url: string; size: number }> = [];
    if (manifestUrl) {
      const got = await fetchIcon(manifestUrl, wc.session);
      try {
        if (got) listed = manifestIcons(JSON.parse(got.body.toString('utf8')), manifestUrl);
      } catch {
        // not a manifest
      }
    }
    return iconCandidates(links, listed, favicons.get(wc) ?? [], url);
  };
  /** Fetched again after a week, in case the site has changed it. True for one that is not there yet. */
  const isOld = (id: string): boolean => {
    try {
      return Date.now() - statSync(join(core.iconsDir, `${id}.png`)).mtimeMs >= ICON_KEPT_MS;
    } catch {
      return true;
    }
  };
  const pictures = (): Electron.Session => session.fromPartition('longboard-pictures');
  const refreshIcons = (wc: WebContents): void => {
    if (core.config.siteIcons === false) return;
    if (wc !== core.page || wc.isDestroyed() || isNotice(wc.getURL())) return;
    const url = wc.getURL();
    const key = siteKey(url);
    if (!key) return;
    const onHome = (): boolean => [...core.recents, ...core.saved].some((r) => siteKey(r.url) === key);
    const ids: string[] = [];
    const item = appFor(core.apps, url);
    if (item) ids.push(item.id);
    if (onHome()) ids.push(core.siteIconId(url));
    for (const id of ids) {
      if (!isOld(id) || fetchingIcons.has(id)) continue;
      fetchingIcons.add(id);
      void iconsFor(wc)
        .then((candidates) => saveIcon(id, candidates, wc.session))
        .catch(() => false)
        .then((done) => {
          fetchingIcons.delete(id);
          if (!done) return;
          const added = core.apps.find((a) => a.id === id);
          if (id.startsWith('site-')) {
            // The site may have been taken off Home while its icon was on the way.
            if (!onHome()) core.saveRecents();
          } else if (!added) {
            rmSync(join(core.iconsDir, `${id}.png`), { force: true });
            core.iconData.delete(id);
          } else {
            if (added.launcher) core.writeAppLauncher(added);
            core.showIdentity();
          }
          if (core.surface === 'home' && !core.win.isDestroyed()) core.layout();
        });
    }
  };
  core.eachPage((wc) =>
    wc.on('page-favicon-updated', (_e, urls) => {
      favicons.set(wc, urls.filter((u) => /^https?:/i.test(u)).slice(0, 8));
      refreshIcons(wc);
    }),
  );
  core.eachPage((wc) =>
    wc.on('did-navigate', () => {
      favicons.delete(wc);
      iconLinks.delete(wc);
    }),
  );
  const drawing = new Map<number, (png: Buffer | null) => void>();
  let lastDrawing = 0;
  /**
   * Turns what a site sent into a small PNG without the shell ever decoding
   * it: the sandboxed process that draws Crumpet Browser's own screens does, as it
   * would for any picture on a page, and sends back a PNG of its own making.
   */
  const drawIcon = (dataUrl: string): Promise<Buffer | null> =>
    new Promise((resolve) => {
      if (core.chrome.isDestroyed()) return resolve(null);
      const id = ++lastDrawing;
      const timer = setTimeout(() => {
        drawing.delete(id);
        resolve(null);
      }, 8000);
      drawing.set(id, (png) => {
        clearTimeout(timer);
        drawing.delete(id);
        resolve(png);
      });
      core.chrome.send('longboard:icon', { id, dataUrl, size: ICON_SIZE });
    });
  /** A site's icon as the site sends it: given up on after a few seconds or when it is bigger than an icon could be. */
  const fetchIcon = async (
    url: string,
    from: Electron.Session,
  ): Promise<{ body: Buffer; type: string | null; url: string } | null> => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ICON_WAIT_MS);
    try {
      const response = await from.fetch(url, {
        cache: 'force-cache',
        signal: stop.signal,
        ...(from === pictures() ? { credentials: 'omit' as const } : {}),
      });
      if (!response.ok || !response.body || Number(response.headers.get('content-length') ?? 0) > MAX_ICON_BYTES)
        return null;
      const parts: Buffer[] = [];
      let size = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_ICON_BYTES) {
          stop.abort();
          return null;
        }
        parts.push(Buffer.from(value));
      }
      return { body: Buffer.concat(parts), type: response.headers.get('content-type'), url: response.url || url };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  /**
   * Saves a site's own icon under `id`, fetched from the site by the session
   * the page is in. Hard rule 6: icons come from the site at run time and are
   * never in the repository. Nothing is saved when the site offers none that
   * can be read as a picture.
   */
  const saveIcon = async (id: string, candidates: readonly string[], from: Electron.Session): Promise<boolean> => {
    for (const url of candidates) {
      try {
        const bytes = await fetchIcon(url, from);
        const dataUrl = bytes ? iconDataUrl(bytes.body, bytes.type) : null;
        const png = dataUrl ? await drawIcon(dataUrl) : null;
        if (!png) continue;
        mkdirSync(core.iconsDir, { recursive: true });
        writeFileSync(join(core.iconsDir, `${id}.png`), png);
        core.iconData.delete(id);
        return true;
      } catch {
        // try the next one
      }
    }
    return false;
  };
  const startersNow = (): Starter[] =>
    // With the lock on, only what is on Home opens: nothing is offered that would then be refused.
    core.config.siteSuggestions === false || (core.lock?.homeOnly && !core.unlocked)
      ? []
      : startersFor({
          language: uiLanguage(),
          onHome: [...core.recents, ...core.saved, ...core.apps].map((x) => x.url),
          removed: core.notOffered,
        });
  const wanted = (): boolean => core.config.starterIcons === true && core.config.siteIcons !== false;
  /** When each was last asked, whatever came of it: one with no picture to give is not asked again and again. */
  const askedAt = new Map<string, number>();
  let asking = false;
  /** Asked for again while a round was under way: another follows it, for what was thrown away meanwhile. */
  let again = false;
  /** Asked for by the person just now: every one that has none is asked, whenever that was last done. */
  const askForPictures = (): void => {
    askedAt.clear();
    if (asking) {
      again = true;
      return;
    }
    void refreshStarterIcons().then((came) => {
      if (!came && !core.win.isDestroyed())
        core.notify(l('No picture came from any of them. They are asked again at the next start'));
    });
  };
  const refreshStarterIcons = async (): Promise<boolean> => {
    // A scripted run asks the made-up site it is pointed at, and none otherwise.
    const from = core.deps.picturesFrom;
    if (asking || !wanted() || (core.options.automation && !from)) return true;
    asking = true;
    let [asked, came] = [0, 0];
    try {
      for (const { url } of startersNow()) {
        if (!wanted() || core.win.isDestroyed()) return true;
        // Locked, switched off or taken away since the round began: no longer asked.
        if (!startersNow().some((s) => s.url === url)) continue;
        const id = core.siteIconId(url);
        if (!isOld(id) || Date.now() - (askedAt.get(id) ?? -Infinity) < ICON_RETRY_MS) continue;
        askedAt.set(id, Date.now());
        asked += 1;
        const at = from ? `${from}/${siteKey(url) ?? ''}/` : url;
        const page = await fetchIcon(at, pictures());
        const base = page?.url ?? at;
        const links = page ? iconLinksIn(page.body.toString('utf8'), base) : [];
        const done = await saveIcon(id, iconCandidates(links, [], [], base), pictures());
        if (done) came += 1;
        // Chosen otherwise, or taken off Home, while it was on the way.
        if (!wanted() || core.config.siteSuggestions === false)
          rmSync(join(core.iconsDir, `${id}.png`), { force: true });
        if (done && core.surface === 'home' && !core.win.isDestroyed()) core.refreshChrome();
      }
      return asked === 0 || came > 0;
    } finally {
      asking = false;
      if (again && !core.win.isDestroyed()) {
        again = false;
        askForPictures();
      }
    }
  };
  return { iconLinks, iconsFor, refreshIcons, startersNow, refreshStarterIcons, askForPictures, drawing, saveIcon };
}
