// Listening to the page: keys, focus and the mouse. Every key pressed comes
// to onKey first, which decides whether it is Crumpet Browser's or the site's.
import { HeldBack } from '../../shared/keyboard-back';
import { pressBringsKeyboard } from '../../shared/osk';
import { isNativePlayerKey } from '../../shared/player-keys';
import { keyToAction, ownRemoteKey } from '../input/keys';
import { deepActiveElement } from '../spatial/deep';
import { humanCheckHas } from '../spatial/human-check';
import { HOST_TAG } from '../ui/overlay';
import type { LayerCore } from './core';
import { isTextEntry } from './core';

/** Everything a press of a mouse or a finger is told as, kept from the page when it is on the on-screen keyboard. */
const KEYBOARD_MOUSE = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
  'touchstart',
  'touchend',
] as const;

/** What this part adds for the other parts to use. */
export interface InputPart {
  /** A key was pressed: turned into an action and carried out, or left to the site. */
  onKey: (e: KeyboardEvent) => void;
  /** The remote's or a controller's key went to an app made for TVs: Up again where it goes no further opens the menu. */
  ownRemoteUp: (key: string) => void;
  /** Takes the keys back from an embedded frame that has taken them for itself. */
  reclaim: () => void;
  /** The once-a-second look for a frame that took the keys without a blur being heard. */
  reclaimTimer: number;
  /** A real click counts as a press: a text field focused just after it is one the person asked for. */
  onMouseDown: (e: MouseEvent) => void;
  /** The page gave something its focus: the highlight goes along when that is what the page meant. */
  onFocusIn: (e: FocusEvent) => void;
  /** The mouse moved: the real pointer is shown again. */
  onPointer: () => void;
}

