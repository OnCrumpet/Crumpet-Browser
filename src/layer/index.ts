// Entry point of the page-side layer. Runs in the preload's isolated world:
// it shares the DOM with the site but not its JavaScript, so the site cannot
// tamper with it and it does not modify the site's own scripts.
//
// startLayer puts the parts in parts/ together, starts the timers that
// belong to no one part, and returns what the preload may ask of the layer.
import { elementAt, matchesOf, pickChain } from './edit/selector';
import { installPurchaseGuard, isSpendControl } from './guard/purchase-guard';
import { startPolling } from './input/gamepad';
import { createArriving } from './parts/arriving';
import { createBack } from './parts/back';
import { carryOn, placedVideo } from './parts/carry-on';
import type { Layer, LayerCore, LayerDeps } from './parts/core';
import { createDialogs } from './parts/dialogs';
import { createDispatch } from './parts/dispatch';
import { createFrames } from './parts/frames';
import { createInput } from './parts/input';
import { createKeyboard } from './parts/keyboard';
import { createMoving } from './parts/moving';
import { createPage } from './parts/page';
import { createPageKeys } from './parts/page-keys';
import { createPlayerBar } from './parts/player-bar';
import { createPlayerControls } from './parts/player-controls';
import { createScrub } from './parts/scrub';
import { createSearch } from './parts/search';
import { createSitePlayer } from './parts/site-player';
import { isHeard, isPlayerActive, playerScope } from './player';
import type { SiteRules } from './profile/rules';
import { humanCheckHas } from './spatial/human-check';
import { deepActiveElement } from './spatial/deep';
import { selectedField } from './phone-field';
import { HOST_TAG } from './ui/overlay';
import type { PinyinWord } from '../shared/pinyin';
import { l, useWords } from '../shared/i18n';

export type { LayerDeps, Layer } from './parts/core';

