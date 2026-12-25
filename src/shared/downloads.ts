import { l, ln } from './i18n'; // Downloads: where a file goes and what it is called. Pure, so the rules are
// unit-tested; the shell does the asking and the saving.

const MAX_NAME = 120;
/**
 * And in bytes: Linux allows 255 for a name, and a letter of Japanese,
 * Chinese, Korean, Thai or Hindi takes three. The rest is room for the
 * number `uniqueName` adds.
 */
const MAX_NAME_BYTES = 200;

const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

/** The start of a text, no longer than either limit and never ending in half a character. */
function cut(text: string, most: number, mostBytes: number): string {
  let out = '';
  let bytes = 0;
  for (const char of text) {
    bytes += bytesOf(char);
    if (out.length + char.length > most || bytes > mostBytes) break;
    out += char;
  }
  return out;
}

/**
 * A file name that is safe to create in the downloads folder: no folders, no
 * control characters, not hidden, not empty, not over-long. The browser has
 * usually cleaned the name already; this does not rely on it.
 */
export function safeFileName(name: string): string {
  let clean = name
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!clean) clean = 'download';
  if (clean.length > MAX_NAME || bytesOf(clean) > MAX_NAME_BYTES) {
    const dot = clean.lastIndexOf('.');
    const ext = dot > 0 && clean.length - dot <= 12 ? clean.slice(dot) : '';
    const stem = ext ? clean.slice(0, dot) : clean;
    clean = cut(stem, MAX_NAME - ext.length, MAX_NAME_BYTES - bytesOf(ext)).trimEnd() + ext;
  }
  return clean;
}

/** A name not already in use: "report.pdf", then "report (2).pdf", "report (3).pdf"... */
export function uniqueName(name: string, taken: (candidate: string) => boolean): string {
  const clean = safeFileName(name);
  if (!taken(clean)) return clean;
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  for (let n = 2; n < 10000; n++) {
    const candidate = `${stem} (${n})${ext}`;
    if (!taken(candidate)) return candidate;
  }
  return `${stem} (${Date.now()})${ext}`;
}

/** "3.4 MB", for the question and the messages. Empty when the size is not known. */
export function sizeText(bytes: number): string {
  if (!(bytes > 0)) return '';
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

/** How far a download has got: "40% of 3.4 MB", or what has come so far when the site did not say how big it is. */
export function progressText(received: number, total: number): string {
  if (total > 0)
    return l('{percent}% of {size}', {
      percent: Math.min(100, Math.max(0, Math.floor((received / total) * 100))),
      size: sizeText(total),
    });
  return received > 0 ? l('{size} so far', { size: sizeText(received) }) : l('starting');
}

/** How long is left, roughly: "about 2 min left". Empty when there is nothing to go by. */
export function timeLeftText(bytesLeft: number, bytesPerSecond: number): string {
  if (!(bytesLeft > 0) || !(bytesPerSecond > 0)) return '';
  const seconds = bytesLeft / bytesPerSecond;
  if (seconds < 60) return l('less than a minute left');
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return l('about {n} min left', { n: minutes });
  const hours = Math.round(minutes / 60);
  // Slower than two days is a stalled download, not an estimate.
  return hours <= 48 ? ln(hours, 'about {n} hour left', 'about {n} hours left') : '';
}

/** One file under way, in numbers. `total` is 0 when the site did not say how big it is. */
export interface UnderWay {
  name: string;
  received: number;
  total: number;
  bytesPerSecond: number;
  /** All of it has come, and it is being put in the downloads folder. */
  saving: boolean;
}

/** How far a file has got, 0 to 1, or null when that is not known. */
export const shareOf = (received: number, total: number): number | null =>
  total > 0 ? Math.min(1, Math.max(0, received / total)) : null;

/** What the list and the card say of a file under way: "42% of 1.4 GB, about 2 min left". */
export function underWayText(d: UnderWay): string {
  const far = progressText(d.received, d.total);
  if (d.saving) return l('Saving, {far}', { far });
  const left = timeLeftText(d.total - d.received, d.bytesPerSecond);
  return left ? `${far}, ${left}` : far;
}

/** What is drawn over a page while files arrive: a card for a few seconds, then a line along the bottom. */
export interface DownloadGlance {
  title: string;
  text: string;
  /** How far along, 0 to 1. Null when a site did not say how big its file is. */
  share: number | null;
  /** The card with words, or only the line. */
  card: boolean;
}

/** Every file under way as one: itself when it is the only one, else how far they have got together. */
export function glanceOf(files: readonly UnderWay[], card: boolean): DownloadGlance | null {
  const [first] = files;
  if (!first) return null;
  if (files.length === 1)
    return { title: first.name, text: underWayText(first), share: shareOf(first.received, first.total), card };
  const sum = (of: (d: UnderWay) => number): number => files.reduce((n, d) => n + of(d), 0);
  const all: UnderWay = {
    name: ln(files.length, '{n} download', '{n} downloads'),
    received: sum((d) => d.received),
    // One of unknown size makes the whole unknown.
    total: files.every((d) => d.total > 0) ? sum((d) => d.total) : 0,
    bytesPerSecond: sum((d) => d.bytesPerSecond),
    saving: files.every((d) => d.saving),
  };
  return { title: all.name, text: underWayText(all), share: shareOf(all.received, all.total), card };
}

/** Said by saveFile when the folder is one a Flatpak keeps in memory and forgets when it closes. */
export const NOT_KEPT = 'ENOTKEPT';

/** Why a file could not be put in the downloads folder, to follow "because". From the error's code. */
export function whyNotSaved(code: string | undefined): string {
  switch (code) {
    case 'ENOSPC':
    case 'EDQUOT':
      return l('there is not enough room there');
    case 'EACCES':
    case 'EPERM':
    case 'EROFS':
      return l('{app} may not write there');
    case 'EFBIG':
      return l('the disk does not take files that big');
    case 'ENAMETOOLONG':
      return l('its name is too long for that folder');
    case NOT_KEPT:
      return l('the Flatpak has no access to that folder');
    default:
      return l('the folder cannot be used');
  }
}

/** A file saved in an earlier run: its name as saved, and when. */
export interface PastDownload {
  name: string;
  /** When it was saved, milliseconds since 1970. */
  at: number;
}

/** How many saved files are remembered from earlier runs. */
export const MAX_PAST_DOWNLOADS = 30;

/** Validates the saved list (downloads.json). Anything unusable is dropped, never thrown on. */
export function parsePastDownloads(raw: unknown): PastDownload[] {
  const list = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)['saved'] : null;
  if (!Array.isArray(list)) return [];
  const out: PastDownload[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    if (typeof d['name'] !== 'string' || !d['name'].trim()) continue;
    out.push({
      name: safeFileName(d['name']),
      at: typeof d['at'] === 'number' && Number.isFinite(d['at']) ? d['at'] : 0,
    });
    if (out.length >= MAX_PAST_DOWNLOADS) break;
  }
  return out;
}

/** The list with a newly saved file at the front, newest first, no longer than MAX_PAST_DOWNLOADS. */
export function addPastDownload(list: readonly PastDownload[], name: string, at: number): PastDownload[] {
  return [{ name: safeFileName(name), at }, ...list].slice(0, MAX_PAST_DOWNLOADS);
}
