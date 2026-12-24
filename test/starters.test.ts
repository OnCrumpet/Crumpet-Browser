import { describe, expect, it } from 'vitest';
import { siteKey } from '../src/shared/address';
import { MAX_STARTERS, parseRemoved, STARTERS, startersFor } from '../src/shared/starters';

const names = (q: Partial<Parameters<typeof startersFor>[0]> = {}): string[] =>
  startersFor({ language: 'en', onHome: [], removed: [], ...q }).map((s) => s.name);

describe('sites to try', () => {
  it('are each on the list once, over https, with word of when they were tried', () => {
    expect(new Set(STARTERS.map((s) => siteKey(s.url))).size).toBe(STARTERS.length);
    for (const s of STARTERS) {
      expect(new URL(s.url).protocol).toBe('https:');
      expect(s.seen).toMatch(/^\d{4}-\d{2}-\d{2}, /);
    }
  });

  it('begin with those in the language, and leave out those in another', () => {
    expect(names()).toContain('YouTube');
    expect(names()).not.toContain('iQIYI');
    expect(names()).not.toContain('ARTE');
    expect(names({ language: 'zh' })[0]).toBe('iQIYI');
    expect(names({ language: 'fr' })[0]).toBe('ARTE');
    for (const language of ['en', 'zh', 'de']) expect(names({ language }).length).toBeLessThanOrEqual(MAX_STARTERS);
  });

  it('leave out what is on Home already and what was taken off', () => {
    expect(names({ onHome: ['https://www.youtube.com/watch?v=1'] })).not.toContain('YouTube');
    expect(names({ removed: ['netflix.com'] })).not.toContain('Netflix');
  });

  it('remember what was taken off, and drop what is no site of theirs', () => {
    const netflix = siteKey('https://www.netflix.com/');
    expect(parseRemoved({ notOffered: [netflix, netflix, 'made.up', 4] })).toEqual([netflix]);
    for (const bad of [undefined, null, 'x', {}, { notOffered: 'x' }]) expect(parseRemoved(bad)).toEqual([]);
  });
});
