// On-screen keyboard: the layout and where the highlight goes. Pure, so it is
// unit-tested; drawing is in layer/ui/overlay.ts and typing is done by the
// shell as ordinary text input.
import type { Direction } from './actions';

/** What a key does: types its character, or one of the keyboard's own jobs. */
export type OskKind =
  'char' | 'space' | 'backspace' | 'submit' | 'shift' | 'symbols' | 'letters' | 'left' | 'right' | 'phone' | 'hide';

export interface OskKey {
  kind: OskKind;
  /** What is shown on the key. */
  label: string;
  /** What a char key types. */
  text?: string;
  /** What the key is called, where what is on it is a sign or a short word. */
  name?: string;
  /** Width in columns; the grid is OSK_COLUMNS wide. */
  span: number;
}

export const OSK_COLUMNS = 10;

/** The keyboard has three faces: small letters, capitals, and symbols. */
export type OskPage = 'lower' | 'upper' | 'symbols';

/** What each sign is called: many a screen reader says nothing for a dot or a dash by itself. */
const SIGNS: Readonly<Record<string, string>> = {
  '!': 'exclamation mark',
  '@': 'at',
  '#': 'hash',
  $: 'dollar',
  '%': 'percent',
  '^': 'caret',
  '&': 'ampersand',
  '*': 'star',
  '(': 'opening bracket',
  ')': 'closing bracket',
  '-': 'dash',
  _: 'underscore',
  '=': 'equals',
  '+': 'plus',
  '[': 'opening square bracket',
  ']': 'closing square bracket',
  '{': 'opening curly bracket',
  '}': 'closing curly bracket',
  '\\': 'backslash',
  '|': 'vertical bar',
  ';': 'semicolon',
  ':': 'colon',
  "'": 'apostrophe',
  '"': 'quotation mark',
  ',': 'comma',
  '.': 'dot',
  '<': 'less than',
  '>': 'greater than',
  '/': 'slash',
  '?': 'question mark',
  '`': 'backtick',
  '~': 'tilde',
};
const nameOf = (c: string): string | undefined => SIGNS[c] ?? (/[A-Z]/.test(c) ? `capital ${c}` : undefined);

const chars = (s: string): OskKey[] =>
  [...s].map((c) => {
    const name = nameOf(c);
    return { kind: 'char', label: c, text: c, span: 1, ...(name ? { name } : {}) };
  });
const SPACE: OskKey = { kind: 'space', label: 'space', text: ' ', span: 2 };
const DELETE: OskKey = { kind: 'backspace', label: 'del', name: 'delete', span: 1 };
const SUBMIT: OskKey = { kind: 'submit', label: 'enter', span: 2 };
// Puts the keyboard away, as Back does: last in the corner, on every face
// (DECISIONS.md, 2026-12-22).
const HIDE: OskKey = { kind: 'hide', label: 'hide', name: 'hide keyboard', span: 1 };
// Opens the code to scan for typing from a phone. On the letter faces only:
// the symbols fill their bottom row (DECISIONS.md, 2026-12-22).
const PHONE: OskKey = { kind: 'phone', label: 'phone', name: 'type from a phone', span: 1 };
// These move the cursor in the field being typed into, one place a press: the
// only way to put right a letter in the middle, or to bring the cursor back
// when a site has moved it (DECISIONS.md, 2026-11-22).
const CURSOR: OskKey[] = [
  { kind: 'left', label: '\u25C0', name: 'cursor left', span: 1 },
  { kind: 'right', label: '\u25B6', name: 'cursor right', span: 1 },
];

// Letters are in alphabetical order (see DECISIONS.md). The third row ends
// with what an email address needs, so signing in does not need the symbols face.
const letters = (shift: boolean, phone: boolean): readonly (readonly OskKey[])[] => {
  const c = (s: string): OskKey[] => chars(shift ? s.toUpperCase() : s);
  return [
    c('abcdefghij'),
    c('klmnopqrst'),
    [...c('uvwxyz'), ...chars('@.-_')],
    chars('1234567890'),
    [
      { kind: 'shift', label: shift ? 'SHIFT' : 'shift', span: 1 },
      { kind: 'symbols', label: '!#?', name: 'symbols', span: 1 },
      ...CURSOR,
      ...(phone ? [{ ...SPACE, span: 1 }, PHONE] : [SPACE]),
      DELETE,
      SUBMIT,
      HIDE,
    ],
  ];
};

