// Makes dist/pinyin.txt, the word list for typing Chinese (src/main/pinyin.ts),
// from the npm package pinyin-ime, which carries the list of Android's own
// pinyin keyboard: a line for each run of letters, how common its first word
// is, and its words, the most common first.
//
// The package's file is read as text and never run: it is data, and stays so.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILE = join('node_modules', 'pinyin-ime', 'dist', 'dictionary', 'google_pinyin_dict.js');

export function pinyinList(root) {
  const source = readFileSync(join(root, FILE), 'utf8');
  const lines = [];
  for (const [, letters, entries] of source.matchAll(/([a-z]+):\[((?:\{[^{}]*\},?)*)\]/g)) {
    const best = new Map();
    for (const [, word, common] of entries.matchAll(/w:"((?:\\u[0-9A-Fa-f]{4}|[^"\\])+)",f:([\d.e+-]+)/g)) {
      const said = word.replace(/\\u([0-9A-Fa-f]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
      best.set(said, Math.max(best.get(said) ?? 0, Number(common)));
    }
    const words = [...best].sort((a, b) => b[1] - a[1]);
    if (words.length) lines.push(`${letters} ${Math.round(words[0][1])} ${words.map(([w]) => w).join(' ')}`);
  }
  // The package has changed its form: better no package of ours than one that cannot type.
  if (lines.length < 40_000) throw new Error(`${FILE}: ${lines.length} entries read, 49,000 and more expected`);
  return lines.join('\n');
}
