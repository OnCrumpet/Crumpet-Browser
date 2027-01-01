// Whose the keys are at any moment (the mode), and the keys handed on to
// the page: the site's own shortcuts and its player's. The player is only
// ever sent ordinary key presses (Hard rule 2).
import { InjectedKeys, playerKeyInfo, type PlayerKey, type TextKey } from '../../shared/player-keys';
import type { PlayerKeyName } from '../../shared/profile';
import type { Mode } from '../input/keys';
import { PANEL_MOST_SHARE } from '../player';
import { composedParent, deepActiveElement, deepClosest, deepContains } from '../spatial/deep';
import { MENU_ENTRY } from '../spatial/dialogs';
import type { LayerCore } from './core';
import { isTextEntry } from './core';

/** What this part adds for the other parts to use. */
export interface PageKeysPart {
  /** What the keys mean now: moving the highlight, a player's keys, or typing in a field. */
  mode: () => Mode;
  /** Keys the shell has been asked to press, so that onKey knows them when they arrive and leaves them to the site. */
  injected: InjectedKeys;
  /** The same keys' releases, which a key being held must not take for its own. */
  injectedUps: InjectedKeys;
  /** Asks the shell to press an ordinary key on the page. */
  pressKey: (key: PlayerKey | TextKey | PlayerKeyName) => void;
  /** The ordinary key this site's player uses for an action: the usual one, unless the profile names another. */
  siteKey: (key: PlayerKey) => PlayerKey | PlayerKeyName;
  /**
   * Presses the site's key for a player action. Does nothing unless a video
   * is being watched. A skip key goes to the player itself even when the
   * highlight is on one of its controls, unless `toFocused` says the control
   * under the highlight is meant (its progress bar).
   */
  pressPlayerKey: (key: PlayerKey, toFocused?: boolean) => void;
  /** Presses the site's skip key with the page's cursor on the player, not on the control under the highlight. */
  seekAtPlayer: (key: 'seekBack' | 'seekForward') => void;
  /**
   * Takes the page's cursor off a control of the player that Crumpet Browser
   * put it on, once the highlight is no longer there, and gives it to the
   * player, or to nothing. Many players keep their controls up for as long as
   * one of them has it, and OK on the picture would press that control and
   * not play or pause. `el` is the control the highlight has just left;
   * without it, the one still to be let go. A cursor the person put somewhere
   * with a keyboard or a mouse, or a TV app with its own, is never moved.
   */
  leaveControl: (el?: Element | null) => void;
  /** True for what is in an open menu or panel of the player, where there is something to choose. */
  inOpenPanel: (el: Element) => boolean;
  /** A key or a press of ours may move the page's cursor in the next second: what gets it then is ours to let go. */
  expectCursor: () => void;
  /** Progress bars seen to move nothing when sent the skip keys themselves. */
  deafBars: WeakSet<Element>;
  /** Gives keyboard focus to a video that has the browser's own controls, so that it hears its keys. */
  watchNativeVideo: () => void;
}

/** What holds a menu a player opens. */
const MENU = '[role="menu"], [role="listbox"], [role="dialog"], [role="radiogroup"]';
/** How much of the window's height something over the picture takes at least to be a panel, and not a row of buttons. The agent's choice (assumption). */
const PANEL_LEAST_HEIGHT = 0.2;
/** And how much a player's row of controls along an edge takes at most; a list of episodes there takes more. The agent's choice (assumption). */
const BAR_MOST_HEIGHT = 0.35;

