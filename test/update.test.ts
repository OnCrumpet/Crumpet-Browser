import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  isNewer,
  packageFor,
  parseRelease,
  parseUpdateState,
  updateDue,
  UPDATE_EVERY_MS,
  updateMode,
  updateWords,
  versionNumbers,
  attestationsAddress,
  buildRecordsFor,
  BUILD_RECORD,
  releaseSigner,
  howToUpdate,
  packagingOf,
  installerArgs,
} from '../src/shared/update';
import { fileDigest, keepOld, oldOf, partOf, saveStream, Updater, type UpdaterDeps } from '../src/main/update';
import { parseConfig } from '../src/shared/config';

const sha = (text: string): string => createHash('sha256').update(text).digest('hex');
const feed = (version: string, body: string, extra: Record<string, unknown> = {}) => ({
  tag_name: `v${version}`,
  assets: [
    {
      name: 'Crumpet-Browser-x86_64.AppImage',
      browser_download_url:
        'https://github.com/OnCrumpet/Crumpet-Browser/releases/download/v9/Crumpet-Browser-x86_64.AppImage',
      size: body.length,
      digest: `sha256:${sha(body)}`,
    },
    {
      name: 'Crumpet-Browser-x64.tar.gz',
      browser_download_url:
        'https://github.com/OnCrumpet/Crumpet-Browser/releases/download/v9/Crumpet-Browser-x64.tar.gz',
      size: 10,
    },
  ],
  ...extra,
});

