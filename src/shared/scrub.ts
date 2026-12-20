// Seeking through a video with the remote: a press skips a step, a hold
// runs ahead faster the longer it is held, and the site is asked to go
// there once the person stops, not at every step (Andrew, 2026-12-19:
// "controlling the video playback bar is really slow in netflix, we should
// try to make handling fast forwarding in media much more fluid and
// faster"). Pure: time is passed in, and what is asked of the site is
// worked out here and done by the layer (parts/scrub.ts).

/** Seconds one press moves. */
export const PRESS_STEP = 10;
/** While held, the target moves on this often, in milliseconds. */
export const HOLD_TICK_MS = 200;
/**
 * Seconds the target moves at each tick of a hold, by how long it has
 * been held: 10 s for the first second, then 30, then 60, then 120. Two
 * minutes are a hold of a little under two seconds; the end of a film of
 * two hours, under half a minute. **The agent's choice (assumption).**
 */
export function holdStep(heldMs: number): number {
  if (heldMs < 1000) return 10;
  if (heldMs < 3000) return 30;
  if (heldMs < 6000) return 60;
  return 120;
}
/** Presses closer together than this, with no word on whether the key is held, are a hold (a controller's repeats, the desktop's media controls). */
export const INFERRED_REPEAT_MS = 180;
/** A hold whose repeats stop for this long without a release heard has been let go. */
export const HOLD_GAP_MS = 400;
/** After the last press, the site is asked to go to the target once nothing else has come for this long. */
export const PRESS_SETTLE_MS = 450;
/** After a hold is let go: a moment for a press that corrects it. */
export const RELEASE_SETTLE_MS = 150;
/** The indicator stays this long after the site was last asked to move, then the seek is over. */
export const LINGER_MS = 1500;

/** What the indicator shows. */
export interface ScrubView {
  /** Where the video was when the seek began, in seconds. */
  from: number;
  /** Where it is being taken, in seconds. */
  target: number;
  /** The whole length, when it is known. */
  duration: number | null;
  /** True while the key is held. */
  holding: boolean;
}

/** A seek in progress, from the first press until the indicator goes away. */
export class Scrub {
  private active = false;
  private from = 0;
  private offset = 0;
  /** The site's own presses asked for so far, each way counted against the other. */
  private applied = 0;
  private duration: number | null = null;
  private dir: 1 | -1 = 1;
  private holding = false;
  private holdFrom = 0;
  private lastTick = 0;
  private lastAt = 0;
  /** When the key now down went down: a hold is timed from then, not from its first repeat. */
  private pressAt = 0;
  private settleAt = 0;
  private lead = false;
  private endAt = 0;
  /** Whether the hold is known from the key's own repeats (true) or told from how close together presses come. */
  private told = false;
  /** Everything shown has been asked of the site: a press now begins a new seek, from where the video is. */
  private settled = false;

  /** True from the first press until the indicator has gone. */
  get busy(): boolean {
    return this.active;
  }

  /**
   * The key went down, or repeated. `repeat`: whether this is the key's own
   * repeat (true or false when the key says so, undefined when nothing
   * says: then presses close together are taken for a hold). `at` and
   * `duration` are the video's place and length now, read only when a
   * new seek begins. True when this press began one: a press after the
   * last one has been asked for, while the indicator still shows it, is a
   * new seek too, and is asked for at once like the first.
   */
  press(dir: 1 | -1, now: number, at: number, duration: number | null, repeat?: boolean): boolean {
    if (!this.active || (this.settled && !repeat)) {
      this.active = true;
      this.settled = false;
      this.from = at;
      this.duration = duration !== null && Number.isFinite(duration) && duration > 0 ? duration : null;
      this.offset = 0;
      this.applied = 0;
      this.holding = false;
      this.lead = true;
      this.dir = dir;
      this.lastAt = now;
      this.pressAt = now;
      this.move(dir * PRESS_STEP);
      this.settleAt = now + PRESS_SETTLE_MS;
      return true;
    }
    const held = repeat ?? (dir === this.dir && now - this.lastAt < INFERRED_REPEAT_MS);
    if (held && dir === this.dir) {
      if (!this.holding) {
        this.holding = true;
        this.told = repeat !== undefined;
        this.holdFrom = this.pressAt;
        this.lastTick = now - HOLD_TICK_MS;
      }
      this.lastAt = now;
      return false;
    }
    this.holding = false;
    this.dir = dir;
    this.lastAt = now;
    this.pressAt = now;
    this.move(dir * PRESS_STEP);
    this.settleAt = now + PRESS_SETTLE_MS;
    return false;
  }

