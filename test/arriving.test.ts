// @vitest-environment jsdom
// Coming to a page: a site that changes its address without loading anything
// leaves no highlight where the old page had it, and a profile's starting
// place gets the highlight without a key press.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Layer } from '../src/layer/index';
import { startLayer } from '../src/layer/index';
import { genericRules } from '../src/layer/profile/rules';
import { FOCUS_ATTR } from '../src/layer/spatial/navigator';

/** The browser's Navigation API, which jsdom does not have: only what the layer listens to. */
class MadeUpNavigation extends EventTarget {
  currentEntry = { key: 'first', url: 'https://film.test/browse' };
  go(url: string, navigationType: string, key = url): void {
    const from = this.currentEntry;
    this.currentEntry = { key, url };
    this.dispatchEvent(Object.assign(new Event('currententrychange'), { navigationType, from }));
  }
}

const box = (id: string, rect: string, words = id, tag = 'a'): string =>
  `<${tag} id="${id}" href="#${id}" data-rect="${rect}">${words}</${tag}>`;
const MENU = `<nav style="position:fixed" data-rect="0,0,1000,40">${box('menu', '0,0,120,30')}</nav>`;
const LIST = `${MENU}${box('film1', '40,300,200,110')}${box('film2', '260,300,200,110')}`;
/** A title's page: a logo first, Play below it, and a card where the film's card was in the list. */
const title = (play: boolean): string =>
  `${MENU}${box('logo', '40,60,400,40')}${play ? box('play', '40,200,200,50') : ''}${box('related', '260,300,200,110')}`;

let navigation: MadeUpNavigation;
let layer: Layer;
const on = (): string | null => document.querySelector(`[${FOCUS_ATTR}]`)?.id ?? null;
const press = (dir: 'up' | 'down' | 'left' | 'right'): void => layer.dispatch({ type: 'move', dir });
const start = (html: string, initial: string | null = '#play', dismiss: string[] = []): void => {
  document.body.innerHTML = html;
  layer = startLayer({
    doc: document,
    options: { dev: false, automation: true },
    rules: { ...genericRules(), generic: false, initial, selectors: { ...genericRules().selectors, dismiss } },
    send: () => undefined,
  });
};
/** From the list, onto the second film, and OK: the address changes, then the page. */
const openFilm = (html: string): void => {
  press('down');
  press('right');
  expect(on()).toBe('film2');
  navigation.go('https://film.test/title/2', 'push');
  document.body.innerHTML = html;
};

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const [left = 0, top = 0, width = 0, height = 0] = (this.getAttribute('data-rect') ?? '').split(',').map(Number);
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
  };
  window.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true });
  navigation = new MadeUpNavigation();
  Object.defineProperty(window, 'navigation', { value: navigation, configurable: true });
});
afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  vi.useRealTimers();
});