describe('versions', () => {
  it('are three numbers, and a later one is newer', () => {
    expect(versionNumbers('v1.20.3')).toEqual([1, 20, 3]);
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('v2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('1.0.0', '1.0.0')).toBe(false);
    expect(isNewer('0.9.0', '1.0.0')).toBe(false);
  });
  it('anything else is never newer', () => {
    for (const bad of ['1.0', '1.0.0-beta.1', 'latest', '', null, 5, '1.0.0; rm -rf']) {
      expect(versionNumbers(bad)).toBeNull();
      expect(isNewer(bad, '0.0.1')).toBe(false);
    }
  });
});

describe('the release feed', () => {
  it('is read for its version and its files, with the checksum each states', () => {
    const release = parseRelease(feed('1.2.0', 'new'), ['github.com'])!;
    expect(release.version).toBe('1.2.0');
    expect(packageFor(release, 'x64')).toEqual({
      name: 'Crumpet-Browser-x86_64.AppImage',
      url: expect.stringContaining('https://github.com/'),
      size: 3,
      sha256: sha('new'),
    });
    expect(release.assets[1]!.sha256).toBeNull();
    expect(packageFor(release, 'arm64')).toBeNull();
  });
  it('drafts, pre-releases and nonsense are not releases', () => {
    expect(parseRelease(feed('1.2.0', 'x', { draft: true }), ['github.com'])).toBeNull();
    expect(parseRelease(feed('1.2.0', 'x', { prerelease: true }), ['github.com'])).toBeNull();
    for (const bad of [null, 5, 'x', {}, { tag_name: 'nightly' }]) expect(parseRelease(bad, ['github.com'])).toBeNull();
  });
  it('a file is taken only from where releases live, over https', () => {
    const at = (url: string) =>
      parseRelease(
        {
          tag_name: 'v2.0.0',
          assets: [{ name: 'Crumpet-Browser-x86_64.AppImage', browser_download_url: url, size: 5 }],
        },
        ['github.com'],
      )!.assets.length;
    expect(at('https://github.com/a/b/releases/download/v2/x')).toBe(1);
    for (const url of [
      'http://github.com/a',
      'https://github.com.evil.test/a',
      'https://evil.test/a',
      'file:///tmp/a',
      'nonsense',
    ])
      expect(at(url)).toBe(0);
  });
  it('is asked once a day', () => {
    expect(updateDue(undefined, 5)).toBe(true);
    expect(updateDue(1000, 1000 + UPDATE_EVERY_MS - 1)).toBe(false);
    expect(updateDue(1000, 1000 + UPDATE_EVERY_MS)).toBe(true);
  });
});

describe('the setting', () => {
  it('is to install unless told otherwise', () => {
    expect(updateMode(undefined)).toBe('install');
    expect(updateMode('tell')).toBe('tell');
    expect(updateMode('off')).toBe('off');
    expect(parseConfig({ updates: 'off' }).config.updates).toBe('off');
    expect(parseConfig({ updates: 'sometimes' }).problems.length).toBe(1);
  });
  it('is said in plain words', () => {
    expect(updateWords('1.0.0', { installed: '1.1.0' }, 'install')).toMatch(/1\.1\.0 is in place/);
    expect(updateWords('1.1.0', { installed: '1.1.0', checkedAt: 0 }, 'install')).toMatch(/^Up to date/);
    expect(updateWords('1.0.0', { available: '1.1.0' }, 'tell')).toMatch(/1\.1\.0 is out/);
    expect(updateWords('1.0.0', { failedAt: 5 }, 'install')).toMatch(/did not work/);
    expect(updateWords('1.0.0', { failedAt: 5, checkedAt: 0 }, 'install')).toMatch(/did not work.*1970-01-01/);
    expect(updateWords('1.0.0', { failedAt: 5 }, 'off')).toBe('New versions are not looked for.');
    expect(updateWords('1.0.0', {}, 'off')).toBe('New versions are not looked for.');
    expect(parseUpdateState({ installed: 'x', available: '2.0.0', checkedAt: 'now' })).toEqual({ available: '2.0.0' });
  });
});

describe('why a newer version is not installed, said in Settings', () => {
  const words = (why: 'told' | 'cannot' | 'failed' | 'unproven' | undefined, mode: 'install' | 'tell', can = true) =>
    updateWords('1.0.0', { available: '1.1.0', ...(why ? { why } : {}) }, mode, { canInstall: can });
  it('is the copy only where it is the copy', () => {
    expect(words('cannot', 'install', false)).toMatch(/cannot replace itself/);
    // A release with no package for this machine.
    expect(words('cannot', 'install')).toMatch(/cannot replace itself/);
    for (const why of ['told', 'failed', 'unproven', undefined] as const)
      for (const mode of ['install', 'tell'] as const) expect(words(why, mode)).not.toMatch(/cannot replace itself/);
  });
  it('is that the person asked only to be told, a failure, or a package not shown to be the real one', () => {
    expect(words('told', 'tell')).toMatch(/You asked only to be told/);
    expect(words('failed', 'install')).toMatch(/could not be installed\. It is tried again/);
    expect(words('unproven', 'install')).toMatch(/could not be shown to be the real one.*not to install it by hand/);
    // Set to install since, or found by a version that did not say why.
    expect(words('told', 'install')).toMatch(/installed at the next look/);
    expect(words(undefined, 'install')).toMatch(/installed at the next look/);
  });
  it('is read back from the file only when it is one of those', () => {
    expect(parseUpdateState({ available: '2.0.0', why: 'told', failedAt: 5 })).toEqual({
      available: '2.0.0',
      why: 'told',
      failedAt: 5,
    });
    expect(parseUpdateState({ available: '2.0.0', why: 'moon', failedAt: 'x' })).toEqual({ available: '2.0.0' });
    expect(parseUpdateState({ why: 'told' })).toEqual({});
  });
});

describe('installing a new version', () => {
  const make = (
    release: unknown,
    arrives: string,
    opts: { target?: boolean; current?: string; proof?: Error; onDisk?: string; lost?: boolean } = {},
  ) => {
    const folder = mkdtempSync(join(tmpdir(), 'longboard-update-'));
    const target = join(folder, 'Crumpet Browser.AppImage');
    writeFileSync(target, 'old');
    const notes: string[] = [];
    const proved: string[] = [];
    let asked = 0;
    const deps: UpdaterDeps = {
      current: opts.current ?? '1.0.0',
      feed: 'https://feed.example/latest',
      hosts: ['github.com'],
      folder: join(folder, 'data'),
      target: opts.target === false ? null : target,
      arch: 'x64',
      fetchJson: async () => {
        asked += 1;
        if (release instanceof Error) throw release;
        return release;
      },
      download: async (_url, to) => {
        if (opts.lost) throw new Error('connection reset');
        writeFileSync(to, opts.onDisk ?? arrives);
        return { size: arrives.length, sha256: sha(arrives) };
      },
      prove: async (file, version) => {
        proved.push(`${file.name} ${file.sha256.slice(0, 8)} ${version}`);
        if (opts.proof) throw opts.proof;
      },
      now: () => 1_000_000,
      note: (l) => notes.push(l),
    };
    return { updater: new Updater(deps), deps, folder, target, notes, proved, asked: () => asked };
  };
  it('puts a newer package that matches its checksum in place, and keeps the one it replaced as .old', async () => {
    const t = make(feed('1.1.0', 'the new one'), 'the new one');
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, installed: '1.1.0' });
    expect(readFileSync(t.target, 'utf8')).toBe('the new one');
    if (process.platform !== 'win32') expect(statSync(t.target).mode & 0o111).toBe(0o111);
    expect(readdirSync(t.folder).sort()).toEqual(['Crumpet Browser.AppImage', 'Crumpet Browser.AppImage.old', 'data']);
    expect(readFileSync(oldOf(t.target), 'utf8')).toBe('old');
    // Not asked again until tomorrow, and not fetched twice.
    await t.updater.check(true);
    expect(t.asked()).toBe(1);
    expect((await t.updater.check(true, true)).installed).toBe('1.1.0');
  });
  it('goes by the file as it is on the disk, not by what was counted on its way there', async () => {
    // The stream had the right bytes; what reached the disk is short.
    const t = make(feed('1.1.0', 'the new one'), 'the new one', { onDisk: 'the new' });
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'unproven' });
    expect(readFileSync(t.target, 'utf8')).toBe('old');
    expect(readdirSync(t.folder).sort()).toEqual(['Crumpet Browser.AppImage', 'data']);
    expect(t.proved).toHaveLength(0);
    expect(t.notes.join()).toMatch(/is not the one the release describes/);
  });
  it('clears away a download that was cut off, whenever it looks', async () => {
    const t = make(feed('1.0.0', 'n'), 'n');
    writeFileSync(partOf(t.target), 'half of som');
    await t.updater.check(true);
    expect(readdirSync(t.folder).sort()).toEqual(['Crumpet Browser.AppImage', 'data']);
  });
  it('replaces an older .old, and one kept twice is still the copy before the last', async () => {
    const t = make(feed('1.1.0', 'the new one'), 'the new one');
    writeFileSync(oldOf(t.target), 'older still');
    await t.updater.check(true);
    expect(readFileSync(oldOf(t.target), 'utf8')).toBe('old');
  });
  it('asks for the build proof of the file that arrived, and leaves the copy in use alone when it fails', async () => {
    const good = make(feed('1.1.0', 'the new one'), 'the new one');
    await good.updater.check(true);
    expect(good.proved).toHaveLength(1);
    expect(good.proved[0]).toMatch(/ 1\.1\.0$/);
    const t = make(feed('1.1.0', 'the new one'), 'the new one', { proof: new Error('GitHub has no build record') });
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'unproven' });
    expect(readFileSync(t.target, 'utf8')).toBe('old');
    expect(readdirSync(t.folder).sort()).toEqual(['Crumpet Browser.AppImage', 'data']);
    expect(t.notes.join()).toMatch(/could not be installed \(Error: GitHub has no build record/);
  });
  it('leaves the copy in use alone when what arrives is not what the release describes', async () => {
    const t = make(feed('1.1.0', 'the new one'), 'something else');
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'unproven' });
    expect(readFileSync(t.target, 'utf8')).toBe('old');
    expect(readdirSync(t.folder).sort()).toEqual(['Crumpet Browser.AppImage', 'data']);
    expect(t.notes.join()).toMatch(/could not be installed/);
  });
  it('does not install without a stated checksum, when only telling, or when it is not an AppImage', async () => {
    const noSum = feed('1.1.0', 'n');
    delete (noSum.assets[0] as Record<string, unknown>)['digest'];
    for (const t of [make(noSum, 'n'), make(feed('1.1.0', 'n'), 'n', { target: false })]) {
      expect((await t.updater.check(true)).available).toBe('1.1.0');
      expect(readFileSync(t.target, 'utf8')).toBe('old');
    }
    const telling = make(feed('1.1.0', 'n'), 'n');
    expect(await telling.updater.check(false)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'told' });
    expect(readFileSync(telling.target, 'utf8')).toBe('old');
  });
  it('does nothing for the same or an older release', async () => {
    for (const t of [
      make(feed('1.0.0', 'n'), 'n'),
      make(feed('0.9.0', 'n'), 'n'),
      make({ message: 'Not Found' }, 'n'),
    ]) {
      expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000 });
      expect(readFileSync(t.target, 'utf8')).toBe('old');
    }
  });
  it('looks again within the hour, not tomorrow, when the list could not be read, and does not call that up to date', async () => {
    const t = make(new Error('offline'), 'n');
    expect(await t.updater.check(true)).toEqual({ failedAt: 1_000_000 });
    expect(updateWords('1.0.0', t.updater.state, 'install')).toMatch(/did not work/);
    // The timer comes round, still in the same moment: it does ask, for no answer has been read today.
    await t.updater.check(true);
    expect(t.asked()).toBe(2);
    expect(readFileSync(t.target, 'utf8')).toBe('old');
    // Once it is read, the failure is forgotten.
    const online = make(feed('1.0.0', 'n'), 'n');
    mkdirSync(join(online.folder, 'data'));
    writeFileSync(join(online.folder, 'data', 'update.json'), JSON.stringify({ failedAt: 5 }));
    expect(await online.updater.check(true)).toEqual({ checkedAt: 1_000_000 });
  });
  it('says that fetching failed, apart from a package that is not the real one', async () => {
    const t = make(feed('1.1.0', 'the new one'), 'the new one', { lost: true });
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'failed' });
  });
  it('does not fetch again a version the person went back from, nor say that opening again would bring it', async () => {
    const t = make(feed('1.1.0', 'the new one'), 'the new one');
    await t.updater.check(true);
    expect(t.updater.passedOver).toBeNull();
    // The .old put back by hand and started: a new run of the older version, with the same data folder.
    writeFileSync(t.target, 'old');
    const again = new Updater(t.deps);
    expect(again.passedOver).toBe('1.1.0');
    expect(updateWords('1.0.0', again.state, 'install', { passedOver: again.passedOver })).toMatch(
      /put in place, but the file that was started is still version 1\.0\.0/,
    );
    await again.check(true, true);
    expect(readFileSync(t.target, 'utf8')).toBe('old');
  });
});

