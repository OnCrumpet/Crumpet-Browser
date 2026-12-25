// Gamepad handling. The state machine is pure (time is passed in) so repeat
// behaviour is unit-tested; `startPolling` is the thin browser wrapper.
import type { Action, Direction } from '../../shared/actions';
import { actionFor, type ActionName } from '../../shared/config';
import { BackHold } from '../../shared/hold';
import { watching, type Mode } from './keys';

/** Button numbers in the browser's "standard" gamepad mapping. */
export const Btn = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  Select: 8,
  Start: 9,
  L3: 10,
  R3: 11,
  Up: 12,
  Down: 13,
  Left: 14,
  Right: 15,
} as const;

// Left-stick directions are folded into virtual buttons past the real ones.
const STICK_UP = 100;
const STICK_DOWN = 101;
const STICK_LEFT = 102;
const STICK_RIGHT = 103;

/** How far the stick must be pushed, of its full travel, to count as a direction. */
export const AXIS_THRESHOLD = 0.5;
/** A held direction repeats after this long, and then this often. */
export const REPEAT_DELAY_MS = 500;
export const REPEAT_INTERVAL_MS = 100;
/** Seconds skipped by one press of a seek button. */
const SEEK_STEP = 10;

/** Buttons that repeat while held. The rest fire once for each press. */
const REPEATABLE = new Set<number>([
  Btn.Up,
  Btn.Down,
  Btn.Left,
  Btn.Right,
  STICK_UP,
  STICK_DOWN,
  STICK_LEFT,
  STICK_RIGHT,
  Btn.LB,
  Btn.RB,
]);

/** `overrides` are the user's own mappings from the config file, by button number; they win over the built-in table. */
export function buttonToAction(
  button: number,
  mode: Mode,
  overrides: Readonly<Record<string, ActionName>> = {},
): Action | null {
  if (Object.hasOwn(overrides, String(button))) return actionFor(overrides[String(button)]!);
  switch (button) {
    case Btn.Up:
    case STICK_UP:
      return { type: 'move', dir: 'up' };
    case Btn.Down:
    case STICK_DOWN:
      return { type: 'move', dir: 'down' };
    case Btn.Left:
    case STICK_LEFT:
      return watching(mode) ? { type: 'seek', seconds: -SEEK_STEP } : { type: 'move', dir: 'left' };
    case Btn.Right:
    case STICK_RIGHT:
      return watching(mode) ? { type: 'seek', seconds: SEEK_STEP } : { type: 'move', dir: 'right' };
    case Btn.A:
      return mode === 'player' ? { type: 'playPause' } : { type: 'select' };
    case Btn.B:
      return { type: 'back' };
    case Btn.X:
      return { type: 'playPause' };
    case Btn.Y:
      return { type: 'search' };
    case Btn.LB:
      return { type: 'seek', seconds: -SEEK_STEP };
    case Btn.RB:
      return { type: 'seek', seconds: SEEK_STEP };
    case Btn.Start:
      return { type: 'menu' };
    case Btn.R3:
      return { type: 'pointer' };
    default:
      return null;
  }
}

/** One reading of a pad: which buttons are down and where the sticks are. */
export interface PadSnapshot {
  buttons: readonly boolean[];
  axes: readonly number[];
}

/** Buttons currently held, including stick directions as virtual buttons. */
export function heldButtons(pad: PadSnapshot): Set<number> {
  const held = new Set<number>();
  pad.buttons.forEach((pressed, i) => {
    if (pressed) held.add(i);
  });
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (x <= -AXIS_THRESHOLD) held.add(STICK_LEFT);
  if (x >= AXIS_THRESHOLD) held.add(STICK_RIGHT);
  if (y <= -AXIS_THRESHOLD) held.add(STICK_UP);
  if (y >= AXIS_THRESHOLD) held.add(STICK_DOWN);
  return held;
}

/** Turns successive snapshots into button presses, with key-repeat for directions. */
export class RepeatTracker {
  private readonly nextFire = new Map<number, number>();

  /** Returns the buttons that should fire at time `now` (milliseconds). */
  update(held: ReadonlySet<number>, now: number): number[] {
    const fired: number[] = [];
    for (const b of [...this.nextFire.keys()]) {
      if (!held.has(b)) this.nextFire.delete(b);
    }
    for (const b of held) {
      const due = this.nextFire.get(b);
      if (due === undefined) {
        fired.push(b);
        this.nextFire.set(b, REPEATABLE.has(b) ? now + REPEAT_DELAY_MS : Infinity);
      } else if (now >= due) {
        fired.push(b);
        this.nextFire.set(b, now + REPEAT_INTERVAL_MS);
      }
    }
    return fired;
  }

