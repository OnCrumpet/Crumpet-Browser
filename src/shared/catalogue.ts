// The catalogue index: the one file Crumpet Browser downloads to learn which
// reviewed profiles exist and which sites are verified. Pure checks only; the
// downloading is in main/catalogue.ts.
import { DOMAIN } from './adblock';
import { compareVersions, inRange, parseRange, parseVersion, wantsNewer } from './ranges';

/**
 * The index format this version reads, and the file it is published in.
 * Each format has a file of its own (index.json is format 1, read by 0.5.0
 * and earlier; index-v2.json is format 2), so a copy that cannot be updated
 * keeps a list it can read (docs/VERSIONING.md).
 */
export const INDEX_FORMAT = 2;
/** Where the reviewed catalogue is published (docs/PROFILES.md section 4). */
export const DEFAULT_INDEX_URL =
  'https://raw.githubusercontent.com/OnCrumpet/Crumpet-Browser-Profiles/main/index-v2.json';
/** The catalogue is looked at no more often than this. */
export const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
/** Beside the downloaded profiles: the names of sites a later version has a better profile for. */
export const NEWER_FILE = 'newer.json';

export interface IndexEntry {
  id: string;
  version: string;
  /** Where the profile file is, relative to the index. */
  path: string;
  /** The SHA-256 of the profile file, in hex. */
  sha256: string;
  /** Which versions of Crumpet Browser the entry is for, as a range (shared/ranges.ts); null for every version. */
  app: string | null;
  /** The site's name, for Settings; the id when the index gives none. */
  name: string;
}

export interface CatalogueIndex {
  profiles: IndexEntry[];
  verifiedSites: string[];
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// One folder under profiles/, and a JSON file in it: several versions of a
// profile for different versions of Crumpet Browser sit side by side there.
const PATH = /^profiles\/[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?\/[a-z0-9]([a-z0-9.-]{0,60}[a-z0-9])?\.json$/;
const MAX_ENTRIES = 5000;

/**
 * Checks a downloaded index. Null when it is not an index this version
 * understands; entries that are malformed are dropped, one by one, and keys
 * an entry has that this version does not know are ignored. A path can only
 * name a JSON file in a folder under `profiles/`, so an index cannot point
 * anywhere else.
 */
export function parseIndex(raw: unknown): CatalogueIndex | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r['longboard-index'] !== INDEX_FORMAT || !Array.isArray(r['profiles'])) return null;
  const profiles: IndexEntry[] = [];
  const seen = new Set<string>();
  for (const item of r['profiles'].slice(0, MAX_ENTRIES)) {
    if (typeof item !== 'object' || item === null) continue;
    const e = item as Record<string, unknown>;
    if (typeof e['id'] !== 'string' || e['id'].length > 60 || !ID.test(e['id'])) continue;
    if (typeof e['version'] !== 'string' || !parseVersion(e['version'])) continue;
    if (typeof e['path'] !== 'string' || !PATH.test(e['path']) || e['path'].includes('..')) continue;
    if (typeof e['sha256'] !== 'string' || !/^[0-9a-f]{64}$/.test(e['sha256'])) continue;
    const app = e['app'] === undefined ? null : e['app'];
    if (app !== null && (typeof app !== 'string' || !parseRange(app))) continue;
    const key = `${e['id']} ${e['version']} ${app ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const name = typeof e['name'] === 'string' && e['name'].trim() && e['name'].length <= 80 ? e['name'] : e['id'];
    profiles.push({ id: e['id'], version: e['version'], path: e['path'], sha256: e['sha256'], app, name });
  }
  const verified = Array.isArray(r['verifiedSites'])
    ? r['verifiedSites'].filter((d): d is string => typeof d === 'string' && DOMAIN.test(d)).slice(0, MAX_ENTRIES)
    : [];
  return { profiles, verifiedSites: [...new Set(verified)] };
}

/** What a version of Crumpet Browser takes from an index. */
export interface IndexChoice {
  /** One entry per profile: the newest whose range includes this version. */
  take: IndexEntry[];
  /** Every profile the index lists, whether or not there is an entry for this version: what is not here was withdrawn. */
  listed: Set<string>;
  /** The names of sites whose newest entry is for a later version only. */
  betterInNewer: string[];
}

/**
 * Which entries a version takes: for each profile, the newest of the
 * entries whose range includes `appVersion`. A profile whose newest entry
 * is for later versions only is named in `betterInNewer`, whether or not an
 * older entry suits this one. A version that cannot be read takes the
 * entries that are for every version, and no others.
 */
export function entriesFor(index: CatalogueIndex, appVersion: string): IndexChoice {
  const version = parseVersion(appVersion);
  const fits = (e: IndexEntry): boolean => {
    if (e.app === null) return true;
    const range = parseRange(e.app);
    return !!range && !!version && inRange(range, version);
  };
  const newer = (a: IndexEntry, b: IndexEntry): boolean =>
    compareVersions(parseVersion(a.version)!, parseVersion(b.version)!) > 0;
  const chosen = new Map<string, IndexEntry>();
  const later = new Map<string, IndexEntry>();
  for (const e of index.profiles) {
    if (fits(e)) {
      const had = chosen.get(e.id);
      if (!had || newer(e, had)) chosen.set(e.id, e);
      continue;
    }
    const range = e.app === null ? null : parseRange(e.app);
    if (range && version && wantsNewer(range, version)) {
      const had = later.get(e.id);
      if (!had || newer(e, had)) later.set(e.id, e);
    }
  }
  const betterInNewer: string[] = [];
  for (const [id, e] of later) {
    const had = chosen.get(id);
    if (!had || newer(e, had)) betterInNewer.push(e.name);
  }
  return {
    take: [...chosen.values()],
    listed: new Set(index.profiles.map((e) => e.id)),
    betterInNewer: [...new Set(betterInNewer)].sort(),
  };
}

/** The names kept in NEWER_FILE, checked. */
export function parseNewer(raw: unknown): string[] {
  const sites = (raw as { sites?: unknown } | null | undefined)?.sites;
  if (!Array.isArray(sites)) return [];
  return sites.filter((n): n is string => typeof n === 'string' && !!n.trim() && n.length <= 80).slice(0, 50);
}

/** True when the catalogue should be looked at again. `last` is when it last was, or undefined. */
export function checkDue(last: unknown, now: number): boolean {
  return typeof last !== 'number' || !Number.isFinite(last) || now - last >= CHECK_EVERY_MS || last > now;
}

/** The folder a catalogue profile is kept in, taken from its path in the index. */
export function folderOf(entry: IndexEntry): string {
  return entry.path.split('/')[1] ?? '';
}
