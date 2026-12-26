import { describe, expect, it } from 'vitest';
import { crumpetTv } from '../src/platform';
import { isSmallPicture } from '../src/shared/small-picture';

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
