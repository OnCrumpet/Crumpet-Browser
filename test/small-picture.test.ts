import { describe, expect, it } from 'vitest';
import { crumpetTv } from '../src/platform';
import { cornerIn, CORNERS, isSmallPicture, nextCorner, smallPageBounds } from '../src/shared/small-picture';

describe('the small second picture of a TV', () => {
  const tv = { width: 1920, height: 1080 };
  it('is at most half of the screen, both ways', () => {
    expect(isSmallPicture({ width: 576, height: 324 }, tv)).toBe(true);
    expect(isSmallPicture({ width: 960, height: 540 }, tv)).toBe(true);
    expect(isSmallPicture({ width: 1920, height: 1080 }, tv)).toBe(false);
    // Half of the screen beside another app, as on a desktop.
    expect(isSmallPicture({ width: 960, height: 1080 }, tv)).toBe(false);
    expect(isSmallPicture({ width: 1920, height: 540 }, tv)).toBe(false);
  });
  it('is not a window that has no size yet', () => {
    expect(isSmallPicture({ width: 0, height: 0 }, tv)).toBe(false);
  });
  it('is only known on a TV with Crumpet OS', () => {
    expect(crumpetTv({ XDG_SESSION_DESKTOP: 'crumpet-bigscreen' })).toBe(true);
    expect(crumpetTv({ XDG_SESSION_DESKTOP: 'plasma-bigscreen' })).toBe(false);
    expect(crumpetTv({})).toBe(false);
  });
});

describe('a page small over another one', () => {
  const tv = { width: 1920, height: 1080 };
  const free = { strip: 0, side: 'right' as const, keyboard: false, mirrored: false };
  it('is where the home screen has its own small picture', () => {
    expect(smallPageBounds(tv, 'bottom right', free)).toEqual({ x: 1301, y: 713, width: 576, height: 324 });
    expect(smallPageBounds(tv, 'top left', free)).toEqual({ x: 43, y: 43, width: 576, height: 324 });
  });
  it('is in the same corner of the screen where the engine counts from the right', () => {
    for (const corner of CORNERS)
      for (const more of [free, { ...free, strip: 700, side: 'left' as const }]) {
        const { x, width } = smallPageBounds(tv, corner, more);
        expect(smallPageBounds(tv, corner, { ...more, mirrored: true }).x).toBe(1920 - x - width);
      }
  });
  it('lies over no panel and no keyboard', () => {
    for (const corner of CORNERS) {
      const beside = smallPageBounds(tv, corner, { ...free, strip: 700 });
      expect(beside.x).toBeGreaterThanOrEqual(0);
      expect(beside.x + beside.width).toBeLessThanOrEqual(1920 - 700);
      // The panel is at the left in Arabic.
      const other = smallPageBounds(tv, corner, { ...free, strip: 700, side: 'left' });
      expect(other.x).toBeGreaterThanOrEqual(700);
      expect(other.x + other.width).toBeLessThanOrEqual(1920);
      const over = smallPageBounds(tv, corner, { ...free, keyboard: true });
      expect(over.y + over.height).toBeLessThan(540);
    }
  });
  it('goes round all four corners', () => {
    let at: (typeof CORNERS)[number] = CORNERS[0];
    const seen = new Set<string>([at]);
    for (let i = 0; i < 3; i++) seen.add((at = nextCorner(at)));
    expect(seen.size).toBe(4);
    expect(nextCorner(at)).toBe(CORNERS[0]);
  });
  it('takes the corner from the home screen only when that names one', () => {
    expect(cornerIn('{"window":"{1}","spot":"top left"}')).toBe('top left');
    for (const other of ['{"spot":"middle"}', '{}', 'null', '', 'no', undefined, 3]) expect(cornerIn(other)).toBeNull();
  });
});
