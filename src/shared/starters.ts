// The sites Home offers to somebody who has not been to them yet ("Sites to
// try"), so that a first evening does not start with typing an address on a
// remote. Pure data and one pure rule.
//
// What gets a site on this list is that it was opened in Crumpet Browser and
// moved about in with a remote's keys: `seen` says when and where that is
// written down. Being here says nothing else about a site, and nobody pays
// for it. Names are plain text (Hard rule 6): a tile shows the first letter
// until the person has opened the site or asked for the pictures of all of
// them, since fetching an icon before that would tell the site about somebody
// who never went there (Hard rule 12).
import { siteKey } from './address';
import { msg } from './i18n';

export interface Starter {
  url: string;
  name: string;
  /** What it asks for, in a word or two. */
  line: string;
  /** The languages the site is mostly in, when that is not many: it comes first in those and is left out in others. */
  only?: readonly string[];
  /** When it was last tried, and where that is written down. */
  seen: string;
}

const PAID = msg('Subscription');

const FREE = msg('Free');
const STREAMING = '2026-12-23, the weekly streaming check';
const REMOTE = '2026-12-24, twelve presses of a remote each (docs/decisions)';

export const STARTERS: readonly Starter[] = [
  { url: 'https://www.youtube.com/', name: 'YouTube', line: FREE, seen: STREAMING },
  { url: 'https://www.netflix.com/', name: 'Netflix', line: PAID, seen: STREAMING },
  { url: 'https://www.primevideo.com/', name: 'Prime Video', line: PAID, seen: STREAMING },
  { url: 'https://www.disneyplus.com/', name: 'Disney+', line: PAID, seen: STREAMING },
  { url: 'https://tv.apple.com/', name: 'Apple TV', line: PAID, seen: STREAMING },
  { url: 'https://pluto.tv/', name: 'Pluto TV', line: FREE, seen: REMOTE },
  { url: 'https://watch.plex.tv/', name: 'Plex', line: FREE, seen: REMOTE },
  { url: 'https://www.twitch.tv/', name: 'Twitch', line: FREE, seen: REMOTE },
  { url: 'https://open.spotify.com/', name: 'Spotify', line: msg('Free account'), seen: STREAMING },
  { url: 'https://www.iq.com/', name: 'iQIYI', line: msg('Partly free'), only: ['zh'], seen: REMOTE },
  { url: 'https://www.arte.tv/', name: 'ARTE', line: FREE, only: ['de', 'fr'], seen: REMOTE },
];

/** How many are offered at once: two rows on a TV. */
export const MAX_STARTERS = 10;

/** The sites to offer: those in the person's language first, without the ones on Home already and the ones taken off. */
export function startersFor(q: {
  language: string;
  /** Addresses of everything on Home. */
  onHome: readonly string[];
  /** The sites taken off, as `siteKey` gives them. */
  removed: readonly string[];
}): Starter[] {
  const gone = new Set([...q.onHome.map(siteKey), ...q.removed]);
  const fits = STARTERS.filter((s) => (!s.only || s.only.includes(q.language)) && !gone.has(siteKey(s.url)));
  return [...fits.filter((s) => s.only), ...fits.filter((s) => !s.only)].slice(0, MAX_STARTERS);
}

/** The sites taken off the list, from home.json. Anything unusable is dropped. */
export function parseRemoved(raw: unknown): string[] {
  const list = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)['notOffered'] : null;
  if (!Array.isArray(list)) return [];
  const known = new Set(STARTERS.map((s) => siteKey(s.url)));
  return [...new Set(list)].filter((k): k is string => typeof k === 'string' && known.has(k));
}
