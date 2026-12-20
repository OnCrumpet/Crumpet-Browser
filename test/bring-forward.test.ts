import { describe, expect, it } from 'vitest';
import { bringForward } from '../src/shared/bring-forward';

describe('the window, when Crumpet Browser is started again', () => {
  it('stays in full screen when it was, and is never asked to restore then', () => {
    // Restore took a full-screen window out of full screen (Plasma Bigscreen, 2026-12-19).
    expect(bringForward({ minimized: false, fullScreen: true, awayFromFullScreen: false })).toEqual([
      'show',
      'fullscreen',
      'focus',
    ]);
  });

  it('comes back from being minimised, in full screen when it went from there', () => {
    expect(bringForward({ minimized: true, fullScreen: false, awayFromFullScreen: true })).toEqual([
      'restore',
      'show',
      'fullscreen',
      'focus',
    ]);
  });

  it('is left as a window when it was one', () => {
    expect(bringForward({ minimized: false, fullScreen: false, awayFromFullScreen: false })).toEqual(['show', 'focus']);
    expect(bringForward({ minimized: true, fullScreen: false, awayFromFullScreen: false })).toEqual([
      'restore',
      'show',
      'focus',
    ]);
  });
});
