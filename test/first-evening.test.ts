// @vitest-environment jsdom
// What an audience trying Crumpet Browser on a TV ran into: the parts of the
// mends that need no browser round them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBare } from '../src/layer/paper';
import { carryOn } from '../src/layer/parts/carry-on';
import type { LayerCore } from '../src/layer/parts/core';
import { privacySignals } from '../src/main/signals';
import { iconLinksIn } from '../src/shared/icons';
import { parseLock, restrictsYoutube, type Lock } from '../src/shared/lock';
import { isYoutube, withRestrictedMode } from '../src/shared/privacy';
import { isSameVideo, parseTabs, tabsToKeep, worthKeeping } from '../src/shared/tabs';

describe('a page with nothing behind it', () => {
  const styled = (html: string, body: string): boolean => {
    document.documentElement.setAttribute('style', html);
    document.body.setAttribute('style', body);
    return isBare(document);
  };
  it('is one whose root and body are both clear', () => {
    expect(styled('', '')).toBe(true);
    expect(styled('background-color: rgba(9, 9, 9, 0)', 'color: red')).toBe(true);
  });
  it('is not one that paints either, with a colour or a picture', () => {
    expect(styled('background-color: #fff', '')).toBe(false);
    expect(styled('', 'background-color: rgba(0, 0, 0, 0.5)')).toBe(false);
    expect(styled('', 'background-image: linear-gradient(red, blue)')).toBe(false);
  });
});

describe('the place in a video', () => {
  it('is kept in whole seconds, with the length it is known again by', () => {
    expect(worthKeeping(63.9, 599.6)).toEqual({ at: 63, length: 600 });
  });
  it('is not kept at either end, for a stream with no end, or for nonsense', () => {
    for (const [at, length] of [
      [9, 600],
      [591, 600],
      [63, Infinity],
      [NaN, 600],
      ['63', 600],
      [63, 1e9],
      [undefined, undefined],
    ])
      expect(worthKeeping(at, length)).toBeNull();
  });
  it('belongs to a video of the same length, so not to an advertisement before it', () => {
    expect(isSameVideo({ at: 63, length: 600 }, 601.2)).toBe(true);
    expect(isSameVideo({ at: 63, length: 600 }, 30)).toBe(false);
    expect(isSameVideo({ at: 63, length: 600 }, NaN)).toBe(false);
  });
  it('goes to the file and back with its tab, and the one tab in front is marked', () => {
    const tabs = [
      { url: 'https://a.example/', title: 'A' },
      { url: 'https://b.example/', title: 'B', front: true as const, video: { at: 63, length: 600 } },
    ];
    expect(parseTabs(JSON.parse(JSON.stringify(tabsToKeep(tabs))))).toEqual(tabs);
  });
  it('is dropped from a file that has it wrong, and the tab stays', () => {
    const url = 'https://a.example/';
    for (const video of [7, null, {}, { at: 5, length: 600 }, { at: '63', length: 600 }])
      expect(parseTabs({ tabs: [{ url, title: 'A', front: 'yes', video }] })).toEqual([{ url, title: 'A' }]);
  });
});

describe('going on with a video', () => {
  const place = { at: 63, length: 600 };
  let video: { currentTime: number; duration: number; paused: boolean; seeking: boolean; readyState: number };
  let goTo: ReturnType<typeof vi.fn>;
  let toast: ReturnType<typeof vi.fn>;
  let busy: boolean;
  beforeEach(() => {
    vi.useFakeTimers();
    busy = false;
    video = { currentTime: 1, duration: 600, paused: false, seeking: false, readyState: 4 };
    goTo = vi.fn(async () => true);
    toast = vi.fn();
    carryOn(
      {
        doc: { hidden: false },
        view: window,
        mainVideo: () => video,
        scrubbing: () => busy,
        goTo,
        overlay: { toast },
      } as unknown as LayerCore,
      place,
    );
  });
  afterEach(() => vi.useRealTimers());

  it('asks the site once, when the video has run a little, and says so', async () => {
    await vi.advanceTimersByTimeAsync(1000);
    expect(goTo).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goTo).toHaveBeenCalledTimes(1);
    expect(goTo).toHaveBeenCalledWith(video, 63);
    expect(toast).toHaveBeenCalledWith('Carrying on at 1:03');
  });
  it('says nothing when the site did not go there', async () => {
    goTo.mockResolvedValue(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(goTo).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });
  it('waits out an advertisement', async () => {
    video.duration = 30;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(goTo).not.toHaveBeenCalled();
    video.duration = 600;
    await vi.advanceTimersByTimeAsync(5000);
    expect(goTo).toHaveBeenCalledTimes(1);
  });
  it('leaves a video that the site has taken there itself', async () => {
    video.currentTime = 60;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goTo).not.toHaveBeenCalled();
  });
  it('gives up for good once the person has skipped, or after three minutes', async () => {
    busy = true;
    await vi.advanceTimersByTimeAsync(1000);
    busy = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goTo).not.toHaveBeenCalled();
  });
  it('gives up after three minutes of nothing playing', async () => {
    video.paused = true;
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    video.paused = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goTo).not.toHaveBeenCalled();
  });
});

