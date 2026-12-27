// On-screen keyboard: the layout and where the highlight goes. Pure, so it is
// unit-tested; drawing is in layer/ui/overlay.ts and typing is done by the
// shell as ordinary text input.
import type { Direction } from './actions';
import { hangul } from './hangul';
import { l, msg } from './i18n';
import { hiragana, katakana } from './kana';
import type { Script } from './osk-scripts';
import { MAX_PINYIN, type PinyinWord } from './pinyin';

/** What a key does: types its character, or one of the keyboard's own jobs. */
export type OskKind =
  | 'char'
  | 'space'
  | 'backspace'
  | 'submit'
  | 'shift'
  | 'symbols'
  | 'letters'
  | 'left'
  | 'right'
  | 'phone'
  | 'hide'
  /** To the person's own alphabet, or back to the Latin one. */
  | 'script'
  /** A word to pick, in the row over the letters. */
  | 'word'
  /** What has been typed towards one: picked, it is typed as it stands. */
  | 'typed'
  /** The next words. */
  | 'more';

export interface OskKey {
  kind: OskKind;
  /** What is shown on the key. */
  label: string;
  /** What a char key types. */
  text?: string;
  /** What the key is called, where what is on it is a sign or a short word. */
  name?: string;
  /** How many of the letters typed a word uses up. */
  uses?: number;
  /** Width in columns; the grid is OSK_COLUMNS wide. */
  span: number;
}

export const OSK_COLUMNS = 10;

/** The keyboard has three faces: small letters, capitals, and symbols. */
export type OskPage = 'lower' | 'upper' | 'symbols';

/** What each sign is called: many a screen reader says nothing for a dot or a dash by itself. */
const SIGNS: Readonly<Record<string, string>> = {
  '!': msg('exclamation mark'),
  '@': msg('at'),
  '#': msg('hash'),
  $: msg('dollar'),
  '%': msg('percent'),
  '^': msg('caret'),
  '&': msg('ampersand'),
  '*': msg('star'),
  '(': msg('opening bracket'),
  ')': msg('closing bracket'),
  '-': msg('dash'),
  _: msg('underscore'),
  '=': msg('equals'),
  '+': msg('plus'),
  '[': msg('opening square bracket'),
  ']': msg('closing square bracket'),
  '{': msg('opening curly bracket'),
  '}': msg('closing curly bracket'),
  '\\': msg('backslash'),
  '|': msg('vertical bar'),
  ';': msg('semicolon'),
  ':': msg('colon'),
  "'": msg('apostrophe'),
  '"': msg('quotation mark'),
  ',': msg('comma'),
  '.': msg('dot'),
  '<': msg('less than'),
  '>': msg('greater than'),
  '/': msg('slash'),
  '?': msg('question mark'),
  '`': msg('backtick'),
  '~': msg('tilde'),
};
const nameOf = (c: string): string | undefined => SIGNS[c];

const charKey = (c: string): OskKey => {
  const name = nameOf(c);
  return { kind: 'char', label: c, text: c, span: 1, ...(name ? { name } : {}) };
};
const chars = (s: string): OskKey[] => [...s].map(charKey);
const SPACE: OskKey = { kind: 'space', label: msg('space'), text: ' ', span: 2 };
const DELETE: OskKey = { kind: 'backspace', label: msg('del'), name: msg('delete'), span: 1 };
const SUBMIT: OskKey = { kind: 'submit', label: msg('enter'), span: 2 };
// Puts the keyboard away, as Back does: last in the corner, on every face
// (DECISIONS.md, 2026-12-22).
const HIDE: OskKey = { kind: 'hide', label: msg('hide'), name: msg('hide keyboard'), span: 1 };
// Opens the code to scan for typing from a phone. On the letter faces only:
// the symbols fill their bottom row (DECISIONS.md, 2026-12-22).
const PHONE: OskKey = { kind: 'phone', label: msg('phone'), name: msg('type from a phone'), span: 1 };
// These move the cursor in the field being typed into, one place a press: the
// only way to put right a letter in the middle, or to bring the cursor back
// when a site has moved it (DECISIONS.md, 2026-11-22).
const CURSOR: OskKey[] = [
  { kind: 'left', label: '\u25C0', name: msg('cursor left'), span: 1 },
  { kind: 'right', label: '\u25B6', name: msg('cursor right'), span: 1 },
];

