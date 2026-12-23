import { describe, expect, it } from 'vitest';
import type { Action } from '../src/shared/actions';
import { backGoesTo, HeldBack, type BackState } from '../src/shared/keyboard-back';
import { Btn, startPolling } from '../src/layer/input/gamepad';
import { HOLD_TO_LEAVE_MS } from '../src/shared/hold';
import { InjectedKeys, OWN_ESCAPE_LOCATION } from '../src/shared/player-keys';

const nothing: BackState = { keyboard: false, frameField: false, emptySearch: false, pointer: false, list: false };

describe('where Back goes', () => {
  it('with nothing open, to the page', () => {
    expect(backGoesTo(nothing)).toBe('page');
  });

  it('with the keyboard up, to the keyboard', () => {
    expect(backGoesTo({ ...nothing, keyboard: true })).toBe('keyboard');
  });

  it('to the keyboard before pointer mode, which is only on under it until the shell hears', () => {
    expect(backGoesTo({ ...nothing, keyboard: true, pointer: true })).toBe('keyboard');
    expect(backGoesTo({ ...nothing, pointer: true })).toBe('pointer');
  });

  it("to the keyboard before a drop-down's list", () => {
    expect(backGoesTo({ ...nothing, keyboard: true, list: true })).toBe('keyboard');
    expect(backGoesTo({ ...nothing, list: true })).toBe('list');
  });

  it('in an empty search box, to the keyboard and the site is told Escape', () => {
    expect(backGoesTo({ ...nothing, keyboard: true, emptySearch: true })).toBe('keyboardAndEscape');
    expect(backGoesTo({ ...nothing, keyboard: true, emptySearch: true, pointer: true, list: true })).toBe(
      'keyboardAndEscape',
    );
  });

  it('for a field in a frame, to the keyboard only: no Escape the page could not deliver there', () => {
    expect(backGoesTo({ ...nothing, keyboard: true, frameField: true })).toBe('keyboard');
    expect(backGoesTo({ ...nothing, keyboard: true, frameField: true, emptySearch: true })).toBe('keyboard');
  });

  it('an empty search box with the keyboard gone is the page again', () => {
    expect(backGoesTo({ ...nothing, emptySearch: true })).toBe('page');
  });
});

describe('a held Back that put the keyboard away', () => {
  it('drops its repeats and its release, and then nothing more', () => {
    const h = new HeldBack();
    h.closed('Escape');
    expect(h.drops('Escape', false, true)).toBe(true);
    expect(h.drops('Escape', false, true)).toBe(true);
    expect(h.drops('Escape', true, false)).toBe(true);
    expect(h.drops('Escape', false, false)).toBe(false);
    expect(h.drops('Escape', false, true)).toBe(false);
  });

  it('a new press of it is Back again, though its release was never heard', () => {
    const h = new HeldBack();
    h.closed('BrowserBack');
    expect(h.drops('BrowserBack', false, false)).toBe(false);
    expect(h.drops('BrowserBack', false, true)).toBe(false);
  });

  it('a press of another key ends it; another key repeating does not', () => {
    const h = new HeldBack();
    h.closed('Escape');
    expect(h.drops('ArrowDown', false, true)).toBe(false);
    expect(h.drops('Escape', false, true)).toBe(true);
    expect(h.drops('ArrowDown', false, false)).toBe(false);
    expect(h.drops('Escape', false, true)).toBe(false);
  });

  it('nothing is dropped before a Back has put the keyboard away, or after reset', () => {
    const h = new HeldBack();
    expect(h.drops('Escape', false, true)).toBe(false);
    expect(h.drops('Escape', true, false)).toBe(false);
    h.closed('Escape');
    h.reset();
    expect(h.drops('Escape', false, true)).toBe(false);
  });
});

/** A window with one game controller in it, read when the test says, at the time it says. */
function padWindow() {
  let frame: (() => void) | null = null;
  let now = 0;
  const pressed = new Set<number>();
  const view = {
    navigator: {
      getGamepads: () => [
        {
          id: 'a made-up pad',
          index: 0,
          connected: true,
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.has(i) })),
          axes: [0, 0],
        },
      ],
    },
    performance: { now: () => now },
    requestAnimationFrame: (f: () => void) => {
      frame = f;
      return 1;
    },
    setInterval: () => 1,
    clearInterval: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as Window;
  /** Moves the clock on and reads the pad once. */
  const tick = (ms: number): void => {
    now += ms;
    const f = frame;
    frame = null;
    f?.();
  };
  return { view, pressed, tick };
}

