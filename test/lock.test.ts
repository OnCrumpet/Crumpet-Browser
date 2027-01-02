import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LOST_PIN, hasPin, homeSites, isPin, onHomeSite, parseLock, waitAfter, waitIn } from '../src/shared/lock';
import { checkPin, makeLock, readLock, writeLock } from '../src/main/lock';
import { blockReason, blockedMessage, noticePageUrl } from '../src/main/navigation';

describe('the PIN', () => {
  it('is four digits and nothing else', () => {
    expect(isPin('0420')).toBe(true);
    for (const bad of ['', '123', '12345', '12a4', ' 123', '١٢٣٤', 1234, null, undefined])
      expect(isPin(bad)).toBe(false);
  });
  it('is kept only as a salted hash, and checked against it', () => {
    const lock = makeLock('0420', true);
    // Not "0420 is nowhere in it": now and then the salt or the hash has those four digits by chance.
    expect(lock).toEqual({
      salt: expect.stringMatching(/^[0-9a-f]{32}$/),
      hash: expect.stringMatching(/^[0-9a-f]{64}$/),
      homeOnly: true,
    });
    expect(checkPin(lock, '0420')).toBe(true);
    expect(checkPin(lock, '0421')).toBe(false);
    expect(checkPin(lock, '')).toBe(false);
    expect(checkPin(lock, undefined)).toBe(false);
    // The same PIN set twice does not hash the same.
    expect(makeLock('0420', true).hash).not.toBe(lock.hash);
  });
  it('survives the file and refuses a broken one', () => {
    const lock = makeLock('7391', false);
    expect(parseLock(JSON.parse(JSON.stringify(lock)))).toEqual(lock);
    expect(parseLock({ ...lock, homeOnly: 'yes' })!.homeOnly).toBe(false);
    for (const bad of [
      null,
      5,
      {},
      { salt: 'xyz', hash: lock.hash },
      { salt: lock.salt },
      { salt: lock.salt, hash: '1234' },
    ])
      expect(parseLock(bad)).toBeNull();
  });
  it('makes guessing slow: free at first, then a wait that grows', () => {
    expect([0, 1, 2].map(waitAfter)).toEqual([0, 0, 0]);
    expect(waitAfter(3)).toBe(30_000);
    expect(waitAfter(5)).toBeGreaterThan(waitAfter(4));
    expect(waitAfter(50)).toBe(30 * 60_000);
  });
});