/** The row under the letters. What has to be there leaves the rest of its ten columns to the space bar. */
function bottomRow(o: { shift?: OskKey; script?: string; phone: boolean }): OskKey[] {
  const submit = { ...SUBMIT, span: o.script ? 1 : 2 };
  const left: OskKey[] = [
    ...(o.shift ? [o.shift] : []),
    { kind: 'symbols', label: '!#?', name: msg('symbols'), span: 1 },
    ...(o.script ? [{ kind: 'script', label: o.script, name: msg('other alphabet'), span: 1 } as const] : []),
    ...CURSOR,
  ];
  const right: OskKey[] = [...(o.phone ? [PHONE] : []), DELETE, submit, HIDE];
  const used = [...left, ...right].reduce((n, k) => n + k.span, 0);
  return [...left, { ...SPACE, span: OSK_COLUMNS - used }, ...right];
}

// Letters are in alphabetical order (see DECISIONS.md). The third row ends
// with what an email address needs, so signing in does not need the symbols face.
const letters = (shift: boolean, phone: boolean, script?: string): readonly (readonly OskKey[])[] => {
  const c = (s: string): OskKey[] => chars(shift ? s.toUpperCase() : s);
  return [
    c('abcdefghij'),
    c('klmnopqrst'),
    [...c('uvwxyz'), ...chars('@.-_')],
    chars('1234567890'),
    bottomRow({
      shift: { kind: 'shift', label: shift ? msg('SHIFT') : msg('shift'), span: 1 },
      phone,
      ...(script ? { script } : {}),
    }),
  ];
};

/** A letter on its key: one that hangs on another is drawn on the dotted ring that stands for any letter. */
const onKey = (letter: string): string => (/^\p{M}/u.test(letter) ? `\u25CC${letter}` : letter);

/** A face in the person's own alphabet (shared/osk-scripts.ts). */
function scriptFace(script: Script, second: boolean, phone: boolean): readonly (readonly OskKey[])[] {
  const turn = script.turn?.[second ? 1 : 0];
  const shift: OskKey | undefined = turn ? { kind: 'shift', label: turn, span: 1 } : undefined;
  const bottom = bottomRow({ ...(shift ? { shift } : {}), script: 'abc', phone });
  if (!script.faces) return [...letters(false, phone).slice(0, 4), bottom];
  const face = script.faces[second ? 1 : 0] ?? script.faces[0]!;
  return [...face.map((r) => r.split(' ').map((c): OskKey => ({ ...charKey(c), label: onKey(c) }))), bottom];
}

// Every printable ASCII symbol, so any password can be typed.
const SYMBOLS: readonly (readonly OskKey[])[] = [
  chars('1234567890'),
  chars('!@#$%^&*()'),
  chars('-_=+[]{}\\|'),
  chars(';:\'",.<>/?'),
  [
    { kind: 'letters', label: 'abc', name: msg('letters'), span: 1 },
    ...chars('`~'),
    ...CURSOR,
    { ...SPACE, span: 1 },
    DELETE,
    SUBMIT,
    HIDE,
  ],
];

type OskPages = Readonly<Record<OskPage, readonly (readonly OskKey[])[]>>;
export const OSK_PAGES: OskPages = { lower: letters(false, false), upper: letters(true, false), symbols: SYMBOLS };
/** The same with the "phone" key, for a field that text from a phone can go into. */
export const OSK_PAGES_PHONE: OskPages = { lower: letters(false, true), upper: letters(true, true), symbols: SYMBOLS };

/** Left edge of each key in a row, in columns. */
function starts(row: readonly OskKey[]): number[] {
  let x = 0;
  return row.map((k) => {
    const start = x;
    x += k.span;
    return start;
  });
}

/** What a pressed key comes to: something to type, a key to press after it, letters to look words up for. */
export interface OskPress {
  text?: string;
  key?: 'backspace' | 'submit' | 'left' | 'right';
  /** The shell is asked for the words these letters could be (shared/pinyin.ts). */
  ask?: string;
}

