// @vitest-environment jsdom
// Back with the on-screen keyboard up, in the layer that drives websites and
// Crumpet Browser's own screens: it puts the keyboard away and does nothing
// else, whatever else is open and whoever asked for Back.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessage, LayerOptions } from '../src/shared/actions';
import { startLayer } from '../src/layer/index';
import { genericRules } from '../src/layer/profile/rules';

// A layer's timers run for as long as its page. Here they are stopped with the
// tests: one that went off after jsdom had gone failed the run now and then.
const timers: number[] = [];
afterAll(() => timers.forEach((t) => window.clearInterval(t)));

beforeAll(() => {
  const every = window.setInterval.bind(window) as (...args: unknown[]) => number;
  window.setInterval = ((...args: unknown[]) => {
    const t = every(...args);
    timers.push(t);
    return t;
  }) as typeof window.setInterval;
  // jsdom lays nothing out: every element is given a box on the screen, so the highlight can go to it.
  Element.prototype.getBoundingClientRect = function (): DOMRect {
    return { left: 10, top: 10, right: 210, bottom: 50, width: 200, height: 40, x: 10, y: 10, toJSON: () => ({}) };
  };
  window.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  // No game controller.
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true });
});
// The layer looks at the page every so often for as long as it is there. On the real
// clock it went on looking after the last test, when the made-up page was already gone.
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A layer on a page made of `html`; `hooks` as one of Crumpet Browser's own screens has them. */
function start(html: string, screen = false, options: Partial<LayerOptions> = {}) {
  document.body.innerHTML = html;
  const sent: BridgeMessage[] = [];
  const back = vi.fn(() => true);
  const layer = startLayer({
    doc: document,
    options: { dev: false, automation: true, ...options },
    rules: { ...genericRules(), generic: !screen },
    send: (m) => sent.push(m),
    ...(screen ? { hooks: { back } } : {}),
  });
  /** What was said to the shell after the keyboard came up (but that a key was pressed and the mouse was not). */
  const since = (): BridgeMessage[] => {
    let from = 0;
    sent.forEach((m, i) => {
      if (m.kind === 'keyboard' && m.up) from = i + 1;
    });
    return sent.slice(from).filter((m) => m.kind !== 'pointerAway');
  };
  return { layer, sent, back, since };
}

const kinds = (list: BridgeMessage[]): string[] => list.map((m) => m.kind);

