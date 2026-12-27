// The on-screen keyboard: opening it on a text field, and typing through the shell.
import { l, msg, uiLanguage } from '../../shared/i18n';
import {
  isSecretField,
  OSK_HEIGHT,
  OSK_HEIGHT_PICKS,
  oskPlace,
  oskSays,
  OskModel,
  type OskPage,
  type OskPlace,
} from '../../shared/osk';
import { SCRIPTS, type Script } from '../../shared/osk-scripts';
import type { PinyinWord } from '../../shared/pinyin';
import { playerKeyInfo } from '../../shared/player-keys';
import { looksLikeSearch } from '../search-field';
import { deepActiveElement, throughFrame } from '../spatial/deep';
import type { LayerCore } from './core';
import { GENERIC_SEARCH } from './core';

/** What this part adds for the other parts to use. */
export interface KeyboardPart {
  /** The keyboard's keys, and which one is highlighted. */
  osk: OskModel;
  oskOpen: boolean;
  /** When a finger last pressed: the system's own keyboard is the one for that (shared/osk.ts, pressBringsKeyboard). */
  fingerAt: number;
  /** The keyboard is up for a text field inside an embedded frame: the frame has the cursor, and the shell hands the keys over. */
  frameTyping: boolean;
  /** Draws the keyboard as it now is, or takes it off the screen when it is closed. */
  drawOsk: () => void;
  /** True for the site's search box: by the profile's selector, the usual ones, or the field's own markup. */
  isSearchField: (el: Element) => boolean;
  /** Brings the keyboard up for a text field. In a frame's layer, tells the shell of the field instead. */
  openOsk: (field: Element) => void;
  closeOsk: () => void;
  /** The shell says a click put the cursor in a text field inside a frame (or that it has left). */
  frameField: (field: { hint: string; top: number; bottom: number } | null) => void;
  /** That field is somewhere else on the screen now: the form has grown or slid since. */
  frameFieldMoved: (field: { top: number; bottom: number }) => void;
  /** OK on the highlighted key: types it through the shell, or puts the keyboard away. */
  pressOsk: () => void;
  /** The shell's answer: the words some letters could be. */
  offerWords: (typed: string, words: readonly PinyinWord[]) => void;
  /** Letters typed towards a word that was not picked are typed as they are: the keyboard is being put away. */
  finishTyping: () => void;
  /** A real click at a place on the keyboard (view pixels): the highlight goes to the key there, and it is pressed. */
  clickOsk: (x: number, y: number) => void;
}

/** What a page may ask the Enter key to say (the standard enterkeyhint attribute). */
const SUBMIT_WORDS: readonly string[] = [msg('go'), msg('search'), msg('send'), msg('next'), msg('done')];

/** Between typing a word and the key pressed with it: they reach the page by different roads, and must not change places. */
const KEY_WAITS_MS = 80;

/** Fields that hold an address, a number or a password: the keyboard comes up in Latin letters. */
const LATIN = /^(email|url|tel|number|password|numeric|decimal)$/;

/** How long after a finger's press Crumpet Browser's keyboard stays down. */
const FINGER_MS = 1500;

