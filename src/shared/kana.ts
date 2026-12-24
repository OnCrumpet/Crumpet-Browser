// Turns Latin letters into Japanese kana, the way Japanese is typed on a
// computer (ka is か, sha is しゃ, a doubled consonant a small っ). Pure.
// [No kanji: that takes a dictionary of its own.]

const ROWS: Readonly<Record<string, string>> = {
  '': 'あいうえお',
  k: 'かきくけこ',
  s: 'さしすせそ',
  t: 'たちつてと',
  n: 'なにぬねの',
  h: 'はひふへほ',
  m: 'まみむめも',
  r: 'らりるれろ',
  g: 'がぎぐげご',
  z: 'ざじずぜぞ',
  d: 'だぢづでど',
  b: 'ばびぶべぼ',
  p: 'ぱぴぷぺぽ',
  l: 'らりるれろ',
};
const VOWELS = 'aiueo';
const KANA = new Map<string, string>();
for (const [c, row] of Object.entries(ROWS)) [...row].forEach((k, i) => KANA.set(c + VOWELS[i]!, k));
// The "i" kana with a small や, ゆ, よ (and ぇ), under each of the spellings in use.
const small = (stem: string, kana: string): void =>
  [...'ゃゅぇょ'].forEach((k, i) => KANA.set(stem + 'aueo'[i]!, kana + k));
for (const [stem, kana] of [
  ['ky', 'き'],
  ['sy', 'し'],
  ['sh', 'し'],
  ['ty', 'ち'],
  ['ch', 'ち'],
  ['cy', 'ち'],
  ['ny', 'に'],
  ['hy', 'ひ'],
  ['my', 'み'],
  ['ry', 'り'],
  ['gy', 'ぎ'],
  ['zy', 'じ'],
  ['jy', 'じ'],
  ['j', 'じ'],
  ['by', 'び'],
  ['py', 'ぴ'],
] as const)
  small(stem, kana);
for (const [latin, kana] of Object.entries({
  shi: 'し',
  chi: 'ち',
  tsu: 'つ',
  ji: 'じ',
  ya: 'や',
  yu: 'ゆ',
  yo: 'よ',
  wa: 'わ',
  wo: 'を',
  wi: 'うぃ',
  we: 'うぇ',
  fu: 'ふ',
  fa: 'ふぁ',
  fi: 'ふぃ',
  fe: 'ふぇ',
  fo: 'ふぉ',
  va: 'ゔぁ',
  vi: 'ゔぃ',
  vu: 'ゔ',
  ve: 'ゔぇ',
  vo: 'ゔぉ',
  thi: 'てぃ',
  dhi: 'でぃ',
  '-': 'ー',
}))
  KANA.set(latin, kana);

/** The letters as hiragana. What does not make a sound yet stays as it is; an "n" at the end is ん. */
export function hiragana(letters: string): string {
  let out = '';
  let rest = letters.toLowerCase();
  while (rest) {
    const size = [3, 2, 1].find((n) => rest.length >= n && KANA.has(rest.slice(0, n)));
    if (size) {
      out += KANA.get(rest.slice(0, size))!;
      rest = rest.slice(size);
    } else if (rest[0] === 'n' && (rest.length === 1 || !/[aiueoy]/.test(rest[1]!))) {
      out += 'ん';
      // "nn" is one ん, unless the second begins a sound of its own: konnichiha is こんにちは.
      rest = rest.slice(/^nn(?![aiueoy])/.test(rest) ? 2 : 1);
    } else if (/^([a-z])\1|^tch/.test(rest)) {
      out += 'っ';
      rest = rest.slice(1);
    } else {
      out += rest[0]!;
      rest = rest.slice(1);
    }
  }
  return out;
}

/** The same sounds in katakana, which foreign names and titles are written in. */
export const katakana = (kana: string): string =>
  kana.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
