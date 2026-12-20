import { describe, expect, it } from 'vitest';
import { compareVersions, inRange, parseRange, parseVersion, wantsNewer } from '../src/shared/ranges';

const v = (text: string): readonly [number, number, number] => parseVersion(text)!;
const holds = (range: string, version: string): boolean => inRange(parseRange(range)!, v(version));

describe('parseVersion and compareVersions', () => {
  it('reads three numbers and nothing else', () => {
    expect(parseVersion('0.5.1')).toEqual([0, 5, 1]);
    for (const bad of ['0.5', '0.5.1-beta', 'v0.5.1', '', 7, null, '1.2.3.4']) expect(parseVersion(bad)).toBeNull();
  });

  it('compares by number, not by text', () => {
    expect(compareVersions(v('0.10.0'), v('0.9.9'))).toBeGreaterThan(0);
    expect(compareVersions(v('0.5.1'), v('0.5.1'))).toBe(0);
    expect(compareVersions(v('0.4.4'), v('0.5.0'))).toBeLessThan(0);
  });
});

describe('parseRange and inRange', () => {
  it('matches a lower bound, a window and a single version', () => {
    expect(holds('>=0.5.1', '0.5.1')).toBe(true);
    expect(holds('>=0.5.1', '0.5.0')).toBe(false);
    expect(holds('>=0.5.1', '1.0.0')).toBe(true);
    expect(holds('>=0.5.1 <0.6.0', '0.5.9')).toBe(true);
    expect(holds('>=0.5.1 <0.6.0', '0.6.0')).toBe(false);
    expect(holds('>0.5.1', '0.5.1')).toBe(false);
    expect(holds('<=0.5.1', '0.5.1')).toBe(true);
    expect(holds('0.5.1', '0.5.1')).toBe(true);
    expect(holds('=0.5.1', '0.5.2')).toBe(false);
    expect(holds('>= 0.5.1', '0.5.1')).toBe(true);
  });

  it('takes alternatives joined by ||', () => {
    expect(holds('<0.5.0 || >=0.7.0', '0.4.4')).toBe(true);
    expect(holds('<0.5.0 || >=0.7.0', '0.6.0')).toBe(false);
    expect(holds('<0.5.0 || >=0.7.0', '0.7.1')).toBe(true);
  });

  it('refuses what it cannot read, rather than reading it as "any"', () => {
    for (const bad of ['', '^0.5.1', '~0.5', '0.5.x', '*', '>=0.5.1 ||', 'latest', '>=0.5', 7, null, 'x'.repeat(300)])
      expect(parseRange(bad), String(bad)).toBeNull();
  });
});

describe('wantsNewer', () => {
  const later = (range: string, version: string): boolean => wantsNewer(parseRange(range)!, v(version));

  it('is true when the range is for later versions only', () => {
    expect(later('>=0.5.1', '0.5.0')).toBe(true);
    expect(later('>0.5.1', '0.5.1')).toBe(true);
    expect(later('>=0.6.0 <0.7.0', '0.5.1')).toBe(true);
    expect(later('0.6.0', '0.5.1')).toBe(true);
  });

  it('is false when the range includes this version or has left it behind', () => {
    expect(later('>=0.5.1', '0.5.1')).toBe(false);
    expect(later('<0.5.1', '0.6.0')).toBe(false);
    expect(later('>=0.4.0 <0.5.0', '0.5.1')).toBe(false);
    // A window that holds nothing at all promises nothing.
    expect(later('>=0.7.0 <0.6.0', '0.5.1')).toBe(false);
  });
});
