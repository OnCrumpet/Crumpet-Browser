// Downloads: asked about first, held aside until whole, then moved into place.
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { siteName } from '../../shared/address';
import {
  addPastDownload,
  glanceOf,
  parsePastDownloads,
  uniqueName,
  whyNotSaved,
  type DownloadGlance,
  type PastDownload,
  type UnderWay,
} from '../../shared/downloads';
import { shortName } from '../../shared/notice';
import { saveFile } from '../save-file';
import { readJson, writeJson } from '../store';
import type { Core } from './core';
import type { Download } from './types';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface DownloadsPart {
  /** Puts a finished download where the person will look for it. */
  keep: (d: Download) => Promise<void>;
  /** How far a download has got, or null when it is not under way. */
  underWay: (d: Download) => UnderWay | null;
  /** Draws how far the downloads have got over what is in front; with `card`, in words for a few seconds. */
  showDownloads: (card?: boolean) => void;
  /** Files saved in earlier runs, newest first. Mutable: `forgetPastDownloads` empties it. */
  pastDownloads: () => readonly PastDownload[];
  /** Forgets the files saved in earlier runs (the files themselves stay where they are). */
  forgetPastDownloads: () => void;
  /** Redraws, once a second, the downloads list while it is open and what is drawn over the page. */
  downloadsTick: NodeJS.Timeout;
}