const FACES: Readonly<Record<OskPage, string>> = {
  lower: msg('small letters'),
  upper: msg('capitals'),
  symbols: msg('symbols'),
};

/**
 * What a screen reader is told as the highlight comes to a key: what the key
 * is called, and first which face the keyboard has, when that is news.
 * `was` is the face at the last key, null when the keyboard has just come up;
 * `submit` is the word on the Enter key. Only ever about the keyboard, never
 * about what is in the field.
 */
export function oskSays(key: OskKey, face: OskPage, was: OskPage | null, submit: string): string {
  const name = key.kind === 'submit' ? submit : sayKey(key);
  if (was === null) return l('On-screen keyboard: {key}', { key: name });
  return face === was ? name : l('{letters}: {key}', { letters: l(FACES[face]), key: name });
}

/** What a key is called, in the person's language. */
export function sayKey(key: OskKey): string {
  if (key.name) return l(key.name);
  if (key.kind === 'shift') return l(key.label === msg('SHIFT') ? msg('shift') : key.label);
  if (key.kind !== 'char' && key.kind !== 'word' && key.kind !== 'typed') return l(key.label);
  return /^[A-Z]$/.test(key.label) ? l('capital {letter}', { letter: key.label }) : key.label;
}

/** Which face is showing and which key has the highlight. */
export class OskModel {
  page: OskPage = 'lower';
  row = 0;
  index = 0;
  /** Whether there is a "phone" key: only where a phone's text could go into the field. */
  phone = false;
  /** The person's own alphabet beside the Latin one, where there is one for this field. */
  script: Script | undefined;
  /** Whether that alphabet is the one showing. */
  own = false;
  /** The letters typed towards a word that has not been picked yet. */
  typed = '';
  private words: readonly PinyinWord[] = [];
  /** The first of the words that the row shows now. */
  private from = 0;

  /** The row to pick from is there: the letters showing are made into words. */
  get picks(): boolean {
    return this.own && this.page !== 'symbols' && this.script?.compose !== undefined;
  }

  /** The rows last asked for, and what they were made of: the same ones are given until that changes, so that the keys drawn stay. */
  private made: { of: readonly unknown[]; rows: readonly (readonly OskKey[])[] } | null = null;

  get rows(): readonly (readonly OskKey[])[] {
    const of = [this.page, this.phone, this.script, this.own, this.typed, this.words, this.from];
    const last = this.made;
    if (last && of.every((x, i) => x === last.of[i])) return last.rows;
    const rows = this.layOut();
    this.made = { of, rows };
    return rows;
  }

  private layOut(): readonly (readonly OskKey[])[] {
    if (this.page === 'symbols') return SYMBOLS;
    const { script } = this;
    if (!script) return (this.phone ? OSK_PAGES_PHONE : OSK_PAGES)[this.page];
    if (!this.own) return letters(this.page === 'upper', this.phone, script.sign);
    const face = scriptFace(script, this.page === 'upper', this.phone);
    return this.picks ? [this.pickRow(), ...face] : face;
  }

  get key(): OskKey {
    return this.rows[this.row]![this.index]!;
  }

  /** What could be meant by the letters typed: picked with the space bar, the first of them. */
  private choices(): readonly PinyinWord[] {
    const n = this.typed.length;
    if (this.script?.compose === 'pinyin') return this.words;
    if (!n || this.script?.compose !== 'kana') return [];
    const kana = hiragana(this.typed);
    return [
      [kana, n],
      [katakana(kana), n],
    ];
  }

  /** What is being written, as far as it has got. */
  private written(): string {
    if (this.script?.compose === 'hangul')
      return hangul(this.typed)
        .map((s) => s.text)
        .join('');
    return this.typed;
  }

