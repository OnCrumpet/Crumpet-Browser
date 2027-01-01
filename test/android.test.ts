import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { openLine } from '../src/android/line';
import { toPage, toScreens, type NativePort } from '../src/android/native';
import {
  ANDROID_OFFERS,
  androidFetches,
  androidOffers,
  arrivedAt,
  backOnScreens,
  chromeStateFor,
  showingFor,
  startSurface,
  type AndroidModel,
} from '../src/android/screens/decide';
import { offers, PANEL_WIDTH } from '../src/shared/chrome';

const model = (over: Partial<AndroidModel> = {}): AndroidModel => ({
  surface: 'home',
  panel: null,
  page: null,
  recents: [],
  saved: [],
  notOffered: [],
  version: '0.4.4',
  upright: false,
  ...over,
});
const page = {
  url: 'https://example.org/a',
  title: 'A page',
  canGoBack: true,
  canGoForward: false,
  loading: false,
  failed: false,
};

describe('showingFor', () => {
  it('fills the screen with Home, puts a panel beside a page, and leaves a page alone', () => {
    expect(showingFor({ surface: 'home', panel: null })).toBe('home');
    expect(showingFor({ surface: 'home', panel: 'menu' })).toBe('home');
    expect(showingFor({ surface: 'page', panel: 'menu' })).toBe('strip');
    expect(showingFor({ surface: 'page', panel: null })).toBe('page');
  });
});

describe('backOnScreens', () => {
  const at = { surface: 'home' as const, panel: null, typing: false, keyboardUp: false, hasPage: false };
  it('leaves the app from Home with nothing open and no page behind', () => {
    expect(backOnScreens(at)).toBe('leave');
  });
  it('lets the screens close what is open first: the keyboard, typing, a panel, or Home over a page', () => {
    expect(backOnScreens({ ...at, keyboardUp: true })).toBe('layer');
    expect(backOnScreens({ ...at, typing: true })).toBe('layer');
    expect(backOnScreens({ ...at, panel: 'menu' })).toBe('layer');
    expect(backOnScreens({ ...at, hasPage: true })).toBe('layer');
    expect(backOnScreens({ ...at, surface: 'page', hasPage: true })).toBe('layer');
  });
});

describe('chromeStateFor', () => {
  it('says what the Android shell offers, so the menu shows nothing it cannot do', () => {
    const s = chromeStateFor(model());
    expect(offers(s, 'reload')).toBe(true);
    expect(offers(s, 'settings')).toBe(false);
    expect(offers(s, 'pointer')).toBe(false);
    expect(ANDROID_OFFERS.every(androidOffers)).toBe(true);
    // A state without the field is the desktop's, which does everything.
    const { shell: _shell, ...desktop } = s;
    expect(offers(desktop, 'settings')).toBe(true);
  });
  it('describes the page in front, and whether it is kept on Home', () => {
    const s = chromeStateFor(model({ surface: 'page', page, saved: [{ url: page.url, title: 'A page' }] }));
    expect(s.page).toMatchObject({ site: 'example.org', title: 'A page', canGoBack: true, secure: true, saved: true });
    expect(chromeStateFor(model({ page: { ...page, url: 'http://example.org/' } })).page?.secure).toBe(false);
  });
  it('says how much of the screen a panel has: a strip on a TV, all of an upright phone', () => {
    expect(chromeStateFor(model()).stripShare).toBe(PANEL_WIDTH);
    expect(chromeStateFor(model({ upright: true })).stripShare).toBe(1);
  });
  it('has no page for an address that is not a website', () => {
    expect(chromeStateFor(model({ page: { ...page, url: 'about:blank' } })).page).toBeNull();
  });
  it("draws Home's tiles from what is kept", () => {
    const s = chromeStateFor(model({ recents: [{ url: page.url, title: 'A page', at: 1 }] }));
    expect(s.home.recents).toEqual([{ url: page.url, title: 'A page', at: 1, profile: null, icon: null }]);
  });
});

describe('messages from the app', () => {
  it('passes the few a website layer takes, checked', () => {
    expect(toPage({ do: 'back' })).toEqual({ do: 'back' });
    expect(toPage({ do: 'front', on: false })).toEqual({ do: 'front', on: false });
    expect(toPage({ do: 'notice', text: 'x'.repeat(500) })).toEqual({ do: 'notice', text: 'x'.repeat(200) });
    expect(toPage({ do: 'action', action: { type: 'seek', seconds: 9999 } })).toEqual({
      do: 'action',
      action: { type: 'seek', seconds: 600 },
    });
    expect(toPage({ do: 'action', action: { type: 'search' } })).toEqual({ do: 'action', action: { type: 'search' } });
  });
  it('drops anything else', () => {
    expect(toPage(null)).toBeNull();
    expect(toPage({ do: 'eval', code: '1' })).toBeNull();
    expect(toPage({ do: 'action', action: { type: 'exit' } })).toBeNull();
    expect(toPage({ do: 'front', on: 'yes' })).toBeNull();
  });
  it('lets the screens open only websites, and hear only Back, Menu and quitting from a page', () => {
    expect(toScreens({ do: 'open', url: 'https://example.org/' })).toEqual({ do: 'open', url: 'https://example.org/' });
    expect(toScreens({ do: 'open', url: 'javascript:alert(1)' })).toBeNull();
    expect(toScreens({ do: 'layer', msg: { kind: 'back' } })).toEqual({ do: 'layer', msg: { kind: 'back' } });
    expect(toScreens({ do: 'layer', msg: { kind: 'typeText', text: 'a' } })).toBeNull();
    expect(toScreens({ do: 'key', what: 'menu' })).toEqual({ do: 'key', what: 'menu' });
    expect(toScreens({ do: 'page', page: { url: 'https://example.org/', title: 3 } })).toEqual({
      do: 'page',
      page: {
        url: 'https://example.org/',
        title: '',
        canGoBack: false,
        canGoForward: false,
        loading: false,
        failed: false,
      },
    });
  });
});