export function createDownloads(core: Core): DownloadsPart {
  // A file a site sends, or that the person chose to download, is asked about
  // first: what it is called, how big, where from. While the question is up
  // the file goes on arriving, under a meaningless name in a folder of
  // Crumpet Browser's own (a download cannot be made to wait, and one that came
  // from sending a form cannot be asked for twice). Agreed to, it is moved
  // to the downloads folder under a name that writes over nothing. Refused,
  // what arrived is deleted. Crumpet Browser never opens or runs what it downloads.
  const taken = (n: string): boolean => existsSync(join(core.downloadsDir(), n));
  // The names of files saved are remembered between runs, so the list is not
  // empty after a restart. Kept only while a history is kept, and never for a
  // file fetched in a private tab.
  const pastFile = join(core.dataDir, 'downloads.json');
  let past: PastDownload[] = core.config.history === false ? [] : parsePastDownloads(readJson(pastFile));
  /** What the file holds: the earlier runs' files, and this run's as they are saved. */
  let written = past;
  const pastDownloads = (): readonly PastDownload[] => past;
  const forgetPastDownloads = (): void => {
    past = [];
    written = [];
    rmSync(pastFile, { force: true });
  };
  if (core.config.history === false) rmSync(pastFile, { force: true });
  /** How far one has got, or null when it is not under way. */
  const underWay = (d: Download): UnderWay | null =>
    d.state === 'going'
      ? {
          name: d.name,
          received: d.item.getReceivedBytes(),
          total: d.item.getTotalBytes(),
          bytesPerSecond: d.item.getCurrentBytesPerSecond(),
          saving: false,
        }
      : d.state === 'saving'
        ? { name: d.name, received: d.copied, total: d.size, bytesPerSecond: 0, saving: true }
        : null;
  // The card with words is up for a few seconds when a download starts and
  // when it is saved; between those only the line along the bottom shows.
  const CARD_MS = 5000;
  let cardUntil = 0;
  let saved: DownloadGlance | null = null;
  /** The view that was last given something to draw, so it can be told to stop when another comes in front. */
  let drawnOn: Electron.WebContents | null = null;
  const showDownloads = (card = false): void => {
    if (core.win.isDestroyed()) return;
    const now = Date.now();
    if (card) {
      cardUntil = now + CARD_MS;
      saved = null;
    }
    const files = core.downloads.map(underWay).filter((d) => d !== null);
    const glance = saved && now < cardUntil ? saved : glanceOf(files, now < cardUntil);
    // On the website, or on Home. Not in the menu beside a website: its list has bars of its own.
    const view = core.surface === 'page' ? core.page : core.chrome;
    if (drawnOn && drawnOn !== view && !drawnOn.isDestroyed()) drawnOn.send('longboard:downloading', null);
    if (!view.isDestroyed() && (glance || drawnOn)) view.send('longboard:downloading', glance);
    drawnOn = glance ? view : null;
  };
  /** Names being saved now: a second file of the same name must not take one before the first is there. */
  const taking = new Set<string>();
  const keep = async (d: Download): Promise<void> => {
    const folder = core.downloadsDir();
    const name = uniqueName(d.name, (n) => taken(n) || taking.has(n));
    const stop = new AbortController();
    taking.add(name);
    Object.assign(d, { name, state: 'saving', copied: 0, part: null, stop });
    core.refreshChrome();
    try {
      d.size = statSync(d.temp).size;
      d.name = await saveFile({
        from: d.temp,
        folder,
        // Something else may have put a file of that name there meanwhile.
        name: () => uniqueName(name, taken),
        flatpak: !!process.env['FLATPAK_ID'],
        signal: stop.signal,
        onPart: (path) => (d.part = path),
        onProgress: (copied) => (d.copied = copied),
      });
      d.state = 'saved';
      if (core.config.history !== false && !d.private) {
        // Written down for the next run; this run's list already has it.
        written = addPastDownload(written, d.name, Date.now());
        writeJson(pastFile, { saved: written });
      }
      showDownloads(true);
      saved = { title: d.name, text: l('Saved in {folder}', { folder }), share: 1, card: true };
    } catch (err) {
      if (stop.signal.aborted) {
        rmSync(d.temp, { force: true });
        d.state = 'cancelled';
        if (!core.win.isDestroyed())
          core.notify(l('The download of {name} was cancelled', { name: shortName(d.name) }));
      } else {
        const code = (err as NodeJS.ErrnoException).code;
        console.error(`[longboard] a download could not be saved: ${String(err).slice(0, 160)}`);
        // Kept, so that nothing has to be fetched again: Downloads in the menu can try once more.
        d.state = 'unsaved';
        core.notify(
          l('{name} is not saved: {why}. Menu, Downloads can try again', {
            name: shortName(d.name),
            why: whyNotSaved(code),
          }),
        );
      }
    } finally {
      taking.delete(name);
      d.part = null;
      d.stop = null;
    }
    if (core.win.isDestroyed()) return;
    showDownloads();
    if (core.panel === 'menu' || core.panel === 'downloads') core.refreshChrome();
  };
  core.eachSession((web) =>
    web.on('will-download', (event, item, wc) => {
      if (core.pending || core.surface !== 'page' || wc !== core.page) {
        event.preventDefault();
        core.notify(
          core.pending
            ? l('A download was not started: another question was waiting')
            : l('A download was not started'),
        );
        return;
      }
      let temp: string;
      try {
        mkdirSync(core.waitingDir, { recursive: true });
        temp = join(core.waitingDir, `${randomUUID()}.part`);
      } catch (err) {
        console.error(`[longboard] downloads cannot be held: ${String(err).slice(0, 160)}`);
        event.preventDefault();
        core.notify(l('A download could not be started'));
        return;
      }
      // Set now, so the browser never puts up a file chooser of its own.
      item.setSavePath(temp);
      const url = item.getURL();
      const d: Download = {
        id: ++core.lastDownload,
        name: uniqueName(item.getFilename(), taken),
        site: siteName(url) || l('this site'),
        private: core.isPrivate(core.partition),
        item,
        temp,
        state: 'asking',
        agreed: false,
        arrived: false,
        size: 0,
        copied: 0,
        part: null,
        stop: null,
      };
      item.once('done', (_e, state) => {
        if (state === 'completed' && !d.agreed) {
          // All of it came before the answer did; it waits where it is.
          d.arrived = true;
          return;
        }
        if (state === 'completed') {
          void keep(d);
          return;
        }
        rmSync(temp, { force: true });
        const asking = core.pending?.what === 'download' && core.pending.download === d;
        if (asking) {
          core.pending = null;
          core.panel = null;
          core.layout();
        }
        // Refused by the person: nothing more to say about it.
        if (d.state === 'asking' && !asking) return;
        d.state = state === 'cancelled' ? 'cancelled' : 'failed';
        core.notify(
          state === 'cancelled'
            ? l('The download of {name} was cancelled', { name: shortName(d.name) })
            : l('The download of {name} failed', { name: shortName(d.name) }),
        );
        if (core.panel === 'menu' || core.panel === 'downloads') core.refreshChrome();
      });
      core.pending = { what: 'download', download: d };
      core.panel = 'prompt';
      core.layout();
    }),
  );
  // The list on screen and the line over the page show how far each download has got.
  const downloadsTick = setInterval(() => {
    if (core.panel === 'downloads' && core.downloads.some((d) => underWay(d))) core.refreshChrome();
    showDownloads();
  }, 1000);
  return { keep, underWay, showDownloads, pastDownloads, forgetPastDownloads, downloadsTick };
}
