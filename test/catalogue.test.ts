import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { refreshCatalogue } from '../src/main/catalogue';
import {
  CHECK_EVERY_MS,
  DEFAULT_INDEX_URL,
  checkDue,
  entriesFor,
  folderOf,
  parseIndex,
  parseNewer,
  type IndexEntry,
} from '../src/shared/catalogue';

const sha = (text: string): string => createHash('sha256').update(text).digest('hex');
const profile = (id: string, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    longboard: 1,
    id,
    name: id,
    version: '1.0.0',
    authors: ['a'],
    licence: 'CC0-1.0',
    match: { hosts: ['example.com'] },
    evidence: { outline: 'outline.txt' },
    ...extra,
  });

describe('parseIndex', () => {
  const entry = { id: 'example', version: '1.0.0', path: 'profiles/example.com/profile.json', sha256: 'a'.repeat(64) };
  const read = { ...entry, app: null, name: 'example' };
  const variant = {
    version: '1.1.0',
    app: '>=0.5.1',
    name: 'Example',
    path: 'profiles/example.com/profile-from-0.5.1.json',
  };

  it('reads a good index, and ignores keys it does not know', () => {
    expect(
      parseIndex({
        'longboard-index': 2,
        profiles: [
          { ...entry, hosts: ['example.com'], somethingLater: true },
          { ...entry, ...variant },
        ],
        verifiedSites: ['example.com', 'example.com', 'Not A Domain'],
        later: {},
      }),
    ).toEqual({
      profiles: [read, { ...read, ...variant }],
      verifiedSites: ['example.com'],
    });
  });

  it('is published in a file of its own, apart from the one older versions read', () => {
    expect(DEFAULT_INDEX_URL.endsWith('/main/index-v2.json')).toBe(true);
  });

  it('refuses another format outright', () => {
    for (const raw of [
      null,
      [],
      'x',
      { 'longboard-index': 1, profiles: [entry] },
      { 'longboard-index': 3, profiles: [] },
      { profiles: [entry] },
      { 'longboard-index': 2 },
    ])
      expect(parseIndex(raw)).toBeNull();
  });

  it('drops entries one by one when they are malformed or point anywhere but a profile file in the catalogue', () => {
    const bad = [
      { ...entry, path: '../../etc/passwd' },
      { ...entry, path: 'https://evil.test/profile.json' },
      { ...entry, path: 'profiles/example.com/../../x/profile.json' },
      { ...entry, path: 'profiles/example.com/other.txt' },
      { ...entry, path: 'profiles/example.com/deeper/profile.json' },
      { ...entry, path: '/profiles/example.com/profile.json' },
      { ...entry, sha256: 'short' },
      { ...entry, version: 'new' },
      { ...entry, id: 'Bad Id' },
      { ...entry, app: '^0.5.1' },
      { ...entry, app: 5 },
      'text',
    ];
    expect(parseIndex({ 'longboard-index': 2, profiles: bad })?.profiles).toEqual([]);
    expect(parseIndex({ 'longboard-index': 2, profiles: [...bad, entry] })?.profiles).toEqual([read]);
    expect(parseIndex({ 'longboard-index': 2, profiles: [entry, { ...entry }] })?.profiles).toHaveLength(1);
    expect(folderOf(read)).toBe('example.com');
  });
});

