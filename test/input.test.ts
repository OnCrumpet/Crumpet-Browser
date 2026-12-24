import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { keyToAction, ownRemoteKey } from '../src/layer/input/keys';
import {
  Btn,
  buttonToAction,
  heldButtons,
  REPEAT_DELAY_MS,
  REPEAT_INTERVAL_MS,
  RepeatTracker,
  startPolling,
} from '../src/layer/input/gamepad';

describe('keyToAction', () => {
  it('maps arrows to movement while browsing', () => {
    expect(keyToAction({ key: 'ArrowLeft' }, 'browse')).toEqual({ type: 'move', dir: 'left' });
    expect(keyToAction({ key: 'Enter' }, 'browse')).toEqual({ type: 'select' });
  });

  it('maps left/right to seeking in the player', () => {
    expect(keyToAction({ key: 'ArrowRight' }, 'player')).toEqual({ type: 'seek', seconds: 10 });
    expect(keyToAction({ key: 'Enter' }, 'player')).toEqual({ type: 'playPause' });
    expect(keyToAction({ key: 'ArrowUp' }, 'player')).toEqual({ type: 'move', dir: 'up' });
  });

  it("on a picture that is part of a page: the player's arrows, but OK selects", () => {
    expect(keyToAction({ key: 'ArrowRight' }, 'picture')).toEqual({ type: 'seek', seconds: 10 });
    expect(keyToAction({ key: 'ArrowLeft' }, 'picture')).toEqual({ type: 'seek', seconds: -10 });
    for (const key of ['Enter', ' ', 'Select']) expect(keyToAction({ key }, 'picture')).toEqual({ type: 'select' });
    expect(keyToAction({ key: 'MediaPlayPause' }, 'picture')).toEqual({ type: 'playPause' });
    expect(buttonToAction(Btn.A, 'picture')).toEqual({ type: 'select' });
    expect(buttonToAction(Btn.Right, 'picture')).toEqual({ type: 'seek', seconds: 10 });
  });

  it('takes fast forward and rewind under every name a remote sends them by', () => {
    for (const key of ['MediaFastForward', 'MediaTrackNext', 'MediaSkipForward', 'MediaStepForward'])
      expect(keyToAction({ key }, 'player')).toEqual({ type: 'seek', seconds: 10 });
    for (const key of ['MediaRewind', 'MediaTrackPrevious', 'MediaSkipBackward', 'MediaStepBackward'])
      expect(keyToAction({ key }, 'player')).toEqual({ type: 'seek', seconds: -10 });
    // What a Media Center remote's keyboard receiver types.
    expect(keyToAction({ key: 'F', ctrlKey: true, shiftKey: true }, 'player')).toEqual({ type: 'seek', seconds: 10 });
    expect(keyToAction({ key: 'B', ctrlKey: true, shiftKey: true }, 'player')).toEqual({ type: 'seek', seconds: -10 });
    expect(keyToAction({ key: 'f', ctrlKey: true }, 'player')).toBeNull();
    // Elsewhere they are the page's own shortcuts.
    expect(keyToAction({ key: 'F', ctrlKey: true, shiftKey: true }, 'browse')).toBeNull();
    expect(keyToAction({ key: 'B', ctrlKey: true, shiftKey: true }, 'text')).toBeNull();
    // The browser's "forward" key is a skip only on a video.
    expect(keyToAction({ key: 'BrowserForward' }, 'player')).toEqual({ type: 'seek', seconds: 10 });
    expect(keyToAction({ key: 'BrowserForward' }, 'browse')).toBeNull();
  });

  it('knows the usual remote and media-keyboard buttons', () => {
    for (const key of ['GoBack', 'MediaStop', 'BrowserBack'])
      expect(keyToAction({ key }, 'player')).toEqual({ type: 'back' });
    expect(keyToAction({ key: 'BrowserSearch' }, 'browse')).toEqual({ type: 'search' });
    for (const key of ['ContextMenu', 'Info', 'Help']) expect(keyToAction({ key }, 'browse')).toEqual({ type: 'menu' });
    expect(keyToAction({ key: 'MediaPlayPause' }, 'browse')).toEqual({ type: 'playPause' });
  });

  it('takes whatever a remote sends for OK: select while browsing, play or pause on the picture', () => {
    for (const key of ['Enter', ' ', 'Select', 'Accept']) {
      expect(keyToAction({ key }, 'browse'), key).toEqual({ type: 'select' });
      expect(keyToAction({ key }, 'player'), key).toEqual({ type: 'playPause' });
    }
  });

  it("a remote's page keys move a screen while browsing, and are the site's on a video or while typing", () => {
    expect(keyToAction({ key: 'PageDown' }, 'browse')).toEqual({ type: 'page', dir: 'down' });
    expect(keyToAction({ key: 'PageUp' }, 'browse')).toEqual({ type: 'page', dir: 'up' });
    expect(keyToAction({ key: 'ChannelDown' }, 'browse')).toEqual({ type: 'page', dir: 'down' });
    expect(keyToAction({ key: 'PageDown' }, 'player')).toBeNull();
    expect(keyToAction({ key: 'PageUp' }, 'picture')).toBeNull();
    expect(keyToAction({ key: 'PageDown' }, 'text')).toBeNull();
  });

  it("a remote's DEL is Back away from a field, and digits are the page's", () => {
    expect(keyToAction({ key: 'Backspace' }, 'browse')).toEqual({ type: 'back' });
    expect(keyToAction({ key: '5' }, 'browse')).toBeNull();
    expect(keyToAction({ key: '5' }, 'text')).toBeNull();
  });

  it('leaves typing alone in text mode', () => {
    expect(keyToAction({ key: 'a' }, 'text')).toBeNull();
    expect(keyToAction({ key: ' ' }, 'text')).toBeNull();
    expect(keyToAction({ key: 'Backspace' }, 'text')).toBeNull();
    expect(keyToAction({ key: 'ArrowLeft' }, 'text')).toBeNull();
    expect(keyToAction({ key: 'Escape' }, 'text')).toEqual({ type: 'back' });
  });

  it('handles shortcuts and ignores other modifier combos', () => {
    expect(keyToAction({ key: 'q', ctrlKey: true }, 'browse')).toEqual({ type: 'exit' });
    expect(keyToAction({ key: 'D', ctrlKey: true, shiftKey: true }, 'browse')).toEqual({ type: 'diagnostics' });
    expect(keyToAction({ key: 'ArrowLeft', altKey: true }, 'browse')).toBeNull();
    expect(keyToAction({ key: 'c', ctrlKey: true }, 'text')).toBeNull();
  });
});