describe('writing a package to the disk', () => {
  const stream = (parts: (string | Error)[]): ReadableStream<Uint8Array> =>
    new ReadableStream<Uint8Array>({
      pull(controller) {
        const part = parts.shift();
        if (part === undefined) controller.close();
        else if (part instanceof Error) controller.error(part);
        else controller.enqueue(new TextEncoder().encode(part));
      },
    });
  const folder = (): string => mkdtempSync(join(tmpdir(), 'longboard-save-'));
  it("writes what arrives and says its size and checksum, which are the file's", async () => {
    const to = join(folder(), 'package');
    expect(await saveStream(stream(['one ', 'two ', 'three']), to, 100)).toEqual({
      size: 13,
      sha256: sha('one two three'),
    });
    expect(readFileSync(to, 'utf8')).toBe('one two three');
    expect(await fileDigest(to)).toEqual({ size: 13, sha256: sha('one two three') });
    if (process.platform !== 'win32') expect(statSync(to).mode & 0o777).toBe(0o600);
  });
  it('gives up, with an error and not a wait, past the size stated or when the connection fails', async () => {
    await expect(saveStream(stream(['one ', 'two ', 'three']), join(folder(), 'a'), 6)).rejects.toThrow(/larger/);
    await expect(saveStream(stream(['one ', new Error('cut off')]), join(folder(), 'b'), 100)).rejects.toThrow(
      /cut off/,
    );
  });
  it('never writes into a file or a link that is already there', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'theirs'), 'theirs');
    symlinkSync(join(dir, 'theirs'), join(dir, 'link'));
    for (const name of ['theirs', 'link'])
      await expect(saveStream(stream(['mine']), join(dir, name), 100)).rejects.toThrow(/EEXIST/);
    expect(readFileSync(join(dir, 'theirs'), 'utf8')).toBe('theirs');
  });
  it('says so when the file cannot be read back', async () => {
    await expect(fileDigest(join(folder(), 'not there'))).rejects.toThrow(/ENOENT/);
  });
  it('keeps the copy in use under a second name, and says when it cannot', () => {
    const dir = folder();
    writeFileSync(join(dir, 'app'), 'in use');
    expect(keepOld(join(dir, 'app'))).toBe(true);
    expect(readFileSync(join(dir, 'app.old'), 'utf8')).toBe('in use');
    expect(keepOld(join(dir, 'missing'))).toBe(false);
    expect(existsSync(join(dir, 'missing.old'))).toBe(false);
  });
});