describe('entriesFor', () => {
  const at = (id: string, version: string, app: string | null, name = id): IndexEntry => ({
    id,
    version,
    path: `profiles/${id}.example/profile.json`,
    sha256: 'a'.repeat(64),
    app,
    name,
  });
  const index = (profiles: IndexEntry[]): { profiles: IndexEntry[]; verifiedSites: string[] } => ({
    profiles,
    verifiedSites: [],
  });

  it('takes, for each profile, the newest entry whose range includes this version', () => {
    const entries = [
      at('video', '1.2.0', '<0.5.1'),
      at('video', '1.3.0', '>=0.5.1 <0.6.0'),
      at('video', '1.4.0', '>=0.6.0'),
      at('music', '1.0.0', null),
      at('music', '0.9.0', '>=0.5.1'),
    ];
    const pick = (version: string): string[] =>
      entriesFor(index(entries), version)
        .take.map((e) => `${e.id}@${e.version}`)
        .sort();
    expect(pick('0.5.0')).toEqual(['music@1.0.0', 'video@1.2.0']);
    expect(pick('0.5.1')).toEqual(['music@1.0.0', 'video@1.3.0']);
    expect(pick('0.5.9')).toEqual(['music@1.0.0', 'video@1.3.0']);
    expect(pick('0.6.0')).toEqual(['music@1.0.0', 'video@1.4.0']);
  });

  it('names the sites a later version has a better profile for', () => {
    const entries = [
      at('video', '1.2.0', '>=0.5.1 <0.6.0', 'Video Site'),
      at('video', '1.3.0', '>=0.6.0', 'Video Site'),
      at('game', '1.0.0', '>=0.7.0', 'Game Site'),
      at('old', '1.0.0', '<0.5.0', 'Old Site'),
      at('music', '1.0.0', '>=0.5.1', 'Music Site'),
    ];
    const choice = entriesFor(index(entries), '0.5.1');
    expect(choice.take.map((e) => e.id).sort()).toEqual(['music', 'video']);
    expect(choice.betterInNewer).toEqual(['Game Site', 'Video Site']);
    expect([...choice.listed].sort()).toEqual(['game', 'music', 'old', 'video']);
    expect(entriesFor(index(entries), '0.7.0').betterInNewer).toEqual([]);
  });

  it('takes only the entries for every version when its own version cannot be read', () => {
    const entries = [at('video', '1.3.0', '>=0.5.1'), at('music', '1.0.0', null)];
    expect(entriesFor(index(entries), 'unknown').take.map((e) => e.id)).toEqual(['music']);
  });
});

describe('parseNewer', () => {
  it('keeps names only', () => {
    expect(parseNewer({ sites: ['A Site', 7, '', 'x'.repeat(81)] })).toEqual(['A Site']);
    expect(parseNewer(undefined)).toEqual([]);
    expect(parseNewer({ sites: 'A Site' })).toEqual([]);
  });
});

describe('checkDue', () => {
  it('is due the first time, after a day, and when the clock has gone backwards', () => {
    expect(checkDue(undefined, 1000)).toBe(true);
    expect(checkDue('yesterday', 1000)).toBe(true);
    expect(checkDue(1000, 1000 + CHECK_EVERY_MS - 1)).toBe(false);
    expect(checkDue(1000, 1000 + CHECK_EVERY_MS)).toBe(true);
    expect(checkDue(5000, 1000)).toBe(true);
  });
});