describe('arriving on a page', () => {
  it('puts the highlight on Play once it is there, with no key pressed', () => {
    start(LIST);
    openFilm(title(false));
    vi.advanceTimersByTime(2000);
    expect(on()).toBeNull();
    document.getElementById('logo')!.insertAdjacentHTML('afterend', box('play', '40,200,200,50'));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
  });

  it('waits for a question across the bottom of the window, which the first press goes to', () => {
    const h = window.innerHeight;
    const words = 'This made-up page asks whether it may remember something about you.';
    const question = `<div id="q" style="position: fixed" data-rect="0,${h / 2},${window.innerWidth},${h / 2}"><p>${words}</p><button id="yes" data-rect="600,${h - 100},140,40">yes</button></div>`;
    const original = document.elementFromPoint;
    document.elementFromPoint = (_x, y) => (y >= h / 2 ? document.getElementById('q') : null);
    start(title(true));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
    // It is often drawn after the page.
    document.body.insertAdjacentHTML('beforeend', question);
    vi.advanceTimersByTime(1000);
    expect(on()).toBeNull();
    press('down');
    expect(on()).toBe('yes');
    document.elementFromPoint = original;
  });

  it('does so on a page that was loaded too', () => {
    start(title(true));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
  });

  it('with no such button, the first press goes to the top of the new page, not to what lies where the old card was', () => {
    start(LIST, null);
    openFilm(title(false));
    press('down');
    expect(on()).toBe('logo');
  });

  it('leaves the highlight alone once the person has pressed a key', () => {
    start(LIST);
    openFilm(title(false));
    press('down');
    expect(on()).toBe('logo');
    document.getElementById('logo')!.insertAdjacentHTML('afterend', box('play', '40,200,200,50'));
    vi.advanceTimersByTime(3000);
    expect(on()).toBe('logo');
  });

  it('notices an element used again for something else', () => {
    start(LIST);
    press('down');
    press('right');
    navigation.go('https://film.test/title/2', 'push');
    document.getElementById('film2')!.textContent = 'another film';
    document.body.insertAdjacentHTML('beforeend', box('play', '40,200,200,50'));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
  });

  const notice = (top: number, width = 1000): string =>
    `<div id="notice" style="position:fixed" data-rect="0,${top},${width},90">${box('x', `940,${top + 20},40,40`, 'x', 'button')}</div>`;
  const bottom = (): number => window.innerHeight - 90;

  it('goes to the X of a notice the profile knows, before the starting place', () => {
    start(title(true) + notice(bottom()), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('x');
  });

  it('goes to that X too when the notice comes later, once it is wholly on the screen', () => {
    start(title(true), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
    document.body.insertAdjacentHTML('beforeend', notice(window.innerHeight - 30));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
    document.getElementById('notice')!.outerHTML = notice(bottom());
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('x');
  });

  it('does not go to it once a key has been pressed, nor for a small panel in a corner', () => {
    start(title(true), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    press('up');
    const was = on();
    document.body.insertAdjacentHTML('beforeend', notice(bottom()));
    vi.advanceTimersByTime(3000);
    expect(on()).toBe(was);
    window.dispatchEvent(new Event('pagehide'));
    start(title(true) + notice(bottom(), 300), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
  });

  it('once Back has closed the notice, the next press goes to the starting place', () => {
    start(title(true) + notice(bottom()), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('x');
    // Closed as sites do it: hidden, and still in the page.
    document.getElementById('x')!.addEventListener('click', () => {
      document.getElementById('notice')!.style.display = 'none';
      document.getElementById('x')!.setAttribute('data-rect', '0,0,0,0');
    });
    layer.dispatch({ type: 'back' });
    press('up');
    expect(on()).toBe('play');
  });

  it('goes to the same X only once, not again on the next page', () => {
    start(LIST + notice(bottom()), '#play', ['#x']);
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('x');
    press('up');
    navigation.go('https://film.test/title/2', 'push');
    document.getElementById('film1')!.remove();
    document.getElementById('film2')!.outerHTML = box('play', '40,200,200,50');
    vi.advanceTimersByTime(3000);
    expect(on()).toBe('play');
  });

  it('keeps the highlight on what both pages have', () => {
    start(LIST);
    press('up');
    expect(on()).toBe('menu');
    navigation.go('https://film.test/title/2', 'push');
    document.body.insertAdjacentHTML('beforeend', box('play', '40,200,200,50'));
    vi.advanceTimersByTime(3000);
    expect(on()).toBe('menu');
  });

  it('carries on from the old place when only the query changes', () => {
    start(LIST);
    press('down');
    press('right');
    navigation.go('https://film.test/browse?sort=new', 'push');
    document.body.innerHTML = title(false);
    press('down');
    expect(on()).toBe('related');
  });

  it('after Back, carries on from the card that was opened, and does not move by itself', () => {
    start(LIST);
    openFilm(title(true));
    vi.advanceTimersByTime(1000);
    expect(on()).toBe('play');
    navigation.go('https://film.test/browse', 'traverse', 'first');
    document.body.innerHTML = LIST + box('film3', '480,300,200,110');
    vi.advanceTimersByTime(3000);
    expect(on()).toBeNull();
    press('right');
    expect(on()).toBe('film3');
  });

  it('stays away while a text field has the cursor, and for a mouse', () => {
    start(LIST);
    openFilm(`${title(true)}<input id="field" data-rect="500,0,200,30">`);
    document.getElementById('field')!.focus();
    vi.advanceTimersByTime(3000);
    expect(on()).not.toBe('play');
    window.dispatchEvent(new Event('pagehide'));
    document.documentElement.classList.remove('longboard-no-pointer');
    start(LIST);
    window.dispatchEvent(new MouseEvent('mousedown'));
    navigation.go('https://film.test/title/2', 'push');
    document.body.innerHTML = title(true);
    vi.advanceTimersByTime(3000);
    expect(on()).toBeNull();
  });
});