describe('the build proof', () => {
  const statement = (over: Record<string, unknown> = {}) => ({
    _type: 'https://in-toto.io/Statement/v1',
    predicateType: BUILD_RECORD,
    subject: [
      { name: 'Crumpet-Browser-x86_64.AppImage', digest: { sha256: 'ab'.repeat(32) } },
      { name: 'Crumpet-Browser-x64.tar.gz', digest: { sha256: 'cd'.repeat(32) } },
    ],
    ...over,
  });
  const bundle = (st: unknown, payloadType = 'application/vnd.in-toto+json') => ({
    bundle: { dsseEnvelope: { payloadType, payload: Buffer.from(JSON.stringify(st)).toString('base64') } },
  });

  it('keeps only build records naming this file with this checksum', () => {
    const answer = {
      attestations: [
        bundle(statement()),
        bundle(statement({ predicateType: 'https://in-toto.io/attestation/release/v0.2' })),
        bundle(statement(), 'text/plain'),
        { bundle: { dsseEnvelope: { payloadType: 'application/vnd.in-toto+json', payload: 'not base64 json' } } },
        null,
      ],
    };
    expect(buildRecordsFor(answer, 'Crumpet-Browser-x86_64.AppImage', 'ab'.repeat(32))).toHaveLength(1);
    expect(buildRecordsFor(answer, 'Crumpet-Browser-x86_64.AppImage', 'cd'.repeat(32))).toEqual([]);
    expect(buildRecordsFor(answer, 'Crumpet-Browser-arm64.AppImage', 'ab'.repeat(32))).toEqual([]);
    expect(buildRecordsFor({ message: 'Not Found' }, 'x', 'y')).toEqual([]);
    expect(buildRecordsFor(null, 'x', 'y')).toEqual([]);
  });

  it("accepts as signer only the release workflow at that version's tag", () => {
    const signer = new RegExp(releaseSigner('0.3.34'));
    expect(
      signer.test('https://github.com/OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.34'),
    ).toBe(true);
    for (const other of [
      'https://github.com/OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.33',
      'https://github.com/OnCrumpet/Crumpet-Browser/.github/workflows/build.yml@refs/tags/v0.3.34',
      'https://github.com/OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/heads/main',
      'https://github.com/Someone/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.34',
      'https://github.com/OnCrumpet/Crumpet-Store/.github/workflows/release.yml@refs/tags/v0.3.34',
      'https://github.com/OnCrumpet/Crumpet-Market/.github/workflows/release.yml@refs/tags/v0.3.34',
      'https://github.com/OnCrumpet/Crumpet-Browser-Profiles/.github/workflows/release.yml@refs/tags/v0.3.34',
      // Where it was before it moved: nothing is built there any more.
      'https://github.com/AndrewGBest/Longboard/.github/workflows/release.yml@refs/tags/v0.3.34',
      'https://github.com/OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.345',
      'https://githubXcom/OnCrumpet/Crumpet-Browser/.github/workflows/release.yml@refs/tags/v0.3.34',
    ])
      expect(signer.test(other), other).toBe(false);
    expect(() => releaseSigner('0.3.34; rm')).toThrow();
    expect(attestationsAddress('ab'.repeat(32))).toBe(
      `https://api.github.com/repos/OnCrumpet/Crumpet-Browser/attestations/sha256:${'ab'.repeat(32)}`,
    );
  });
});