describe('Back with the keyboard up', () => {
  it("on one of Crumpet Browser's own screens (Home's address field, a field in Settings), only puts it away", () => {
    const { layer, back, since } = start('<input id="address" type="text"><button id="b">B</button>', true);
    const field = document.getElementById('address')!;
    layer.typeIn(field);
    layer.dispatch({ type: 'back' });
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
    expect(back).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    // The second Back leaves the field; the next is the screen's.
    layer.dispatch({ type: 'back' });
    expect(document.activeElement).not.toBe(field);
    layer.dispatch({ type: 'back' });
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('on a page, only puts it away; with the keyboard gone, Back leaves the field and then goes back', () => {
    const { layer, sent, since } = start('<input id="name" type="text" value="a">');
    const field = document.getElementById('name')!;
    layer.typeIn(field);
    layer.dispatch({ type: 'back' });
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
    expect(document.activeElement).toBe(field);
    layer.dispatch({ type: 'back' });
    expect(document.activeElement).not.toBe(field);
    expect(kinds(sent)).not.toContain('back');
    layer.dispatch({ type: 'back' });
    expect(kinds(sent)).toContain('back');
  });

  it('in an empty search box, also tells the site Escape, once', () => {
    const { layer, since } = start('<input id="q" type="search">');
    layer.typeIn(document.getElementById('q')!);
    layer.dispatch({ type: 'back' });
    expect(since()).toEqual([
      { kind: 'keyboard', up: false },
      { kind: 'playerKey', key: 'close' },
    ]);
  });

  it('in a search box with something typed, only puts it away', () => {
    const { layer, since } = start('<input id="q" type="search" value="films">');
    layer.typeIn(document.getElementById('q')!);
    layer.dispatch({ type: 'back' });
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
  });

  it('while pointer mode is still on under it, does not go back through the pointer', () => {
    const { layer, sent, since } = start('<input id="name" type="text">');
    // Pointer mode is on; the keyboard comes up and asks the shell to end it, which has not answered yet.
    layer.pointer({ x: 20, y: 20 });
    layer.typeIn(document.getElementById('name')!);
    expect(sent).toContainEqual({ kind: 'pointerOff' });
    layer.dispatch({ type: 'back' });
    expect(kinds(since())).not.toContain('pointerBack');
    expect(since()).toContainEqual({ kind: 'keyboard', up: false });
  });

  it("asked for by the shell (pointer mode's Back), only puts it away", () => {
    const { layer, sent, since } = start('<input id="name" type="text">');
    const field = document.getElementById('name')!;
    layer.typeIn(field);
    layer.back();
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
    expect(document.activeElement).toBe(field);
    layer.back();
    layer.back();
    expect(kinds(sent)).toContain('back');
  });

  it('for a field in a frame, only puts it away, and gives the frame its keys back', () => {
    const { layer, sent, since } = start('<iframe id="f"></iframe>');
    layer.frameField({ hint: '', top: 0, bottom: 20 });
    expect(sent).toContainEqual({ kind: 'keyboard', up: true, place: { side: 'bottom', scale: 1 } });
    layer.dispatch({ type: 'back' });
    expect(since()).toEqual([{ kind: 'keyboard', up: false }, { kind: 'frameFieldDone' }]);
  });

  it('says so when the keyboard goes to the other edge, to keep off a field that has moved', () => {
    const { layer, sent } = start('<iframe id="f"></iframe>');
    layer.frameField({ hint: '', top: 0, bottom: 20 });
    layer.frameFieldMoved({ top: 1, bottom: 21 });
    layer.frameFieldMoved({ top: window.innerHeight - 60, bottom: window.innerHeight - 40 });
    expect(sent.filter((m) => m.kind === 'keyboard').map((m) => m.place?.side)).toEqual(['bottom', 'top']);
  });

  it('is not needed once another view comes in front (the menu): the keyboard has gone with it', () => {
    const { layer, since } = start('<input id="name" type="text">');
    layer.typeIn(document.getElementById('name')!);
    // The window itself behind another program's: the shell cannot say, and the keyboard stays.
    layer.front(null);
    expect(since()).toEqual([]);
    layer.front(false);
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
  });

  it('tells the shell each time the keyboard comes and goes, once', () => {
    const { layer, sent } = start('<input id="a" type="text"><input id="b" type="text">');
    layer.typeIn(document.getElementById('a')!);
    layer.typeIn(document.getElementById('b')!);
    layer.dispatch({ type: 'back' });
    layer.dispatch({ type: 'back' });
    expect(sent.filter((m) => m.kind === 'keyboard')).toEqual([
      { kind: 'keyboard', up: true, place: { side: 'bottom', scale: 1 } },
      { kind: 'keyboard', up: false },
    ]);
  });
});

describe('the "hide" key', () => {
  /** From "a", where the highlight starts, down to the bottom row and along to its last key; then OK. */
  const pressHide = (layer: ReturnType<typeof start>['layer']): void => {
    for (let i = 0; i < 4; i++) layer.dispatch({ type: 'move', dir: 'down' });
    for (let i = 0; i < 9; i++) layer.dispatch({ type: 'move', dir: 'right' });
    layer.dispatch({ type: 'select' });
  };

  it('puts the keyboard away and leaves the cursor in the field', () => {
    const { layer, since } = start('<input id="name" type="text" value="a">');
    const field = document.getElementById('name')!;
    layer.typeIn(field);
    pressHide(layer);
    expect(since()).toEqual([{ kind: 'keyboard', up: false }]);
    expect(document.activeElement).toBe(field);
  });

  it('does what Back does in an empty search box', () => {
    const { layer, since } = start('<input id="q" type="search">');
    const field = document.getElementById('q')!;
    layer.typeIn(field);
    layer.dispatch({ type: 'back' });
    const byBack = since();
    layer.typeIn(field);
    pressHide(layer);
    expect(since()).toEqual(byBack);
  });

  it('gives a frame its keys back', () => {
    const { layer, since } = start('<iframe id="f"></iframe>');
    layer.frameField({ hint: '', top: 0, bottom: 20 });
    pressHide(layer);
    expect(since()).toEqual([{ kind: 'keyboard', up: false }, { kind: 'frameFieldDone' }]);
  });
});

describe('the "phone" key', () => {
  /** Along the whole bottom row, with OK on every key but the last ("hide"): what was said to the shell. */
  const pressAll = (layer: ReturnType<typeof start>['layer'], sent: BridgeMessage[]): string[] => {
    for (let i = 0; i < 4; i++) layer.dispatch({ type: 'move', dir: 'down' });
    // Past shift and symbols, which change the row.
    for (let i = 0; i < 2; i++) layer.dispatch({ type: 'move', dir: 'right' });
    for (let i = 0; i < 6; i++) {
      layer.dispatch({ type: 'select' });
      layer.dispatch({ type: 'move', dir: 'right' });
    }
    return kinds(sent);
  };

  it('is there for a field on a website and for one in a frame', () => {
    const page = start('<input id="name" type="text">', false, { surface: 'page' });
    page.layer.typeIn(document.getElementById('name')!);
    expect(pressAll(page.layer, page.sent)).toContain('phone');
    const frame = start('<iframe id="f"></iframe>', false, { surface: 'page' });
    frame.layer.frameField({ hint: '', top: 0, bottom: 20 });
    expect(pressAll(frame.layer, frame.sent)).toContain('phone');
  });

  it('is not there where the shell has no typing from a phone (Android)', () => {
    const page = start('<input id="name" type="text">', false, { surface: 'page', noPhone: true });
    page.layer.typeIn(document.getElementById('name')!);
    expect(pressAll(page.layer, page.sent)).not.toContain('phone');
    const frame = start('<iframe id="f"></iframe>', false, { surface: 'page', noPhone: true });
    frame.layer.frameField({ hint: '', top: 0, bottom: 20 });
    expect(pressAll(frame.layer, frame.sent)).not.toContain('phone');
  });
});