export function createInput(core: LayerCore): InputPart {
  // In an app that answers the remote itself, Up pressed again where the
  // app has nowhere further up still opens the menu: a remote may have no
  // key for it. Whether the app went anywhere is seen from outside: what
  // has its focus, where that is, and the address, a moment after the key.
  // Not while a video is being watched, where Up is the player's.
  const ownRemoteUp = (key: string): void => {
    if (key !== 'ArrowUp' || core.inPlayer()) {
      core.topEdge.reset();
      return;
    }
    const at = Date.now();
    const mark = (): string => {
      const el = deepActiveElement(core.doc);
      const r = el?.getBoundingClientRect();
      return `${core.view.location.href} ${core.view.scrollY} ${el?.tagName ?? ''} ${r ? [r.left, r.top, r.width, r.height].map(Math.round).join(',') : ''}`;
    };
    const before = mark();
    const held = deepActiveElement(core.doc);
    core.view.setTimeout(() => {
      if (deepActiveElement(core.doc) !== held || mark() !== before) {
        core.topEdge.reset();
        return;
      }
      core.upAtTop(at);
    }, 200);
  };

  // A Back that has put the keyboard away is one press: held, its repeats do
  // nothing, here or in the field it leaves (shared/keyboard-back.ts).
  const heldBack = new HeldBack();
  /** The key whose press is skipping through a video, or moving on its progress bar. */
  let skipKey: string | null = null;
  /** Keys whose press was for Crumpet Browser's own controls over a video: the site does not hear them let go either. (Seen on a broadcaster's player, which skips as an arrow is let go: it skipped for every step along the bar.) */
  const barKeys = new Set<string>();
  const onKey = (e: KeyboardEvent): void => {
    // Only keys that were really pressed (by a person, or by a script through
    // the browser's own input channel). A key event the page made up is not one.
    if (!e.isTrusted) return;
    // A key the layer asked the shell to press: it belongs to the site.
    if (core.injected.consume(e.key, Date.now(), e.location)) return;
    if (heldBack.drops(e.key, false, e.repeat)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    // A real keyboard is in use: typing a character puts the on-screen one away.
    // Not Space: on some remotes that is the OK button, and it must press the highlighted key.
    // Backspace in a text field deletes, as it always has; it is only Back elsewhere.
    if (e.key === 'Backspace' && !core.oskOpen && isTextEntry(deepActiveElement(core.doc))) return;
    const typing = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey;
    if (typing && isTextEntry(deepActiveElement(core.doc))) {
      // From here on the field has the keys, as in any browser, until focus moves.
      core.typedInto = deepActiveElement(core.doc);
      core.closeOsk();
      return;
    }
    // An open list takes its keys itself and the page never sees them. A
    // key that arrives here therefore means the list has closed.
    core.nativeList = null;
    // A key held since it did something on Crumpet Browser's own controls, which have gone with
    // that: its repeats are not for what is there now. (They pressed the site's Pause again and again.)
    if (!e.repeat) barKeys.delete(e.key);
    else if (barKeys.has(e.key) && !core.barOpen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const action = keyToAction(e, core.mode(), core.options.keys);
    if (!action) return;
    // An app made for TVs answers the remote itself. With Crumpet Browser's own
    // things out of the way (keyboard, menu, pointer), the arrows and OK are
    // the site's, and so is Back when it is a key such an app knows as Back.
    if (core.rules.ownRemote && !core.oskOpen && !core.pointerOn && ownRemoteKey(action.type, e.key)) {
      ownRemoteUp(e.key);
      return;
    }
    // In the player, a key that is already the site's own key for the action
    // goes straight to the site, untouched. Not a skip: a held arrow asked
    // the site for one seek after another, each waiting for the picture, and
    // on one video site the player gave up ("Something went wrong",
    // measured 2026-12-19). Skips go through the indicator (parts/scrub.ts).
    if (action.type !== 'seek' && isNativePlayerKey(e.key, action, core.rules.playerKeys) && core.inPlayer()) return;
    e.preventDefault();
    // Immediate: the site may also listen on the window, and must not see a
    // key the layer has taken.
    e.stopImmediatePropagation();
    const keyboardWasUp = core.oskOpen;
    if (action.type === 'seek' || action.type === 'move') skipKey = e.key;
    core.keyRepeat = e.repeat;
    const onBar = core.barOpen();
    try {
      core.dispatch(action);
    } finally {
      core.keyRepeat = undefined;
      if (onBar || core.barOpen()) barKeys.add(e.key);
    }
    // (OK on "hide" or "enter" too: its repeats would press the field, and bring the keyboard back.)
    if ((action.type === 'back' || action.type === 'select') && keyboardWasUp && !core.oskOpen) heldBack.closed(e.key);
  };
  // (Its release is not listened for. A new press is known without it, and
  // the release of the Escape that Back sends an empty search box would end
  // the hold early.)
  core.view.addEventListener('keydown', onKey, true);
  // The release of a key that is skipping through a video ends the hold.
  // Only that key's: the release of the Escape that Back sends must not end
  // anything (see above). The site does not hear it either, as it did not
  // hear the key go down.
  const onKeyUp = (e: KeyboardEvent): void => {
    if (!e.isTrusted || core.injectedUps.consume(e.key, Date.now(), e.location)) return;
    if (barKeys.delete(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    if (e.key !== skipKey) return;
    skipKey = null;
    if (!core.scrubbing()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    core.scrubRelease();
  };
  core.view.addEventListener('keyup', onKeyUp, true);

  // An embedded frame that takes the keys for itself would leave the remote
  // dead: nothing pressed would reach here again. Outside pointer mode (where
  // a click into a frame is the point) the keys are taken back.
  // (So would the box that asks whether a person is there, once it has been ticked.)
  const takesKeys = (el: Element | null): el is HTMLElement =>
    el instanceof HTMLIFrameElement ||
    (el instanceof HTMLElement && el !== core.doc.body && !isTextEntry(el) && humanCheckHas(el));
  const reclaim = (): void => {
    core.view.setTimeout(() => {
      const active = core.doc.activeElement;
      if (
        core.pointerOn ||
        core.frameTyping ||
        core.frameInside ||
        core.frameAsked ||
        active === core.frameHeld ||
        !takesKeys(active)
      )
        return;
      active.blur();
      core.view.focus();
    }, 0);
  };
  core.view.addEventListener('blur', reclaim);
  // The blur is not always heard: a frame can have the keys before this
  // page's window is the one in front. (Seen on a news site reached by a
  // redirect: an advertisement's frame had them from the start and no press
  // of the remote did anything.) So it is also looked for now and then.
  const reclaimTimer = core.view.setInterval(() => {
    if (
      !core.pointerOn &&
      !core.frameTyping &&
      !core.frameInside &&
      !core.frameAsked &&
      core.doc.visibilityState === 'visible' &&
      takesKeys(core.doc.activeElement)
    )
      reclaim();
  }, 1000);

  // A text field the page focused by itself (a sign-in page puts the cursor
  // in its first field): take it as the remote's focus too, so the ring is on
  // it and the on-screen keyboard is up without a key press.
  const adoptField = (el: Element | null): void => {
    // Not the highlight's own arrival on a field: only focus given by the
    // page, or by a click in pointer mode, says that typing is wanted.
    if (core.nav.focusing) return;
    if (!el || !isTextEntry(el) || el.closest(HOST_TAG)) return;
    if (core.nav.focused !== el) core.nav.focus(el);
    // The keyboard comes up only when the page is answering something the
    // person just did (OK on a search button, a click on the field). A page
    // that puts the cursor in a field as it loads, as search pages do, gets
    // the highlight there and no more; OK then brings the keyboard up.
    if (Date.now() - core.lastPressAt < core.PRESS_ANSWER_MS && !core.oskOpen && !core.keyboardBarred(el))
      core.openOsk(el);
  };
  // A mouse, an air remote or a finger on the on-screen keyboard. The
  // keyboard is the only thing of the layer's that can be clicked, so
  // whatever lands on the layer's own element is for it. The page hears
  // none of it: a click it took for one beside its search box would close
  // the box. The field keeps the cursor. A click the page made up is not a
  // person's, and types nothing.
  const onKeyboardMouse = (e: Event): void => {
    if (!e.isTrusted || !(e.target instanceof Element) || !e.target.matches(HOST_TAG)) return;
    e.stopImmediatePropagation();
    if (e.type === 'mousedown' || e.type === 'contextmenu') e.preventDefault();
    if (e.type === 'click' && e instanceof MouseEvent) core.clickOsk(e.clientX, e.clientY);
  };
  for (const type of KEYBOARD_MOUSE) core.view.addEventListener(type, onKeyboardMouse, true);
  /** The kind of pointer behind the mouse events that follow: a finger's tap arrives as a click too. */
  let pointerType = '';
  const bringsKeyboard = (): boolean => pressBringsKeyboard(pointerType, core.options.fingerKeyboard === true);
  core.view.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted) return;
      pointerType = e.pointerType;
      if (!bringsKeyboard()) core.fingerAt = Date.now();
    },
    { capture: true, passive: true },
  );
  const onMouseDown = (e: MouseEvent): void => {
    if (e.isTrusted && bringsKeyboard()) core.lastPressAt = Date.now();
  };
  core.view.addEventListener('mousedown', onMouseDown, true);
  // A click on the text field that already has the cursor brings the
  // keyboard up, as the click that gave it the cursor did: after Back has
  // put the keyboard away the cursor stays in the field, and the person
  // clicks it again. Not once a real keyboard has typed in it. (A field in
  // a frame is the frame's preload's to tell: preload/index.ts.)
  const onMouseUp = (e: MouseEvent): void => {
    if (!e.isTrusted || core.oskOpen || core.frame || !bringsKeyboard()) return;
    const el = deepActiveElement(core.doc);
    if (!el || !isTextEntry(el) || el.closest(HOST_TAG) || core.typedInto === el) return;
    if (!(e.target instanceof Node) || !(el === e.target || el.contains(e.target) || e.composedPath().includes(el)))
      return;
    if (!core.keyboardBarred(el)) core.openOsk(el);
  };
  core.view.addEventListener('mouseup', onMouseUp, true);
  const onFocusIn = (e: FocusEvent): void => {
    const el = e.target instanceof Element ? e.target : null;
    // The page drew again what had the highlight and gave the new one its
    // focus: the highlight goes with it, rather than vanish until a key is pressed.
    if (el && !core.nav.focusing && !el.closest(HOST_TAG)) {
      // A moment later: the new one is given focus before the old one is taken away.
      core.view.setTimeout(() => {
        // Only back to what the highlight came from: a page that focuses
        // something else as it draws is not telling the highlight where to go.
        if (el.isConnected && core.doc.activeElement === el && core.nav.mightComeBack())
          core.nav.comeBack(core.nav.candidates(true), el);
      }, 50);
    }
    adoptField(el);
  };
  core.doc.addEventListener('focusin', onFocusIn, true);
  adoptField(deepActiveElement(core.doc));

  const onPointer = (): void => {
    // The shell's own nudge (revealControls in player-controls.ts, and the hover menus) is not the user reaching for a mouse.
    if (core.pointerOn || Date.now() < core.ignorePointerUntil) return;
    // Whoever takes a mouse has the site's own controls for it, which the bar would cover.
    core.closeBar();
    core.doc.documentElement.classList.remove('longboard-no-pointer');
  };
  core.view.addEventListener('mousemove', onPointer, { passive: true });
  return { onKey, ownRemoteUp, reclaim, reclaimTimer, onMouseDown, onFocusIn, onPointer };
}
