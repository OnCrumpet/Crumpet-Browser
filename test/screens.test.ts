import { describe, expect, it } from 'vitest';
import { PANEL_WIDTH, sizeUnit } from '../src/shared/chrome';

/** A unit such as sizeUnit gives, worked out for a view of this size, as the engine does. */
const pixels = (unit: string, width: number, height: number): number => {
  const sizes = { vh: height / 100, vw: width / 100, vmin: Math.min(width, height) / 100 };
  return Math.min(
    ...[...unit.matchAll(/([\d.]+)(vmin|vh|vw)/g)].map((m) => Number(m[1]) * sizes[m[2] as keyof typeof sizes]),
  );
};

describe('sizes on Crumpet Browser’s own screens', () => {
  it('are the same over Home and beside a website', () => {
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1280, 1024],
      [900, 1000],
    ] as const) {
      const home = pixels(sizeUnit(false, PANEL_WIDTH), width, height);
      const strip = pixels(sizeUnit(true, PANEL_WIDTH), width * PANEL_WIDTH, height);
      expect(strip).toBeCloseTo(home, 2);
    }
  });
  it('are never less than a touched screen needs', () => {
    expect(sizeUnit(false, 1)).toBe('max(var(--u-least, 0px), 1vmin)');
    expect(sizeUnit(true, PANEL_WIDTH)).toMatch(/^max\(var\(--u-least, 0px\), min\(/);
  });
  it('and in a panel that has the whole of an upright phone', () => {
    expect(pixels(sizeUnit(true, 1), 400, 900)).toBe(pixels(sizeUnit(false, 1), 400, 900));
  });
});
