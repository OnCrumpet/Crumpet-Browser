import { describe, expect, it } from 'vitest';
import { toPage, toScreens } from '../src/android/native';
import {
  ANDROID_OFFERS,
  androidOffers,
  backOnScreens,
  chromeStateFor,
  showingFor,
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
const page = { url: 'https://example.org/a', title: 'A page', canGoBack: true, canGoForward: false, loading: false };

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
      page: { url: 'https://example.org/', title: '', canGoBack: false, canGoForward: false, loading: false },
    });
  });
});