// Every printable ASCII symbol, so any password can be typed.
const SYMBOLS: readonly (readonly OskKey[])[] = [
  chars('1234567890'),
  chars('!@#$%^&*()'),
  chars('-_=+[]{}\\|'),
  chars(';:\'",.<>/?'),
  [
    { kind: 'letters', label: 'abc', name: 'letters', span: 1 },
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

const FACES: Readonly<Record<OskPage, string>> = { lower: 'small letters', upper: 'capitals', symbols: 'symbols' };

/**
 * What a screen reader is told as the highlight comes to a key: what the key
 * is called, and first which face the keyboard has, when that is news.
 * `was` is the face at the last key, null when the keyboard has just come up;
 * `submit` is the word on the Enter key. Only ever about the keyboard, never
 * about what is in the field.
 */
export function oskSays(key: OskKey, face: OskPage, was: OskPage | null, submit: string): string {
  const name = key.kind === 'submit' ? submit : (key.name ?? key.label).replace('SHIFT', 'shift');
  if (was === null) return `On-screen keyboard: ${name}`;
  return face === was ? name : `${FACES[face]}: ${name}`;
}

/** Which face is showing and which key has the highlight. */
export class OskModel {
  page: OskPage = 'lower';
  row = 0;
  index = 0;
  /** Whether there is a "phone" key: only where a phone's text could go into the field. */
  phone = false;

  get rows(): readonly (readonly OskKey[])[] {
    return (this.phone ? OSK_PAGES_PHONE : OSK_PAGES)[this.page];
  }

  get key(): OskKey {
    return this.rows[this.row]![this.index]!;
  }

  reset(): void {
    this.page = 'lower';
    this.row = 0;
    this.index = 0;
  }

  /**
   * Switches face for a shift, symbols or letters key and returns true; the
   * highlight stays on the key that was pressed. False for any other key.
   */
  switchPage(): boolean {
    const kind = this.key.kind;
    if (kind === 'shift') this.page = this.page === 'upper' ? 'lower' : 'upper';
    else if (kind === 'symbols') this.page = 'symbols';
    else if (kind === 'letters') this.page = 'lower';
    else return false;
    // Shift and the face keys are all first in the bottom row, or next to it.
    const row = this.rows[this.row]!;
    const want = kind === 'shift' ? 'shift' : kind === 'symbols' ? 'letters' : 'symbols';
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

/** Validates text the page side asks the shell to type: one short printable string, or null. */
export function typableText(text: unknown): string | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > 4) return null;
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
/** What is left free between the keyboard and the edge of the screen. */
export const OSK_MARGIN = 0.04;
/** What is left free between the keyboard and the field, for the ring round it. */
const OSK_GAP = 0.01;
/** The smallest the keyboard is drawn to keep off a field, as a share of its full size. */
export const OSK_SMALLEST = 0.85;

/** Where the keyboard is drawn: at which edge of the screen, and how large (1 is full size). */
export interface OskPlace {
  side: 'top' | 'bottom';
  scale: number;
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
export function oskPlace(field: { top: number; bottom: number }, viewportHeight: number): OskPlace {
  if (!(viewportHeight > 0)) return { side: 'bottom', scale: 1 };
  const top = Math.max(0, Math.min(viewportHeight, field.top)) / viewportHeight;
  const bottom = Math.max(0, Math.min(viewportHeight, field.bottom)) / viewportHeight;
  // A field that is off screen is covered by neither.
  if (bottom <= top) return { side: 'bottom', scale: 1 };
  const fits = (room: number): number => Math.min(1, (room - OSK_MARGIN - OSK_GAP) / OSK_HEIGHT);
  const below = fits(1 - bottom);
  const above = fits(top);
  const side = above > below ? 'top' : 'bottom';
  const scale = Math.max(above, below);
  // A field too tall to be kept clear of (a large box for a message): some
  // of it is covered whatever is done, so the keys stay their full size.
  return { side, scale: scale < OSK_SMALLEST ? 1 : scale };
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