  reset(): void {
    this.nextFire.clear();
  }
}

// Steam Input presents one virtual pad. When it is there it is the only one
// read: otherwise a physical pad and its Steam twin would both fire.
const STEAM_VIRTUAL_PAD = /Vendor: 28de Product: 11ff/i;

/** The directions held on the D-pad or the left stick, in a fixed order. */
export function heldDirections(held: ReadonlySet<number>): Direction[] {
  const dirs: Direction[] = [];
  if (held.has(Btn.Up) || held.has(STICK_UP)) dirs.push('up');
  if (held.has(Btn.Down) || held.has(STICK_DOWN)) dirs.push('down');
  if (held.has(Btn.Left) || held.has(STICK_LEFT)) dirs.push('left');
  if (held.has(Btn.Right) || held.has(STICK_RIGHT)) dirs.push('right');
  return dirs;
}

/**
 * Pointer mode moves for as long as a direction is held, so there the held
 * directions are reported as they change instead of being turned into moves.
 */
export interface PointerPad {
  active: () => boolean;
  held: (dirs: Direction[]) => void;
}

/**
 * How long after a view comes to the front a button that is down counts as
 * pressed before it came. A view that was hidden can be handed an old reading
 * first, in which the button is not down yet; shorter than a person's next press.
 */
export const COME_FORWARD_MS = 120;

/** How often a view with no pad reading looks for one that came without its event. */
export const LOOK_FOR_PADS_MS = 1000;

/**
 * Reads the connected pads every frame and dispatches what their buttons
 * mean. Returns the function that stops it; its `again` is called when what
 * `mayBe` says has changed.
 */