describe('the file of the lock', () => {
  const folder = (): string => mkdtempSync(join(tmpdir(), 'longboard-lock-'));
  const damages = ['', '{"salt": "ab', '{}', 'null', '\0\0\0\0'];
  const lost: string[] = [];
  const read = (at: string) => {
    lost.length = 0;
    return readLock(at, (why) => lost.push(why));
  };
  it('damaged in any way, gives way to its copy, which takes its place again', () => {
    for (const damage of damages) {
      const at = folder();
      const lock = makeLock('0420', false);
      writeLock(at, lock);
      writeFileSync(join(at, 'lock.json'), damage);
      expect(read(at)).toEqual(lock);
      expect(lost).toEqual([]);
      expect(parseLock(JSON.parse(readFileSync(join(at, 'lock.json'), 'utf8')))).toEqual(lock);
    }
  });
  it('set by a version that kept no copy, gets one when it is first read', () => {
    const at = folder();
    const lock = makeLock('2468', true);
    writeLock(at, lock);
    rmSync(join(at, 'lock-copy.json'));
    expect(read(at)).toEqual(lock);
    writeFileSync(join(at, 'lock.json'), '');
    expect(read(at)).toEqual(lock);
    expect(lost).toEqual([]);
  });
  it('changed without its copy, does not come back as it was before', () => {
    const at = folder();
    writeLock(at, makeLock('1111', false));
    const old = readFileSync(join(at, 'lock-copy.json'));
    const lock = makeLock('2468', true, false);
    writeLock(at, lock);
    writeFileSync(join(at, 'lock-copy.json'), old);
    expect(read(at)).toEqual(lock);
    writeFileSync(join(at, 'lock.json'), '');
    expect(read(at)).toEqual(lock);
    expect(lost).toEqual([]);
  });
  it('that could not be saved leaves its copy as it was', () => {
    const at = folder();
    const lock = makeLock('1111', true);
    writeLock(at, lock);
    mkdirSync(join(at, 'lock.json.tmp')); // where it is written first
    expect(writeLock(at, makeLock('2468', true))).toBe(false);
    expect(parseLock(JSON.parse(readFileSync(join(at, 'lock-copy.json'), 'utf8')))).toEqual(lock);
  });
  it('that is damaged and cannot be replaced, is kept in the copy alone', () => {
    const at = folder();
    writeLock(at, makeLock('1111', false));
    writeFileSync(join(at, 'lock.json'), '{"salt": "ab');
    mkdirSync(join(at, 'lock.json.tmp'));
    const lock = makeLock('2468', true);
    expect(writeLock(at, lock)).toBe(true);
    expect(read(at)).toEqual(lock);
  });
  it('that could not be saved is not called saved: what is said is what the next start finds', () => {
    const at = folder();
    mkdirSync(join(at, 'lock.json.tmp'));
    // The first PIN there ever was.
    expect(writeLock(at, makeLock('2468', true))).toBe(false);
    expect(existsSync(join(at, 'lock-copy.json'))).toBe(false);
    expect(read(at)).toBeNull();
    rmSync(join(at, 'lock.json.tmp'), { recursive: true });
    expect(writeLock(at, makeLock('2468', true))).toBe(true);
    // The one that stands in for a lost PIN is not kept, whatever is changed on it.
    expect(writeLock(at, { ...LOST_PIN, homeOnly: false })).toBe(false);
    expect(writeLock(at, null)).toBe(true);
    // Something in its place that will not go.
    mkdirSync(join(at, 'lock.json'));
    expect(writeLock(at, null)).toBe(false);
  });
  it('taken off, leaves nothing of the PIN in the damaged files kept beside it', () => {
    const at = folder();
    writeLock(at, makeLock('1111', true));
    writeFileSync(join(at, 'lock.json'), `${readFileSync(join(at, 'lock.json'), 'utf8')}}`);
    read(at);
    expect(existsSync(join(at, 'lock.json.broken'))).toBe(true);
    expect(writeLock(at, null)).toBe(true);
    expect(readdirSync(at)).toEqual([]);
  });
  it('leaves none of them either when lock.json is deleted by hand, nor one that was half written', () => {
    for (const off of [(at: string) => rmSync(join(at, 'lock.json')), (at: string) => writeLock(at, null)]) {
      const at = folder();
      writeLock(at, makeLock('1111', true));
      // One of them is a folder: it goes too, and does not keep the others.
      mkdirSync(join(at, 'lock.json.broken', 'x'), { recursive: true });
      for (const name of ['lock.json.broken-2', 'lock.json.tmp', 'lock-copy.json.broken', 'lock-copy.json.tmp'])
        writeFileSync(join(at, name), '{"salt": "ab');
      off(at);
      expect(read(at)).toBeNull();
      expect(readdirSync(at)).toEqual([]);
    }
  });
  it('is not called saved when neither file could be written, and is when only the copy could not', () => {
    const at = folder();
    const old = makeLock('1111', true);
    writeLock(at, old);
    mkdirSync(join(at, 'lock-copy.json.tmp'));
    const lock = makeLock('2468', true);
    expect(writeLock(at, lock)).toBe(true);
    expect(read(at)).toEqual(lock);
    writeFileSync(join(at, 'lock.json'), '{"salt": "ab');
    mkdirSync(join(at, 'lock.json.tmp'));
    expect(writeLock(at, makeLock('1357', true))).toBe(false);
  });
  it('damaged with no copy to go by, still keeps to the sites on Home, and says so', () => {
    for (const damage of damages) {
      const at = folder();
      writeFileSync(join(at, 'lock.json'), damage);
      expect(read(at)).toEqual(LOST_PIN);
      expect(lost).toHaveLength(1);
      expect(LOST_PIN.homeOnly).toBe(true);
      expect(hasPin(LOST_PIN)).toBe(false);
      expect(checkPin(LOST_PIN, '0000')).toBe(false);
      // It stays so at the next start, until a new PIN is chosen.
      expect(read(at)).toEqual(LOST_PIN);
      const next = makeLock('1234', true);
      writeLock(at, next);
      expect(read(at)).toEqual(next);
    }
  });
  it('is gone when it is deleted by hand, or the PIN is removed: the copy does not bring it back', () => {
    const at = folder();
    writeLock(at, makeLock('0420', true));
    rmSync(join(at, 'lock.json'));
    expect(read(at)).toBeNull();
    expect(existsSync(join(at, 'lock-copy.json'))).toBe(false);
    writeLock(at, makeLock('0420', true));
    writeLock(at, null);
    expect(read(at)).toBeNull();
    expect(lost).toEqual([]);
  });
});

describe('the wait', () => {
  it('is in seconds under a minute and in minutes from there, and never less than it is', () => {
    expect(
      [30_000, 900, 0, 59_001, 299_500, 61_000, 30 * 60_000]
        .map(waitIn)
        .map(({ n, minutes }) => `${n} ${minutes ? 'minutes' : 'seconds'}`),
    ).toEqual(['30 seconds', '1 seconds', '1 seconds', '1 minutes', '5 minutes', '2 minutes', '30 minutes']);
  });
});

describe('only the sites on Home', () => {
  const sites = homeSites([
    { url: 'https://www.video.example/watch' },
    { url: 'https://news.example/' },
    { url: 'https://news.example/other' },
    { url: 'not an address' },
  ]);
  it('are the sites of the apps and saved pages, once each', () => {
    expect(sites).toEqual(['video.example', 'news.example']);
  });
  it('open, with anything under them', () => {
    expect(onHomeSite('https://video.example/x', sites)).toBe(true);
    expect(onHomeSite('https://www.video.example/x', sites)).toBe(true);
    expect(onHomeSite('http://player.video.example/x', sites)).toBe(true);
  });
  it('and nothing else does, look-alikes included', () => {
    for (const url of [
      'https://other.example/',
      'https://notvideo.example/',
      'https://video.example.evil.test/',
      'https://example/',
      'about:blank',
      'nonsense',
    ])
      expect(onHomeSite(url, sites)).toBe(false);
    expect(onHomeSite('https://video.example/', [])).toBe(false);
  });
  it('is a reason a page is not opened, said in plain words', () => {
    const opts = { automation: false, onlySites: sites };
    expect(blockReason('https://other.example/', opts)).toBe('locked');
    expect(blockReason('https://news.example/story', opts)).toBeNull();
    expect(blockReason('https://other.example/', { automation: false, onlySites: null })).toBeNull();
    expect(blockReason('https://other.example/', { automation: false })).toBeNull();
    expect(blockedMessage('locked')).toMatch(/only the sites on Home/);
    expect(decodeURIComponent(noticePageUrl('locked', 'https://other.example/a?token=1'))).toMatch(
      /is locked.*other\.example\/a/s,
    );
  });
});