  private pickRow(): readonly OskKey[] {
    if (!this.typed) {
      const signs = (this.script?.signs ?? []).map(charKey);
      // The last one is as wide as what is left of the row.
      return signs.map((k, i) => (i === signs.length - 1 ? { ...k, span: OSK_COLUMNS - signs.length + 1 } : k));
    }
    const text = this.written();
    const typed: OskKey = { kind: 'typed', label: text, text, span: Math.min(4, 1 + Math.ceil(text.length / 4)) };
    const row: OskKey[] = [typed];
    let room = OSK_COLUMNS - typed.span;
    const all = this.choices();
    let i = this.from;
    for (; i < all.length; i++) {
      const [word, uses] = all[i]!;
      // The last column is kept for "more" while there is more.
      const span = Math.min(room, Math.ceil([...word].length / 2));
      if (span < 1 || (room - span < 1 && i < all.length - 1)) break;
      row.push({ kind: 'word', label: word, text: word, uses, span });
      room -= span;
    }
    if (i < all.length || this.from > 0) row.push({ kind: 'more', label: '\u2026', name: msg('more words'), span: 1 });
    const used = row.reduce((n, k) => n + k.span, 0);
    const last = row.length - 1;
    row[last] = { ...row[last]!, span: row[last]!.span + OSK_COLUMNS - used };
    return row;
  }

  /** Starts over on the first letter. `own`: in the person's own alphabet, when there is one. */
  reset(own = false): void {
    this.page = 'lower';
    this.own = own && this.script !== undefined;
    this.row = this.picks ? 1 : 0;
    this.index = this.own && this.script?.rtl ? this.rows[0]!.length - 1 : 0;
    this.forget();
  }

  /** The letters typed towards a word are let go. */
  forget(): void {
    this.typed = '';
    this.words = [];
    this.from = 0;
  }

  /** The words the shell found for the letters; for letters that have changed since, they are too late. */
  offer(typed: string, words: readonly PinyinWord[]): boolean {
    if (!this.picks || typed !== this.typed) return false;
    this.words = words;
    this.from = 0;
    this.settle();
    return true;
  }

  /** The row to pick from has changed under the highlight: it stays within it. */
  private settle(): void {
    this.index = Math.min(this.index, this.rows[this.row]!.length - 1);
  }

  /** What has been typed, as it is typed when nothing is picked: letters stay letters, syllables syllables. */
  finish(): string {
    const text = this.script?.compose === 'kana' ? hiragana(this.typed) : this.written();
    this.forget();
    return text;
  }

  /**
   * Presses the highlighted key, as far as that is a matter of text; null for
   * a key that does something else (another face, the phone, hiding).
   */
  press(): OskPress | null {
    const { key } = this;
    if (key.kind === 'char') return this.letter(key.text ?? '');
    if (key.kind === 'typed') {
      const text = this.finish();
      this.settle();
      return { text };
    }
    if (key.kind === 'word') return this.pick([key.text ?? '', key.uses ?? this.typed.length]);
    if (key.kind === 'more') {
      const shown = this.rows[0]!.filter((k) => k.kind === 'word').length;
      this.from = this.from + shown < this.choices().length ? this.from + shown : 0;
      this.index = this.rows[0]!.findIndex((k) => k.kind === 'more');
      this.settle();
      return {};
    }
    if (key.kind === 'space') {
      if (!this.typed) return { text: ' ' };
      if (this.script?.compose === 'hangul') return { text: `${this.finish()} ` };
      const [first] = this.choices();
      return first ? this.pick(first) : { text: this.finish() };
    }
    if (key.kind === 'backspace' && this.typed) {
      this.typed = this.typed.slice(0, -1);
      return this.asking({});
    }
    if (key.kind === 'backspace' || key.kind === 'submit' || key.kind === 'left' || key.kind === 'right') {
      const text = this.finish();
      return { ...(text ? { text } : {}), key: key.kind };
    }
    return null;
  }

  private pick([text, uses]: PinyinWord): OskPress {
    this.typed = this.typed.slice(uses);
    const next = this.asking({ text });
    // Back on what is typed: the rest of it, or the row as it is with nothing typed.
    if (this.row === 0) this.index = Math.min(1, this.rows[0]!.length - 1);
    return next;
  }

  /** After the letters have changed: the words for the old ones go, and new ones are asked for where the shell has them. */
  private asking(press: OskPress): OskPress {
    this.words = [];
    this.from = 0;
    this.settle();
    return this.typed && this.script?.compose === 'pinyin' ? { ...press, ask: this.typed } : press;
  }

