// @vitest-environment jsdom
// What the layer's own drawing says to someone who listens to it, and for how long.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Overlay } from '../src/layer/ui/overlay';

let root: ShadowRoot;
let overlay: Overlay;
const words = (cls: string): string => root.querySelector(`.${cls}`)?.textContent ?? '';

beforeEach(() => {
  vi.useFakeTimers();
  document.documentElement.innerHTML = '<body></body>';
  // Closed to the page, and so to a test: caught as it is made.
  const attach = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (this: Element, init) {
    return (root = attach.call(this, init));
  });
  overlay = new Overlay(document);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a message', () => {
  const showing = (): boolean => root.querySelector('.toast')!.classList.contains('show');

  it('stays while it can still be being read, and then leaves no words behind', () => {
    overlay.toast('x'.repeat(120), 6000);
    vi.advanceTimersByTime(9900);
    expect(showing()).toBe(true);
    vi.advanceTimersByTime(200);
    expect([showing(), words('toast')]).toEqual([false, 'x'.repeat(120)]);
    vi.advanceTimersByTime(300);
    expect(words('toast')).toBe('');
  });

  it('that comes as another fades keeps its words', () => {
    overlay.toast('The first', 2500);
    vi.advanceTimersByTime(2600);
    overlay.toast('The second', 2500);
    vi.advanceTimersByTime(1000);
    expect([showing(), words('toast')]).toEqual([true, 'The second']);
  });
});

describe('how far a seek goes', () => {
  it('is gone for a screen reader too once it has faded', () => {
    overlay.seekHint({ by: '+30 s', dir: 1, at: '1:00 / 2:00', share: 0.5 });
    overlay.seekHint(null);
    expect(words('seek')).toBe('+30 s1:00 / 2:00');
    vi.advanceTimersByTime(400);
    expect(words('seek')).toBe('');
  });

  it('stays when the next press comes at once', () => {
    overlay.seekHint({ by: '+30 s', dir: 1, at: null, share: null });
    overlay.seekHint(null);
    overlay.seekHint({ by: '+60 s', dir: 1, at: null, share: null });
    vi.advanceTimersByTime(1000);
    expect(words('seek')).toBe('+60 s');
  });
});

describe('a page on its way', () => {
  it('is said when it takes its time, until it has come', () => {
    overlay.loading(true);
    vi.advanceTimersByTime(1000);
    expect(words('said')).toBe('');
    vi.advanceTimersByTime(500);
    expect(words('said')).toBe('Loading');
    overlay.loading(false);
    expect(words('said')).toBe('');
  });

  it('is not said when it comes soon, and takes nothing else away', () => {
    overlay.loading(true);
    vi.advanceTimersByTime(500);
    overlay.say('On-screen keyboard: a');
    overlay.loading(false);
    vi.advanceTimersByTime(5000);
    expect(words('said')).toBe('On-screen keyboard: a');
  });
});

describe("the profile editor's boxes", () => {
  it('say what each is marked as, not only by a colour', () => {
    const el = document.body.appendChild(document.createElement('div'));
    el.getBoundingClientRect = () => new DOMRect(10, 10, 100, 50);
    overlay.marks(['include', 'exclude', 'row', 'player', 'picked'].map((kind) => ({ el, kind })));
    expect([...root.querySelectorAll('.mark')].map((m) => m.textContent)).toEqual([
      'Can be selected',
      'Never select',
      'Row',
      'Player',
      '',
    ]);
  });
});
