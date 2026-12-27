import { describe, expect, it } from 'vitest';
import {
  isSecretField,
  OSK_COLUMNS,
  OSK_PAGES,
  OSK_PAGES_PHONE,
  OSK_HEIGHT,
  OSK_LARGEST,
  OSK_MARGIN,
  OSK_SMALLEST,
  oskPlace,
  placeOf,
  oskSays,
  OskModel,
  typableText,
  waylandImeOff,
  pressBringsKeyboard,
} from '../src/shared/osk';

describe('on-screen keyboard layout', () => {
  const pages = [...Object.values(OSK_PAGES), ...Object.values(OSK_PAGES_PHONE)];

  it('fills every row exactly, on every face', () => {
    for (const rows of pages) for (const row of rows) expect(row.reduce((n, k) => n + k.span, 0)).toBe(OSK_COLUMNS);
  });

  it('has every letter and digit once on the letters face, and what an email address needs', () => {
    const typed = OSK_PAGES.lower
      .flat()
      .filter((k) => k.kind === 'char')
      .map((k) => k.text);
    for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789@.-_') expect(typed.filter((t) => t === c)).toHaveLength(1);
  });

  it('can type every printable ASCII character across its faces', () => {
    const typed = new Set(pages.flat(2).map((k) => k.text));
    for (let code = 0x20; code < 0x7f; code++)
      expect(typed.has(String.fromCharCode(code)), String.fromCharCode(code)).toBe(true);
  });

  it('has space, delete, enter and hide on every face', () => {
    for (const rows of pages) {
      const kinds = rows.flat().map((k) => k.kind);
      for (const kind of ['space', 'backspace', 'submit', 'hide']) expect(kinds).toContain(kind);
    }
  });
});

describe('OskModel', () => {
  it('starts on the first key and walks a row, stopping at its ends', () => {
    const m = new OskModel();
    expect(m.key.text).toBe('a');
    expect(m.move('left')).toBe(false);
    for (let i = 0; i < 9; i++) expect(m.move('right')).toBe(true);
    expect(m.key.text).toBe('j');
    expect(m.move('right')).toBe(false);
  });

  it('keeps its column between letter rows', () => {
    const m = new OskModel();
    m.move('right');
    m.move('right');
    m.move('down');
    expect(m.key.text).toBe('m');
    m.move('down');
    m.move('down');
    expect(m.key.text).toBe('3');
    expect(m.move('up')).toBe(true);
    expect(m.key.text).toBe('w');
  });

  it('lands on the wide key under the current one, and comes back up under its middle', () => {
    const m = new OskModel();
    m.row = 3;
    m.index = 4; // "5", fifth column
    m.move('down');
    expect(m.key.kind).toBe('space');
    m.index = 7; // "hide", the last column
    expect(m.move('down')).toBe(false);
    m.move('up');
    expect(m.key.text).toBe('0');
    m.row = 3;
    m.index = 6; // "7", seventh column, above "delete"
    m.move('down');
    expect(m.key.kind).toBe('backspace');
  });

  it('has the two cursor keys on every face, between the face keys and space', () => {
    for (const page of ['lower', 'upper', 'symbols'] as const) {
      const kinds = OSK_PAGES[page][4]!.map((k) => k.kind);
      expect(kinds.indexOf('right') - kinds.indexOf('left')).toBe(1);
      expect(kinds.indexOf('left')).toBeGreaterThan(0);
      expect(kinds.indexOf('right')).toBeLessThan(kinds.indexOf('space'));
    }
    const m = new OskModel();
    m.row = 3;
    m.index = 2; // "3", third column
    m.move('down');
    expect(m.key.kind).toBe('left');
    m.move('right');
    expect(m.key.kind).toBe('right');
  });

  it('has hide as the last key of the bottom row on every face', () => {
    for (const rows of Object.values(OSK_PAGES)) expect(rows.at(-1)!.at(-1)!.kind).toBe('hide');
  });

  it('has a phone key on the letter faces only for a field it is for, and nothing else moves', () => {
    const kinds = (m: OskModel): string[] => m.rows[4]!.map((k) => k.kind);
    const m = new OskModel();
    expect(kinds(m)).not.toContain('phone');
    m.phone = true;
    for (const page of ['lower', 'upper'] as const) {
      m.page = page;
      expect(kinds(m).indexOf('phone')).toBe(kinds(m).indexOf('space') + 1);
    }
    m.page = 'symbols';
    expect(kinds(m)).not.toContain('phone');
    m.reset();
    m.row = 3;
    m.index = 5; // "6", sixth column
    m.move('down');
    expect(m.key.kind).toBe('phone');
    m.index = 0;
    m.switchPage();
    expect(m.key.kind).toBe('shift');
  });

  it('goes to a key a mouse clicked, and to nothing that is not there', () => {
    const m = new OskModel();
    expect(m.pointAt(1, 2)).toBe(true);
    expect(m.key.text).toBe('m');
    for (const [row, index] of [
      [9, 0],
      [0, 10],
      [-1, 0],
      [NaN, NaN],
    ] as const)
      expect(m.pointAt(row, index)).toBe(false);
    expect(m.key.text).toBe('m');
  });

  it('reports the top edge', () => {
    expect(new OskModel().move('up')).toBe(false);
  });

  it('shift gives capitals and back, keeping the highlight on shift', () => {
    const m = new OskModel();
    expect(m.switchPage()).toBe(false); // "a" is not a face key
    m.row = 4;
    m.index = 0;
    expect(m.switchPage()).toBe(true);
    expect(m.page).toBe('upper');
    expect(m.key.kind).toBe('shift');
    expect(m.rows[0]![0]!.text).toBe('A');
    m.switchPage();
    expect(m.page).toBe('lower');
  });

  it('goes to symbols and back, with the highlight on the key that returns', () => {
    const m = new OskModel();
    m.row = 4;
    m.index = 1;
    m.switchPage();
    expect(m.page).toBe('symbols');
    expect(m.key.kind).toBe('letters');
    m.switchPage();
    expect(m.page).toBe('lower');
    expect(m.key.kind).toBe('symbols');
  });

  it('opens on small letters again after a reset', () => {
    const m = new OskModel();
    m.page = 'symbols';
    m.reset();
    expect(m.page).toBe('lower');
  });
});