describe('refreshCatalogue', () => {
  let dir: string;
  let notes: string[];
  let asked: string[];
  const indexUrl = 'https://catalogue.test/repo/index-v2.json';
  const run = (files: Record<string, string>, now = 1_000_000, force = false, appVersion = '0.5.1'): Promise<boolean> =>
    refreshCatalogue(
      {
        folder: join(dir, 'catalogue'),
        indexUrl,
        appVersion,
        now: () => now,
        note: (line) => notes.push(line),
        fetchBytes: async (url) => {
          asked.push(url);
          const body = files[url];
          if (body === undefined) throw new Error(`404 for ${url}`);
          return Buffer.from(body);
        },
      },
      force,
    );
  interface Listed {
    id: string;
    folder: string;
    body: string;
    sha256?: string;
    app?: string;
    file?: string;
  }
  const index = (entries: Listed[], verified: string[] = []): string =>
    JSON.stringify({
      'longboard-index': 2,
      profiles: entries.map((e) => ({
        id: e.id,
        name: `${e.id} site`,
        version: (JSON.parse(e.body) as { version: string }).version,
        ...(e.app ? { app: e.app } : {}),
        path: `profiles/${e.folder}/${e.file ?? 'profile.json'}`,
        sha256: e.sha256 ?? sha(e.body),
      })),
      verifiedSites: verified,
    });
  const at = (folder: string, file = 'profile.json'): string =>
    `https://catalogue.test/repo/profiles/${folder}/${file}`;
  const onDisk = (folder: string): unknown =>
    JSON.parse(readFileSync(join(dir, 'catalogue/profiles', folder, 'profile.json'), 'utf8'));
  /** One profile in the index, served at its address. */
  const only = (id: string, folder: string, body: string, app?: string): Record<string, string> => ({
    [indexUrl]: index([{ id, folder, body, ...(app ? { app } : {}) }]),
    [at(folder)]: body,
  });
  const later = 1_000_000 + CHECK_EVERY_MS;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'longboard-catalogue-'));
    notes = [];
    asked = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('downloads the index and each profile, checks each against its checksum, and keeps the good ones', async () => {
    const good = profile('good');
    const tampered = profile('tampered');
    const wrongId = profile('someone-else');
    const scripted = profile('scripted', { scripts: ['x'] });
    const changed = await run({
      [indexUrl]: index(
        [
          { id: 'good', folder: 'good.example', body: good },
          { id: 'tampered', folder: 'tampered.example', body: tampered, sha256: sha('what the index promised') },
          { id: 'renamed', folder: 'renamed.example', body: wrongId },
          { id: 'scripted', folder: 'scripted.example', body: scripted },
        ],
        ['example.com'],
      ),
      [at('good.example')]: good,
      [at('tampered.example')]: tampered,
      [at('renamed.example')]: wrongId,
      [at('scripted.example')]: scripted,
    });
    expect(changed).toBe(true);
    expect(readdirSync(join(dir, 'catalogue/profiles'))).toEqual(['good.example']);
    expect(readFileSync(join(dir, 'catalogue/profiles/good.example/profile.json'), 'utf8')).toBe(good);
    expect(JSON.parse(readFileSync(join(dir, 'catalogue/verified-sites.json'), 'utf8'))).toEqual({
      sites: ['example.com'],
    });
    expect(notes.join('\n')).toMatch(/tampered\.example\/profile\.json does not match its checksum; left out/);
    expect(notes.join('\n')).toMatch(/renamed\.example\/profile\.json is not a usable profile/);
    expect(notes.join('\n')).toMatch(
      /scripted\.example\/profile\.json is not a usable profile \(profiles cannot contain scripts/,
    );
    expect(existsSync(join(dir, 'catalogue.new'))).toBe(false);
  });

  it('takes the entry meant for this version among several for one profile', async () => {
    const old = profile('video', { version: '1.2.0' });
    const current = profile('video', { version: '1.3.0', player: { seek: 'video' } });
    const files = {
      [indexUrl]: index([
        { id: 'video', folder: 'video.example', body: old, app: '<0.5.1' },
        { id: 'video', folder: 'video.example', body: current, app: '>=0.5.1', file: 'profile-from-0.5.1.json' },
      ]),
      [at('video.example')]: old,
      [at('video.example', 'profile-from-0.5.1.json')]: current,
    };
    await run(files);
    expect(onDisk('video.example')).toMatchObject({ version: '1.3.0' });
    expect(asked).toEqual([indexUrl, at('video.example', 'profile-from-0.5.1.json')]);
    await run(files, later, false, '0.5.0');
    expect(onDisk('video.example')).toMatchObject({ version: '1.2.0' });
  });

  it('skips a profile it cannot read and keeps the copy it had of it, alone', async () => {
    const a = profile('a-site');
    const b = profile('b-site');
    await run({
      [indexUrl]: index([
        { id: 'a-site', folder: 'a.example', body: a },
        { id: 'b-site', folder: 'b.example', body: b },
      ]),
      [at('a.example')]: a,
      [at('b.example')]: b,
    });
    // The next day a's new version cannot be read (a licence the format does not have), and b has changed.
    const aBroken = profile('a-site', { version: '2.0.0', licence: 'something new' });
    const b2 = profile('b-site', { version: '1.1.0' });
    const next = {
      [indexUrl]: index([
        { id: 'a-site', folder: 'a.example', body: aBroken },
        { id: 'b-site', folder: 'b.example', body: b2 },
      ]),
      [at('a.example')]: aBroken,
      [at('b.example')]: b2,
    };
    expect(await run(next, later)).toBe(true);
    expect(onDisk('a.example')).toMatchObject({ version: '1.0.0' });
    expect(onDisk('b.example')).toMatchObject({ version: '1.1.0' });
    expect(notes.join('\n')).toMatch(
      /a\.example\/profile\.json is not a usable profile .*; keeping the copy from before/,
    );
    expect(notes.at(-1)).toBe('catalogue: 2 profile(s) (1 kept from before), 0 verified site(s)');
  });

  it('keeps the copy it had when a profile cannot be fetched, and looks again at the next start', async () => {
    await run(only('a-site', 'a.example', profile('a-site')));
    const a2 = profile('a-site', { version: '1.1.0' });
    expect(await run({ [indexUrl]: only('a-site', 'a.example', a2)[indexUrl]! }, later)).toBe(true);
    expect(onDisk('a.example')).toMatchObject({ version: '1.0.0' });
    expect(notes.join('\n')).toMatch(/could not be fetched .*keeping the copy from before/);
    // Not marked as checked, so the next look is not a day away.
    expect(await run(only('a-site', 'a.example', a2), later + 1)).toBe(true);
    expect(onDisk('a.example')).toMatchObject({ version: '1.1.0' });
  });

  it('leaves out optional keys it does not know rather than the profile', async () => {
    const withNew = profile('a-site', { version: '1.1.0', player: { container: '.p', seek: 'a-later-way' }, later: 1 });
    await run(only('a-site', 'a.example', withNew));
    expect(onDisk('a.example')).toMatchObject({ version: '1.1.0' });
    expect(notes.join('\n')).toMatch(
      /left out what this version cannot read \(unknown key "later"; "player.seek" must be/,
    );
  });

  it('keeps the copy it had of a profile in a later format, and says a newer version supports the site better', async () => {
    await run(only('a-site', 'a.example', profile('a-site')));
    await run(only('a-site', 'a.example', profile('a-site', { version: '2.0.0', longboard: 2 })), later);
    expect(onDisk('a.example')).toMatchObject({ version: '1.0.0', longboard: 1 });
    expect(JSON.parse(readFileSync(join(dir, 'catalogue/newer.json'), 'utf8'))).toEqual({ sites: ['a-site site'] });
  });

  it('keeps the copy it had when the index has entries for the profile only for later versions', async () => {
    await run(only('a-site', 'a.example', profile('a-site')));
    await run(only('a-site', 'a.example', profile('a-site', { version: '2.0.0' }), '>=0.9.0'), later);
    expect(onDisk('a.example')).toMatchObject({ version: '1.0.0' });
    expect(JSON.parse(readFileSync(join(dir, 'catalogue/newer.json'), 'utf8'))).toEqual({ sites: ['a-site site'] });
  });

  it('removes a profile the index no longer lists at all', async () => {
    const a = profile('a-site');
    const b = profile('b-site');
    await run({
      [indexUrl]: index([
        { id: 'a-site', folder: 'a.example', body: a },
        { id: 'b-site', folder: 'b.example', body: b },
      ]),
      [at('a.example')]: a,
      [at('b.example')]: b,
    });
    await run(only('b-site', 'b.example', b), later);
    expect(readdirSync(join(dir, 'catalogue/profiles'))).toEqual(['b.example']);
  });

  it('asks no more than once a day', async () => {
    const files = { [indexUrl]: index([]) };
    expect(await run(files, 1_000_000)).toBe(true);
    expect(await run(files, 1_000_000 + CHECK_EVERY_MS - 1)).toBe(false);
    expect(asked).toHaveLength(1);
    expect(await run(files, 1_000_000 + CHECK_EVERY_MS)).toBe(true);
    expect(await run(files, 1_000_000 + CHECK_EVERY_MS + 1, true)).toBe(true);
  });

  it('leaves the copy on disk alone when the index fails, and tries again next time', async () => {
    await run(only('good', 'good.example', profile('good')));
    // The index is unreachable; then it is nonsense; then it is in a format this version does not read.
    expect(await run({}, later)).toBe(false);
    expect(await run({ [indexUrl]: 'not json' }, later)).toBe(false);
    expect(await run({ [indexUrl]: JSON.stringify({ 'longboard-index': 3, profiles: [] }) }, later)).toBe(false);
    expect(readdirSync(join(dir, 'catalogue/profiles'))).toEqual(['good.example']);
    expect(existsSync(join(dir, 'catalogue.new'))).toBe(false);
    expect(notes.filter((n) => /not updated/.test(n))).toHaveLength(3);
    // Not marked as checked: the next start tries again.
    expect(asked.length).toBeGreaterThanOrEqual(5);
  });

  it('only ever asks for the index and for profile files beside it', async () => {
    await run(only('good', 'good.example', profile('good')));
    expect(asked).toEqual([indexUrl, at('good.example')]);
  });
});
