import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import {
  pageOfRequest,
  blockingOn,
  blockingStartsOn,
  isVerified,
  listsDue,
  LISTS_KEPT_MS,
  looksLikeFilterList,
  parseFilterLists,
  parseVerified,
  withoutReasons,
} from '../src/shared/adblock';
import { FilterSet, FilterStore, readAside } from '../src/main/adblock';
import { parseSites } from '../src/shared/sites';

const verified = ['video.example', 'clips.example.org'];

describe('where the ad-blocking switch starts (Hard rule 5)', () => {
  it('is off on a verified site and anything under it', () => {
    expect(blockingStartsOn('video.example', verified)).toBe(false);
    expect(blockingStartsOn('www.video.example', verified)).toBe(false);
    expect(blockingStartsOn('Player.Video.Example', verified)).toBe(false);
  });
  it('is on everywhere else, including names that only look alike', () => {
    expect(blockingStartsOn('news.example', verified)).toBe(true);
    expect(blockingStartsOn('notvideo.example', verified)).toBe(true);
    expect(blockingStartsOn('video.example.evil.test', verified)).toBe(true);
    expect(blockingStartsOn('example.org', verified)).toBe(true);
    expect(blockingStartsOn('anything.test', [])).toBe(true);
  });
  it('knows a verified site', () => {
    expect(isVerified('clips.example.org', verified)).toBe(true);
    expect(isVerified('example.org', verified)).toBe(false);
  });
});

describe('whether blocking is on for a site now', () => {
  it("is the person's choice whenever they have made one", () => {
    expect(blockingOn('video.example', true, verified)).toBe(true);
    expect(blockingOn('video.example', false, verified)).toBe(false);
    expect(blockingOn('news.example', false, verified)).toBe(false);
    expect(blockingOn('news.example', true, verified)).toBe(true);
  });
  it('is where the switch starts when they have not', () => {
    expect(blockingOn('video.example', undefined, verified)).toBe(false);
    expect(blockingOn('news.example', undefined, verified)).toBe(true);
  });
  it('is never on for something that is not a website', () => {
    expect(blockingOn(null, undefined, verified)).toBe(false);
    expect(blockingOn(null, true, verified)).toBe(false);
  });
  it('the choice is kept with the site, and only a yes or a no is kept', () => {
    expect(
      parseSites({
        'news.example': { adBlocking: false },
        'video.example': { adBlocking: true },
        'x.example': { adBlocking: 'yes' },
      }),
    ).toEqual({
      'news.example': { adBlocking: false },
      'video.example': { adBlocking: true },
    });
  });
});

describe('the verified-sites file', () => {
  it('is read in the form Crumpet Browser saves and the form the repository keeps', () => {
    expect(parseVerified({ sites: ['video.example', 'clips.example.org'] })).toEqual(verified);
    expect(
      parseVerified({ 'longboard-verified': 1, sites: [{ domain: 'video.example', reviewedBy: 'someone' }] }),
    ).toEqual(['video.example']);
  });
  it('drops what is not a domain, and never throws', () => {
    expect(
      parseVerified({ sites: ['video.example', 'HTTP://x', '*', 5, null, { domain: 'a b' }, 'video.example'] }),
    ).toEqual(['video.example']);
    for (const bad of [null, undefined, 5, 'x', [], { sites: 'all' }]) expect(parseVerified(bad)).toEqual([]);
  });
  it('the copy that ships with Crumpet Browser is valid and names sites', () => {
    const shipped = parseVerified(JSON.parse(readFileSync('profiles/verified-sites.json', 'utf8')));
    expect(shipped.length).toBeGreaterThan(0);
  });
});