export function createPageKeys(core: LayerCore): PageKeysPart {
  const mode = (): Mode => {
    if (core.oskOpen) {
      // The keyboard only makes sense while its field still has focus, and is one it may type in.
      const into = deepActiveElement(core.doc);
      if (core.frameTyping || (isTextEntry(into) && !(into && core.keyboardBarred(into)))) return 'browse';
      core.closeOsk();
    }
    // A text field under the highlight is only that until someone types in
    // it: the arrows still move on, and OK brings the keyboard up.
    const active = deepActiveElement(core.doc);
    if (isTextEntry(active)) return core.typedInto === active ? 'text' : 'browse';
    if (!core.inPlayer()) return 'browse';
    // On Crumpet Browser's own controls the arrows move and OK presses, as on a page.
    if (core.barOpen()) return 'browse';
    if (core.onPlayerControl()) return 'browse';
    // A player in a longer page, with the highlight on its picture.
    return core.playerInPage() ? 'picture' : 'player';
  };

  // Player control is a real key press made by the shell, so the site's own
  // player decides what it does (it may refuse a seek during an advertisement).
  const injected = new InjectedKeys(1000, core.options.escapeByTime === true);
  const injectedUps = new InjectedKeys(1000, core.options.escapeByTime === true);
  const pressKey = (key: PlayerKey | TextKey | PlayerKeyName): void => {
    const info = playerKeyInfo(key);
    if (!info) return;
    injected.expect(info.domKey, Date.now());
    injectedUps.expect(info.domKey, Date.now());
    core.send({ kind: 'playerKey', key });
  };
  const siteKey = (key: PlayerKey): PlayerKey | PlayerKeyName =>
    key === 'playPause'
      ? core.rules.playerKeys.playPause
      : key === 'seekBack'
        ? core.rules.playerKeys.back
        : key === 'seekForward'
          ? core.rules.playerKeys.forward
          : key;
  const pressPlayerKey = (key: PlayerKey, toFocused = false): void => {
    if (!core.inPlayer()) return;
    // On a player in a longer page the page's cursor is wherever the page
    // left it, not on the player: on a PeerTube site it stayed on the
    // site's logo, which took the skip keys and did nothing (2026-12-19).
    // So the cursor is put on the player for the skip there too. And on a
    // player that has the whole window: one that hears its keys only while
    // it has the cursor got none when nothing had it (measured on a film
    // service's own player, 2026-12-23: the key went to the page's body).
    if (!toFocused && (key === 'seekBack' || key === 'seekForward')) {
      seekAtPlayer(key);
      return;
    }
    watchNativeVideo();
    expectCursor();
    pressKey(siteKey(key));
  };
  // A key press goes to whatever has the page's cursor. With the highlight
  // on a control that is the control, and a player's skip keys then do
  // something else or nothing: on a film service they move the progress
  // knob without moving the film, and on any other button they are ignored
  // (measured 2026-11-29). So for a skip the cursor is put on the player
  // for a moment (what holds the video and takes the cursor, or failing
  // that nowhere), and back on the control afterwards.
  let restore: { el: HTMLElement; timer: number } | null = null;
  /** What takes the page's cursor for a video: the video itself when it has the browser's controls, or else what is round it. */
  const holderOf = (v: HTMLVideoElement | null): HTMLElement | null => {
    if (v?.controls) return v;
    for (let n = v?.parentElement ?? null; n && n !== core.doc.body; n = n.parentElement)
      if (n instanceof HTMLElement && n.hasAttribute('tabindex')) return n;
    return null;
  };
  const seekAtPlayer = (key: 'seekBack' | 'seekForward'): void => {
    if (!core.inPlayer()) return;
    const v = core.mainVideo();
    const at = deepActiveElement(core.doc);
    const holder = holderOf(v);
    if (holder && (!at || at === core.doc.body)) holder.focus({ preventScroll: true });
    if (at instanceof HTMLElement && at !== core.doc.body && at !== holder && at !== v) {
      const back = restore?.el ?? at;
      if (holder) holder.focus({ preventScroll: true });
      else at.blur();
      if (restore) core.view.clearTimeout(restore.timer);
      restore = { el: back, timer: 0 };
    }
    if (restore) {
      core.view.clearTimeout(restore.timer);
      const held = restore;
      held.timer = core.view.setTimeout(() => {
        if (restore === held) restore = null;
        const now = deepActiveElement(core.doc);
        // Wherever the player has put the cursor meanwhile, so long as it is
        // not on another control: on the player, round the video, or round
        // the control itself (a film service moves it to its row of controls).
        const idle =
          !now || now === core.doc.body || now === holder || (v ? now.contains(v) : false) || now.contains(held.el);
        if (core.nav.focused === held.el && held.el.isConnected && idle) held.el.focus({ preventScroll: true });
      }, 700);
    }
    pressKey(siteKey(key));
  };
  /** True for a box painted in a colour that hides most of what is behind it. Shading (a gradient) is not that. */
  const hasGround = (el: Element): boolean => {
    const colour = core.view.getComputedStyle(el).backgroundColor;
    const alpha = /^rgba\(.*,\s*([\d.]+)\)$|\/\s*([\d.]+)\)$/.exec(colour);
    return !!colour && colour !== 'transparent' && Number(alpha?.[1] ?? alpha?.[2] ?? 1) >= 0.5;
  };
  const inOpenPanel = (el: Element): boolean => {
    if (el.matches(MENU_ENTRY) || deepClosest(el, MENU)) return true;
    // By its shape, where the site does not say what it is: the boxes the
    // control is in, up to one that is most of the screen or has the picture in it: that is the player.
    const v = core.mainVideo();
    const w = core.view.innerWidth;
    const h = core.view.innerHeight;
    for (let n = composedParent(el); n && n !== core.doc.body; n = composedParent(n)) {
      const r = n.getBoundingClientRect();
      if ((v && deepContains(n, v)) || r.width * r.height >= PANEL_MOST_SHARE * w * h) return false;
      // Across the picture, a row of controls is no panel: a bar along an edge, or a box of any height
      // with no ground of its own, through which the picture is seen. (A streaming site has its controls
      // in two such boxes, each half the picture high, 2027-01-01.)
      const along = r.height <= h * BAR_MOST_HEIGHT && (r.top <= h * 0.05 || r.bottom >= h * 0.95);
      const bar = r.width >= (v?.getBoundingClientRect().width ?? w) * 0.8 && (along || !hasGround(n));
      if (!bar && r.height >= h * PANEL_LEAST_HEIGHT) return true;
    }
    return false;
  };
  // The control whose cursor is ours to take away: the highlight put it
  // there, or the site did in answer to a key of ours (a streaming site puts
  // it on its play button when a key pauses).
  let ours: Element | null = null;
  let expectedUntil = 0;
  const expectCursor = (): void => {
    expectedUntil = Date.now() + 1000;
  };
  core.doc.addEventListener(
    'focusin',
    () => {
      const at = deepActiveElement(core.doc);
      if (at !== ours) ours = Date.now() < expectedUntil ? at : null;
    },
    true,
  );
  const leaveControl = (el?: Element | null): void => {
    if (el) ours = el;
    const at = deepActiveElement(core.doc);
    if (!ours || at !== ours || core.rules.ownRemote || core.nav.focused || core.pointerOn || core.oskOpen) return;
    const v = core.mainVideo();
    const within = core.inPlayer() ? core.scope() : null;
    if (!(at instanceof HTMLElement) || !v || !within || at === within || !deepContains(within, at)) return;
    // The player itself may keep the cursor: it hears its keys by it. So may a field being typed in, and a control
    // while a menu is open, which is shut with a key that it has to hear: it is let go once the menu has gone.
    if (at.contains(v) || at instanceof HTMLIFrameElement || isTextEntry(at) || core.listOpen()) return;
    if (inOpenPanel(at) || core.nav.candidates().some((c) => c.matches(MENU_ENTRY))) return;
    ours = null;
    const holder = holderOf(v);
    if (holder) holder.focus({ preventScroll: true });
    if (deepActiveElement(core.doc) === at) at.blur();
  };
  const deafBars = new WeakSet<Element>();
  // A video with the browser's own controls answers keys only while it has
  // keyboard focus. Giving it focus is all that is done; the keys are still
  // ordinary key presses and the browser's player decides what they do.
  const watchNativeVideo = (): void => {
    const v = core.mainVideo();
    if (v?.controls && deepActiveElement(core.doc) !== v && !isTextEntry(deepActiveElement(core.doc)))
      v.focus({ preventScroll: true });
  };
  return {
    mode,
    injected,
    injectedUps,
    pressKey,
    siteKey,
    pressPlayerKey,
    seekAtPlayer,
    leaveControl,
    inOpenPanel,
    expectCursor,
    deafBars,
    watchNativeVideo,
  };
}
