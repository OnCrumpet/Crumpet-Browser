import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { direction, l, list, ln, pickLanguage, TRANSLATED, useWords } from '../src/shared/i18n';

afterEach(() => useWords(undefined));

describe('the words on the screens', () => {
  it('are English where nothing else is given, with the gaps filled', () => {
    expect(l('Quit {app}')).toBe('Quit Crumpet Browser');
    expect(l('Take {name} off', { name: 'ARTE' })).toBe('Take ARTE off');
    expect(l('A {gap} nobody filled')).toBe('A {gap} nobody filled');
    expect(ln(1, '{n} tab', '{n} tabs')).toBe('1 tab');
    expect(ln(3, '{n} tab', '{n} tabs')).toBe('3 tabs');
    expect(list(['a', 'b', 'c'])).toBe('a, b and c');
  });

  it('come from the table, and from the English where the table has none', () => {
    useWords({ language: 'de', table: { Menu: 'Menü' } });
    expect(l('Menu')).toBe('Menü');
    expect(l('Settings')).toBe('Settings');
    // A name every object has is not a translation.
    expect(l('constructor')).toBe('constructor');
    expect(list(['a', 'b'])).toBe('a und b');
  });

  it('take the form the language has for a number', () => {
    useWords({
      language: 'ru',
      table: { '{n} tabs': { one: '{n} вкладка', few: '{n} вкладки', many: '{n} вкладок', other: '{n} вкладки' } },
    });
    expect([1, 2, 5, 11, 21].map((n) => ln(n, '{n} tab', '{n} tabs'))).toEqual([
      '1 вкладка',
      '2 вкладки',
      '5 вкладок',
      '11 вкладок',
      '21 вкладка',
    ]);
  });

  it('are in the first language wanted that has a table', () => {
    expect(pickLanguage(['zh_CN.UTF-8'])).toBe('zh');
    expect(pickLanguage(['nl-NL', 'fr-FR', 'en'])).toBe('fr');
    expect(pickLanguage(['en-GB', 'fr'])).toBe('en');
    expect(pickLanguage(['nl', 'C'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });

  it('are read from the right in Arabic only', () => {
    expect(TRANSLATED.filter((t) => direction(t) === 'rtl')).toEqual(['ar']);
  });

  it('keep a folder whole among words read from the right', () => {
    useWords({ language: 'ar', table: { 'Saved in {folder}': 'حُفظ في {folder}' } });
    expect(l('Saved in {folder}', { folder: '/home/x' })).toBe('حُفظ في \u2068/home/x\u2069');
  });

  it('are there in each language, for the same texts', () => {
    const keys = (t: string): string[] =>
      Object.keys(JSON.parse(readFileSync(`src/i18n/${t}.json`, 'utf8')) as object).sort();
    const first = keys(TRANSLATED[0]);
    expect(first.length).toBeGreaterThan(600);
    for (const t of TRANSLATED) expect(keys(t)).toEqual(first);
  });

  it("are gathered from the Android app's Kotlin and from what the preload says on a site, too", async () => {
    const script = '../scripts/i18n.mjs';
    const { gather } = (await import(script)) as { gather: () => Promise<{ texts: Map<string, unknown> }> };
    const { texts } = await gather();
    expect(texts.get('This page could not be opened')).toMatchObject({ app: true, layer: false });
    expect(texts.get('There is no sign-in form on this page now')).toMatchObject({ app: false, layer: true });
  });
});
