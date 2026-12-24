import { describe, expect, it } from 'vitest';
import { unreadStep, type Shown, type Span } from '../src/shared/reading';

// A panel 1000 pixels high; a control is 80 high.
const at = (top: number): Span => ({ top, bottom: top + 80 });
/** The panel scrolled so that this much is above and below what shows, words from end to end but for 50 of padding. */
const panel = (above: number, below: number): Shown => ({
  height: 1000,
  above,
  below,
  words: { top: 50 - above, bottom: 950 + below },
});

describe('reading a panel with the arrows', () => {
  it('moves the highlight on when the next control is in view, or near', () => {
    expect(unreadStep('down', panel(0, 3000), at(100), at(200))).toBe(0);
    expect(unreadStep('down', panel(0, 3000), at(900), at(1000))).toBe(0);
    expect(unreadStep('up', panel(3000, 0), at(500), at(400))).toBe(0);
  });

  it('scrolls by most of a screen while the words before the next control would be passed over', () => {
    expect(unreadStep('down', panel(500, 3000), at(460), at(2000))).toBe(800);
    // From here moving the highlight shows what is left of them.
    expect(unreadStep('down', panel(1300, 2200), at(-340), at(1200))).toBe(0);
  });

  it('scrolls to the end when words come after the last control', () => {
    expect(unreadStep('down', panel(0, 300), at(700), null)).toBe(300);
    expect(unreadStep('down', panel(300, 0), at(400), null)).toBe(0);
    expect(unreadStep('down', panel(0, 2000), at(700), null)).toBe(800);
  });

  it('does not stop for the empty space under the last control', () => {
    expect(unreadStep('down', panel(0, 50), at(920), null)).toBe(0);
  });

  it('does the same upward', () => {
    expect(unreadStep('up', panel(300, 0), at(200), null)).toBe(-300);
    expect(unreadStep('up', panel(3000, 500), at(460), at(-1200))).toBe(-800);
    expect(unreadStep('up', panel(0, 300), at(200), null)).toBe(0);
  });

  it('loses no press down a list that is still sliding', () => {
    // Pressed quickly, the highlight is already past the bottom of what shows.
    expect(unreadStep('down', panel(0, 3000), at(1500), at(1600))).toBe(0);
  });
});