describe("the pictures in a page's text", () => {
  it('are found however the site writes them', () => {
    const html = `<head><LINK REL="shortcut icon" href='/a.png'><link href=/b.png sizes=192x192 rel=icon>
      <link rel="apple-touch-icon"
        href="https://cdn.example/c.png?x=1&amp;y=2"><link rel="stylesheet" href="/no.css"></head>`;
    expect(iconLinksIn(html, 'https://film.example/home').map((x) => x.href)).toEqual([
      'https://film.example/a.png',
      'https://film.example/b.png',
      'https://cdn.example/c.png?x=1&y=2',
    ]);
  });
  it('are none for a page without them, and only ever web addresses', () => {
    expect(iconLinksIn('', 'https://film.example/')).toEqual([]);
    expect(
      iconLinksIn('<link rel=icon href="file:///etc/passwd"><link rel=icon href="http://[">', 'https://a.example/'),
    ).toEqual([]);
  });
  it('are searched for quickly in a page made to be slow', () => {
    const before = performance.now();
    iconLinksIn('<link '.repeat(100_000) + '<link rel="' + ' '.repeat(100_000), 'https://a.example/');
    expect(performance.now() - before).toBeLessThan(2000);
  });
});

describe("YouTube's Restricted Mode", () => {
  const lock = (more: Partial<Lock>): Lock => ({
    salt: 'ab'.repeat(16),
    hash: 'cd'.repeat(32),
    homeOnly: false,
    ...more,
  });
  it("goes with the lock's own limit unless the person chose otherwise, and ends with the PIN", () => {
    expect(restrictsYoutube(null, false)).toBe(false);
    expect(restrictsYoutube(lock({}), false)).toBe(false);
    expect(restrictsYoutube(lock({ homeOnly: true }), false)).toBe(true);
    expect(restrictsYoutube(lock({ homeOnly: true, youtube: false }), false)).toBe(false);
    expect(restrictsYoutube(lock({ youtube: true }), false)).toBe(true);
    expect(restrictsYoutube(lock({ homeOnly: true, youtube: true }), true)).toBe(false);
  });
  it('is kept in the file as chosen, and as not chosen', () => {
    for (const kept of [lock({}), lock({ youtube: false }), lock({ youtube: true })])
      expect(parseLock(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    expect(parseLock({ ...lock({}), youtube: 'no' })).toEqual(lock({}));
  });
  it('is asked of the names Google lists, and of nobody else', () => {
    for (const host of [
      'www.youtube.com',
      'm.youtube.com',
      'youtubei.googleapis.com',
      'youtube.googleapis.com',
      'www.youtube-nocookie.com',
    ])
      expect(isYoutube(`https://${host}/watch?v=1`)).toBe(true);
    for (const url of [
      'https://www.youtube.com.evil.example/',
      'https://evil.example/www.youtube.com',
      'https://www.google.com/',
      'nonsense',
    ])
      expect(isYoutube(url)).toBe(false);
  });
  it('replaces what a page says about it itself, and passes the rest on', () => {
    expect(withRestrictedMode({ Accept: '*/*', 'youtube-restrict': 'none' })).toEqual({
      Accept: '*/*',
      'YouTube-Restrict': 'Strict',
    });
  });
  it('is put on by the session only while it is wanted', () => {
    let hook: (d: object, done: (r: { requestHeaders: object }) => void) => void = () => undefined;
    let on = true;
    const ses = { webRequest: { onBeforeSendHeaders: (_f: unknown, h: typeof hook) => (hook = h) } };
    privacySignals(ses as unknown as Electron.Session, false, undefined, () => on);
    const sent = (url: string): object => {
      let out = {};
      hook({ url, requestHeaders: { Accept: '*/*' } }, (r) => (out = r.requestHeaders));
      return out;
    };
    expect(sent('https://www.youtube.com/')).toHaveProperty('YouTube-Restrict', 'Strict');
    expect(sent('https://news.example/')).toEqual({ Accept: '*/*' });
    on = false;
    expect(sent('https://www.youtube.com/')).toEqual({ Accept: '*/*' });
  });
});