describe('typableText', () => {
  it('accepts short printable text', () => {
    expect(typableText('a')).toBe('a');
    expect(typableText(' ')).toBe(' ');
    expect(typableText('é')).toBe('é');
    // A word picked on the Chinese keyboard is typed in one go.
    expect(typableText('北京')).toBe('北京');
  });

  it('refuses control characters, long strings and non-strings', () => {
    for (const bad of ['', '\n', '\u0008', 'a\tb', 'x'.repeat(81), 5, null, undefined, {}])
      expect(typableText(bad)).toBeNull();
  });
});

describe('isSecretField, by what the site calls the field', () => {
  it('takes a code or PIN field for a secret', () => {
    for (const name of [
      'otp',
      'user_otp',
      'pin',
      'card-cvv',
      'cvc',
      'verificationCode',
      'sms_code',
      'security-code',
      'totp',
      'passcode',
      'one_time_code',
    ]) {
      expect(isSecretField('text', null, name), name).toBe(true);
    }
    expect(isSecretField('tel', 'cc-csc')).toBe(true);
    expect(isSecretField('text', 'cc-number')).toBe(true);
  });
  it('does not take ordinary fields for one', () => {
    for (const name of [
      'search',
      'q',
      'email',
      'username',
      'shipping',
      'spinner',
      'pinterest',
      'option',
      'zipcode',
      'promo',
      '',
    ]) {
      expect(isSecretField('text', null, name), name).toBe(false);
    }
  });
});

describe('isSecretField', () => {
  it('recognises passwords and one-time codes', () => {
    expect(isSecretField('password', null)).toBe(true);
    expect(isSecretField('PASSWORD', '')).toBe(true);
    expect(isSecretField('text', 'current-password')).toBe(true);
    expect(isSecretField('tel', 'one-time-code')).toBe(true);
  });

  it('allows ordinary fields', () => {
    expect(isSecretField('search', 'off')).toBe(false);
    expect(isSecretField(null, null)).toBe(false);
    expect(isSecretField('email', 'username')).toBe(false);
  });
});

describe('placeOf, what a page says of its keyboard', () => {
  it('is taken as it was said', () => {
    expect(placeOf({ side: 'top', scale: 0.85 })).toEqual({ side: 'top', scale: 0.85 });
    expect(placeOf({ side: 'bottom', scale: OSK_LARGEST })).toEqual({ side: 'bottom', scale: OSK_LARGEST });
  });
  it('is the usual place where it is none', () => {
    const usual = { side: 'bottom', scale: 1 };
    for (const said of [undefined, null, 'top', 7, {}, { side: 'left', scale: '2' }, { scale: NaN }, { scale: -1 }])
      expect(placeOf(said)).toEqual(usual);
    expect(placeOf({ scale: 1e9 })).toEqual(usual);
  });
});

