// The words on Crumpet Browser's own screens, in the person's language. Each
// text stands in the code in English, passed through `l(...)`; the other
// languages are tables in src/i18n/, one file each, keyed by the English. The
// shell reads the one that is wanted and hands it to its screens as they
// start. A text with no translation is shown in English. scripts/i18n.mjs
// gathers the texts and fails the checks when a table lacks one.
import { PRODUCT } from './product';

/** The languages there is a table for, beside English. */
export const TRANSLATED = ['ar', 'de', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'pt', 'ru', 'zh'] as const;
export type Translated = (typeof TRANSLATED)[number];
export type UiLanguage = 'en' | Translated;

/** The forms a counted text has: English needs two, Arabic six (the names are the Unicode plural rules'). */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Table = Record<string, string | PluralForms>;
/** What the shell hands to a screen or a page's layer as it starts. */
export interface Words {
  language: UiLanguage;
  table: Table;
}

const ENGLISH: Words = { language: 'en', table: {} };
let words: Words = ENGLISH;
let plurals = new Intl.PluralRules('en');

/** Puts a language's words in place for every text asked for from now on. */
export function useWords(next: Words | undefined): void {
  words = next ?? ENGLISH;
  plurals = new Intl.PluralRules(words.language);
}

/** The language the words are in now. */
export const uiLanguage = (): UiLanguage => words.language;

type Gaps = Record<string, string | number>;

// `{app}` is Crumpet Browser's own name, and needs no filling in by the caller.
// In a language read from the right, what fills a gap is set off with
// Unicode's isolates: without them the slash a folder begins with moved to its end.
const apart = (said: string | number): string =>
  typeof said === 'string' && words.language === 'ar' ? `\u2068${said}\u2069` : String(said);
const fill = (text: string, gaps: Gaps): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name === 'app' ? PRODUCT.name : !(name in gaps) ? whole : apart(gaps[name]!),
  );

/** The text in the person's language, with its `{gaps}` filled in. */
export function l(text: string, gaps: Gaps = {}): string {
  const found = Object.hasOwn(words.table, text) ? words.table[text] : undefined;
  return fill(typeof found === 'string' ? found : text, gaps);
}

/** A text about a number of things. `{n}` is the number; the English is given for one and for any other number. */
export function ln(n: number, one: string, other: string, gaps: Gaps = {}): string {
  const found = Object.hasOwn(words.table, other) ? words.table[other] : undefined;
  const text =
    typeof found === 'object' ? (found[plurals.select(n)] ?? found.other) : (found ?? (n === 1 ? one : other));
  return fill(text, { n, ...gaps });
}

/** Marks a text kept in a constant, for the script that gathers them. Whoever shows it passes it through `l`. */
export const msg = <T extends string>(text: T): T => text;

/** Several things in a row, the way the language joins them: "a, b and c". */
export const list = (items: string[]): string =>
  new Intl.ListFormat(words.language === 'en' ? 'en-GB' : words.language, { type: 'conjunction' }).format(items);

/** The language to show, from those the system or the person asks for, best first. English when none has a table. */
export function pickLanguage(wanted: readonly string[]): UiLanguage {
  for (const tag of wanted) {
    const base = tag.toLowerCase().split(/[-_.@]/)[0] ?? '';
    if (base === 'en') return 'en';
    const found = TRANSLATED.find((t) => t === base);
    if (found) return found;
  }
  return 'en';
}

/** Arabic is read from the right. */
export const direction = (language: UiLanguage): 'rtl' | 'ltr' => (language === 'ar' ? 'rtl' : 'ltr');
