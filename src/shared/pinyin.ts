// From the Latin letters of a Chinese word's sound (pinyin) to the words that
// are written for it. Pure; the word list is Android's own open-source one
// (docs/DECISIONS.md, 2026-12-24) and is read by the shell (main/pinyin.ts).

/** Letters to their words, best first: "beijing" to "53177 北京 背景". The number is how common the first is. */
export type PinyinList = ReadonlyMap<string, string>;

/** A word that could be meant, and how many of the letters it uses up. */
export type PinyinWord = readonly [word: string, letters: number];

/** The most letters looked at together; a longer run is typed in parts. */
export const MAX_PINYIN = 40;
const MOST = 60;

const wordsAt = (list: PinyinList, letters: string): string[] => list.get(letters)?.split(' ').slice(1) ?? [];
const commonness = (entry: string): number => Number(entry.slice(0, entry.indexOf(' ')));

/** The list's keys in order, for finding those that begin with some letters. */
const ordered = new WeakMap<PinyinList, string[]>();
function beginningWith(list: PinyinList, letters: string): string[] {
  let keys = ordered.get(list);
  if (!keys) ordered.set(list, (keys = [...list.keys()].sort()));
  let low = 0;
  let high = keys.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (keys[middle]! < letters) low = middle + 1;
    else high = middle;
  }
  const out: string[] = [];
  for (let i = low; i < keys.length && keys[i]!.startsWith(letters); i++) out.push(keys[i]!);
  return out;
}

/** The whole of it as a few words in a row, the fewest and so the longest there are; null when some letters fit nothing. */
function inWords(list: PinyinList, letters: string): string | null {
  const best: (string[] | null)[] = [[]];
  for (let end = 1; end <= letters.length; end++) {
    best[end] = null;
    for (let from = 0; from < end; from++) {
      const before = best[from];
      const word = before ? wordsAt(list, letters.slice(from, end))[0] : undefined;
      if (before && word && before.length + 1 < (best[end]?.length ?? Infinity)) best[end] = [...before, word];
    }
  }
  return best[letters.length]?.join('') ?? null;
}

/**
 * What the letters typed so far could mean, best first: the words that sound
 * just like that; for longer runs a guess at the whole; the common words that
 * begin so, so that a word need not be typed to its end on a remote; then the
 * words for the first part, after which the rest is asked for again.
 */
export function pinyinWords(list: PinyinList, typed: string): PinyinWord[] {
  const letters = typed.toLowerCase().slice(0, MAX_PINYIN);
  if (!/^[a-z]+$/.test(letters)) return [];
  const out = new Map<string, number>();
  const add = (word: string, uses: number): void => void (out.has(word) || out.set(word, uses));
  const exact = wordsAt(list, letters);
  for (const w of exact) add(w, letters.length);
  if (!exact.length) {
    const guess = inWords(list, letters);
    if (guess) add(guess, letters.length);
  }
  const longer = beginningWith(list, letters)
    .filter((k) => k !== letters)
    .map((k) => list.get(k)!)
    .sort((a, b) => commonness(b) - commonness(a))
    .slice(0, exact.length > 5 ? 3 : 8);
  // After the first few exact ones: what is just begun is a guess, what sounds the same is not.
  const sure = [...out].slice(0, 5);
  const rest = [...out].slice(5);
  out.clear();
  for (const [w, n] of sure) out.set(w, n);
  for (const entry of longer) add(entry.split(' ')[1]!, letters.length);
  for (const [w, n] of rest) add(w, n);
  for (let n = letters.length - 1; n > 0 && out.size < MOST; n--)
    for (const w of wordsAt(list, letters.slice(0, n))) add(w, n);
  return [...out].slice(0, MOST);
}
