import { describe, expect, it } from 'vitest';
import { hangul } from '../src/shared/hangul';
import { hiragana, katakana } from '../src/shared/kana';
import { OSK_COLUMNS, OskModel } from '../src/shared/osk';
import { SCRIPTS } from '../src/shared/osk-scripts';
import { pinyinWords, type PinyinList } from '../src/shared/pinyin';

const korean = (letters: string): string =>
  hangul(letters)
    .map((s) => s.text)
    .join('');

const LIST: PinyinList = new Map([
  ['ni', '9000 你 尼 泥'],
  ['hao', '8000 好 号'],
  ['nihao', '5000 你好'],
  ['bei', '7000 北 被'],
  ['jing', '6000 京 静'],
  ['beijing', '5300 北京 背景'],
  ['beijingshi', '4000 北京市'],
]);

const model = (language: keyof typeof SCRIPTS): OskModel => {
  const osk = new OskModel();
  osk.script = SCRIPTS[language];
  osk.reset(true);
  return osk;
};
/** Presses keys by what is on them: a letter's own key before a word like it in the row above. */
const press = (osk: OskModel, ...labels: string[]): (string | undefined)[] =>
  labels.map((label) => {
    const row = osk.rows.reduce((at, r, i) => (r.some((k) => k.label === label) ? i : at), -1);
    expect(row, `a key "${label}"`).toBeGreaterThanOrEqual(0);
    osk.pointAt(
      row,
      osk.rows[row]!.findIndex((k) => k.label === label),
    );
    return osk.press()?.text;
  });
const picks = (osk: OskModel): string[] => osk.rows[0]!.map((k) => k.label);

describe('Korean letters', () => {
  it('come together into syllables', () => {
    expect(korean('ㅎㅏㄴㄱㅡㄹ')).toBe('한글');
    expect(korean('ㅇㅏㄴㄴㅕㅇ')).toBe('안녕');
    expect(korean('ㄷㅏㄹㄱ')).toBe('닭');
    expect(korean('ㄷㅏㄹㄱㅣ')).toBe('달기');
    expect(korean('ㅇㅗㅏ')).toBe('와');
    expect(korean('ㄲㅗㅊ')).toBe('꽃');
    expect(korean('ㅎㅏㄴㅏ')).toBe('하나');
  });

  it('stand as they are where they make none', () => {
    expect(korean('ㅋㅋㅋ')).toBe('ㅋㅋㅋ');
    expect(korean('ㅏ')).toBe('ㅏ');
    // No syllable ends in ㄸ.
    expect(korean('ㅏㄸ')).toBe('ㅏㄸ');
    expect(korean('ㄱㅏㄸㅏ')).toBe('가따');
  });
});

describe('kana from Latin letters', () => {
  it.each([
    ['konnichiha', 'こんにちは'],
    ['kitte', 'きって'],
    ['toukyou', 'とうきょう'],
    ['shinbun', 'しんぶん'],
    ['sannen', 'さんねん'],
    ['hon', 'ほん'],
    ['honn', 'ほん'],
    ['matcha', 'まっちゃ'],
    ['ra-men', 'らーめん'],
    ['ky', 'ky'],
  ])('%s is %s', (latin, kana) => expect(hiragana(latin)).toBe(kana));

  it('are katakana as well', () => expect(katakana('らーめん')).toBe('ラーメン'));
});

describe('Chinese words from their sound', () => {
  const words = (typed: string): string[] => pinyinWords(LIST, typed).map(([w]) => w);

  it('begin with the words that sound just like it', () => {
    expect(words('beijing').slice(0, 2)).toEqual(['北京', '背景']);
    // Then what begins so, and the first part alone.
    expect(words('beijing')).toEqual(['北京', '背景', '北京市', '北', '被']);
  });

  it('are found before the word is typed to its end', () => expect(words('beij')).toContain('北京'));

  it('are put together where no single word fits, and say what they use up', () => {
    expect(pinyinWords(LIST, 'beijingnihao')[0]).toEqual(['北京你好', 12]);
    expect(pinyinWords(LIST, 'nihao').find(([w]) => w === '你')).toEqual(['你', 2]);
  });

  it('are none for what is no pinyin', () => {
    for (const bad of ['', '1', 'ni hao', 'é']) expect(words(bad)).toEqual([]);
  });
});

