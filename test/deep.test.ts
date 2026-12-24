// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  composedParent,
  deepActiveElement,
  deepClosest,
  deepContains,
  deepQueryAll,
  HOSTS_KEPT_MS,
  pageChanges,
  WHOLE_LOOK_MS,
} from '../src/layer/spatial/deep';
import { SpatialNavigator } from '../src/layer/spatial/navigator';
import { forgetShadowHosts as forgetHosts } from '../src/layer/spatial/deep';
import { beforeEach as beforeEachForget } from 'vitest';

// Pages are rebuilt faster here than the layer's short memory of shadow roots lasts.
beforeEachForget(() => forgetHosts(document));

// A player built the way Steamboat's service builds its own: controls inside
// nested open shadow roots, each real button hidden from assistive technology
// inside a wrapper that carries the role.
function build(): { outer: HTMLElement; play: HTMLElement; mute: HTMLElement } {
  document.body.innerHTML =
    '<a href="#" id="page" data-rect="0,0,100,60">x</a><div id="player" data-rect="0,0,960,540"><x-ui></x-ui></div>';
  const ui = document.querySelector('x-ui')!;
  const outer = ui.attachShadow({ mode: 'open' });
  outer.innerHTML = '<div id="bar"><x-play></x-play><x-mute></x-mute></div>';
  const make = (host: Element, x: number): HTMLElement => {
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<div role="button" data-rect="${x},460,40,40"><button aria-hidden="true" data-rect="${x},460,40,40">x</button></div>`;
    return root.querySelector('[role="button"]')!;
  };
  return {
    outer: ui as HTMLElement,
    play: make(outer.querySelector('x-play')!, 400),
    mute: make(outer.querySelector('x-mute')!, 500),
  };
}

beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const [left = 0, top = 0, width = 0, height = 0] = (this.getAttribute('data-rect') ?? '').split(',').map(Number);
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
  };
  Element.prototype.scrollIntoView = () => undefined;
  window.scrollTo = () => undefined;
});

describe('seeing through open shadow roots', () => {
  it('finds elements in nested roots', () => {
    const { play, mute } = build();
    expect(document.querySelectorAll('[role="button"]')).toHaveLength(0);
    expect(deepQueryAll(document, '[role="button"]')).toEqual([play, mute]);
    expect(deepQueryAll(document.getElementById('player')!, '[role="button"]')).toEqual([play, mute]);
  });

  it('walks out through hosts', () => {
    const { outer, play } = build();
    expect(composedParent(play)?.tagName).toBe('X-PLAY');
    expect(deepClosest(play, '#player')).toBe(document.getElementById('player'));
    expect(deepClosest(play, '#nowhere')).toBeNull();
    expect(deepContains(document.getElementById('player')!, play)).toBe(true);
    expect(deepContains(outer, play)).toBe(true);
    expect(deepContains(play, outer)).toBe(false);
    expect(deepContains(document.getElementById('page')!, play)).toBe(false);
  });

  it('reports the element that really has focus', () => {
    const { play } = build();
    play.tabIndex = 0;
    play.focus();
    expect(document.activeElement?.tagName).toBe('X-UI');
    expect(deepActiveElement(document)).toBe(play);
  });
});

describe('navigation into shadow roots', () => {
  it('offers controls inside them, one per wrapper, and moves between them', () => {
    const { play, mute } = build();
    const nav = new SpatialNavigator(document, { scope: () => document.getElementById('player') });
    expect(nav.candidates()).toEqual([play, mute]);
    nav.focus(play);
    expect(nav.move('right')).toBe(true);
    expect(nav.focused).toBe(mute);
    expect(nav.move('left')).toBe(true);
    expect(nav.focused).toBe(play);
  });

  it('leaves out what a hidden ancestor outside the root hides', () => {
    const { outer } = build();
    outer.setAttribute('aria-hidden', 'true');
    const nav = new SpatialNavigator(document);
    expect(nav.candidates().map((el) => el.id)).toEqual(['page']);
  });
});

describe('shadow roots on a page that changes', () => {
  let now = 0;
  beforeEach(() => {
    now = 1_000_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    document.body.innerHTML = '<p id="first">x</p><p id="last">x</p>';
    forgetHosts(document);
  });
  afterEach(() => vi.restoreAllMocks());
  /** What the page has done is told to the layer a moment after. */
  const told = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  const draw = (el: Element, id: string): void => {
    el.attachShadow({ mode: 'open' }).innerHTML = `<video id="${id}"></video>`;
  };
  const videos = (oldest?: number): string[] => deepQueryAll(document, 'video', oldest).map((el) => el.id);

  it('finds one that is added, at once, wherever in what is added it lies', async () => {
    expect(videos()).toEqual([]);
    const div = document.createElement('div');
    div.innerHTML = '<section><div></div></section>';
    draw(div.querySelector('div')!, 'inside');
    document.body.append(div);
    await told();
    expect(videos()).toEqual(['inside']);
    div.remove();
    await told();
    expect(videos()).toEqual([]);
    // Put back: found again.
    document.body.append(div);
    await told();
    expect(videos()).toEqual(['inside']);
  });

  it('gives them in the order of the page, not in the order they came', async () => {
    const late = document.createElement('div');
    draw(late, 'two');
    document.getElementById('last')!.append(late);
    expect(videos()).toEqual(['two']);
    const early = document.createElement('div');
    draw(early, 'one');
    document.getElementById('first')!.append(early);
    await told();
    expect(videos()).toEqual(['one', 'two']);
  });

  it('finds a component drawn some time after it was put there', async () => {
    document.getElementById('first')!.innerHTML = '<x-there></x-there>';
    expect(videos()).toEqual([]);
    document.getElementById('last')!.innerHTML = '<x-later></x-later>';
    await told();
    expect(videos()).toEqual([]);
    draw(document.querySelector('x-there')!, 'there');
    draw(document.querySelector('x-later')!, 'later');
    now += 500;
    expect(videos()).toEqual(['there', 'later']);
  });

  it('finds a plain element drawn late at the next whole look, which comes sooner for a listing of targets', () => {
    expect(videos()).toEqual([]);
    draw(document.getElementById('first')!, 'plain');
    now += HOSTS_KEPT_MS - 1;
    expect(videos(HOSTS_KEPT_MS)).toEqual([]);
    now += 1;
    expect(videos()).toEqual([]);
    expect(videos(HOSTS_KEPT_MS)).toEqual(['plain']);
    draw(document.getElementById('last')!, 'plainer');
    now += WHOLE_LOOK_MS;
    expect(videos()).toEqual(['plain', 'plainer']);
  });

  it('looks at the whole again, a moment later, when a great deal is added at once', async () => {
    expect(videos()).toEqual([]);
    for (let i = 0; i < 1000; i++) document.body.append(document.createElement('div'));
    draw(document.body.lastElementChild!, 'thousandth');
    await told();
    now += HOSTS_KEPT_MS;
    expect(videos()).toEqual(['thousandth']);
  });

  it('counts what is added and what scrolls, for whoever wants to know that nothing has', async () => {
    videos();
    await told();
    const before = pageChanges(document);
    await told();
    expect(pageChanges(document)).toBe(before);
    document.body.append(document.createElement('div'));
    await told();
    const added = pageChanges(document);
    expect(added).toBeGreaterThan(before);
    document.getElementById('first')!.dispatchEvent(new Event('scroll'));
    expect(pageChanges(document)).toBeGreaterThan(added);
  });
});
