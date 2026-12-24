// The Chinese word list for the on-screen keyboard (shared/pinyin.ts): 65,000
// words with how they sound, made at build time into dist/pinyin.txt
// (scripts/pinyin.mjs). Read when the first word is typed, and only by those
// who type Chinese: it is a megabyte and more.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pinyinWords, type PinyinList, type PinyinWord } from '../shared/pinyin';

let list: PinyinList | undefined;

function wordList(): PinyinList {
  try {
    return new Map(
      readFileSync(join(__dirname, 'pinyin.txt'), 'utf8')
        .split('\n')
        .map((line): [string, string] => {
          const at = line.indexOf(' ');
          return [line.slice(0, at), line.slice(at + 1)];
        }),
    );
  } catch (err) {
    console.log(`[longboard] pinyin: the word list could not be read (${String(err).slice(0, 160)})`);
    return new Map();
  }
}

/** The Chinese words that Latin letters sound like, best first. */
export function chineseFor(typed: string): PinyinWord[] {
  list ??= wordList();
  return pinyinWords(list, typed);
}