describe('how this copy is updated, said in Settings', () => {
  it('knows the package from what it was started with', () => {
    expect(packagingOf({ FLATPAK_ID: 'io.github.oncrumpet.browser' }, 'linux')).toBe('flatpak');
    expect(packagingOf({ APPIMAGE: '/home/a/Crumpet-Browser-x86_64.AppImage' }, 'linux')).toBe('appimage');
    expect(packagingOf({}, 'linux')).toBe('other');
    expect(packagingOf({}, 'win32')).toBe('windows');
  });

  it('is updated with the system only as the copy in the image of Crumpet OS', () => {
    const own = 'NAME="Crumpet OS"\nID=crumpetos\nID_LIKE=arch\n';
    const program = '/usr/lib/crumpet-browser/crumpet-browser';
    expect(packagingOf({}, 'linux', { program, osRelease: own })).toBe('system');
    expect(packagingOf({}, 'linux', { program: '/var/home/a/crumpet-browser', osRelease: own })).toBe('other');
    expect(packagingOf({ FLATPAK_ID: 'x' }, 'linux', { program, osRelease: own })).toBe('flatpak');
    expect(packagingOf({}, 'linux', { program, osRelease: 'ID=arch\n' })).toBe('other');
    expect(packagingOf({}, 'linux', { program, osRelease: 'ID=x\nID_LIKE=crumpetos\n' })).toBe('other');
    expect(howToUpdate('system', false)).toContain('part of this system and is updated with it');
    expect(howToUpdate('system', false)).not.toContain('GitHub');
  });

  it("says Windows' installer updates itself when it closes, and the zip never", () => {
    expect(howToUpdate('windows', true)).toContain('run when Crumpet Browser closes');
    expect(howToUpdate('windows', false)).toContain('download the new zip');
    expect(howToUpdate('windows', false)).not.toContain('tar.gz');
  });

  it('says plainly that the Flatpak file never updates through Flatpak, and what to do instead', () => {
    // Its origin is a switched-off remote with no address (seen 2026-12-19).
    const words = howToUpdate('flatpak', false);
    expect(words).toContain('"flatpak update" and the software centre never bring a new version');
    expect(words).toContain('download the new .flatpak file from the release page');
  });

  it('says the AppImage installs by itself only where it can write, and the tar.gz never', () => {
    expect(howToUpdate('appimage', true)).toContain('used from the next start');
    expect(howToUpdate('appimage', false)).toContain('cannot replace itself');
    expect(howToUpdate('other', false)).toContain('download the new tar.gz');
  });
});

