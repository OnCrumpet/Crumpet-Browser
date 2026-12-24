// Reads the words for Crumpet Browser's own screens (shared/i18n.ts) from where
// the build puts them: dist/i18n/<language>.json has them all, and
// <language>.layer.json the few the layer says on websites.
import { join } from 'node:path';

import { pickLanguage, useWords, type Table, type Words } from '../shared/i18n';
import { readJson } from './store';

let forPages: Words | undefined;

/** Puts Crumpet Browser into the best language there is a table for, from those wanted, best first. */
export function speak(wanted: readonly string[]): void {
  const language = pickLanguage(wanted);
  if (language === 'en') return;
  const table = readJson(join(__dirname, 'i18n', `${language}.json`)) as Table | null;
  if (!table) return;
  allWords = { language, table };
  forPages = { language, table: (readJson(join(__dirname, 'i18n', `${language}.layer.json`)) as Table | null) ?? {} };
  useWords(allWords);
}

let allWords: Words | undefined;

/** Every word, for Crumpet Browser's own screens. Undefined in English. */
export const screenWords = (): Words | undefined => allWords;
/** The layer's words, for a website. */
export const pageWords = (): Words | undefined => forPages;
