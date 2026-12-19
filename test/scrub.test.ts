import { describe, expect, it } from 'vitest';
import {
  HOLD_GAP_MS,
  HOLD_TICK_MS,
  LINGER_MS,
  PRESS_SETTLE_MS,
  RELEASE_SETTLE_MS,
  Scrub,
  clock,
  distance,
  holdStep,
} from '../src/shared/scrub';

/** Calls take() every 50 ms from `from` to `to` and adds up what the site was asked for. */
function run(s: Scrub, from: number, to: number, step = 10): number {
  let asked = 0;
  for (let t = from; t <= to; t += 50) asked += s.take(t, step);
  return asked;
}

describe('seeking with the remote', () => {
  it('a press is asked of the site at once and shown as +10 s', () => {
    const s = new Scrub();
    s.press(1, 0, 100, 3600, false);
    expect(s.take(0, 10)).toBe(10);
    expect(s.view()).toEqual({ from: 100, target: 110, duration: 3600, holding: false });
    expect(distance(s.view()!.target - s.view()!.from)).toBe('+10 s');
    expect(run(s, 50, PRESS_SETTLE_MS + 100)).toBe(0);
  });

  it('presses in a row add up, and the rest is asked for once they stop, in one go', () => {
    const s = new Scrub();
    s.press(1, 0, 0, 3600, false);
    expect(s.take(0, 10)).toBe(10);
    s.press(1, 250, 0, 3600, false);
    expect(s.take(250, 10)).toBe(0);
    s.press(1, 500, 0, 3600, false);
    expect(s.take(500, 10)).toBe(0);
    expect(s.view()!.target).toBe(30);
    expect(s.take(500 + PRESS_SETTLE_MS - 10, 10)).toBe(0);
    expect(s.take(500 + PRESS_SETTLE_MS, 10)).toBe(20);
  });

  it('asks in whole presses of the site’s own step', () => {
    const s = new Scrub();
    s.press(1, 0, 0, 3600, false);
    expect(s.take(0, 5)).toBe(5);
    expect(s.take(PRESS_SETTLE_MS, 5)).toBe(5);
  });

  it('a step learnt from the first press counts for that press too', () => {
    const s = new Scrub();
    s.press(1, 0, 0, 3600, false);
    // Not known yet: the usual ten seconds.
    expect(s.take(0, 10)).toBe(10);
    // The site's press went five seconds: one more of them makes the ten shown.
    expect(s.take(PRESS_SETTLE_MS, 5)).toBe(5);
  });

  it('a hold runs ahead faster the longer it is held, and asks nothing until let go', () => {
    const s = new Scrub();
    s.press(1, 0, 600, 7200, false);
    expect(s.take(0, 10)).toBe(10);
    // The keyboard's wait before it repeats, then a repeat every 40 ms.
    let asked = 0;
    for (let t = 500; t <= 2500; t += 40) {
      s.press(1, t, 0, 7200, true);
      asked += s.take(t, 10);
    }
    expect(asked).toBe(0);
    expect(s.view()!.holding).toBe(true);
    const held = s.view()!.target - 600;
    // 10 s at first, 30 s a tick after the first second: well past two minutes in two seconds.
    expect(held).toBeGreaterThan(120);
    s.release(2500);
    const before = s.view()!.target - 600;
    expect(run(s, 2500, 2500 + RELEASE_SETTLE_MS + 50)).toBe(before - 10);
  });

  it('the steps of a hold', () => {
    expect(holdStep(0)).toBe(10);
    expect(holdStep(1500)).toBe(30);
    expect(holdStep(4000)).toBe(60);
    expect(holdStep(10_000)).toBe(120);
  });

  it('presses that come close together, with nothing said about repeats, are a hold that ends when they stop', () => {
    const s = new Scrub();
    s.press(-1, 0, 1000, 3600);
    expect(s.take(0, 10)).toBe(-10);
    for (let t = 100; t <= 1500; t += 100) s.press(-1, t, 0, 3600);
    expect(s.view()!.holding).toBe(true);
    s.tick(1500 + HOLD_GAP_MS + 1);
    expect(s.view()!.holding).toBe(false);
    const target = s.view()!.target;
    // No more ticks were counted after the last press.
    s.tick(5000);
    expect(s.view()!.target).toBe(target);
    expect(target).toBeLessThan(1000 - 10 - Math.floor(1400 / HOLD_TICK_MS) * 10 + 1);
  });

  it('a press the other way takes a hold back', () => {
    const s = new Scrub();
    s.press(1, 0, 0, 3600, false);
    s.take(0, 10);
    s.press(1, 250, 0, 3600, false);
    s.press(-1, 300, 0, 3600, false);
    expect(s.view()!.target).toBe(10);
    expect(run(s, 300, 300 + PRESS_SETTLE_MS + 50)).toBe(0);
  });

  it('near the end of a short video a press still asks for one press, and never takes it back', () => {
    const s = new Scrub();
    s.press(1, 0, 0.2, 4, false);
    expect(s.take(0, 10)).toBe(10);
    expect(run(s, 50, PRESS_SETTLE_MS + 100)).toBe(0);
  });

  it('a press after the last one was asked for begins a new seek, asked for at once', () => {
    const s = new Scrub();
    expect(s.press(1, 0, 0, 3600, false)).toBe(true);
    s.take(0, 10);
    run(s, 50, PRESS_SETTLE_MS + 50);
    expect(s.busy).toBe(true);
    expect(s.press(1, 600, 42, 3600, false)).toBe(true);
    expect(s.view()!.from).toBe(42);
    expect(s.take(600, 10)).toBe(10);
    // But a key's own repeat carries on the seek it belongs to.
    expect(s.press(1, 700, 0, 3600, true)).toBe(false);
  });

  it('a press and one back come to nothing, from wherever the video was', () => {
    const s = new Scrub();
    s.press(1, 0, 40.123456789, Infinity, false);
    expect(s.take(0, 10)).toBe(10);
    s.press(-1, 300, 0, Infinity, false);
    expect(run(s, 300, 300 + PRESS_SETTLE_MS + 50)).toBe(-10);
  });

  it('never goes before the start or past the end', () => {
    const s = new Scrub();
    s.press(-1, 0, 4, 100, false);
    expect(s.view()!.target).toBe(0);
    const e = new Scrub();
    e.press(1, 0, 95, 100, false);
    expect(e.view()!.target).toBe(99);
  });

  it('a stream with no end runs on without a limit', () => {
    const s = new Scrub();
    s.press(1, 0, 50, Infinity, false);
    expect(s.view()).toEqual({ from: 50, target: 60, duration: null, holding: false });
  });

  it('ends a while after the site was last asked, and the next press starts again from the video', () => {
    const s = new Scrub();
    s.press(1, 0, 0, 3600, false);
    s.take(0, 10);
    run(s, 50, LINGER_MS + 100);
    expect(s.busy).toBe(false);
    expect(s.view()).toBeNull();
    s.press(1, 5000, 400, 3600, false);
    expect(s.view()!.from).toBe(400);
  });

  it('times read as a person reads them', () => {
    expect(clock(65)).toBe('1:05');
    expect(clock(3723)).toBe('1:02:03');
    expect(distance(-90)).toBe('−1:30');
    expect(distance(30)).toBe('+30 s');
  });
});