describe('gamepad', () => {
  it('maps buttons by mode', () => {
    expect(buttonToAction(Btn.A, 'browse')).toEqual({ type: 'select' });
    expect(buttonToAction(Btn.A, 'player')).toEqual({ type: 'playPause' });
    expect(buttonToAction(Btn.B, 'browse')).toEqual({ type: 'back' });
    expect(buttonToAction(Btn.RB, 'browse')).toEqual({ type: 'seek', seconds: 10 });
    expect(buttonToAction(Btn.Select, 'browse')).toBeNull();
  });

  it('turns stick deflection into virtual buttons', () => {
    const held = heldButtons({ buttons: [], axes: [0.9, -0.2] });
    expect([...held]).toHaveLength(1);
    expect(buttonToAction([...held][0]!, 'browse')).toEqual({ type: 'move', dir: 'right' });
    expect(heldButtons({ buttons: [], axes: [0.3, 0.3] }).size).toBe(0);
  });

  it('fires once, then repeats directions after the delay', () => {
    const t = new RepeatTracker();
    const held = new Set<number>([Btn.Right]);
    expect(t.update(held, 0)).toEqual([Btn.Right]);
    expect(t.update(held, REPEAT_DELAY_MS - 1)).toEqual([]);
    expect(t.update(held, REPEAT_DELAY_MS)).toEqual([Btn.Right]);
    expect(t.update(held, REPEAT_DELAY_MS + REPEAT_INTERVAL_MS - 1)).toEqual([]);
    expect(t.update(held, REPEAT_DELAY_MS + REPEAT_INTERVAL_MS)).toEqual([Btn.Right]);
  });

  it('never repeats select or back', () => {
    const t = new RepeatTracker();
    const held = new Set<number>([Btn.A, Btn.B]);
    expect(t.update(held, 0).sort()).toEqual([Btn.A, Btn.B]);
    expect(t.update(held, 10_000)).toEqual([]);
  });

  it('fires again after release', () => {
    const t = new RepeatTracker();
    expect(t.update(new Set([Btn.A]), 0)).toEqual([Btn.A]);
    expect(t.update(new Set(), 16)).toEqual([]);
    expect(t.update(new Set([Btn.A]), 32)).toEqual([Btn.A]);
  });
});

describe('a site that answers the remote itself', () => {
  it('gets the arrows, OK and the media keys as they are', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) expect(ownRemoteKey('move', key)).toBe(true);
    expect(ownRemoteKey('select', 'Enter')).toBe(true);
    expect(ownRemoteKey('playPause', 'MediaPlayPause')).toBe(true);
  });
  it('gets Back only as a key such apps know as Back', () => {
    expect(ownRemoteKey('back', 'Escape')).toBe(true);
    expect(ownRemoteKey('back', 'Backspace')).toBe(true);
    expect(ownRemoteKey('back', 'BrowserBack')).toBe(false);
  });
  it('never gets the menu, the way out, or keys remapped from letters', () => {
    expect(ownRemoteKey('menu', 'ContextMenu')).toBe(false);
    expect(ownRemoteKey('exit', 'q')).toBe(false);
    expect(ownRemoteKey('move', 'w')).toBe(false);
  });
});