describe('the keyboard in another alphabet', () => {
  it('fills every row exactly, on every face', () => {
    for (const script of Object.values(SCRIPTS))
      for (const phone of [false, true])
        for (const page of ['lower', 'upper', 'symbols'] as const)
          for (const own of [false, true]) {
            const osk = new OskModel();
            osk.script = script;
            osk.phone = phone;
            osk.reset(own);
            osk.page = page;
            for (const row of osk.rows) expect(row.reduce((n, k) => n + k.span, 0)).toBe(OSK_COLUMNS);
          }
  });

  it('gives the same rows until something in them changes, so that a screen reader keeps its place', () => {
    const osk = model('zh');
    const before = osk.rows;
    osk.pointAt(2, 3);
    expect(osk.rows).toBe(before);
    press(osk, 'n');
    expect(osk.rows).not.toBe(before);
  });

  it('starts on the first letter', () => {
    expect(model('ru').key.label).toBe('а');
    expect(model('ar').key.label).toBe('ا');
    expect(model('zh').key.label).toBe('a');
  });

  it('types Russian, Arabic and Hindi letters as they are', () => {
    expect(press(model('ru'), 'м', 'и', 'р')).toEqual(['м', 'и', 'р']);
    expect(press(model('ar'), 'ب')).toEqual(['ب']);
    // The sign that hangs on a letter is typed without the ring it is drawn on.
    expect(press(model('hi'), 'क', '\u25CCि')).toEqual(['क', 'ि']);
  });

  it('types a Chinese word that was picked, and asks again for the rest', () => {
    const osk = model('zh');
    press(osk, ...'nihao');
    expect(osk.typed).toBe('nihao');
    // Words for letters that have changed since are not taken.
    expect(osk.offer('niha', [])).toBe(false);
    expect(osk.offer('nihao', pinyinWords(LIST, 'nihao'))).toBe(true);
    expect(picks(osk).slice(0, 2)).toEqual(['nihao', '你好']);
    expect(press(osk, '你')).toEqual(['你']);
    expect(osk.typed).toBe('hao');
    osk.offer('hao', pinyinWords(LIST, 'hao'));
    // The space bar takes the first.
    expect(press(osk, 'space')).toEqual(['好']);
    expect(osk.typed).toBe('');
    expect(press(osk, '。')).toEqual(['。']);
  });

  it('types the letters themselves when they are picked, for a name', () => {
    const osk = model('zh');
    press(osk, ...'bbc');
    osk.row = 0;
    osk.index = 0;
    expect(osk.press()?.text).toBe('bbc');
  });

  it('takes back one letter at a time before touching the field', () => {
    const osk = model('ko');
    press(osk, 'ㅎ', 'ㅏ', 'ㄴ');
    expect(picks(osk)[0]).toBe('한');
    press(osk, 'del');
    expect(picks(osk)[0]).toBe('하');
    press(osk, 'del', 'del');
    const row = osk.rows.length - 1;
    osk.pointAt(
      row,
      osk.rows[row]!.findIndex((k) => k.kind === 'backspace'),
    );
    expect(osk.press()).toEqual({ key: 'backspace' });
  });

  it('offers kana in both forms, and finishes the word with Enter', () => {
    const osk = model('ja');
    press(osk, ...'ra-men'.replace('-', ''));
    expect(picks(osk)).toContain('らめん');
    expect(picks(osk)).toContain('ラメン');
    const row = osk.rows.length - 1;
    osk.pointAt(
      row,
      osk.rows[row]!.findIndex((k) => k.kind === 'submit'),
    );
    expect(osk.press()).toEqual({ text: 'らめん', key: 'submit' });
  });
});
