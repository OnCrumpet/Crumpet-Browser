import { describe, expect, it } from 'vitest';
import { cutAtWord, noticeMs, shortName, NOTICE_LETTERS } from '../src/shared/notice';

describe('messages at the bottom of the screen', () => {
  it('stay for as long as they take to read, and never less than asked', () => {
    expect(noticeMs('Listening. Speak now', 6000)).toBe(6000);
    expect(noticeMs('x'.repeat(200), 6000)).toBe(17000);
    expect(noticeMs('x'.repeat(48), 2500)).toBe(4000);
  });

  it('are cut after a whole word, and not at all when they fit', () => {
    expect(cutAtWord('It fits')).toBe('It fits');
    expect(cutAtWord('one two three four', 12)).toBe('one two…');
    expect(cutAtWord('one two three four', 14)).toBe('one two three…');
    const cut = cutAtWord('word '.repeat(80));
    expect(cut.length).toBeLessThanOrEqual(NOTICE_LETTERS);
    expect(cut.endsWith('word…')).toBe(true);
  });

  it('are cut anywhere when there is no space to cut at', () => {
    expect(cutAtWord('x'.repeat(30), 10)).toBe(`${'x'.repeat(9)}…`);
  });

  it('shorten a long file name in its middle, keeping its ending', () => {
    expect(shortName('photo.jpg')).toBe('photo.jpg');
    const short = shortName(`${'a very long name '.repeat(12)}.tar.gz`);
    expect(short).toHaveLength(60);
    expect(short).toMatch(/^a very long name .*….*\.tar\.gz$/);
    // The longest message there is with a file's name in it keeps its advice.
    const said = `${short} is not saved: there is not enough room for it there. Menu, Downloads can try again`;
    expect(cutAtWord(said)).toBe(said);
  });
});