export function startPolling(
  view: Window,
  getMode: () => Mode,
  dispatch: (a: Action) => void,
  overrides: Readonly<Record<string, ActionName>> = {},
  pointer?: PointerPad,
  /** What the shell has said about this view being the one in front; undefined until it has. */
  toldFront?: () => boolean | undefined,
  /** The on-screen keyboard is up. */
  keyboardUp?: () => boolean,
  /** False while the shell knows that no controller is plugged in (platform/pads.ts). Without it, one may be. */
  mayBe: () => boolean = () => true,
  /** How many times the shell has brought this view to the front from behind another. */
  timesBroughtForward?: () => number,
): (() => void) & { again: () => void } {
  const trackers = new Map<number, RepeatTracker>();
  // In pointer mode Back is told from a hold, which leaves pointer mode (shared/hold.ts).
  const backHolds = new Map<number, { tell: BackHold; swallow: boolean }>();
  let stopped = false;
  let focused = true;
  // A button is one press for whichever view it was pressed in. The menu
  // acts as the button goes down and is gone while the thumb is still on it:
  // the page behind took the same press for its own and went back as well,
  // and an answer to a question pressed what was highlighted under it. So
  // what is down as this view comes to the front is used up until it is let go.
  const usedUp = new Map<number, Set<number>>();
  let usedUntil = 0;
  /** The view has come to the front, and the next reading is its first there. */
  let cameForward = false;
  let forwards = timesBroughtForward?.() ?? 0;
  /** Whether the view was in front at the last reading. */
  let wasInFront = true;
  const comesForward = (): void => {
    // With no pad known yet only the time counts: a pad's first press may come much later.
    cameForward = running;
    usedUntil = view.performance.now() + COME_FORWARD_MS;
  };
  const onFocus = (): void => {
    focused = true;
    comesForward();
    start();
  };
  const onBlur = (): void => {
    focused = false;
  };
  view.addEventListener('focus', onFocus);
  view.addEventListener('blur', onBlur);

  // The loop runs only while a pad is connected. Without one there is
  // nothing to read, and a callback every frame for as long as the app is
  // open is work a small TV box should not be doing.
  let running = false;
  // A site can keep its pages from reading a controller, and the browser
  // then answers with an error, not with none. The shell takes that word out
  // of what a site says (main/controllers.ts); where it still comes, there is
  // no pad to read, and the once-a-second look goes on asking.
  const connectedPads = (): Gamepad[] => {
    try {
      return [...view.navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected);
    } catch {
      return [];
    }
  };
  let reported = '';
  const tick = (): void => {
    if (stopped) return;
    // Not asked once the shell says the last one is gone: a single question more, after
    // `listen` has let go, sets the engine reading again for as long as the page is in view.
    const pads = mayBe() ? connectedPads() : [];
    if (pads.length === 0) {
      running = false;
      trackers.clear();
      backHolds.clear();
      usedUp.clear();
      return;
    }
    // A view the shell says is behind another never acts; one it says is in
    // front does, even if the window's own focus event was missed (seen at a
    // TV: the menu open and a press still moving the page behind it).
    const told = toldFront?.();
    const inFront = told !== false && (focused || told === true);
    const times = timesBroughtForward?.() ?? 0;
    if (inFront && (!wasInFront || times !== forwards)) comesForward();
    forwards = times;
    wasInFront = inFront;
    if (inFront) {
      const now = view.performance.now();
      if (cameForward) usedUntil = Math.max(usedUntil, now + COME_FORWARD_MS);
      cameForward = false;
      const steam = pads.find((p) => STEAM_VIRTUAL_PAD.test(p.id));
      for (const pad of steam ? [steam] : pads) {
        let tracker = trackers.get(pad.index);
        if (!tracker) {
          tracker = new RepeatTracker();
          trackers.set(pad.index, tracker);
        }
        const down = heldButtons({ buttons: pad.buttons.map((b) => b.pressed), axes: pad.axes });
        const used = new Set([...down].filter((b) => now < usedUntil || usedUp.get(pad.index)?.has(b)));
        usedUp.set(pad.index, used);
        const held = new Set([...down].filter((b) => !used.has(b)));
        const pointing = pointer?.active() === true;
        if (pointer) {
          const dirs = pointing ? heldDirections(held) : [];
          if (dirs.join() !== reported) {
            reported = dirs.join();
            pointer.held(dirs);
          }
        }
        let hold = backHolds.get(pad.index);
        if (!hold) {
          hold = { tell: new BackHold(), swallow: false };
          backHolds.set(pad.index, hold);
        }
        for (const b of tracker.update(held, now)) {
          const action = buttonToAction(b, getMode(), overrides);
          if (!action || (pointing && action.type === 'move')) continue;
          if (action.type === 'back' && (pointing || hold.swallow)) continue;
          const putAway = action.type === 'back' && keyboardUp?.() === true;
          dispatch(action);
          // A Back that has put the keyboard away is one press: nothing more
          // comes of it while it is held, neither its repeats (a button the
          // person gave the job of Back may repeat) nor, when the keyboard was
          // for a field clicked with the pointer and pointer mode comes back
          // at once, its release (shared/keyboard-back.ts).
          if (putAway) hold.swallow = true;
        }
        const backDown = [...held].some((b) => buttonToAction(b, getMode(), overrides)?.type === 'back');
        // The B that has just left pointer mode, or put the keyboard away, is not Back as well while it is still held.
        if (!backDown) hold.swallow = false;
        if (pointing && !hold.swallow) {
          const what = backDown ? hold.tell.repeat(now) : hold.tell.release();
          if (what === 'back') dispatch({ type: 'back' });
          else if (what === 'leave') {
            hold.swallow = true;
            dispatch({ type: 'pointer' });
          }
        } else hold.tell.reset();
      }
    }
    view.requestAnimationFrame(tick);
  };
  const start = (): void => {
    if (running || stopped || !mayBe()) return;
    running = true;
    view.requestAnimationFrame(tick);
  };
  // The browser announces a pad when one of its buttons is first pressed.
  // Listening alone sets the engine's own reading going, so that is done
  // only while there may be a pad to hear of.
  const listen = (): void => {
    if (mayBe()) view.addEventListener('gamepadconnected', start);
    else view.removeEventListener('gamepadconnected', start);
  };
  listen();
  // One may already be known to this page (the layer starts again on every page).
  start();
  // But only to the view that has the keys when it comes: a pad unplugged
  // and plugged in again while the menu was open was seen by the page
  // behind and its presses never read there (Bazzite, 2026-12-20), and a
  // pad that arrives while another view is in front is the same. So the
  // loop also starts when the view gets the keys, and a look once a second
  // finds a pad no event told of. That look is all there is while no pad
  // is connected.
  const look = view.setInterval(() => {
    if (!running && !stopped && mayBe() && connectedPads().length > 0) start();
  }, LOOK_FOR_PADS_MS);

  const stop = (): void => {
    stopped = true;
    view.clearInterval(look);
    view.removeEventListener('gamepadconnected', start);
    view.removeEventListener('focus', onFocus);
    view.removeEventListener('blur', onBlur);
  };
  return Object.assign(stop, {
    /** What `mayBe` says has changed. */
    again: (): void => {
      if (stopped) return;
      listen();
      start();
    },
  });
}
