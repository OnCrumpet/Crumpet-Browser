// Asking a site's player by what it told the browser it can do (src/shared/media-handlers.ts).
// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { askMedia, hearsMedia, offerMediaHandlers } from '../src/shared/media-handlers';

const engine = vi.fn((action: string) => {
  if (action === 'dance') throw new TypeError('no such action');
});
// jsdom has no media session.
class MediaSession {
  setActionHandler(action: string, _handler: unknown): void {
    engine(action);
  }
}
const session = new MediaSession();

beforeAll(() => {
  vi.stubGlobal('MediaSession', MediaSession);
  offerMediaHandlers();
});
beforeEach(() => engine.mockClear());

describe("asking a site's player", () => {
  it('finds nothing where the site set nothing', () => {
    expect(hearsMedia(window, 'nexttrack')).toBe(false);
    expect(askMedia(window, 'nexttrack')).toBe(false);
  });
  it('calls the handler the site set, and the engine still hears of it', () => {
    const play = vi.fn();
    session.setActionHandler('play', play);
    expect(engine).toHaveBeenCalledWith('play');
    expect(hearsMedia(window, 'play')).toBe(true);
    expect(play).not.toHaveBeenCalled();
    expect(askMedia(window, 'play')).toBe(true);
    expect(play).toHaveBeenCalledExactlyOnceWith({ action: 'play' });
  });
  it('says how far to skip, and where to go', () => {
    const on = vi.fn();
    const to = vi.fn();
    session.setActionHandler('seekforward', on);
    session.setActionHandler('seekto', to);
    askMedia(window, 'seekforward', 10);
    askMedia(window, 'seekto', 61.5);
    expect(on).toHaveBeenCalledWith({ action: 'seekforward', seekOffset: 10 });
    expect(to).toHaveBeenCalledWith({ action: 'seekto', seekTime: 61.5, fastSeek: false });
  });
  it('asks no more once the site has taken the handler away', () => {
    session.setActionHandler('pause', vi.fn());
    session.setActionHandler('pause', null);
    expect(hearsMedia(window, 'pause')).toBe(false);
  });
  it("leaves the engine's refusal to the page, and keeps nothing of it", () => {
    expect(() => session.setActionHandler('dance', vi.fn())).toThrow(TypeError);
    expect(hearsMedia(window, 'dance' as never)).toBe(false);
  });
  it('a handler that fails does not reach the layer', () => {
    session.setActionHandler('play', () => {
      throw new Error('the site is broken');
    });
    expect(askMedia(window, 'play')).toBe(true);
  });
});
