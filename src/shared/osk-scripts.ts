// The alphabets the on-screen keyboard has beside the Latin one, by the
// language Crumpet Browser is in. Pure data; shared/osk.ts puts the faces together.
//
// Letters are in the order of each alphabet, as the Latin ones are
// (DECISIONS.md): on a remote what counts is finding a letter, and the order
// everybody knows is the alphabet's. Four rows of ten each, the digits being
// on the symbols face. Chinese and Japanese are typed with Latin letters that
// are turned into words above them, as on a computer.
import type { UiLanguage } from './i18n';

/** How what is typed becomes what is written: at once, or by way of a row to pick from. */
export type Compose = 'pinyin' | 'kana' | 'hangul';

export interface Script {
  /** Whether it is read from the right: its first letter is the last key of the first row. */
  rtl?: true;
  /** What the key that brings this alphabet is marked with. */
  sign: string;
  /** The faces, four rows of ten letters each with a space between; none where the Latin letters serve. */
  faces?: readonly (readonly string[])[];
  /** What the key to the second face says, on the first face and on the second. None: the letters have no second face. */
  turn?: readonly [string, string];
  compose?: Compose;
  /** What the row to pick from holds while nothing is typed: the signs the language ends its sentences with. */
  signs?: readonly string[];
}

const RUSSIAN = ['а б в г д е ё ж з и', 'й к л м н о п р с т', 'у ф х ц ч ш щ ъ ы ь', 'э ю я . , - ? ! : "'];
// Read from the right, so the alphabet begins at the right of each row.
const ARABIC = ['ا ب ت ث ج ح خ د ذ ر', 'ز س ش ص ض ط ظ ع غ ف', 'ق ك ل م ن ه و ي ء ة', 'أ إ آ ؤ ئ ى . ، ؟ -'];
// The vowel signs hang on a letter; the dotted ring drawn on their keys stands for it.
const HINDI = ['क ख ग घ च छ ज झ ट ठ', 'ड ढ ण त थ द ध न प फ', 'ब भ म य र ल व श ष स', 'ह ा ि ी ु ू े ो ं ्'];
const HINDI_MORE = ['अ आ इ ई उ ऊ ए ऐ ओ औ', 'ऑ ऋ ङ ञ क्ष त्र ज्ञ श्र ड़ ढ़', 'ै ौ ृ ॉ ँ ः ़ ज़ फ़ ₹', '। . , ? ! - : " ( )'];
const KOREAN = [
  'ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅅ ㅇ ㅈ ㅊ',
  'ㅋ ㅌ ㅍ ㅎ ㄲ ㄸ ㅃ ㅆ ㅉ ㅢ',
  'ㅏ ㅑ ㅓ ㅕ ㅗ ㅛ ㅜ ㅠ ㅡ ㅣ',
  'ㅐ ㅒ ㅔ ㅖ ㅘ ㅙ ㅚ ㅝ ㅞ ㅟ',
];

export const SCRIPTS: Partial<Record<UiLanguage, Script>> = {
  ru: {
    sign: 'абв',
    faces: [RUSSIAN, RUSSIAN.map((r) => r.toUpperCase())],
    turn: ['shift', 'SHIFT'],
  },
  ar: { rtl: true, sign: 'أبج', faces: [ARABIC.map((r) => r.split(' ').reverse().join(' '))] },
  hi: { sign: 'कखग', faces: [HINDI, HINDI_MORE], turn: ['अआ', 'कख'] },
  ko: { sign: '가', faces: [KOREAN], compose: 'hangul', signs: ['.', ',', '?', '!', '~', '-', '(', ')'] },
  ja: { sign: 'あ', compose: 'kana', signs: ['、', '。', '？', '！', 'ー', '・', '「', '」'] },
  zh: { sign: '拼音', compose: 'pinyin', signs: ['，', '。', '？', '！', '、', '：', '《', '》'] },
};
