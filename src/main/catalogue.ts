// Fetches the reviewed catalogue in the background: the index, then, for each
// profile, the entry meant for this version of Crumpet Browser, checked against
// the checksum the index gives. A profile that cannot be fetched or read is
// skipped alone, and the copy of it already on disk is kept; only a profile
// the index no longer lists at all is removed (docs/VERSIONING.md). A failure
// of the index itself leaves the whole copy on disk untouched.
//
// This is one of the background requests Crumpet Browser makes by itself (Hard
// rule 12; the whole list of them is the text Settings shows, shared/about.ts).
// It fetches the whole catalogue from one public address, at most once a day,
// with no cookies and nothing about the sites visited; `"catalogue": false`
// in config.json switches it off.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { NEWER_FILE, checkDue, entriesFor, folderOf, parseIndex } from '../shared/catalogue';
import { validateProfile } from '../shared/profile';
import { readJson, writeJson } from './store';

const MAX_INDEX = 2_000_000;
const MAX_PROFILE = 200_000;

/** What a refresh needs from outside, so the unit tests can stand in for the clock and the network. */
export interface CatalogueDeps {
  /** Where the catalogue is kept. */
  folder: string;
  indexUrl: string;
  /** This copy's own version, which chooses among the entries for one profile. */
  appVersion: string;
  /** Fetches an address and returns its bytes, or throws. */
  fetchBytes: (url: string, maxBytes: number) => Promise<Buffer>;
  now: () => number;
  note: (line: string) => void;
}

/** A profile kept from an earlier fetch: its file as it was, and the folder it was in. */
interface Kept {
  folder: string;
  bytes: Buffer;
}

/** The profiles on disk from the last fetch, by id: each still one this version can use. */
function keptProfiles(folder: string): Map<string, Kept> {
  const kept = new Map<string, Kept>();
  let names: string[];
  try {
    names = readdirSync(join(folder, 'profiles')).sort();
  } catch {
    return kept;
  }
  for (const name of names) {
    try {
      const bytes = readFileSync(join(folder, 'profiles', name, 'profile.json'));
      const { profile } = validateProfile(JSON.parse(bytes.toString('utf8')), { tolerant: true });
      if (profile && !kept.has(profile.id)) kept.set(profile.id, { folder: name, bytes });
    } catch {
      // not a profile any more; nothing to keep
    }
  }
  return kept;
}

/**
 * Looks at the catalogue if it is due. Returns true when a new copy was put
 * in place. Never throws.
 */
export async function refreshCatalogue(deps: CatalogueDeps, force = false): Promise<boolean> {
  const stateFile = join(dirname(deps.folder), 'catalogue-state.json');
  const state = readJson(stateFile) as { checkedAt?: unknown } | undefined;
  if (!force && !checkDue(state?.checkedAt, deps.now())) return false;
  const fresh = `${deps.folder}.new`;
  try {
    const index = parseIndex(JSON.parse((await deps.fetchBytes(deps.indexUrl, MAX_INDEX)).toString('utf8')));
    if (!index) throw new Error('the index is not one this version understands');
    const choice = entriesFor(index, deps.appVersion);
    const kept = keptProfiles(deps.folder);
    const betterInNewer = new Set(choice.betterInNewer);
    rmSync(fresh, { recursive: true, force: true });
    mkdirSync(join(fresh, 'profiles'), { recursive: true });
    const used = new Set<string>();
    let fetched = 0;
    let keptOld = 0;
    // A profile that could not be fetched may be there tomorrow: the next start looks again.
    let unreachable = false;
    const place = (wanted: string, id: string, bytes: Buffer): void => {
      // Two profiles in one folder would overwrite each other; the second goes by its id.
      const folder = used.has(wanted) ? `id-${id}` : wanted;
      used.add(folder);
      mkdirSync(join(fresh, 'profiles', folder), { recursive: true });
      writeFileSync(join(fresh, 'profiles', folder, 'profile.json'), bytes);
    };
    const keepLast = (id: string, why: string): void => {
      const last = kept.get(id);
      if (last) {
        place(last.folder, id, last.bytes);
        keptOld += 1;
      }
      deps.note(`catalogue: ${why}; ${last ? 'keeping the copy from before' : 'left out'}`);
    };
    for (const entry of choice.take) {
      let bytes: Buffer;
      try {
        bytes = await deps.fetchBytes(new URL(entry.path, deps.indexUrl).toString(), MAX_PROFILE);
      } catch (err) {
        unreachable = true;
        keepLast(entry.id, `${entry.path} could not be fetched (${String(err).slice(0, 120)})`);
        continue;
      }
      if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
        keepLast(entry.id, `${entry.path} does not match its checksum`);
        continue;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(bytes.toString('utf8'));
      } catch {
        keepLast(entry.id, `${entry.path} is not JSON`);
        continue;
      }
      const { profile, problems, dropped, newerFormat } = validateProfile(raw, { tolerant: true });
      if (newerFormat) betterInNewer.add(entry.name);
      if (!profile || profile.id !== entry.id) {
        keepLast(entry.id, `${entry.path} is not a usable profile (${problems[0] ?? 'its id differs from the index'})`);
        continue;
      }
      if (dropped.length)
        deps.note(`catalogue: ${entry.path}: left out what this version cannot read (${dropped.join('; ')})`);
      place(folderOf(entry), entry.id, bytes);
      fetched += 1;
    }
    // A profile the index still lists, but with no entry for this version, keeps the copy it had.
    const taken = new Set(choice.take.map((e) => e.id));
    for (const [id, last] of kept)
      if (choice.listed.has(id) && !taken.has(id)) {
        place(last.folder, id, last.bytes);
        keptOld += 1;
      }
    writeFileSync(join(fresh, 'verified-sites.json'), `${JSON.stringify({ sites: index.verifiedSites }, null, 2)}\n`);
    writeFileSync(join(fresh, NEWER_FILE), `${JSON.stringify({ sites: [...betterInNewer].sort() }, null, 2)}\n`);
    // Swap the new copy in whole; the old one goes only after the new one is in place.
    const old = `${deps.folder}.old`;
    rmSync(old, { recursive: true, force: true });
    try {
      renameSync(deps.folder, old);
    } catch {
      // there was no earlier copy
    }
    renameSync(fresh, deps.folder);
    rmSync(old, { recursive: true, force: true });
    if (!unreachable) writeJson(stateFile, { checkedAt: deps.now() });
    const fromBefore = keptOld ? ` (${keptOld} kept from before)` : '';
    deps.note(
      `catalogue: ${fetched + keptOld} profile(s)${fromBefore}, ${index.verifiedSites.length} verified site(s)`,
    );
    return true;
  } catch (err) {
    rmSync(fresh, { recursive: true, force: true });
    deps.note(`catalogue: not updated (${String(err).slice(0, 160)}); keeping the copy on disk`);
    return false;
  }
}