describe("Windows' installer as the update", () => {
  const setup = (body: string) => ({
    name: 'Crumpet-Browser-Setup-x64.exe',
    browser_download_url:
      'https://github.com/OnCrumpet/Crumpet-Browser/releases/download/v9/Crumpet-Browser-Setup-x64.exe',
    size: body.length,
    digest: `sha256:${sha(body)}`,
  });
  const make = (body: string, opts: { installedIn?: boolean; current?: string; arrives?: string } = {}) => {
    const folder = mkdtempSync(join(tmpdir(), 'longboard-winupdate-'));
    const data = join(folder, 'data');
    const target = join(data, 'update', 'Crumpet-Browser-Setup-x64.exe');
    const notes: string[] = [];
    const options = {
      current: opts.current ?? '1.0.0',
      feed: 'https://feed.example/latest',
      hosts: ['github.com'],
      folder: data,
      target,
      kind: 'installer' as const,
      installedIn: opts.installedIn === false ? null : folder,
      arch: 'x64',
      fetchJson: async () => ({ tag_name: 'v1.1.0', assets: [feed('1.1.0', 'other').assets[0], setup(body)] }),
      download: async (_url: string, to: string) => {
        const arrives = opts.arrives ?? body;
        writeFileSync(to, arrives);
        return { size: arrives.length, sha256: sha(arrives) };
      },
      prove: async () => undefined,
      now: () => 1_000_000,
      note: (l: string) => notes.push(l),
    };
    return { updater: new Updater(options), options, target, notes };
  };

  it('is found in a release by its own name, for this kind of processor', () => {
    const release = parseRelease({ tag_name: 'v1.1.0', assets: [setup('x')] }, ['github.com'])!;
    expect(packageFor(release, 'x64', 'installer')?.name).toBe('Crumpet-Browser-Setup-x64.exe');
    expect(packageFor(release, 'arm64', 'installer')).toBeNull();
    expect(packageFor(release, 'x64')).toBeNull();
  });

  it('is kept, checked, until Crumpet Browser closes, and Settings says so', async () => {
    const t = make('the installer');
    expect(t.updater.canInstall()).toBe(true);
    const state = await t.updater.check(true);
    expect(state).toEqual({
      checkedAt: 1_000_000,
      installed: '1.1.0',
      staged: { version: '1.1.0', sha256: sha('the installer') },
    });
    expect(readFileSync(t.target, 'utf8')).toBe('the installer');
    expect(updateWords('1.0.0', state, 'install')).toBe(
      'Version 1.1.0 is ready: it is installed when Crumpet Browser closes.',
    );
    expect(await t.updater.staged()).toEqual({ file: t.target, version: '1.1.0' });
  });

  it('is not run when the file was changed after it was checked', async () => {
    const t = make('the installer');
    await t.updater.check(true);
    writeFileSync(t.target, 'something else');
    expect(await t.updater.staged()).toBeNull();
    expect(existsSync(t.target)).toBe(false);
    expect(t.updater.state.staged).toBeUndefined();
    expect(t.notes.join()).toMatch(/not the file that was checked/);
  });

  it('is fetched again when it was taken away before it could run', async () => {
    const t = make('the installer');
    await t.updater.check(true);
    rmSync(t.target);
    // Asked for in Settings while Crumpet Browser is still open.
    expect((await t.updater.check(true, true)).staged?.version).toBe('1.1.0');
    expect(readFileSync(t.target, 'utf8')).toBe('the installer');
    // Or found missing at closing or at the next start.
    rmSync(t.target);
    expect(await t.updater.staged()).toBeNull();
    expect(t.updater.state).toEqual({ checkedAt: 1_000_000 });
    expect((await t.updater.check(true, true)).staged?.version).toBe('1.1.0');
  });

  it('is fetched again by a copy an earlier version left waiting for one that is gone', async () => {
    const t = make('the installer');
    mkdirSync(t.options.folder);
    writeFileSync(join(t.options.folder, 'update.json'), JSON.stringify({ checkedAt: 5, installed: '1.1.0' }));
    expect(await t.updater.staged()).toBeNull();
    expect(t.updater.state).toEqual({ checkedAt: 5 });
    expect((await t.updater.check(true, true)).staged?.version).toBe('1.1.0');
  });

  it('that would not start is said, and fetched again another day', async () => {
    const t = make('the installer');
    await t.updater.check(true);
    t.updater.couldNotRun('1.1.0');
    expect(t.updater.state).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'failed' });
    expect(updateWords('1.0.0', t.updater.state, 'install', { canInstall: true })).toMatch(/could not be installed/);
  });

  it('is cleared away once the version it installs is the one running', async () => {
    const t = make('the installer');
    await t.updater.check(true);
    const after = new Updater({ ...t.options, current: '1.1.0' });
    expect(await after.staged()).toBeNull();
    expect(existsSync(t.target)).toBe(false);
    expect(after.state).toEqual({ checkedAt: 1_000_000 });
  });

  it('is not kept when what arrived is not what the release describes', async () => {
    const t = make('the installer', { arrives: 'a different one' });
    expect((await t.updater.check(true)).staged).toBeUndefined();
    expect(existsSync(t.target)).toBe(false);
    expect(await t.updater.staged()).toBeNull();
  });

  it('is not fetched for a copy unpacked from the zip', async () => {
    const t = make('the installer', { installedIn: false });
    expect(t.updater.canInstall()).toBe(false);
    expect(await t.updater.check(true)).toEqual({ checkedAt: 1_000_000, available: '1.1.0', why: 'cannot' });
    expect(existsSync(t.target)).toBe(false);
  });

  it('remembers an installer run at a start, so one that fails is not run at every start', async () => {
    const t = make('the installer');
    await t.updater.check(true);
    t.updater.ranAtStart('1.1.0');
    expect(t.updater.state.ranAtStart).toBe('1.1.0');
    expect(parseUpdateState({ ranAtStart: 'nonsense', staged: { version: '1.1.0', sha256: 'short' } })).toEqual({});
  });

  it('is run silently, as an update, and opens Crumpet Browser again only when it was closed for it', () => {
    expect(installerArgs(false)).toEqual(['/S', '--updated']);
    expect(installerArgs(true)).toEqual(['/S', '--updated', '--force-run']);
  });
});