describe('fetching the lists', () => {
  it('is due when never done, when old, and when the clock went backwards', () => {
    expect(listsDue(undefined, 1000)).toBe(true);
    expect(listsDue(1000, 1000 + LISTS_KEPT_MS)).toBe(true);
    expect(listsDue(1000, 1000 + LISTS_KEPT_MS - 1)).toBe(false);
    expect(listsDue(5000, 1000)).toBe(true);
  });
  it('tells a filter list from an error page', () => {
    expect(looksLikeFilterList('[Adblock Plus 2.0]\n! Title: x\n||ads.example^\n')).toBe(true);
    expect(looksLikeFilterList('<!DOCTYPE html><html><body>Not found</body></html>')).toBe(false);
    expect(looksLikeFilterList('{"error":"nope", "more": "text here"}')).toBe(false);
    expect(looksLikeFilterList('')).toBe(false);
    expect(looksLikeFilterList('[Adblock Plus 2.0]\n! only comments\n! here and nothing else\n')).toBe(false);
  });
  it('takes only https addresses from config.json', () => {
    expect(parseFilterLists(['https://lists.example/a.txt', 'https://lists.example/a.txt'])).toEqual([
      'https://lists.example/a.txt',
    ]);
    const tooMany = Array.from({ length: 9 }, (_, i) => `https://l.example/${i}`);
    for (const bad of [
      [],
      ['http://lists.example/a.txt'],
      ['file:///etc/passwd'],
      ['nonsense'],
      'https://x.example/a.txt',
      [5],
      tooMany,
    ]) {
      expect(parseFilterLists(bad)).toBeNull();
    }
  });
});

const LIST = `[Adblock Plus 2.0]
! Title: made-up test list
||ads.example^
||tracker.example^$third-party
/banner/*$image
@@||ads.example/allowed.js
||swap.example^$script,redirect=noopjs
||frames.example^$subdocument
news.example##.advert
news.example##+js(abort-on-property-read, adsBlocked)
||inline.example^$csp=script-src 'none'
`;

describe('the request filter', () => {
  const set = FilterSet.parse(LIST);
  const page = 'https://news.example/story';

  it('refuses a request the lists name', () => {
    expect(set.refuses('https://ads.example/a.js', page, 'script')).toBe(true);
    expect(set.refuses('https://cdn.example/banner/top.png', page, 'image')).toBe(true);
    expect(set.refuses('https://frames.example/ad.html', page, 'subFrame')).toBe(true);
  });
  it('lets through what the lists do not name, and what they make an exception for', () => {
    expect(set.refuses('https://news.example/app.js', page, 'script')).toBe(false);
    expect(set.refuses('https://cdn.example/banner/top.js', page, 'script')).toBe(false);
    expect(set.refuses('https://ads.example/allowed.js', page, 'script')).toBe(false);
  });
  it('tells a request to another site from one to the same site', () => {
    expect(set.refuses('https://tracker.example/t.gif', page, 'image')).toBe(true);
    expect(set.refuses('https://tracker.example/t.gif', 'https://tracker.example/', 'image')).toBe(false);
  });
  it('never refuses the page the person asked for', () => {
    expect(set.refuses('https://ads.example/', 'https://ads.example/', 'mainFrame')).toBe(false);
    expect(set.refuses('https://inline.example/', 'https://inline.example/', 'mainFrame')).toBe(false);
  });
  it('refuses where a list would serve a stand-in, and serves nothing', () => {
    expect(set.refuses('https://swap.example/lib.js', page, 'script')).toBe(true);
  });
  it('survives nonsense', () => {
    expect(set.refuses('not an address', page, 'script')).toBe(false);
  });
  it('is not held up by a long address made to be slow', () => {
    const slow = FilterSet.parse('/site=*/size=*/viewid=\n||ads.example^');
    const url = `https://x.example/viewid/site/size/${'/site=a/size=a'.repeat(4000)}`;
    const from = performance.now();
    expect(slow.refuses(url, page, 'image')).toBe(false);
    expect(performance.now() - from).toBeLessThan(1000);
    // A site's own address is found however much follows it.
    expect(slow.refuses(`https://ads.example/${'a'.repeat(100_000)}`, page, 'image')).toBe(true);
    expect(slow.listsPage(`https://ads.example/${'a'.repeat(100_000)}`)).toBe(true);
  });
  it('reads a line that says why a site is listed, whatever the reason and wherever it stands', () => {
    for (const [line, read] of [
      ['||one.example^$doc,reason=malicious', '||one.example^$doc'],
      ['||one.example^$reason=malicious,doc', '||one.example^$doc'],
      ['||one.example^$doc,reason="Not them, whoever",to=com', '||one.example^$doc,to=com'],
      ['||one.example^$doc,reason=The real one: https://two.example/, not this', '||one.example^$doc'],
      ['||one.example^$reason=malicious', '||one.example^'],
    ] as const)
      expect(withoutReasons(`! a list\n${line}\n||last.example^`)).toBe(`! a list\n${read}\n||last.example^`);
    for (const line of ['! $reason=x', '/a?reason=b', '/a?reason=b$doc', '||a.example^$doc'])
      expect(withoutReasons(line)).toBe(line);
    const set = FilterSet.parse('||one.example^$doc,reason=malicious\n||two.example^$doc,to=com');
    expect(set.listsPage('https://one.example/x')).toBe(true);
    // Another word it does not know narrows the line, so that line is still left out.
    expect(set.listsPage('https://two.example/x')).toBe(false);
  });
  it('can be saved and read back', () => {
    const again = FilterSet.load(set.save());
    expect(again.refuses('https://ads.example/a.js', page, 'script')).toBe(true);
    expect(again.refuses('https://news.example/app.js', page, 'script')).toBe(false);
  });
});

