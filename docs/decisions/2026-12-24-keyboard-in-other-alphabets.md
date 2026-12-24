# 2026-12-24: the on-screen keyboard writes Chinese, Korean, Japanese kana, Russian, Arabic and Hindi

- **Letters are in the order of each alphabet**, as the Latin ones are, and
  the digits stay on the symbols. A key changes between that alphabet and the
  Latin one. A field for an address, a number or a password starts in Latin
  letters.
- **Chinese is typed as pinyin**, with a row of words to pick from over the
  letters. The words are Android's own open-source list, which the npm
  package `pinyin-ime` carries. It is a build-time dependency only: its file
  is read as text and never run, and becomes `dist/pinyin.txt` (1.4 MB).
  Licences: the package is MIT, the list Apache-2.0
  (https://android.googlesource.com/platform/packages/inputmethods/PinyinIME/);
  both are in THIRD-PARTY-NOTICES. Everything is looked up on this machine.
- **Japanese is written in kana only.** Kanji take a dictionary of their own;
  none was looked for yet.
- **Korean** letters come together by the rule in the Unicode Standard,
  section 3.12.
- **The Android version has no Chinese typing yet:** the word list is not in
  it. The other alphabets are.