describe("the layer's line to the app", () => {
  /** A page's window, and an app that notes each line opened to it. */
  const setting = () => {
    const heard: Record<string, (e: { persisted: boolean }) => void> = {};
    const view = {
      addEventListener: (type: string, listener: (e: { persisted: boolean }) => void) => void (heard[type] = listener),
    } as unknown as Parameters<typeof openLine>[0];
    const lines: { open: boolean; said: unknown[]; tell: (msg: unknown) => void }[] = [];
    const connect = (): NativePort => {
      const line = { open: true, said: [] as unknown[], tell: (_: unknown): void => undefined };
      lines.push(line);
      return {
        postMessage: (msg) => {
          if (!line.open) throw new Error('Attempt to postMessage on disconnected port');
          line.said.push(msg);
        },
        onMessage: { addListener: (listener) => void (line.tell = listener) },
        onDisconnect: { addListener: () => undefined },
        disconnect: () => void (line.open = false),
      };
    };
    const happens = (type: string, persisted: boolean): void => heard[type]?.({ persisted });
    return { happens, view, lines, connect };
  };

  it('is closed as the page is left and opened again when the engine brings the page back', () => {
    const { happens, view, lines, connect } = setting();
    const hear = vi.fn();
    const line = openLine(view, connect, hear);
    happens('pageshow', false);
    expect(lines).toHaveLength(1);
    happens('pagehide', true);
    expect(lines[0]?.open).toBe(false);
    // Nothing the layer says while the page is away may end it.
    expect(() => line?.send({ kind: 'back' })).not.toThrow();
    happens('pageshow', true);
    expect(lines.map((l) => l.open)).toEqual([false, true]);
    lines[1]?.tell({ do: 'back' });
    expect(hear).toHaveBeenCalledWith({ do: 'back' });
    line?.send({ kind: 'menu' });
    expect(lines[1]?.said).toEqual([{ kind: 'menu' }]);
  });
  it('says again that a video plays, which the app forgets with the line', () => {
    const { happens, view, lines, connect } = setting();
    const line = openLine(view, connect, () => undefined);
    line?.send({ kind: 'playback', playing: true });
    happens('pagehide', true);
    happens('pageshow', true);
    expect(lines[1]?.said).toEqual([{ kind: 'playback', playing: true }]);
  });
  it('is none where the app gives none', () => {
    expect(
      openLine(
        setting().view,
        () => null,
        () => undefined,
      ),
    ).toBeNull();
  });
});

describe('coming back, and addresses that fail', () => {
  it('starts on Home, or on the website the app says is in front', () => {
    expect(startSurface('')).toBe('home');
    expect(startSurface('#page')).toBe('page');
    expect(startSurface('#settings')).toBe('home');
  });
  it('keeps an address on Home once it has opened, not when it failed', () => {
    expect(arrivedAt(null, page)).toBe(true);
    expect(arrivedAt(page, { ...page, title: 'Another title' })).toBe(false);
    expect(arrivedAt(null, { ...page, failed: true })).toBe(false);
    expect(arrivedAt({ ...page, failed: true }, page)).toBe(true);
    expect(arrivedAt(null, { ...page, url: 'about:blank' })).toBe(false);
  });
  it('hears from the app that an address failed', () => {
    expect(toScreens({ do: 'page', page: { ...page, failed: true } })).toEqual({
      do: 'page',
      page: { ...page, failed: true },
    });
  });
});

describe('what the app declares and says of itself', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const app = 'android/app/src/main/';
  it('answers Back itself on Android 13, 14 and 15 too, which need to be told so', () => {
    expect(read(`${app}AndroidManifest.xml`)).toMatch(/<application[^>]*android:enableOnBackInvokedCallback="true"/);
  });
  it('keeps the page when the size of the letters or the language changes', () => {
    const kept = /android:configChanges="([^"]+)"/.exec(read(`${app}AndroidManifest.xml`))?.[1]?.split('|');
    expect(kept).toEqual(expect.arrayContaining(['fontScale', 'fontWeightAdjustment', 'locale', 'layoutDirection']));
  });
  it('asks Android for the network and nothing else', () => {
    const asked = [
      ...read(`${app}AndroidManifest.xml`).matchAll(/<uses-permission android:name="android\.permission\.(\w+)"/g),
    ];
    expect(asked.map((m) => m[1])).toEqual(['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_LOCAL_NETWORK']);
  });
  it('says that the engine asks Mozilla for lists, and switches off what it says is off', () => {
    expect(androidFetches()).toContain('Mozilla');
    expect(androidFetches()).not.toMatch(/^Nothing/);
    const engine = read(`${app}java/io/github/oncrumpet/browser/Engine.kt`);
    expect(engine).toContain('"browser.safebrowsing.update.enabled"');
    expect(engine).toContain('"network.connectivity-service.enabled"');
    expect(read('PRIVACY.md')).toMatch(/## On Android/);
  });
});
