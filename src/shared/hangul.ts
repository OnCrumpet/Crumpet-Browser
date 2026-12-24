// Puts Korean letters together into syllables, as every Korean keyboard does:
// ㅎ ㅏ ㄴ ㄱ ㅡ ㄹ is typed, 한글 is what stands there. The rule is arithmetic
// on Unicode's Hangul block (The Unicode Standard, section 3.12). Pure.

const LEAD = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const VOWEL = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const TAIL = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
/** Two letters that share a place at the end of a syllable, or make one vowel. */
const PAIRS: Readonly<Record<string, string>> = {
  ㄱㅅ: 'ㄳ',
  ㄴㅈ: 'ㄵ',
  ㄴㅎ: 'ㄶ',
  ㄹㄱ: 'ㄺ',
  ㄹㅁ: 'ㄻ',
  ㄹㅂ: 'ㄼ',
  ㄹㅅ: 'ㄽ',
  ㄹㅌ: 'ㄾ',
  ㄹㅍ: 'ㄿ',
  ㄹㅎ: 'ㅀ',
  ㅂㅅ: 'ㅄ',
  ㅗㅏ: 'ㅘ',
  ㅗㅐ: 'ㅙ',
  ㅗㅣ: 'ㅚ',
  ㅜㅓ: 'ㅝ',
  ㅜㅔ: 'ㅞ',
  ㅜㅣ: 'ㅟ',
  ㅡㅣ: 'ㅢ',
};

interface Syllable {
  lead: string;
  vowel: string;
  /** One letter, or the two of a pair. */
  tail: string[];
  letters: number;
}

const tailOf = (tail: string[]): string => (tail.length === 2 ? PAIRS[tail.join('')]! : (tail[0] ?? ''));

function written(s: Syllable): string {
  if (!s.lead || !s.vowel) return s.lead + s.vowel;
  const at =
    (LEAD.indexOf(s.lead) * VOWEL.length + VOWEL.indexOf(s.vowel)) * TAIL.length + TAIL.indexOf(tailOf(s.tail));
  return String.fromCodePoint(0xac00 + at);
}

/** The letters as syllables: what is written, and how many of the letters each took. */
export function hangul(letters: string): { text: string; letters: number }[] {
  const out: Syllable[] = [];
  for (const c of letters) {
    const last = out.at(-1);
    const begin = (lead: string, vowel: string): void => void out.push({ lead, vowel, tail: [], letters: 1 });
    if (!VOWEL.includes(c)) {
      if (!last?.lead || !last.vowel) begin(c, '');
      else if (!last.tail.length && TAIL.includes(c)) {
        last.tail = [c];
        last.letters += 1;
      } else if (last.tail.length === 1 && PAIRS[last.tail[0] + c]) {
        last.tail.push(c);
        last.letters += 1;
      } else begin(c, '');
      continue;
    }
    if (!last) begin('', c);
    else if (last.lead && !last.vowel) {
      last.vowel = c;
      last.letters += 1;
    } else if (!last.tail.length && PAIRS[last.vowel + c]) {
      last.vowel = PAIRS[last.vowel + c]!;
      last.letters += 1;
    } else if (last.tail.length) {
      // The last letter belongs to the vowel after it: 한 and ㅏ are 하나.
      const lead = last.tail.pop()!;
      last.letters -= 1;
      out.push({ lead, vowel: c, tail: [], letters: 2 });
    } else begin('', c);
  }
  return out.map((s) => ({ text: written(s), letters: s.letters }));
}
