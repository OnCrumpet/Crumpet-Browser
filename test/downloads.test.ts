import { describe, expect, it } from 'vitest';
import { glanceOf, shareOf, timeLeftText, underWayText, whyNotSaved, type UnderWay } from '../src/shared/downloads';

const MB = 1024 * 1024;
const file = (more: Partial<UnderWay> = {}): UnderWay => ({
  name: 'a.tar.gz',
  received: 25 * MB,
  total: 100 * MB,
  bytesPerSecond: 0,
  saving: false,
  ...more,
});

describe('how far downloads have got', () => {
  it('says how long is left only when there is something to go by', () => {
    expect(timeLeftText(100, 0)).toBe('');
    expect(timeLeftText(0, 10)).toBe('');
    expect(timeLeftText(-1, 10)).toBe('');
    expect(timeLeftText(100, 10)).toBe('less than a minute left');
    expect(timeLeftText(1200, 10)).toBe('about 2 min left');
    expect(timeLeftText(3600, 1)).toBe('about 1 hour left');
    expect(timeLeftText(7200, 1)).toBe('about 2 hours left');
    expect(timeLeftText(1e9, 1)).toBe('');
  });

  it('keeps the share between nothing and all', () => {
    expect(shareOf(1, 0)).toBeNull();
    expect(shareOf(1, 4)).toBe(0.25);
    expect(shareOf(9, 4)).toBe(1);
  });

  it('puts it in words', () => {
    expect(underWayText(file())).toBe('25% of 100 MB');
    expect(underWayText(file({ bytesPerSecond: MB }))).toBe('25% of 100 MB, about 1 min left');
    expect(underWayText(file({ saving: true }))).toBe('Saving, 25% of 100 MB');
    expect(underWayText(file({ total: 0, bytesPerSecond: MB }))).toBe('25.0 MB so far');
  });

  it('draws one file as itself and several as one', () => {
    expect(glanceOf([], true)).toBeNull();
    expect(glanceOf([file()], true)).toEqual({ title: 'a.tar.gz', text: '25% of 100 MB', share: 0.25, card: true });
    expect(glanceOf([file(), file({ received: 75 * MB })], false)).toEqual({
      title: '2 downloads',
      text: '50% of 200 MB',
      share: 0.5,
      card: false,
    });
    expect(glanceOf([file(), file({ total: 0 })], false)?.share).toBeNull();
  });

  it('says why a file could not be saved', () => {
    expect(whyNotSaved('ENOSPC')).toBe('there is not enough room there');
    expect(whyNotSaved('EROFS')).toBe('Crumpet Browser may not write there');
    expect(whyNotSaved('ENOTKEPT')).toBe('the Flatpak has no access to that folder');
    expect(whyNotSaved(undefined)).toBe('the folder cannot be used');
  });
});