  private letter(c: string): OskPress {
    const compose = this.picks ? this.script?.compose : undefined;
    const part =
      compose === 'hangul'
        ? /^[\u3131-\u3163]$/.test(c)
        : compose !== undefined && (/^[a-z]$/.test(c) || (c === '-' && compose === 'kana' && this.typed !== ''));
    if (!part || this.typed.length >= MAX_PINYIN) return { text: this.finish() + c };
    this.typed += c;
    if (compose !== 'hangul') return this.asking({});
    // Only the last syllable can still change; those before it are written.
    const done = hangul(this.typed).slice(0, -1);
    this.typed = this.typed.slice(done.reduce((n, s) => n + s.letters, 0));
    const text = done.map((s) => s.text).join('');
    return text ? { text } : {};
  }

  /**
   * Switches face for a shift, symbols, letters or alphabet key and returns
   * true; the highlight stays on the key that was pressed. False for any other key.
   */
  switchPage(): boolean {
    const kind = this.key.kind;
    if (kind === 'shift') this.page = this.page === 'upper' ? 'lower' : 'upper';
    else if (kind === 'symbols') this.page = 'symbols';
    else if (kind === 'letters') this.page = 'lower';
    else if (kind === 'script') {
      this.own = !this.own;
      this.page = 'lower';
    } else return false;
    // The face keys are in the bottom row, which every face has.
    this.row = this.rows.length - 1;
    const row = this.rows[this.row]!;
    const want = kind === 'symbols' ? 'letters' : kind === 'letters' ? 'symbols' : kind;
    const i = row.findIndex((k) => k.kind === want);
    this.index = i === -1 ? 0 : i;
    return true;
  }

  /** Puts the highlight on the key a mouse has clicked. Returns false when there is no such key on this face. */
  pointAt(row: number, index: number): boolean {
    if (!this.rows[row]?.[index]) return false;
    this.row = row;
    this.index = index;
    return true;
  }

  /** Moves the highlight. Returns false at an edge (the caller may then close the keyboard or do nothing). */
  move(dir: Direction): boolean {
    const row = this.rows[this.row]!;
    if (dir === 'left' || dir === 'right') {
      const next = this.index + (dir === 'left' ? -1 : 1);
      if (next < 0 || next >= row.length) return false;
      this.index = next;
      return true;
    }
    const target = this.row + (dir === 'up' ? -1 : 1);
    if (target < 0 || target >= this.rows.length) return false;
    // Land on the key under the middle of the current one.
    const middle = starts(row)[this.index]! + this.key.span / 2;
    const targetRow = this.rows[target]!;
    const targetStarts = starts(targetRow);
    let best = 0;
    for (let i = 0; i < targetRow.length; i++) {
      if (middle >= targetStarts[i]!) best = i;
    }
    this.row = target;
    this.index = best;
    return true;
  }
}

/** Validates text the page side asks the shell to type: one short printable string, or null. A word picked on the Chinese keyboard is several characters. */
export function typableText(text: unknown): string | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > 2 * MAX_PINYIN) return null;
  // No control characters: this is for typing, not for sending keys.
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return null;
  }
  return text;
}

/**
 * True for password and one-time-code fields. A person may type these with
 * the on-screen keyboard, which passes each pick straight to the page and
 * keeps nothing. A scripted run never does (Hard rule 10): under --automation
 * the keyboard stays out of these fields.
 */
export function isSecretField(type: string | null, autocomplete: string | null, name: string | null = null): boolean {
  if ((type ?? '').toLowerCase() === 'password') return true;
  if (/password|one-time-code|cc-csc|cc-number/i.test(autocomplete ?? '')) return true;
  // Many sites mark a code field only by what they call it.
  return /(^|[^a-z])(otp|totp|2fa|mfa|pin|cvv|cvc|passcode|passwd|password)([^a-z]|$)|(security|verification|auth|one.?time|sms).?code/i.test(
    name ?? '',
  );
}

/**
 * The keyboard's own height as a share of the screen's: five rows of 7.4
 * keys, four gaps of 0.9, padding of 2.2 twice, in hundredths (the overlay's
 * stylesheet). Keep the two in step.
 */