export function createKeyboard(core: LayerCore): Omit<KeyboardPart, 'oskOpen' | 'frameTyping' | 'fingerAt'> {
  // The keyboard types through the shell, as a real keyboard would: the
  // page gets ordinary key presses and never a value set from here.
  const osk = new OskModel();
  core.oskOpen = false;
  core.fingerAt = 0;
  /** The word on the keyboard's Enter key. */
  let oskSubmit = 'enter';
  let place: OskPlace = { side: 'bottom', scale: 1 };
  /** The place the shell was last told of; null while the keyboard is away. */
  let placeSaid: OskPlace | null = null;
  /** Where the field being typed into was when the keyboard came up; the keyboard's height changes with its alphabet. */
  let fieldAt = { top: 0, bottom: 0 };
  /** The alphabet the person last chose here with its key; until then the field decides. */
  let chosen: boolean | undefined;
  core.frameTyping = false;
  /** The face the keyboard had when it was last drawn; null while it is away. */
  let faceSaid: OskPage | null = null;
  const drawOsk = (): void => {
    const submit = l(oskSubmit);
    core.overlay.keyboard(core.oskOpen ? osk.rows : null, { row: osk.row, index: osk.index }, submit, place);
    // The cursor stays in the field, so a screen reader hears nothing of the
    // highlight unless it is told (docs/decisions, 2026-12-24).
    core.overlay.say(core.oskOpen ? oskSays(osk.key, osk.page, faceSaid, submit) : '');
    faceSaid = core.oskOpen ? osk.page : null;
  };
  const sayPlace = (): void => {
    if (placeSaid?.side === place.side && placeSaid.scale === place.scale) return;
    placeSaid = place;
    core.send({ kind: 'keyboard', up: true, place });
  };
  const isSearchField = (el: Element): boolean => {
    try {
      if (el.matches([...core.rules.selectors.searchInput, ...GENERIC_SEARCH].join(','))) return true;
    } catch {
      // A profile's selector the browser cannot read: go by the field itself.
    }
    return looksLikeSearch(el);
  };
  /** Keeps the keyboard off the field, so what is typed can be seen. */
  const placeFor = (field: { top: number; bottom: number }): OskPlace =>
    oskPlace(
      (fieldAt = field),
      core.doc.defaultView?.innerHeight ?? 0,
      core.options.size,
      osk.picks ? OSK_HEIGHT_PICKS : OSK_HEIGHT,
    );
  /**
   * The person's own alphabet, where the field can take it. One that goes by
   * way of a row to pick from shows what is typed, so it is not offered for a
   * password, nor in a frame, where the page cannot tell which field it is.
   */
  const scriptFor = (field: Element | null): Script | undefined => {
    const script = SCRIPTS[uiLanguage()];
    if (!script?.compose) return script;
    if (script.compose === 'pinyin' && !core.options.pinyin) return undefined;
    if (!field) return undefined;
    const secret = isSecretField(
      field.getAttribute('type'),
      field.getAttribute('autocomplete'),
      `${field.getAttribute('name') ?? ''} ${field.id}`,
    );
    return secret ? undefined : script;
  };
  const prefersOwn = (field: Element | null): boolean =>
    field !== null &&
    !LATIN.test((field.getAttribute('type') ?? '').toLowerCase()) &&
    !LATIN.test((field.getAttribute('inputmode') ?? '').toLowerCase()) &&
    (chosen ?? true);
  /**
   * Whether the keyboard has its "phone" key: for a website's fields, and for
   * the address field of Crumpet Browser's own screens, which comes back after
   * the code has been shown. Its other fields go with their panel, and the
   * screen that asks for the keyring's password has no phone typing.
   */
  const takesPhone = (field: Element): boolean =>
    !core.options.noPhone && (core.options.surface === 'page' || field.id === 'address' || field.id === 'menu-address');
  const openOsk = (field: Element): void => {
    // A finger just pressed (a button of Crumpet Browser's own that puts the
    // cursor in a field, as Home's does): the system's keyboard comes up for
    // the field, and a second keyboard would cover the page.
    if (Date.now() - core.fingerAt < FINGER_MS) return;
    // Inside a frame the keyboard is the page's: the shell is told of the field.
    if (core.frame) {
      core.frame.field(field);
      return;
    }
    // The keyboard needs the arrows; the pointer gives them up.
    if (core.pointerOn) core.send({ kind: 'pointerOff' });
    const script = scriptFor(field);
    const fresh = !core.oskOpen || script !== osk.script;
    osk.script = script;
    osk.phone = takesPhone(field);
    if (fresh) osk.reset(prefersOwn(field));
    // The key says what it does: the page's own word for it when it gives
    // one (the standard enterkeyhint attribute), "search" in a search field.
    const hint = (field.getAttribute('enterkeyhint') ?? '').toLowerCase();
    oskSubmit = SUBMIT_WORDS.includes(hint) ? hint : isSearchField(field) ? 'search' : 'enter';
    const box = field.getBoundingClientRect();
    place = placeFor(box);
    sayPlace();
    core.oskOpen = true;
    drawOsk();
  };
  const closeOsk = (): void => {
    if (!core.oskOpen) return;
    core.oskOpen = false;
    placeSaid = null;
    osk.forget();
    core.send({ kind: 'keyboard', up: false });
    if (core.frameTyping) {
      core.frameTyping = false;
      core.send({ kind: 'frameFieldDone' });
    }
    drawOsk();
  };
  const frameField = (field: { hint: string; top: number; bottom: number } | null): void => {
    if (!field) {
      if (core.frameTyping) closeOsk();
      return;
    }
    if (core.pointerOn) core.send({ kind: 'pointerOff' });
    osk.script = scriptFor(null);
    osk.phone = !core.options.noPhone;
    if (!core.oskOpen) osk.reset();
    oskSubmit = ['go', 'search', 'send', 'next', 'done'].includes(field.hint) ? field.hint : 'enter';
    place = placeFor(throughFrame(core.doc, field));
    core.frameTyping = true;
    core.frameHeld = null;
    sayPlace();
    core.oskOpen = true;
    drawOsk();
  };
  const frameFieldMoved = (field: { top: number; bottom: number }): void => {
    if (!core.oskOpen || !core.frameTyping) return;
    const now = placeFor(throughFrame(core.doc, field));
    if (now.side === place.side && now.scale === place.scale) return;
    place = now;
    sayPlace();
    drawOsk();
  };
  const pressOsk = (): void => {
    core.frameHeld = null;
    if (osk.key.kind === 'hide') {
      // Exactly what Back does with the keyboard up, the empty search box included.
      core.shellBack();
      return;
    }
    if (osk.key.kind === 'phone') {
      // The shell opens the panel, and this view, no longer in front, puts the keyboard away.
      // A field in a frame that a click went to, with no highlight in the frame: the cursor is left there
      // (input.ts would take it back), and the keyboard comes up for it again afterwards, so the keys are never lost.
      const at = core.doc.activeElement;
      if (core.frameTyping && !core.frameInside && at instanceof HTMLIFrameElement) core.frameHeld = at;
      core.send({ kind: 'phone', again: core.frameHeld !== null });
      return;
    }
    // The field may have changed under the keyboard since it was opened: the
    // page moved the cursor on to the password, or turned the field into one.
    const into = deepActiveElement(core.doc);
    if (into && core.keyboardBarred(into)) {
      closeOsk();
      return;
    }
    const press = osk.press();
    if (!press) {
      finishTyping();
      if (osk.key.kind === 'script') chosen = !osk.own;
      osk.switchPage();
      place = placeFor(fieldAt);
      sayPlace();
      drawOsk();
      return;
    }
    if (press.text) core.send({ kind: 'typeText', text: press.text });
    if (press.ask) core.send({ kind: 'pinyin', typed: press.ask });
    if (!press.key) {
      if (osk.picks) drawOsk();
      return;
    }
    // Delete, enter and the two cursor keys are real key presses in the field.
    const name = press.key === 'submit' ? 'enter' : press.key;
    const go = (): void => {
      const info = playerKeyInfo(name);
      if (!info) return;
      core.injected.expect(info.domKey, Date.now());
      core.send({ kind: 'playerKey', key: name });
      if (press.key === 'submit') closeOsk();
      else if (osk.picks) drawOsk();
    };
    if (press.text) setTimeout(go, KEY_WAITS_MS);
    else go();
  };
  const finishTyping = (): void => {
    const text = osk.finish();
    if (text) core.send({ kind: 'typeText', text });
  };
  const offerWords = (typed: string, words: readonly PinyinWord[]): void => {
    if (core.oskOpen && osk.offer(typed, words)) drawOsk();
  };
  const clickOsk = (x: number, y: number): void => {
    const at = core.oskOpen ? core.overlay.keyAt(x, y) : null;
    if (!at || !osk.pointAt(at.row, at.index)) return;
    drawOsk();
    pressOsk();
  };
  return {
    osk,
    drawOsk,
    isSearchField,
    openOsk,
    closeOsk,
    frameField,
    frameFieldMoved,
    pressOsk,
    offerWords,
    finishTyping,
    clickOsk,
  };
}