describe("a game controller's Back with the keyboard up", () => {
  it('puts the keyboard away once; pointer mode coming back while B is still down does not make its release a Back', () => {
    const { view, pressed, tick } = padWindow();
    const done: Action[] = [];
    let keyboard = true;
    let pointing = false;
    startPolling(
      view,
      () => 'browse',
      (a) => {
        done.push(a);
        // The layer puts the keyboard away; the keyboard was for a field clicked with the pointer, which comes back.
        if (a.type === 'back' && keyboard) {
          keyboard = false;
          pointing = true;
        }
      },
      {},
      { active: () => pointing, held: () => undefined },
      () => true,
      () => keyboard,
    );
    pressed.add(Btn.B);
    tick(16);
    for (let t = 0; t < 10; t++) tick(16);
    pressed.delete(Btn.B);
    tick(16);
    tick(HOLD_TO_LEAVE_MS);
    expect(done).toEqual([{ type: 'back' }]);
    // The next press, in pointer mode, is Back as it always is there (told on its release).
    pressed.add(Btn.B);
    tick(16);
    pressed.delete(Btn.B);
    tick(16);
    expect(done).toEqual([{ type: 'back' }, { type: 'back' }]);
  });

  it('held on a button that repeats, it does not repeat once the keyboard is gone', () => {
    const { view, pressed, tick } = padWindow();
    const done: Action[] = [];
    let keyboard = true;
    startPolling(
      view,
      () => 'browse',
      (a) => {
        done.push(a);
        if (a.type === 'back') keyboard = false;
      },
      // The person gave the left shoulder button, which repeats, the job of Back.
      { [String(Btn.LB)]: 'back' },
      { active: () => false, held: () => undefined },
      () => true,
      () => keyboard,
    );
    pressed.add(Btn.LB);
    for (let t = 0; t < 120; t++) tick(16);
    expect(done).toEqual([{ type: 'back' }]);
    pressed.delete(Btn.LB);
    tick(16);
    pressed.add(Btn.LB);
    tick(16);
    expect(done).toEqual([{ type: 'back' }, { type: 'back' }]);
  });

  it('with no keyboard up, a repeating Back still repeats as it did', () => {
    const { view, pressed, tick } = padWindow();
    const done: Action[] = [];
    startPolling(
      view,
      () => 'browse',
      (a) => done.push(a),
      { [String(Btn.LB)]: 'back' },
      { active: () => false, held: () => undefined },
      () => true,
      () => false,
    );
    pressed.add(Btn.LB);
    for (let t = 0; t < 60; t++) tick(16);
    expect(done.length).toBeGreaterThan(1);
  });
});

describe("the shell's own Escape, which Back sends an empty search box", () => {
  it("is known however late it comes, and the person's Escape is never taken for it", () => {
    const keys = new InjectedKeys();
    keys.expect('Escape', 0);
    // The person's next Back comes before the shell's Escape: it is Back.
    expect(keys.consume('Escape', 300, 0)).toBe(false);
    // The shell's comes long after any time limit: it is still the site's, not a second Back.
    expect(keys.consume('Escape', 60_000, OWN_ESCAPE_LOCATION)).toBe(true);
    // And the person's after it are Back.
    expect(keys.consume('Escape', 60_100, 0)).toBe(false);
  });

  it("in time, it is the site's as before, once asked for or not", () => {
    const keys = new InjectedKeys();
    keys.expect('Escape', 0);
    expect(keys.consume('Escape', 10, OWN_ESCAPE_LOCATION)).toBe(true);
    expect(keys.consume('Escape', 20, OWN_ESCAPE_LOCATION)).toBe(true);
    expect(keys.consume('Escape', 30, 0)).toBe(false);
  });

  it('on a shell that tells its own Escape by time (Android), it is known by time like any other key', () => {
    const keys = new InjectedKeys(1000, true);
    keys.expect('Escape', 0);
    expect(keys.consume('Escape', 300, 0)).toBe(true);
    // Once only, and not once its time is up.
    expect(keys.consume('Escape', 310, 0)).toBe(false);
    keys.expect('Escape', 1000);
    expect(keys.consume('Escape', 2500, 0)).toBe(false);
  });

  it('other keys are still known by time', () => {
    const keys = new InjectedKeys();
    keys.expect('ArrowDown', 0);
    expect(keys.consume('ArrowDown', 500)).toBe(true);
    expect(keys.consume('ArrowDown', 600)).toBe(false);
    keys.expect('ArrowDown', 1000);
    expect(keys.consume('ArrowDown', 2500)).toBe(false);
  });
});
