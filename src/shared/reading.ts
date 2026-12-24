// Reading a panel with the arrows. The highlight goes from one control to the
// next and the panel is scrolled to have it in the middle, so words that fill
// more than a screen between two controls, or after the last one, went past
// without ever being shown. Pure, so it is unit-tested; the panel is measured
// and scrolled in chrome/index.ts.

/** Share of the panel's height moved by one press, so a line or two stays as context. */
const READ_SHARE = 0.8;

/** Where something is, in pixels down from the top of what shows of the panel now. */
export interface Span {
  top: number;
  bottom: number;
}

/** What shows of the panel: its height, how far it can still scroll up and down, and where its first words begin and its last end. */
export interface Shown {
  height: number;
  above: number;
  below: number;
  words: Span;
}

/**
 * How far to scroll for a press of Up or Down, in pixels (up is negative),
 * when moving the highlight would pass over words nobody has seen; 0 when the
 * highlight can move on. `from` is the control with the highlight and `next`
 * the nearest one that way, null when there is none.
 *
 * A control already in view is moved to without scrolling; one out of view is
 * put in the middle, with half a panel showing before it. So nothing is
 * passed over when no more than that lies between the two, and that is asked
 * first, of where they are and not of how far the panel has scrolled: with
 * quick presses down a list it is still sliding, and no press may be lost to it.
 */
export function unreadStep(dir: 'up' | 'down', shown: Shown, from: Span, next: Span | null): number {
  // Up is the same turned over, so it is worked out once.
  if (dir === 'up') {
    const turn = (s: Span): Span => ({ top: shown.height - s.bottom, bottom: shown.height - s.top });
    const over = { height: shown.height, above: shown.below, below: shown.above, words: turn(shown.words) };
    // `|| 0`: never minus nothing.
    return -unreadStep('down', over, turn(from), next && turn(next)) || 0;
  }
  if (shown.below <= 1) return 0;
  /** Where what will be in view starts once the highlight has moved; with nowhere to move to, the end of the words. */
  const inView = next ? (next.top + next.bottom - shown.height) / 2 : shown.words.bottom - 1;
  if (inView <= Math.max(from.bottom, shown.height)) return 0;
  return Math.min(READ_SHARE * shown.height, shown.below);
}