export const OSK_HEIGHT = 0.45;
/** The same with a row to pick words from over the letters: one more key and gap. */
export const OSK_HEIGHT_PICKS = 0.533;
/** Its width in the same measure, ten keys and nine gaps with the padding: a share of the screen's shorter side. */
export const OSK_WIDTH = 0.865;
/** What is left free between the keyboard and the edge of the screen. */
export const OSK_MARGIN = 0.04;
/** What is left free between the keyboard and the field, for the ring round it. */
const OSK_GAP = 0.01;
/** The smallest the keyboard is drawn to keep off a field, as a share of its full size. */
export const OSK_SMALLEST = 0.85;

/** The largest it is drawn, however large everything else is: three fifths of the screen's height. */
export const OSK_LARGEST = 1.35;

/** Where the keyboard is drawn: at which edge of the screen, and how large (1 is the usual size). */
export interface OskPlace {
  side: 'top' | 'bottom';
  scale: number;
}

/** The place a page's layer says its keyboard has; what is no such thing counts as the usual place. */
export function placeOf(said: unknown): OskPlace {
  const { side, scale } = (said ?? {}) as { side?: unknown; scale?: unknown };
  const fair = typeof scale === 'number' && scale > 0 && scale <= OSK_LARGEST;
  return { side: side === 'top' ? 'top' : 'bottom', scale: fair ? scale : 1 };
}

/**
 * Where the keyboard goes so that it does not cover the field being typed
 * into: the bottom, unless there is only room for it at the top. On the
 * sign-in page of Steamboat's service the field is in the lower half and a
 * keyboard at the bottom hid it completely. With a field across the middle
 * there is no room for all of it at either edge: it is drawn a little
 * smaller, at the edge with more room. (Seen on tv.apple.com's email field,
 * from 44% to 54% of the way down.)
 */
export function oskPlace(
  field: { top: number; bottom: number },
  viewportHeight: number,
  size = 1,
  height = OSK_HEIGHT,
): OskPlace {
  // With everything drawn larger, the keyboard is too, as far as the room beside the field goes.
  const usual = Math.min(size, (OSK_LARGEST * OSK_HEIGHT) / height);
  if (!(viewportHeight > 0)) return { side: 'bottom', scale: usual };
  const top = Math.max(0, Math.min(viewportHeight, field.top)) / viewportHeight;
  const bottom = Math.max(0, Math.min(viewportHeight, field.bottom)) / viewportHeight;
  // A field that is off screen is covered by neither.
  if (bottom <= top) return { side: 'bottom', scale: usual };
  const fits = (room: number): number => Math.min(usual, (room - OSK_MARGIN - OSK_GAP) / height);
  const below = fits(1 - bottom);
  const above = fits(top);
  const side = above > below ? 'top' : 'bottom';
  const scale = Math.max(above, below);
  // A field too tall to be kept clear of (a large box for a message): some
  // of it is covered whatever is done, so the keys stay their full size.
  return { side, scale: scale < Math.min(OSK_SMALLEST, usual) ? Math.min(1, usual) : scale };
}

/**
 * Whether the engine is told not to use the desktop's input method on
 * Wayland (`--disable-wayland-ime`). With it, a field the browser types into
 * itself asked the desktop for an input method, and Plasma Bigscreen's own
 * keyboard came up over Crumpet Browser's and took the remote's keys (KDE
 * Plasma 6.8, measured 2026-12-20). `inputmode="none"` with
 * `virtualkeyboardpolicy="manual"` on the field did not keep it away; the
 * switch did, and keys from a keyboard that is plugged in still typed.
 * Linux only, and never against the person's own `--enable-wayland-ime`.
 */
export function waylandImeOff(q: { platform: string; enableGiven: boolean; disableGiven: boolean }): boolean {
  return q.platform === 'linux' && !q.enableGiven && !q.disableGiven;
}

/**
 * Whether a press on a text field by this kind of pointer brings Crumpet
 * Browser's keyboard up. A mouse's click does (an air-mouse remote's, too).
 * A finger's or a pen's does not where the system has a keyboard of its own
 * for those (`fingerKeyboard`: Android), since two keyboards would cover the
 * page; on the desktop it does, as nothing else would come up.
 * `pointerType` is the PointerEvent's; empty when no pointer event came first.
 */
export function pressBringsKeyboard(pointerType: string, fingerKeyboard: boolean): boolean {
  if (!fingerKeyboard) return true;
  return pointerType !== 'touch' && pointerType !== 'pen';
}