describe('game controllers in the Flatpak', () => {
  it("lets the engine see them: the devices, and udev's list that says which of them are controllers", () => {
    // Seen on a Steam Deck-like box (2026-12-19): with the devices alone the
    // engine found no controller, because it learns which input device is a
    // game controller from udev's records in /run/udev.
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { build: { flatpak: { finishArgs: string[] } } };
    const args = pkg.build.flatpak.finishArgs;
    expect(args).toContain('--device=all');
    expect(args).toContain('--filesystem=/run/udev:ro');
  });
});

describe('a game controller that comes, goes and comes back while the browser runs', () => {
  /** A window whose pad can be plugged in and out, with no event to say so, as a view that did not have the keys saw it. */
  function window2() {
    let frame: (() => void) | null = null;
    let looks: (() => void) | null = null;
    const listeners = new Map<string, () => void>();
    let plugged = false;
    let asked = 0;
    const pressed = new Set<number>();
    const view = {
      navigator: {
        getGamepads: () => {
          asked++;
          return plugged
            ? [
                {
                  id: 'a made-up pad',
                  index: 0,
                  connected: true,
                  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.has(i) })),
                  axes: [0, 0],
                },
              ]
            : [null];
        },
      },
      performance: { now: () => 0 },
      requestAnimationFrame: (f: () => void) => {
        frame = f;
        return 1;
      },
      setInterval: (f: () => void) => {
        looks = f;
        return 1;
      },
      clearInterval: () => {
        looks = null;
      },
      addEventListener: (type: string, f: () => void) => listeners.set(type, f),
      removeEventListener: (type: string) => listeners.delete(type),
    } as unknown as Window;
    const frameNow = (): void => {
      const f = frame;
      frame = null;
      f?.();
    };
    return {
      view,
      pressed,
      plug: (on: boolean) => (plugged = on),
      frameNow,
      look: () => looks?.(),
      fire: (type: string) => listeners.get(type)?.(),
      reading: () => frame !== null,
      /** How often the engine has been asked about controllers. */
      asked: () => asked,
      hears: (type: string) => listeners.has(type),
    };
  }

  it('is read again once a look finds it, with no event to say it came back', () => {
    const w = window2();
    const done: string[] = [];
    startPolling(
      w.view,
      () => 'browse',
      (a) => done.push(a.type),
      {},
      undefined,
      () => true,
    );
    w.plug(true);
    w.frameNow();
    w.plug(false);
    w.frameNow();
    expect(w.reading()).toBe(false);
    w.plug(true);
    w.look();
    expect(w.reading()).toBe(true);
    w.pressed.add(Btn.A);
    w.frameNow();
    expect(done).toEqual(['select']);
  });

  it('is read again as soon as the view gets the keys', () => {
    const w = window2();
    startPolling(
      w.view,
      () => 'browse',
      () => undefined,
      {},
      undefined,
      () => true,
    );
    w.frameNow();
    expect(w.reading()).toBe(false);
    w.plug(true);
    w.fire('focus');
    expect(w.reading()).toBe(true);
  });

  it('is not asked about at all while the shell knows there is none, and is read once the shell says one came', () => {
    const w = window2();
    let here: boolean | null = false;
    const done: string[] = [];
    const polling = startPolling(
      w.view,
      () => 'browse',
      (a) => done.push(a.type),
      {},
      undefined,
      () => true,
      undefined,
      () => here !== false,
    );
    w.frameNow();
    w.look();
    w.fire('focus');
    w.frameNow();
    expect([w.asked(), w.reading(), w.hears('gamepadconnected')]).toEqual([0, false, false]);

    // The system has it a moment before the engine does: the look once a second finds it then.
    here = true;
    polling.again();
    w.frameNow();
    expect([w.reading(), w.hears('gamepadconnected')]).toEqual([false, true]);
    w.plug(true);
    w.look();
    w.pressed.add(Btn.A);
    w.frameNow();
    expect(done).toEqual(['select']);

    // Taken out: not asked about once more, though the engine still has it. (One question
    // after the listener has gone kept the engine reading for good: 251 wake-ups a second.)
    here = false;
    polling.again();
    const before = w.asked();
    w.frameNow();
    expect([w.reading(), w.hears('gamepadconnected')]).toEqual([false, false]);
    w.plug(false);
    w.look();
    w.fire('focus');
    w.frameNow();
    expect([w.asked(), w.reading()]).toEqual([before, false]);

    // The shell can no longer say: the view looks for itself, as it does with no word from the shell.
    here = null;
    polling.again();
    expect([w.reading(), w.hears('gamepadconnected')]).toEqual([true, true]);
  });

  it('is left alone after the layer has stopped, whatever the shell says then', () => {
    const w = window2();
    const polling = startPolling(
      w.view,
      () => 'browse',
      () => undefined,
    );
    polling();
    polling.again();
    expect(w.hears('gamepadconnected')).toBe(false);
  });

  it('stops looking when the layer stops', () => {
    const w = window2();
    const stop = startPolling(
      w.view,
      () => 'browse',
      () => undefined,
      {},
      undefined,
      () => true,
    );
    w.frameNow();
    stop();
    w.plug(true);
    w.look();
    expect(w.reading()).toBe(false);
  });
});
