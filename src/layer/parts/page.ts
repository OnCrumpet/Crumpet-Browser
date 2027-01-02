// The page as the layer sees it: its player, what the highlight may reach, the overlay and the navigator.
import { rectOf } from '../spatial/box';
import type { BridgeMessage, LayerOptions } from '../../shared/actions';
import { isSecretField } from '../../shared/osk';
import {
  coversPicture,
  findMainVideo,
  GENERIC_PLAYER_SHARE,
  isFullScreenButton,
  LONGER_PAGE,
  PAGE_PLAYER_SHARE,
  pageVideo,
  playerScope,
  samePlaceAsPicture,
  scrollsAround,
  shownPlayerRoot,
} from '../player';
import type { SiteRules } from '../profile/rules';
import { press } from '../spatial/controls';
import { isPlayName, nameOf } from '../player-buttons';
import { deepClosest, deepContains, deepQueryAll } from '../spatial/deep';
import { coveringLayer, openDialog } from '../spatial/dialogs';
import { SpatialNavigator, type NavigatorOptions } from '../spatial/navigator';
import { isVisible } from '../spatial/visibility';
import { HOST_TAG, Overlay } from '../ui/overlay';
import type { LayerCore, LayerDeps } from './core';

/** What this part adds for the other parts to use. */
export interface PagePart {
  // The first six are what the layer was started with (LayerDeps in core.ts).
  doc: Document;
  options: LayerOptions;
  rules: SiteRules;
  send: (msg: BridgeMessage) => void;
  hooks: LayerDeps['hooks'] | undefined;
  frame: { exit: (how: 'up' | 'down' | 'left' | 'right' | 'back') => void; field: (el: Element) => void } | undefined;
  /** The page's window. */
  view: Window & typeof globalThis;
  /** The profile's selectors for what the site's player lives in. */
  playerRoots: string[];
  /** How much of the window a video must fill to count as being watched, 0 to 1. */
  playerShare: () => number;
  /** True when a player is one part of a longer page that the arrows must also reach. */
  playerInPage: () => boolean;
  /** Says the highlight has been put on the picture of a player in a longer page (nothing of the page has it). */
  atPicture: () => void;
  /** The video being watched, or null on a page that is being browsed. */
  mainVideo: () => HTMLVideoElement | null;
  /** True for the length of one move out of a player that is part of a longer page: the whole page is in reach. */
  leavingPlayer: boolean;
  /** True while a video is being watched: the keys are the player's, and the highlight stays among its controls. */
  inPlayer: () => boolean;
  /** The picture of a player in a longer page while the highlight is on it (nothing else highlighted); null otherwise. */
  pictureStop: () => HTMLVideoElement | null;
  /** True while the page's big video, playing or waiting to be started, has most of its picture on screen, with nothing else in front. `within`: only a video in there counts. */
  videoInSight: (within?: Element) => boolean;
  /** Fills the screen with the picture of a player in a longer page: by the player's own full-screen button when it has one. */
  fillWithPicture: () => void;
  /** The pop-up or covering layer in front, when it is pinned to the screen and so does not move with the page. */
  pinnedLayer: () => Element | null;
  /** What the highlight is kept inside for now: an open dialog or menu, a covering layer, the player. Null for the whole page. */
  scope: () => Element | null;
  /** What the layer draws: the ring, the keyboard, the pointer, messages. */
  overlay: Overlay;
  /** A scripted run never types a password or a one-time code (Hard rule 10). A person may. */
  keyboardBarred: (el: Element) => boolean;
  /** Things that jump elsewhere when they get the cursor (moveInPage in moving.ts finds them). */
  jumpers: WeakSet<Element>;
  /** What the navigator goes by. It keeps this object, so a change here takes effect at once. */
  navOptions: NavigatorOptions;
  /** Finds what the highlight can go to, and moves it. */
  nav: SpatialNavigator;
}

