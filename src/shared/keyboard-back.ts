// Back while the on-screen keyboard is up. It puts the keyboard away and
// does nothing else, whatever else is open and whichever way Back was
// pressed (Andrew, 2026-12-14: "Back should always make the keyboard
// disappear when pressed when the keyboard is up"). Only a second Back,
// with the keyboard gone, does what Back does. Pure, so it is unit-tested;
// the layer (parts/dispatch.ts, parts/input.ts, input/gamepad.ts) and the
// shell (main/browser/keys.ts) act on it.

/** What Back is for, given what is open in a view. */
export type BackGoesTo =
  /** The keyboard is put away, and that is all. */
  | 'keyboard'
  /** The keyboard is put away, and the site is told Escape in its empty search box, which it may close on. */
  | 'keyboardAndEscape'
  /** Pointer mode: the shell has the keys and does Back itself. */
  | 'pointer'
  /** The browser's own list of a drop-down: Back closes it. */
  | 'list'
  /** Nothing of Crumpet Browser's own is open: Back on the page. */
  | 'page';

export interface BackState {
  /** The on-screen keyboard is up. */
  keyboard: boolean;
  /** It is up for a text field inside an embedded frame. */
  frameField: boolean;
  /** The cursor is in the site's search box, nothing is typed in it, and no pop-up is open. */
  emptySearch: boolean;
  /** Pointer mode is on. */
  pointer: boolean;
  /** The browser's own list of a drop-down is open. */
  list: boolean;
}

/**
 * Where Back goes. The keyboard comes first: it is what the person is
 * looking at, and the pointer or a list are only open under it for a moment
 * (the pointer is put away as the keyboard comes up, and the shell says so a
 * little later).
 */
export function backGoesTo(s: BackState): BackGoesTo {
  if (s.keyboard) {
    // Backing out of a search box with nothing typed is "not searching
    // after all", and some sites close the box only on Escape (parts/dispatch.ts).
    // Not for a field in a frame, which the page cannot press keys in.
    return s.emptySearch && !s.frameField ? 'keyboardAndEscape' : 'keyboard';
  }
  if (s.pointer) return 'pointer';
  if (s.list) return 'list';
  return 'page';
}

/**
 * A key that has put the keyboard away is still held: its repeats, and its
 * release, are part of that one press and do nothing. (Seen in a test of a
 * held Back, 2026-12-14: the first press put the keyboard away and the
 * repeats went back a page.) A new press of any key ends it.
 */
export class HeldBack {
  private key: string | null = null;

  /** Back, on this key, has just put the keyboard away. */
  closed(key: string): void {
    this.key = key;
  }

  /** True when this event is that press still held, or its release: nothing is to come of it. */
  drops(key: string, up: boolean, repeat: boolean): boolean {
    if (this.key === null) return false;
    if (key !== this.key) {
      if (!up && !repeat) this.key = null;
      return false;
    }
    if (up) {
      this.key = null;
      return true;
    }
    if (repeat) return true;
    // Pressed again: a release was never heard (a remote may not report one).
    this.key = null;
    return false;
  }

  /** Forgets the press (the window lost the keys). */
  reset(): void {
    this.key = null;
  }
}