describe('oskPlace', () => {
  const vh = 540;
  /** What the keyboard covers when drawn there, from and to, in the view's pixels. */
  const drawn = (field: { top: number; bottom: number }): [number, number] => {
    const { side, scale } = oskPlace(field, vh);
    const near = OSK_MARGIN * vh;
    const far = near + OSK_HEIGHT * scale * vh;
    return side === 'top' ? [near, far] : [vh - far, vh - near];
  };
  it('sits at the bottom, full size, when the field is in the upper part of the screen', () => {
    expect(oskPlace({ top: 40, bottom: 80 }, vh)).toEqual({ side: 'bottom', scale: 1 });
  });
  it('moves to the top when it would cover the field', () => {
    // The email field of the sign-in page of Steamboat's service, as measured in its shell: 334 to 394 of 541.
    expect(oskPlace({ top: 334, bottom: 394 }, vh)).toEqual({ side: 'top', scale: 1 });
    expect(oskPlace({ top: 480, bottom: 530 }, vh)).toEqual({ side: 'top', scale: 1 });
  });
  it('takes the side with more room for a field in the middle, a little smaller', () => {
    expect(oskPlace({ top: 250, bottom: 300 }, vh).side).toBe('top');
    expect(oskPlace({ top: 240, bottom: 290 }, vh).side).toBe('bottom');
    // tv.apple.com's email field, as measured: 257 to 313 of 580.
    const { side, scale } = oskPlace({ top: 257, bottom: 313 }, 580);
    expect(side).toBe('bottom');
    expect(scale).toBeGreaterThanOrEqual(OSK_SMALLEST);
    expect(scale).toBeLessThan(1);
  });
  it('never covers a field of an ordinary height, wherever it is', () => {
    for (let top = 0; top <= vh - 56; top++) {
      const [from, to] = drawn({ top, bottom: top + 56 });
      expect(to <= top || from >= top + 56, `a field at ${top}`).toBe(true);
    }
  });
  it('stays full size when a field is too tall to keep clear of', () => {
    expect(oskPlace({ top: 100, bottom: 420 }, vh)).toEqual({ side: 'bottom', scale: 1 });
    expect(oskPlace({ top: 140, bottom: 460 }, vh)).toEqual({ side: 'top', scale: 1 });
  });
  it('stays at the bottom when there is nothing to measure', () => {
    expect(oskPlace({ top: 0, bottom: 0 }, 0)).toEqual({ side: 'bottom', scale: 1 });
    expect(oskPlace({ top: 2000, bottom: 2040 }, vh)).toEqual({ side: 'bottom', scale: 1 });
  });
});

describe("the desktop's input method on Wayland", () => {
  it("is kept away on Linux, so that only the browser's own keyboard comes up", () => {
    expect(waylandImeOff({ platform: 'linux', enableGiven: false, disableGiven: false })).toBe(true);
  });
  it('is left alone when the person asks for it, or said so already, and off Linux', () => {
    expect(waylandImeOff({ platform: 'linux', enableGiven: true, disableGiven: false })).toBe(false);
    expect(waylandImeOff({ platform: 'linux', enableGiven: false, disableGiven: true })).toBe(false);
    expect(waylandImeOff({ platform: 'win32', enableGiven: false, disableGiven: false })).toBe(false);
  });
});

describe('pressBringsKeyboard', () => {
  it('brings the keyboard up for a mouse, an air mouse included, and when no pointer event came first', () => {
    for (const fingerKeyboard of [true, false]) {
      expect(pressBringsKeyboard('mouse', fingerKeyboard)).toBe(true);
      expect(pressBringsKeyboard('', fingerKeyboard)).toBe(true);
    }
  });
  it("leaves a finger's or a pen's press to the system's own keyboard, where it has one for them", () => {
    expect(pressBringsKeyboard('touch', true)).toBe(false);
    expect(pressBringsKeyboard('pen', true)).toBe(false);
  });
  it('brings the keyboard up for a finger or a pen on the desktop, where nothing else would', () => {
    expect(pressBringsKeyboard('touch', false)).toBe(true);
    expect(pressBringsKeyboard('pen', false)).toBe(true);
  });
});

describe('what a screen reader is told of the keyboard', () => {
  const osk = new OskModel();
  it('names the key the highlight comes to, and the face when it changes', () => {
    osk.reset();
    expect(oskSays(osk.key, osk.page, null, 'go')).toBe('On-screen keyboard: a');
    osk.move('right');
    expect(oskSays(osk.key, osk.page, 'lower', 'go')).toBe('b');
    osk.pointAt(4, 0);
    expect(oskSays(osk.key, osk.page, 'lower', 'go')).toBe('shift');
    osk.switchPage();
    expect(oskSays(osk.key, osk.page, 'lower', 'go')).toBe('capitals: shift');
    osk.pointAt(0, 0);
    expect(oskSays(osk.key, osk.page, 'upper', 'go')).toBe('capital A');
    osk.pointAt(4, 1);
    osk.switchPage();
    expect(oskSays(osk.key, osk.page, 'upper', 'go')).toBe('symbols: letters');
  });
  it('says the word on the Enter key', () => {
    const submit = OSK_PAGES.lower.flat().find((k) => k.kind === 'submit')!;
    expect(oskSays(submit, 'lower', 'lower', 'search')).toBe('search');
  });
  it('has a name of letters for every sign, and a different one for every key of a face', () => {
    for (const face of [...Object.values(OSK_PAGES), ...Object.values(OSK_PAGES_PHONE)]) {
      const names = face.flat().map((k) => oskSays(k, 'lower', 'lower', 'enter'));
      for (const name of names) expect(name).toMatch(/^([a-z0-9]|[a-z ]{2,}|capital [A-Z])$/);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});