export function createPage(core: LayerCore): Omit<PagePart, 'leavingPlayer'> {
  const { doc, options, rules, send, hooks, frame } = core.deps;
  if (!doc.defaultView) throw new Error('layer needs a window');
  const view: Window & typeof globalThis = doc.defaultView;

  const playerRoots = rules.selectors.playerRoot;
  // With no profile for this page everything is worked out from the page
  // itself. Read each time: the profile can change while the page stays (setRules).
  const playerShare = (): number => (rules.generic ? GENERIC_PLAYER_SHARE : 0.5);
  // A player that is one part of a longer page (a sports network's live
  // page: its tabs above the picture, a row of channels below). It is a
  // player while the highlight is in it or nowhere; with the highlight on
  // something else of the page, the page is being browsed. Sites with no
  // profile only, and not in a frame or full screen, where the player is all
  // there is.
  // The page may scroll as a whole, or inside a box of its own round the
  // player (a streaming site's channel page).
  const playerInPage = (): boolean => {
    if (!rules.generic || frame || doc.fullscreenElement) return false;
    if ((doc.scrollingElement?.scrollHeight ?? 0) > view.innerHeight * LONGER_PAGE) return true;
    const v = pageVideo(doc);
    return !!v && scrollsAround(v, view);
  };
  // Whether the highlight was last at the picture of a player in a longer
  // page or on one of its controls, as opposed to something else of the page.
  // Nothing highlighted counts as the picture only then: when the page has
  // just come up, nothing is highlighted and the page is being browsed.
  let lastAtPicture = false;
  /**
   * That page's big video, while the highlight is on something of its own
   * player, or on its picture. A picture as big as the window was found
   * without this; one beside a chat, a third of the window, was not, and the
   * picture was a stop where neither OK nor the arrows were the player's.
   * (Seen on a streaming site's channel page.)
   */
  const onPagePlayer = (): HTMLVideoElement | null => {
    if (!playerInPage()) return null;
    const v = pageVideo(doc);
    if (!v) return null;
    const on = nav.focused;
    return on ? (deepContains(playerScope(v, playerRoots), on) ? v : null) : lastAtPicture ? v : null;
  };
  // The video being watched: the one that fills the window. In a longer
  // page it is also the big one whose controls the highlight is on, though
  // bringing a control at its bottom edge on screen has scrolled part of
  // the picture away.
  const mainVideo = (): HTMLVideoElement | null => findMainVideo(doc, playerRoots, playerShare()) ?? onPagePlayer();
  core.leavingPlayer = false;
  /** Videos that have been seen to play. */
  const started = new WeakSet<Element>();
  const inPlayer = (): boolean => {
    if (core.leavingPlayer) return false;
    const v = mainVideo();
    // An embedded frame that a video fills is a player whether or not the
    // video has started: the frame is there for nothing else.
    if (!v) return false;
    if ((!v.paused || v.currentTime > 0) && v.readyState > 0) started.add(v);
    else if (!frame) {
      // A live stream that is paused may be emptied by its site, as if it had
      // never started. In full screen it is still what is being watched.
      // (Seen on two streaming sites: OK paused it and could not start it again.)
      // A small one on a page that fills the screen as a whole is not: a clip
      // on a card, over and emptied, would keep the arrows from the page.
      const full = doc.fullscreenElement;
      if (!full || !started.has(v) || !deepContains(full, v)) return false;
      const r = v.getBoundingClientRect();
      if (r.width * r.height < view.innerWidth * view.innerHeight * 0.5) return false;
    }
    if (!playerInPage()) return true;
    const on = nav.focused;
    return !on || deepContains(playerScope(v, playerRoots), on);
  };
  const pictureStop = (): HTMLVideoElement | null =>
    !nav.focused && playerInPage() && inPlayer() ? pageVideo(doc) : null;
  /**
   * A silent video that waits under a Play button in the middle of its picture: no
   * background one, which starts by itself. (Seen on a site of talks: until it is
   * started, its player shows nothing else.)
   */
  const unstarted = (): HTMLVideoElement | null =>
    (deepQueryAll(doc, 'video') as HTMLVideoElement[]).find((v) => {
      // (Its place says nothing: a site may have put it where the person left off.)
      if (!v.paused || v.played.length > 0) return false;
      const r = v.getBoundingClientRect();
      if (r.width * r.height < PAGE_PLAYER_SHARE * view.innerWidth * view.innerHeight) return false;
      const middle = doc.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      const button = middle && deepClosest(middle, 'button, [role="button"]');
      return !!button && isPlayName(nameOf(button)) && deepContains(playerScope(v), button);
    }) ?? null;
  const videoInSight = (within?: Element): boolean => {
    // (A site with a profile says itself where its player is, and where a page starts.)
    if (!rules.generic || frame || doc.fullscreenElement) return false;
    // It fills the window already: OK is the player's Pause.
    if (inPlayer() && !playerInPage()) return false;
    const shown = pageVideo(doc);
    const v = shown ?? unstarted();
    if (!v || v.ended || (within && !deepContains(within, v))) return false;
    const r = v.getBoundingClientRect();
    const [top, bottom] = [Math.max(r.top, 0), Math.min(r.bottom, view.innerHeight)];
    if (bottom - top < r.height / 2) return false;
    // Some pages keep a player of the window's size ready and out of sight, or put a notice over the one they show.
    const front = doc.elementFromPoint(
      (Math.max(r.left, 0) + Math.min(r.right, view.innerWidth)) / 2,
      (top + bottom) / 2,
    );
    return (
      // (One under its Play button may be hidden until it plays, with a still picture shown for it.)
      !!front &&
      (!shown || isVisible(v, view, undefined, false)) &&
      (deepContains(front, v) || deepContains(playerScope(v), front))
    );
  };
  // OK on the picture of a player in a longer page. The player's own button
  // when it has one, so the site lays its player out for the whole screen
  // as it does for a click; failing that, the player itself is asked to.
  // Either way it is the page's ordinary full screen, which Back leaves.
  // A video the site started without sound gets its sound with that: the
  // person has said this is what they watch. One that has been heard and was
  // silenced since stays silent: that was the person, or their site's button.
  const heard = new WeakSet<EventTarget>();
  for (const type of ['playing', 'volumechange'])
    doc.addEventListener(
      type,
      (e) => {
        if (e.target instanceof HTMLMediaElement && !e.target.muted) heard.add(e.target);
      },
      true,
    );
  const fillWithPicture = (): void => {
    const v = pageVideo(doc) ?? unstarted();
    if (!v) return;
    if (v.muted && !heard.has(v)) v.muted = false;
    const holder = playerScope(v, playerRoots);
    const own = deepQueryAll(holder, 'button, [role="button"]').find(isFullScreenButton);
    const waiting = v.paused;
    if (own) press(own);
    // One that was waiting to be started is what the person meant by OK. (Some players start by themselves on that.)
    if (waiting)
      view.setTimeout(() => {
        if (v.isConnected && v.paused && doc.fullscreenElement) core.playPause();
      }, 1200);
    view.setTimeout(
      () => {
        if (doc.fullscreenElement || !v.isConnected) return;
        const whole = holder === v && v.parentElement ? v.parentElement : holder;
        void whole.requestFullscreen().catch(() => undefined);
      },
      own ? 600 : 0,
    );
  };
  const pinnedLayer = (): Element | null => {
    const layer = openDialog(doc) ?? (inPlayer() ? null : coveringLayer(doc));
    for (let el: Element | null = layer; el; el = el.parentElement)
      if (view.getComputedStyle(el).position === 'fixed') return layer;
    return null;
  };
  const scope = (): Element | null => {
    // A pop-up the page opened in front of everything: only it can be reached.
    const dialog = openDialog(doc);
    // An open hover menu lies over the page; what is underneath is not
    // reachable until it is closed. A pop-up opened from the menu is in front of both.
    if (core.hoverHost?.isConnected && !(dialog && !deepContains(core.hoverHost, dialog))) return core.hoverHost;
    if (dialog) return dialog;
    // The site's player, shown over the page, before its video has started
    // (loading, an advertisement on its way): the highlight stays in it,
    // not on the title's page underneath.
    if (!inPlayer()) return shownPlayerRoot(doc, playerRoots, playerShare()) ?? coveringLayer(doc);
    const v = mainVideo();
    // While the player is open, focus stays among its own controls.
    return v ? playerScope(v, playerRoots) : null;
  };

  // What lies over the picture of a player in a longer page, the picture's
  // size, is the picture (a frame of the site's add-ons): the picture is
  // the stop, and OK there fills the screen. Asked of every candidate, so
  // the picture is looked for once in a while, not each time.
  let picture: { at: number; video: HTMLVideoElement | null } = { at: -1, video: null };
  const onThePicture = (el: Element): boolean => {
    const r = rectOf(el);
    if (r.width * r.height < view.innerWidth * view.innerHeight * PAGE_PLAYER_SHARE * 0.9) return false;
    const now = view.performance.now();
    if (now - picture.at > 250) picture = { at: now, video: playerInPage() ? pageVideo(doc) : null };
    return !!picture.video && samePlaceAsPicture(el, picture.video);
  };
  // A player's controls the site marks hidden from assistive technology
  // while they are on screen: those the browser finds on top at their middle
  // are shown, and are reached. (Seen on a streaming site: its section of
  // player controls says it is hidden whether they show or not, and play,
  // pause and full screen could never be reached.)
  let scopeSeen: { at: number; scope: Element | null } = { at: -1, scope: null };
  const shownThoughHidden = (el: Element): boolean => {
    const now = view.performance.now();
    if (now - scopeSeen.at > 250) {
      const v = mainVideo();
      scopeSeen = { at: now, scope: v ? playerScope(v, playerRoots) : null };
    }
    if (!scopeSeen.scope || !deepContains(scopeSeen.scope, el)) return false;
    const r = el.getBoundingClientRect();
    const top = doc.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    return !!top && deepContains(el, top);
  };
  const overlay = new Overlay(doc, options.surface === 'chrome' ? undefined : (options.size ?? 1));
  const keyboardBarred = (el: Element): boolean =>
    options.automation &&
    isSecretField(
      el.getAttribute('type'),
      el.getAttribute('autocomplete'),
      `${el.getAttribute('name') ?? ''} ${el.id}`,
    );
  const jumpers = new WeakSet<Element>();
  // The navigator keeps this object, so setRules can change what it goes by.
  const navOptions: NavigatorOptions = {
    extraFocusable: rules.selectors.extraFocusable,
    shownThoughHidden,
    ignoreWithin: HOST_TAG,
    avoid: (el) => jumpers.has(el) || (coversPicture(el, view) && inPlayer()) || onThePicture(el),
    onFocusChange: (el) => {
      overlay.track(el);
      if (el) {
        const v = playerInPage() ? pageVideo(doc) : null;
        lastAtPicture = !!v && deepContains(playerScope(v, playerRoots), el);
      }
      // The highlight passing over a text field does not bring the keyboard
      // up: OK on the field does (DESIGN.md 3.2).
      if (core.typedInto !== el) core.typedInto = null;
      // Only the shell can put a data: page in the window; a site may put one in a frame.
      if (view.location.protocol === 'data:' && !frame)
        send({ kind: 'noticeLink', href: el instanceof HTMLAnchorElement ? el.href : null });
    },
    scope,
    skip: [...rules.selectors.rowPrev, ...rules.selectors.rowNext],
    exclude: rules.selectors.exclude,
    groups: rules.groups,
    initial: rules.initial ?? undefined,
    closeFirst: rules.selectors.dismiss,
    looksClickable: rules.generic,
    humanChecks: !options.noPointer,
    cursorHiddenClass: 'longboard-no-pointer',
    readingScroll: rules.generic,
    growPicturesOnly: rules.generic,
  };
  const nav = new SpatialNavigator(doc, navOptions);
  // Into full screen the ring leaves the picture. Back out, the page is
  // where it was put before (at the top, as measured with a made-up page):
  // the picture is brought back on screen, with the ring round it.
  let filled: HTMLVideoElement | null = null;
  doc.addEventListener('fullscreenchange', () => {
    if (doc.fullscreenElement) {
      const v = pageVideo(doc);
      filled = v && deepContains(doc.fullscreenElement, v) ? v : null;
    } else if (filled && !nav.focused) {
      const v = filled;
      filled = null;
      lastAtPicture = true;
      for (const wait of [50, 400])
        view.setTimeout(() => {
          if (nav.focused || !v.isConnected || !playerInPage()) return;
          v.scrollIntoView({ block: 'center', behavior: 'instant' });
          overlay.track(pictureStop());
        }, wait);
    }
    if (!nav.focused) overlay.track(pictureStop());
  });
  return {
    doc,
    options,
    rules,
    send,
    hooks,
    frame,
    view,
    playerRoots,
    playerShare,
    playerInPage,
    atPicture: () => {
      lastAtPicture = true;
    },
    mainVideo,
    inPlayer,
    pictureStop,
    videoInSight,
    fillWithPicture,
    pinnedLayer,
    scope,
    overlay,
    keyboardBarred,
    jumpers,
    navOptions,
    nav,
  };
}
