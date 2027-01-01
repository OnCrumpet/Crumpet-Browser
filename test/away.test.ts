// What the browser does when its window loses the keys, on a TV with Crumpet
// OS, where it can be a small picture over another app: the real part, with a
// window that is made up.
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Core } from '../src/main/browser/core';

vi.mock('electron', () => ({
  screen: { getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) },
}));
const { createAway } = await import('../src/main/browser/away');

const large = { x: 0, y: 0, width: 1920, height: 1080 };
const corner = { x: 1301, y: 713, width: 576, height: 324 };

function browser() {
  const did: string[] = [];
  const now = { bounds: large, focused: true, minimized: false, kept: null as object | null, seen: true };
  const win = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    isVisible: () => true,
    isMinimized: () => now.minimized,
    isFocused: () => now.focused,
    isFullScreen: () => true,
    getBounds: () => now.bounds,
    minimize: () => {
      now.minimized = true;
      did.push('minimised');
      win.emit('minimize');
    },
  });
  const core = {
    win,
    surface: 'page',
    active: () => ({ isDestroyed: () => false, focus: () => did.push('keys to what is in front') }),
    eachPage: () => undefined,
    tellFront: () => undefined,
    freezeSoon: () => did.push('frozen'),
    thaw: () => did.push('awake'),
    // Nothing is small over another page in here, unless a test says so (small-page.ts).
    smallPage: () => now.kept,
    smallSeen: (seen: boolean) => void (now.seen = seen),
    windowIsSmall: () => did.push('told that it is small'),
    page: {
      isDestroyed: () => false,
      send: () => did.push('paused'),
      setAudioMuted: (on: boolean) => did.push(on ? 'silent' : 'heard'),
    },
  } as unknown as Core;
  Object.assign(core, createAway(core));
  return {
    core,
    /** What it did since the last time this was asked. */
    did: () => did.splice(0),
    size: (bounds: typeof large) => {
      now.bounds = bounds;
      win.emit('resize');
    },
    keys: (on: boolean) => {
      now.focused = on;
      win.emit(on ? 'focus' : 'blur');
    },
    wake: () => {
      now.minimized = false;
      win.emit('restore');
    },
    /** A page is shown small over the one in front. */
    keeps: () => {
      now.kept = {};
    },
    wait: (ms: number) => vi.advanceTimersByTime(ms),
  };
}

describe('losing the keys to another app on a TV with Crumpet OS', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('XDG_SESSION_DESKTOP', 'crumpet-bigscreen');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('pauses, goes silent and leaves the screen when it is large', () => {
    const b = browser();
    b.keys(false);
    b.wait(1000);
    expect(b.did()).toEqual(expect.arrayContaining(['paused', 'silent', 'minimised']));
  });
  it('goes on as a small picture, and lets the other app keep the keys', () => {
    const b = browser();
    b.size(corner);
    b.keys(false);
    b.wait(5000);
    const did = b.did();
    for (const not of ['paused', 'silent', 'frozen', 'minimised']) expect(did).not.toContain(not);
    expect(b.core.besideAnother()).toBe(true);
    b.did();
    b.keys(true);
    expect(b.core.besideAnother()).toBe(false);
    // What came in front while it was small was not given the keys then.
    expect(b.did()).toContain('keys to what is in front');
  });
  it('goes on when it changes places, though the keys come later than the size', () => {
    const b = browser();
    b.size(corner);
    b.keys(false);
    b.did();
    b.size(large);
    b.wait(5900);
    b.keys(true);
    b.wait(5000);
    expect(b.did()).not.toContain('paused');
    expect(b.core.windowAway).toBe(false);
  });
  it('stops when it is large again and another app covers it', () => {
    const b = browser();
    b.size(corner);
    b.keys(false);
    b.did();
    b.size(large);
    b.wait(8000);
    expect(b.did()).toEqual(expect.arrayContaining(['paused', 'silent', 'minimised']));
  });
  it('wakes as a small picture after it left the screen, and still stops after that', () => {
    const b = browser();
    b.keys(false);
    b.wait(1000);
    b.did();
    // The size is there before the window says that it is back.
    b.size(corner);
    b.wake();
    b.keys(true);
    b.keys(false);
    b.wait(8000);
    const did = b.did();
    expect(did).toEqual(expect.arrayContaining(['awake', 'heard']));
    expect(did).not.toContain('silent');
    b.size(large);
    b.wait(8000);
    expect(b.did()).toEqual(expect.arrayContaining(['paused', 'silent']));
  });
  it('waits to be made small when a page is small in it, and leaves the screen if nobody does', () => {
    const b = browser();
    b.keeps();
    b.keys(false);
    b.wait(3000);
    expect(b.did()).not.toContain('minimised');
    b.size(corner);
    b.wait(9000);
    const did = b.did();
    expect(did).toContain('told that it is small');
    expect(did).not.toContain('minimised');
    const alone = browser();
    alone.keeps();
    alone.keys(false);
    alone.wait(8000);
    expect(alone.did()).toEqual(expect.arrayContaining(['paused', 'silent', 'minimised']));
  });
  it('stops on every other desktop, whatever its size', () => {
    vi.stubEnv('XDG_SESSION_DESKTOP', 'KDE');
    const b = browser();
    b.size(corner);
    b.keys(false);
    b.wait(1000);
    expect(b.did()).toEqual(expect.arrayContaining(['paused', 'silent']));
  });
});
