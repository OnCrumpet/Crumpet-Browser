// @vitest-environment jsdom
// How Crumpet Browser's controls over a video look and what they say (src/layer/ui/player-bar.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { BAR_CSS, PlayerBar, type BarView } from '../src/layer/ui/player-bar';

const view = (over: Partial<BarView> = {}): BarView => ({
  title: 'A made-up film',
  place: { at: '1:00', length: '10:00', share: 0.1 },
  buttons: [
    { id: 'play', label: 'Pause' },
    { id: 'site', label: "Site's controls" },
  ],
  playing: true,
  at: 'play',
  question: null,
  ...over,
});
const asks = { title: 'Use them', answers: [{ label: 'One' }, { label: 'Two', note: 'more' }], at: 1 };

/** How light a colour is, as WCAG counts it. */
const light = (css: string): number => {
  const [r, g, b] = (
    /^#/.test(css) ? [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)) : css.match(/\d+/g)!.map(Number)
  ).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** What the bar is at its words: its own background is a gradient that ends in this. */
const BEHIND = '#0b0e13';
const contrast = (el: Element): number => {
  const inked = getComputedStyle(el).color;
  let on: Element | null = el;
  while (on && /^(rgba\(0, 0, 0, 0\)|transparent|)$/.test(getComputedStyle(on).backgroundColor)) on = on.parentElement;
  const [a, b] = [light(inked), light(on ? getComputedStyle(on).backgroundColor : BEHIND)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (a + 0.05) / (b + 0.05);
};

describe('the controls over a video', () => {
  let bar: PlayerBar;
  beforeEach(() => {
    document.body.replaceChildren();
    const style = document.createElement('style');
    // jsdom does not work out sizes; the colours are what is looked at.
    style.textContent = BAR_CSS;
    bar = new PlayerBar(document);
    document.head.replaceChildren(style);
    document.body.append(bar.el);
  });
  it('can be read, whichever button or answer the highlight is on', () => {
    for (const v of [
      view(),
      view({ at: 'site' }),
      view({ at: 'progress' }),
      view({ question: asks }),
      view({ question: { ...asks, at: 0 } }),
    ]) {
      bar.show(v);
      const parts = [...bar.el.querySelectorAll(v.question ? '.ask .a, .ask small' : '.b, .at, .length')];
      expect(parts.length).toBeGreaterThan(1);
      for (const el of parts) expect(contrast(el), el.outerHTML).toBeGreaterThan(4.5);
    }
  });
  it('shows which one that is', () => {
    bar.show(view({ question: asks }));
    const [one, two] = bar.el.querySelectorAll('.ask .a');
    expect(getComputedStyle(two!).backgroundColor).not.toBe(getComputedStyle(one!).backgroundColor);
  });
  it('has a name on everything that can be pressed', () => {
    bar.show(view({ question: asks }));
    for (const el of bar.el.querySelectorAll('[role="button"], [role="slider"], [role="group"]'))
      expect(el.getAttribute('aria-label') || el.textContent?.trim(), el.outerHTML).toBeTruthy();
  });
});