describe('the filters on this machine', () => {
  /** What the thread does, done here. */
  const asWritten = async (text: string): Promise<Uint8Array> => FilterSet.parse(text).save();
  const make = () => {
    const folder = join(mkdtempSync(join(tmpdir(), 'longboard-filters-')), 'filters');
    const notes: string[] = [];
    const asked: string[] = [];
    let clock = 1_000_000;
    const store = new FilterStore({
      read: asWritten,
      folder,
      lists: ['https://lists.example/one.txt'],
      fetchBytes: async (url) => {
        asked.push(url);
        return Buffer.from(LIST);
      },
      now: () => clock,
      note: (line) => notes.push(line),
    });
    return { store, folder, notes, asked, tick: (ms: number) => (clock += ms) };
  };
  const reader = (folder: string, body = '', notes: string[] = []) =>
    new FilterStore({
      read: asWritten,
      folder,
      lists: ['https://lists.example/one.txt'],
      fetchBytes: async () => Buffer.from(body),
      now: () => 9e15,
      note: (l) => notes.push(l),
    });
  const ad = (store: FilterStore) =>
    store.filters?.refuses('https://ads.example/a.js', 'https://news.example/', 'script');

  it('has nothing before the lists are fetched, and says nothing about it', () => {
    const { store, notes } = make();
    store.load();
    expect(store.filters).toBeNull();
    expect(notes).toEqual([]);
  });
  it('fetches, keeps and uses the lists', async () => {
    const { store, folder, asked } = make();
    expect(await store.refresh()).toBe(true);
    expect(asked).toEqual(['https://lists.example/one.txt']);
    expect(ad(store)).toBe(true);
    expect(existsSync(join(folder, 'filters.bin'))).toBe(true);
  });
  it('does not fetch again until the copy is old', async () => {
    const { store, asked, tick } = make();
    await store.refresh();
    tick(LISTS_KEPT_MS - 1);
    expect(await store.refresh()).toBe(false);
    tick(1);
    expect(await store.refresh()).toBe(true);
    expect(asked.length).toBe(2);
  });
  it('reads them back at the next start, and from the list text when the prepared copy is unusable', async () => {
    const first = make();
    await first.store.refresh();
    const second = reader(first.folder);
    second.load();
    expect(ad(second)).toBe(true);
    writeFileSync(join(first.folder, 'filters.bin'), 'not filters');
    const third = reader(first.folder);
    third.load();
    expect(ad(third)).toBe(true);
  });
  it('keeps what it had when a fetch sends something else', async () => {
    const good = make();
    await good.store.refresh();
    const notes: string[] = [];
    const failing = reader(good.folder, '<html>busy</html>', notes);
    failing.load();
    expect(await failing.refresh()).toBe(false);
    expect(ad(failing)).toBe(true);
    expect(notes.at(-1)).toMatch(/lists not updated .*did not send a filter list/);
  });
  describe('with several lists', () => {
    const [ONE, TWO, THREE] = ['one', 'two', 'three'].map((n) => `https://lists.example/${n}.txt`) as [
      string,
      string,
      string,
    ];
    const start = (lists = [ONE, TWO]) => {
      const folder = join(mkdtempSync(join(tmpdir(), 'longboard-filters-')), 'filters');
      const notes: string[] = [];
      const fetched: string[] = [];
      const answers: Record<string, string | null> = {
        [ONE]: '||one.example^\n',
        [TWO]: '||two.example^\n',
        [THREE]: '||three.example^\n',
      };
      let clock = 1_000_000;
      const store = new FilterStore({
        read: asWritten,
        folder,
        get lists() {
          return lists;
        },
        fetchBytes: async (url) => {
          fetched.push(url);
          const text = answers[url];
          if (text == null) throw new Error('it is larger than expected');
          return Buffer.from(text);
        },
        now: () => clock,
        note: (line) => notes.push(line),
      });
      const names = () =>
        ['one', 'two', 'three'].filter((n) =>
          store.filters?.refuses(`https://${n}.example/a.js`, 'https://news.example/', 'script'),
        );
      return {
        store,
        folder,
        notes,
        fetched,
        answers,
        names,
        tick: (ms: number) => (clock += ms),
        ask: (l: string[]) => (lists = l),
      };
    };
    it('one that fails does not keep the others away, and is asked for again at the next look, alone', async () => {
      const s = start();
      s.answers[ONE] = null;
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['two'], 1]);
      expect(s.notes).toEqual([
        expect.stringMatching(/one\.txt not fetched .*larger than expected/),
        'ad blocking: 1 of 2 filter list(s) fetched',
      ]);
      const at = s.store.fetchedAt;
      s.fetched.length = 0;
      s.tick(1000);
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([false, ['two'], 1]);
      s.answers[ONE] = '||one.example^\n';
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'two'], 0]);
      expect(s.fetched).toEqual([ONE, ONE]);
      // The other is as old as it was, and both are fetched when that is too old.
      expect(s.store.fetchedAt).toBe(at);
      expect(await s.store.refresh()).toBe(false);
      s.tick(LISTS_KEPT_MS - 1000);
      expect(await s.store.refresh()).toBe(true);
      expect(s.fetched).toEqual([ONE, ONE, ONE, TWO]);
    });
    it('one that never came does not stop the others from being renewed', async () => {
      const s = start();
      s.answers[ONE] = null;
      await s.store.refresh();
      s.answers[TWO] = '||three.example^\n';
      s.tick(LISTS_KEPT_MS);
      expect([await s.store.refresh(), s.names()]).toEqual([true, ['three']]);
    });
    it('one that fails keeps what it had, also a second time, and when the note beside it is lost', async () => {
      const s = start();
      await s.store.refresh();
      s.answers[ONE] = null;
      s.answers[TWO] = '||three.example^\n';
      expect([await s.store.refresh(true), s.names(), s.store.missing]).toEqual([true, ['one', 'three'], 1]);
      writeFileSync(join(s.folder, 'state.json'), '');
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'three'], 1]);
    });
    it('while one is fetched again, a list that is no longer on disk is asked for too', async () => {
      // Gone, or what a power cut can leave.
      for (const left of [null, '', '\0\0\0\0']) {
        const s = start([ONE, TWO, THREE]);
        s.answers[ONE] = null;
        await s.store.refresh();
        if (left === null) rmSync(join(s.folder, 'lists.txt'));
        else writeFileSync(join(s.folder, 'lists.txt'), left);
        s.answers[ONE] = '||one.example^\n';
        expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one'], 2]);
        expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'two', 'three'], 0]);
      }
    });
    it('with none fetched, all stays as it was', async () => {
      const s = start();
      await s.store.refresh();
      s.answers[ONE] = s.answers[TWO] = null;
      expect([await s.store.refresh(true), s.names()]).toEqual([false, ['one', 'two']]);
      expect(s.notes.at(-1)).toMatch(/lists not updated .*keeping what is on disk/);
    });
    it('a file from before, which does not say what came from where, is kept until all have come', async () => {
      const s = start();
      const NEW = 'https://lists.example/new.txt';
      await s.store.refresh();
      writeFileSync(join(s.folder, 'lists.txt'), '||one.example^\n||two.example^\n');
      // As after an update that takes one of them from another address.
      s.ask([NEW, TWO]);
      s.answers[TWO] = '||three.example^\n';
      expect([await s.store.refresh(), s.names()]).toEqual([true, ['one', 'two', 'three']]);
      s.answers[NEW] = '||one.example^\n';
      expect([await s.store.refresh(), s.names()]).toEqual([true, ['one', 'three']]);
    });
    it('no list of such a file is lost when two do not come, and come one after the other', async () => {
      const s = start([ONE, TWO, THREE]);
      await s.store.refresh();
      writeFileSync(join(s.folder, 'lists.txt'), '||one.example^\n||two.example^\n||three.example^\n');
      s.answers[ONE] = s.answers[TWO] = null;
      expect([await s.store.refresh(true), s.names(), s.store.missing]).toEqual([true, ['one', 'two', 'three'], 2]);
      s.answers[ONE] = '||one.example^\n';
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'two', 'three'], 1]);
      s.answers[TWO] = '||new.example^\n';
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'three'], 0]);
    });
    it('a press for all is not overtaken by a look for the one that is missing', async () => {
      const s = start();
      s.answers[ONE] = null;
      await s.store.refresh();
      s.answers[ONE] = '||one.example^\n';
      s.answers[TWO] = '||three.example^\n';
      expect(await Promise.all([s.store.refresh(true), s.store.refresh()])).toEqual([true, false]);
      expect([s.names(), s.store.missing]).toEqual([['one', 'three'], 0]);
      // And the next look for a missing one is made as ever.
      s.answers[ONE] = null;
      await s.store.refresh(true);
      s.answers[ONE] = '||one.example^\n';
      expect([await s.store.refresh(), s.store.missing]).toEqual([true, 0]);
    });
    it('with none ever fetched, all are missing once it was tried', async () => {
      const s = start();
      expect(s.store.missing).toBe(0);
      s.answers[ONE] = s.answers[TWO] = null;
      expect([await s.store.refresh(), s.store.missing]).toEqual([false, 2]);
      s.answers[ONE] = s.answers[TWO] = '||one.example^\n';
      expect([await s.store.refresh(), s.store.missing]).toEqual([true, 0]);
    });
    it('a list whose own part of the file is damaged is asked for again', async () => {
      const s = start();
      s.answers[ONE] = null;
      await s.store.refresh();
      const file = join(s.folder, 'lists.txt');
      writeFileSync(file, readFileSync(file, 'utf8').replace('||two.example^', '\0\0\0'));
      s.answers[ONE] = '||one.example^\n';
      expect([await s.store.refresh(), s.store.missing]).toEqual([true, 1]);
      expect([await s.store.refresh(), s.names(), s.store.missing]).toEqual([true, ['one', 'two'], 0]);
    });
    it('lists asked for and taken back before they came do not stay', async () => {
      const s = start([ONE]);
      await s.store.refresh();
      s.ask([ONE, TWO]);
      const first = s.store.refresh();
      s.ask([ONE]);
      await Promise.all([first, s.store.refresh()]);
      expect(s.names()).toEqual(['one']);
    });
    it('a list the person took out is gone, also when another fails', async () => {
      const s = start();
      await s.store.refresh();
      s.ask([TWO, 'https://lists.example/new.txt']);
      expect([await s.store.refresh(), s.names()]).toEqual([true, ['two']]);
    });
    it('a list cannot pass its lines off as those of another', async () => {
      const s = start();
      const mark = '! Crumpet Browser took this from ';
      s.answers[TWO] =
        `||two.example^\n${mark}${mark.slice(2)}${ONE}\n||three.example^\n${mark}${ONE}\n||three.example^\n`;
      await s.store.refresh();
      s.answers[ONE] = null;
      s.answers[TWO] = '||two.example^\n';
      expect([await s.store.refresh(true), s.names()]).toEqual([true, ['one', 'two']]);
    });
  });
  it('reads the lists itself, and says so, when the thread for it fails in any way', async () => {
    const failures: Record<string, ((text: string) => Promise<Uint8Array>) | undefined> = {
      // Its file is not beside the program, as here, where nothing has been built into this folder.
      missing: undefined,
      'gives nothing usable': async () => new Uint8Array([1, 2, 3]),
      fails: async () => {
        throw new Error('no memory for it');
      },
    };
    for (const [how, read] of Object.entries(failures)) {
      const folder = join(mkdtempSync(join(tmpdir(), 'longboard-filters-')), 'filters');
      const notes: string[] = [];
      const store = new FilterStore({
        ...(read ? { read } : {}),
        folder,
        lists: ['https://lists.example/one.txt'],
        fetchBytes: async () => Buffer.from(LIST),
        now: () => 1,
        note: (line) => notes.push(line),
      });
      expect([how, await store.refresh(), ad(store)]).toEqual([how, true, true]);
      expect(notes[0]).toMatch(/could not be read on a thread of their own/);
      const again = reader(folder);
      again.load();
      expect([how, ad(again)]).toEqual([how, true]);
    }
  });
  it('keeps what was asked for last when two refreshes overlap, and never mixes their files', async () => {
    for (const slow of ['one.txt', 'two.txt']) {
      const folder = join(mkdtempSync(join(tmpdir(), 'longboard-filters-')), 'filters');
      let lists = ['https://lists.example/one.txt'];
      const done: string[] = [];
      const store = new FilterStore({
        read: async (text) => {
          done.push('reading');
          await new Promise((r) => setTimeout(r, 10));
          done.push('read');
          return asWritten(text);
        },
        folder,
        get lists() {
          return lists;
        },
        fetchBytes: async (url) => {
          if (url.endsWith(slow)) await new Promise((r) => setTimeout(r, 40));
          return Buffer.from(url.endsWith('two.txt') ? LIST.replaceAll('ads.example', 'other.example') : LIST);
        },
        now: () => 1,
        note: () => undefined,
      });
      const first = store.refresh();
      // The person changes the lists while the first are on their way.
      lists = ['https://lists.example/two.txt'];
      const second = store.refresh();
      expect([slow, await first, await second]).toEqual([slow, slow === 'two.txt', true]);
      // Never two at once.
      expect(done.join().replaceAll('reading,read', '').replaceAll(',', '')).toBe('');
      expect([slow, ad(store)]).toEqual([slow, false]);
      expect(readFileSync(join(folder, 'lists.txt'), 'utf8')).toContain('other.example');
      expect(JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8'))).toEqual({ fetchedAt: 1, lists });
      const again = reader(folder);
      again.load();
      expect(again.filters?.refuses('https://other.example/a.js', 'https://news.example/', 'script')).toBe(true);
    }
  });
});