  /** The key was let go. */
  release(now: number): void {
    if (!this.active || !this.holding) return;
    this.tick(now);
    this.holding = false;
    this.lastAt = now;
    this.settleAt = now + RELEASE_SETTLE_MS;
  }

  /**
   * Moves a hold on to `now`, and ends one whose repeats have stopped. A
   * hold told by the key's own repeats waits longer: they come only after
   * the keyboard's wait before repeating, and its release is heard.
   */
  tick(now: number): void {
    if (!this.active || !this.holding) return;
    const gap = this.told ? HOLD_GAP_MS * 3 : HOLD_GAP_MS;
    const until = now - this.lastAt > gap ? this.lastAt + HOLD_TICK_MS : now;
    while (until - this.lastTick >= HOLD_TICK_MS) {
      this.lastTick += HOLD_TICK_MS;
      this.move(this.dir * holdStep(this.lastTick - this.holdFrom));
    }
    if (now - this.lastAt > gap) {
      this.holding = false;
      this.settleAt = now + RELEASE_SETTLE_MS;
    }
  }

  private move(by: number): void {
    let target = this.from + this.offset + by;
    target = Math.max(0, this.duration === null ? target : Math.min(target, this.duration - 1));
    // Kept to a thousandth: a press and one back must come to nothing, not to a rounding error that asks for a press.
    this.offset = Math.round((target - this.from) * 1000) / 1000;
  }

  /**
   * How many seconds the site should be asked to move now, or 0. The first
   * press is asked for at once, so a single press feels immediate; the
   * rest wait until the person stops. `step` is how far one of the site's
   * own presses goes: the answer is always whole presses of it. It may be
   * learnt only after the first press (by what that press did), so what was
   * asked is kept as presses and measured with the step known now.
   */
  take(now: number, step: number): number {
    if (!this.active) return 0;
    this.tick(now);
    if (this.lead) {
      this.lead = false;
      const first = Math.sign(this.offset);
      this.applied += first;
      this.endAt = now + LINGER_MS;
      return first * step;
    }
    if (this.holding || now < this.settleAt) return 0;
    // At least one press for a seek that went anywhere: near the end of a
    // short video the target is cut short of a whole step, and rounding it
    // to none would take the first press back.
    const whole = Math.max(1, Math.round(Math.abs(this.offset) / step));
    const presses = (Math.abs(this.offset) < 0.5 ? 0 : Math.sign(this.offset) * whole) - this.applied;
    if (presses !== 0) {
      this.applied += presses;
      this.endAt = now + LINGER_MS;
      return presses * step;
    }
    this.settled = true;
    if (now >= this.endAt) this.active = false;
    return 0;
  }

  /** True once everything shown has been asked of the site. */
  get asked(): boolean {
    return this.settled;
  }

  /** What to show now, or null when no seek is in progress. */
  view(): ScrubView | null {
    if (!this.active) return null;
    return { from: this.from, target: this.from + this.offset, duration: this.duration, holding: this.holding };
  }

  /** Ends the seek where it stands, asking nothing more (the video was left). */
  cancel(): void {
    this.active = false;
    this.settled = false;
    this.holding = false;
  }
}

/** A time as a person reads it: 1:05, 12:34, 1:02:03. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** How far, said with its direction: "+30 s", "−1:30". */
export function distance(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  const sign = seconds < 0 ? '−' : '+';
  return s < 60 ? `${sign}${s} s` : `${sign}${clock(s)}`;
}