/** Starts the layer on a page (or on one of Crumpet Browser's own screens) and returns the handle to it. */
export function startLayer(deps: LayerDeps): Layer {
  useWords(deps.options.words);
  // Each part adds to `core` what the later ones (and, once running, the
  // earlier ones) use. The order matters: a part's set-up may use what the
  // parts above it made.
  const core = { deps } as LayerCore;
  Object.assign(core, createPage(core));
  Object.assign(core, createMoving(core));
  Object.assign(core, createFrames(core));
  Object.assign(core, createKeyboard(core));
  Object.assign(core, createPageKeys(core));
  Object.assign(core, createDialogs(core));
  Object.assign(core, createPlayerControls(core));
  Object.assign(core, createSitePlayer(core));
  Object.assign(core, createScrub(core));
  Object.assign(core, createPlayerBar(core));
  Object.assign(core, createBack(core));
  Object.assign(core, createSearch(core));
  Object.assign(core, createDispatch(core));
  Object.assign(core, createInput(core));
  Object.assign(core, createArriving(core));

  /** What the shell has said: this view is the one in front, or is behind another. */
  let toldFront: boolean | undefined;
  /** Whether a game controller is plugged in, where the shell knows. */
  let padsHere: boolean | null = core.options.pads ?? null;
  /** How often it has come to the front from behind another: a controller's button held then is not pressed here too. */
  let broughtForward = 0;
  const polling = startPolling(
    core.view,
    // An app made for TVs has its own meaning for the arrows and OK in its player
    // too, as from a remote: OK presses the button its highlight is on. (Asked for its
    // mode all the same: that puts away a keyboard whose field has gone.)
    () => {
      const mode = core.mode();
      return core.rules.ownRemote ? 'browse' : mode;
    },
    (action) => {
      if (action.type === 'select') core.send({ kind: 'pressed' });
      core.dispatch(action);
    },
    core.options.buttons,
    {
      active: () => core.pointerOn,
      held: (dirs) => core.send({ kind: 'pointerHeld', dirs }),
    },
    () => toldFront,
    () => core.oskOpen,
    () => padsHere !== false,
    () => broughtForward,
  );

  // A desktop that takes a remote's track keys for itself (KDE Plasma does)
  // passes them on as "next" and "previous" through its media controls, and
  // the engine drops them unless the page has said it handles them. Said
  // here, before the page's own scripts run, so a site that handles them
  // itself replaces these when it says so. They skip, like the keys.
  try {
    const session = core.view.navigator.mediaSession;
    session.setActionHandler('nexttrack', () => core.dispatch({ type: 'seek', seconds: 10 }));
    session.setActionHandler('previoustrack', () => core.dispatch({ type: 'seek', seconds: -10 }));
  } catch {
    // No media session here (one of Crumpet Browser's own screens under test): nothing to say.
  }

  // Tell the shell when video is playing so it can hold off the screensaver,
  // and so the desktop's media controls say what is true.
  let lastPlaying = false;
  let lastAwayAt = 0;
  const playingNow = (): boolean => {
    const v = core.mainVideo();
    return !core.doc.hidden && !!v && !v.paused && !v.ended;
  };
  /** For the system: also a video that is no player of the page's but can be heard (an upright clip in a feed). */
  const playsForSystem = (): boolean => playingNow() || (!core.doc.hidden && isHeard(core.doc));
  const tellPlaying = (playing: boolean): void => {
    if (playing === lastPlaying) return;
    lastPlaying = playing;
    core.send({ kind: 'playback', playing });
  };
  // Said the moment it changes, not at the next look round: the desktop's
  // panel showed Pause for a video the browser had paused as its window went
  // away, and its first press then did nothing (seen on KDE and GNOME,
  // 2026-12-19). Media events do not bubble; they are heard on the way down.
  for (const type of ['play', 'playing', 'pause', 'ended', 'emptied', 'volumechange'])
    core.doc.addEventListener(type, () => tellPlaying(playsForSystem()), true);
  // A page the shell puts to sleep (main/browser/standstill.ts) has its video
  // stopped by the engine and runs nothing more, the two-second look below
  // included: it is said now, while the page can still speak.
  core.doc.addEventListener('freeze', () => tellPlaying(false));
  // How far the video has got, for the tab to be kept with. Said as it plays
  // and as it is paused: the window can close at any moment, and a page is
  // not asked then.
  /** A video is being gone on with: until it has got there or been given up, what plays says nothing about its place. */
  let carrying = false;
  const tellPlace = (): void => {
    if (carrying || core.frame || core.options.surface === 'chrome') return;
    const v = placedVideo(core);
    if (!v || !v.readyState || !Number.isFinite(v.duration)) return;
    core.send({ kind: 'videoPlace', at: v.ended ? v.duration : v.currentTime, length: v.duration });
  };
  core.doc.addEventListener('pause', tellPlace, true);
  core.doc.addEventListener('resume', () => tellPlaying(playsForSystem()));
  /** What carries the player mark now. */
  let marked: Element | null = null;
  core.view.setInterval(() => {
    // Minimised or behind another window: nothing to look after. Playback
    // was paused on the way out, and the shell must hear that it stopped.
    if (core.doc.hidden) {
      tellPlaying(false);
      return;
    }
    const v = core.mainVideo();
    const playing = playingNow();
    if (v && core.inPlayer() && !core.pointerOn) core.watchNativeVideo();
    // Mark the player so the stylesheet can hide controls the site has
    // disabled, and take the mark off again when the video is left: without
    // a profile the player can be the whole of a page made of one app, and
    // its disabled buttons (a form's Submit) must come back.
    const scope = v && core.inPlayer() ? playerScope(v, core.playerRoots) : null;
    if (marked && marked !== scope) marked.removeAttribute('data-longboard-player');
    if (scope && scope !== marked) scope.setAttribute('data-longboard-player', '');
    marked = scope;
    // Focus left over from the page behind must not carry into the player, and
    // the ring must not sit on the picture unless the user is on a control,
    // or the player is one part of a longer page and the picture is its stop.
    // (onPlayerControl drops focus that is outside the player. Focus on a
    // control is kept: pausing and resuming from the control bar must not lose it.)
    // On a player in a longer page, the ring stays round the picture.
    if (playing && !core.onPlayerControl()) core.overlay.track(core.pictureStop());
    // A pop-up that opened on its own takes focus too.
    if (!playing) core.enterDialog();
    tellPlaying(playing || isHeard(core.doc));
    tellPlace();
  }, 2000);

  if (core.options.automation)
    installPurchaseGuard(core.doc, core.rules.selectors.purchaseControls, () =>
      core.overlay.toast('Blocked: automation mode never activates purchase or sign-up controls'),
    );

  return {
    dispatch: core.dispatch,
    back: () => core.shellBack(),
    upAtTop: (again) => {
      const page = core.doc.scrollingElement;
      if (!again || core.view.scrollY > 0 || (page && page.scrollTop > 0)) core.topEdge.reset();
      if (core.view.scrollY > 0 || (page && page.scrollTop > 0)) return;
      core.upAtTop(Date.now());
    },
    notice: (text) => core.overlay.toast(text, 6000),
    pinyin: (typed, words) => {
      if (typeof typed === 'string' && Array.isArray(words)) core.offerWords(typed, words as PinyinWord[]);
    },
    say: (text) => core.overlay.say(text),
    loading: (on) => core.overlay.loading(on),
    downloading: (glance) =>
      core.overlay.downloading(core.doc.fullscreenElement || (core.inPlayer() && playingNow()) ? null : glance),
    frameField: core.frameField,
    frameFieldMoved: core.frameFieldMoved,
    frameIn: core.frameIn,
    frameExit: core.frameExit,
    framePlayer: () => !!core.frame && core.mainVideo() !== null,
    carryOn: (place) => {
      carrying = true;
      carryOn(core, place, () => {
        carrying = false;
      });
    },
    pads: (here) => {
      padsHere = here;
      polling.again();
    },
    front: (on) => {
      if (toldFront === false && on !== false) broughtForward += 1;
      toldFront = on ?? undefined;
      // Another view is in front (the menu, a question, Home): the keyboard
      // goes, as it does when a controller opens the menu. Left up, it showed
      // beside the menu, and Back closed the menu with the keyboard still
      // there (seen in a picture, 2026-12-14).
      if (on === false) {
        core.closeBar();
        core.closeOsk();
        // Nor does the field bring it back: the field hears that it has the
        // focus again as the menu takes the keys (seen in the same test, OK
        // pressed on it moments before), which is not the person asking.
        core.lastPressAt = 0;
      }
      // Back from the code for a phone. The keyboard comes up again for the field in the frame; if it does
      // not, because the field has gone or the menu was opened instead, the frame does not keep the keys.
      const held = core.frameHeld;
      if (on === true && held)
        core.view.setTimeout(() => {
          if (core.frameHeld !== held) return;
          core.frameHeld = null;
          if (!core.pointerOn && !core.frameInside && core.doc.activeElement === held) held.blur();
        }, 1500);
    },
    dropHighlight: () => core.nav.clear(),
    takeHighlight: (stay) => {
      if (stay && core.nav.focused?.isConnected) return core.nav.focus(core.nav.focused);
      // A player that is running takes the keys with nothing highlighted,
      // as a player that fills the page does: OK plays and pauses, left and
      // right seek, up and down bring its controls up.
      if (core.frame && isPlayerActive(core.doc, core.playerRoots, core.playerShare())) {
        core.nav.clear();
        return true;
      }
      return (
        core.nav.focusFirstOnScreen() ||
        core.nav.focusFirstIn(core.doc.documentElement) ||
        (!!core.frame && core.mainVideo() !== null)
      );
    },
    phoneFilled: () => {
      core.typedInto = deepActiveElement(core.doc);
      core.closeOsk();
    },
    phoneText: (id) => {
      const into = selectedField(core.doc);
      if (into && deepActiveElement(core.doc) !== into) into.focus({ preventScroll: true });
      if (!into || deepActiveElement(core.doc) !== into) {
        core.send({ kind: 'phoneNo', id });
        return;
      }
      // A scripted run never types a password or a one-time code, whatever the text came from (Hard rule 10).
      if (core.keyboardBarred(into)) return;
      // The phone is the keyboard now: the field has the keys, as with a real one, and the on-screen one goes away.
      core.typedInto = into;
      core.closeOsk();
      core.send({ kind: 'phoneOk', id });
    },
    away: () => {
      // The window is no longer in front. Pause through the site's own key,
      // and only if something is playing: the key is a toggle.
      // The shell may say it more than once for one departure (focus lost,
      // then minimised); a second key would start playback again.
      if (Date.now() - lastAwayAt < 3000) return;
      const v = core.mainVideo();
      if (v && core.inPlayer() && !v.paused && !v.ended) {
        lastAwayAt = Date.now();
        core.pressKey(core.siteKey('playPause'));
      }
    },
    pointer: (spot) => {
      const was = core.pointerOn;
      core.pointerOn = spot !== null;
      core.overlay.pointer(spot);
      if (core.pointerOn && !was) {
        // One indicator at a time: the ring goes while the pointer is out.
        core.closeOsk();
        core.nav.clear();
        core.doc.documentElement.classList.add('longboard-no-pointer');
      }
      if (!core.pointerOn && was) {
        // A click may have left the keys inside an embedded frame, where
        // this layer would never hear them. Take them back.
        const active = core.doc.activeElement;
        const has = active instanceof HTMLIFrameElement || (active instanceof HTMLElement && humanCheckHas(active));
        if (has && !core.frameTyping && !core.frameInside) active.blur();
      }
    },
    editPick: (x, y) => {
      const el = elementAt(core.doc, x, y);
      // Nothing of the layer's own, and nothing inside a frame, can be marked.
      if (!el || el.closest(HOST_TAG) || el === core.doc.documentElement || el === core.doc.body) {
        core.overlay.toast(l('Nothing there can be marked'));
        return;
      }
      core.send({ kind: 'editPicked', chain: pickChain(el) });
    },
    editShow: (show) => {
      if (!show) {
        core.overlay.marks([]);
        return;
      }
      const list: Array<{ el: Element; kind: string }> = [];
      const add = (selector: string, kind: string): void => {
        for (const el of matchesOf(core.doc, selector))
          if (list.length < 120 && !el.closest(HOST_TAG)) list.push({ el, kind });
      };
      for (const kind of ['include', 'exclude', 'row', 'player'] as const)
        for (const selector of show.marks[kind]) add(selector, kind);
      if (show.picked) add(show.picked, 'picked');
      core.overlay.marks(list);
    },
    useBar: (on) => core.useBar(on),
    setRules: (next) => {
      // In place: the navigator and the player rules hold on to these lists.
      for (const key of Object.keys(core.rules.selectors) as Array<keyof SiteRules['selectors']>) {
        core.rules.selectors[key].length = 0;
        core.rules.selectors[key].push(...next.selectors[key]);
      }
      core.rules.groups.length = 0;
      core.rules.groups.push(...next.groups);
      core.rules.initial = next.initial;
      core.rules.generic = next.generic;
      core.navOptions.skip = [...next.selectors.rowPrev, ...next.selectors.rowNext];
      core.navOptions.initial = next.initial ?? undefined;
      core.navOptions.closeFirst = next.selectors.dismiss;
      core.navOptions.looksClickable = core.navOptions.readingScroll = core.navOptions.growPicturesOnly = next.generic;
      core.rules.playerKeys = next.playerKeys;
      core.rules.id = next.id;
      core.rules.name = next.name;
      core.rules.version = next.version;
    },
    mayClickAt: (x, y) => {
      const el = elementAt(core.doc, x, y);
      // What is inside a frame cannot be seen from here; the shell asks the frame's own guard.
      if (el instanceof HTMLIFrameElement) return 'frame';
      if (
        el &&
        !(el instanceof HTMLEmbedElement) &&
        !(el instanceof HTMLObjectElement) &&
        !isSpendControl(el, core.rules.selectors.purchaseControls, core.view.location.href)
      )
        return 'yes';
      core.overlay.toast('Blocked: automation mode never activates purchase or sign-up controls');
      return 'no';
    },
    typeIn: core.typeIn,
    unit: (css) => core.overlay.unit(css),
    candidates: () => core.nav.candidates(),
    focusFirstIn: (container) => core.nav.focusFirstIn(container),
    focus: (el, how) => core.nav.focus(el, how),
  };
}
