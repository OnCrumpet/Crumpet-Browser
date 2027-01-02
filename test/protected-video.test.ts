import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/shared/config';
import { PROTECTED_VIDEO_WORDS, protectedVideoAt } from '../src/shared/protected-video';
import { changeSetting, resetSettings } from '../src/shared/settings';

describe('whether the component for protected video may be downloaded', () => {
  const fresh = { setting: undefined, usedBefore: false, engineFetches: true };

  it('is asked in a data folder nobody has used', () => {
    expect(protectedVideoAt(fresh)).toBe('ask');
  });
  it('goes by the answer, whatever the engine was doing', () => {
    for (const usedBefore of [true, false])
      for (const engineFetches of [true, false]) {
        expect(protectedVideoAt({ setting: true, usedBefore, engineFetches })).toBe('yes');
        expect(protectedVideoAt({ setting: false, usedBefore, engineFetches })).toBe('no');
      }
  });
  it('leaves a copy from before the question as it was', () => {
    expect(protectedVideoAt({ ...fresh, usedBefore: true })).toBe('yes');
  });
  it('asks again after "not now", which left the engine switched off', () => {
    expect(protectedVideoAt({ setting: undefined, usedBefore: true, engineFetches: false })).toBe('ask');
  });
});

describe('a device switched off while the question is on screen', () => {
  it('is asked again, though the engine had not yet written down that it is switched off', () => {
    for (const engineFetches of [true, false])
      expect(protectedVideoAt({ setting: 'ask', usedBefore: true, engineFetches })).toBe('ask');
  });
  it('has that in config.json, which knows it from a mistake', () => {
    expect(parseConfig({ protectedVideo: 'ask' })).toMatchObject({ config: { protectedVideo: 'ask' }, problems: [] });
  });
});

describe('the setting', () => {
  it('is a yes, a no or still to be asked, and nothing else', () => {
    expect(parseConfig({ protectedVideo: false }).config.protectedVideo).toBe(false);
    expect(parseConfig({ protectedVideo: 'yes' }).config.protectedVideo).toBeUndefined();
    expect(parseConfig({ protectedVideo: 'yes' }).problems).toHaveLength(1);
    expect(changeSetting({ search: 'x' }, 'protectedVideo', true)).toEqual({ search: 'x', protectedVideo: true });
  });
  it('is asked about again when every setting is put back', () => {
    expect(resetSettings({ protectedVideo: false })).toEqual({});
  });
});

it('the question says whose the component is, where it comes from, and what a yes does', () => {
  expect(PROTECTED_VIDEO_WORDS.whose).toMatch(/Google's own software.*not part of.*do not supply/);
  expect(PROTECTED_VIDEO_WORDS.install).toMatch(/downloads it for you straight from Google/);
  expect(PROTECTED_VIDEO_WORDS.when(true)).toContain('closes and opens again');
  expect(PROTECTED_VIDEO_WORDS.when(false)).toContain('the next time you open');
});