describe('which page a request belongs to while a new page is arriving', () => {
  const old = 'https://shop.example/list';
  const next = 'https://news.example/today';
  const top = (referrer: string) => ({ topDocument: true, referrer });

  it('is the page shown when nothing is on its way', () => {
    expect(pageOfRequest(old, null, top('https://news.example/'))).toBe(old);
  });

  it('is the arriving page for a request its own document makes before the view says it is there', () => {
    expect(pageOfRequest(old, next, top('https://news.example/today'))).toBe(next);
    // A referrer cut down to the origin still names the host.
    expect(pageOfRequest(old, next, top('https://news.example/'))).toBe(next);
  });

  it('stays with the page shown for anything less certain', () => {
    // The page being left is still asking for things.
    expect(pageOfRequest(old, next, top('https://shop.example/list'))).toBe(old);
    // No referrer, or one that cannot be read.
    expect(pageOfRequest(old, next, top(''))).toBe(old);
    expect(pageOfRequest(old, next, top('not an address'))).toBe(old);
    // Asked for by a stylesheet from somewhere else, or by a frame inside the page.
    expect(pageOfRequest(old, next, top('https://cdn.example/site.css'))).toBe(old);
    expect(pageOfRequest(old, next, { topDocument: false, referrer: 'https://news.example/today' })).toBe(old);
    // Another port is another site as far as its switch goes.
    expect(pageOfRequest(old, 'http://127.0.0.1:8001/a', top('http://127.0.0.1:8002/a'))).toBe(old);
  });
});

describe('the thread that reads the lists', () => {
  it('is built from its own file, reads them as the shell would, and is in every package', async () => {
    const program = join(mkdtempSync(join(tmpdir(), 'longboard-thread-')), 'filter-worker.js');
    await build({
      entryPoints: ['src/main/filter-worker.ts'],
      outfile: program,
      bundle: true,
      minify: true,
      target: 'es2022',
      platform: 'node',
      format: 'cjs',
      logLevel: 'error',
    });
    const bytes = await readAside(LIST, program);
    expect(Buffer.from(bytes).equals(Buffer.from(FilterSet.parse(LIST).save()))).toBe(true);
    // scripts/build.mjs puts it beside the program, and everything there is packaged, on every system.
    expect(readFileSync('scripts/build.mjs', 'utf8')).toContain("outfile: 'dist/filter-worker.js'");
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { build: { files: string[] } };
    expect(pkg.build.files).toContain('dist/**');
  });
  it('that ends without an answer is a failure, not a wait for ever', async () => {
    const program = join(mkdtempSync(join(tmpdir(), 'longboard-thread-')), 'silent.js');
    writeFileSync(program, '');
    await expect(readAside(LIST, program)).rejects.toThrow('without an answer');
  });
});
