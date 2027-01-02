// What the layer itself draws over a page: the focus ring, the on-screen
// keyboard, the pointer, messages, the loading line and the profile
// editor's marks. They live in a closed shadow root, so the site's styles
// cannot affect them and theirs cannot leak out. The styles are a
// constructed stylesheet, which a page's content security policy does not block.
import type { DownloadGlance } from '../../shared/downloads';
import { noticeMs } from '../../shared/notice';
import { sayKey, type OskKey, type OskPlace } from '../../shared/osk';
import { boxOf } from '../spatial/box';
import { cardAround } from '../spatial/controls';
import { COLOUR, veil } from '../../shared/colours';
import { l } from '../../shared/i18n';
import { BAR_CSS, PlayerBar, type BarView } from './player-bar';

/** The tag of the one element the layer adds to a page. Everything it draws is inside it. */
export const HOST_TAG = 'longboard-overlay';

/** How long the words of a message stay after it starts to fade (its transition, and a little). */
const FADED_MS = 300;

/** What a screen reader is told when a page takes its time. */
const LOADING = 'Loading';

/** What a box of the profile editor says it is marked as; the panel uses the same words. */
const MARK_WORDS: Readonly<Record<string, string>> = {
  include: 'Can be selected',
  exclude: 'Never select',
  row: 'Row',
  player: 'Player',
};

const CSS = `
:host {
  all: initial; position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: visible;
  pointer-events: none; z-index: 2147483647;
  /* What sizes are given in, as on Crumpet Browser's own screens (chrome.html). */
  --u: 1vmin;
}
.ring {
  position: absolute; box-sizing: border-box; border: 4px solid #fff; border-radius: 10px;
  box-shadow: 0 0 0 3px rgba(0,0,0,.85), 0 0 24px 4px rgba(255,255,255,.35);
  display: none;
}
.ring.bump-left { animation: bump-left .18s ease-out; }
.ring.bump-right { animation: bump-right .18s ease-out; }
.ring.bump-up { animation: bump-up .18s ease-out; }
.ring.bump-down { animation: bump-down .18s ease-out; }
.ring.pulse { animation: pulse .16s ease-out; }
@keyframes bump-left { 50% { transform: translateX(calc(-1.4 * var(--u))); } }
@keyframes bump-right { 50% { transform: translateX(calc(1.4 * var(--u))); } }
@keyframes bump-up { 50% { transform: translateY(calc(-1.4 * var(--u))); } }
@keyframes bump-down { 50% { transform: translateY(calc(1.4 * var(--u))); } }
@keyframes pulse { 50% { transform: scale(.96); } }
.pointer {
  position: fixed; left: 0; top: 0; width: calc(4.4 * var(--u)); height: calc(4.4 * var(--u)); display: none;
  filter: drop-shadow(0 calc(0.3 * var(--u)) calc(0.5 * var(--u)) rgba(0,0,0,.7));
}
.pointer.show { display: block; }
.pointer path { fill: #fff; stroke: #111; stroke-width: 1.6; stroke-linejoin: round; }
.mark { position: absolute; box-sizing: border-box; border: 3px solid; border-radius: 6px; }
.mark:not(.picked) { box-shadow: 0 0 0 2px rgba(0,0,0,.8); }
/* What it is marked as, in words: the colours alone cannot be told apart by everyone. */
.mark b {
  position: absolute; left: 0; top: 0; white-space: nowrap;
  background: ${veil(COLOUR.surface, 0.95)}; color: ${COLOUR.text}; font: 600 calc(1.9 * var(--u))/1.3 system-ui, sans-serif; padding: 0 calc(0.7 * var(--u)) calc(0.1 * var(--u));
}
.mark.picked { border: 4px dashed #fff; box-shadow: 0 0 0 2px rgba(0,0,0,.8); }
.mark.include { border-color: #58d68d; background: rgba(88,214,141,.12); }
.mark.exclude { border-color: #ec7063; background: rgba(236,112,99,.14); }
.mark.row { border-color: #5dade2; }
.mark.player { border-color: #f4d03f; }
.toast {
  zoom: var(--size, 1); position: fixed; left: 50%; bottom: calc(7 * var(--u)); transform: translate(-50%, calc(1.2 * var(--u)));
  background: ${veil(COLOUR.surface, 0.97)}; color: ${COLOUR.text}; font: 500 calc(3 * var(--u))/1.3 system-ui, sans-serif;
  padding: calc(1.8 * var(--u)) calc(3.2 * var(--u)); border-radius: calc(10 * var(--u)); max-width: calc(80vw / var(--size, 1)); text-align: center; opacity: 0;
  box-shadow: 0 0 0 calc(0.2 * var(--u)) ${COLOUR.line}, 0 calc(1 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.6); transition: opacity .18s, transform .18s ease-out;
}
.toast.show { opacity: 1; transform: translate(-50%, 0); }
/* Over Crumpet Browser's own controls of a video it would hide their buttons. */
.toast.high { bottom: auto; top: calc(9 * var(--u)); }
.seek {
  zoom: var(--size, 1); position: fixed; left: 50%; top: calc(9 * var(--u)); transform: translateX(-50%); min-width: calc(34 * var(--u));
  background: ${veil(COLOUR.surface, 0.94)}; color: ${COLOUR.text}; font: 500 calc(2.6 * var(--u))/1.3 system-ui, sans-serif;
  padding: calc(2 * var(--u)) calc(3.4 * var(--u)) calc(2.2 * var(--u)); border-radius: calc(2.4 * var(--u)); text-align: center; opacity: 0;
  box-shadow: 0 0 0 calc(0.2 * var(--u)) ${COLOUR.line}, 0 calc(1 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.6); transition: opacity .12s;
}
.seek.show { opacity: 1; }
.seek .by { display: flex; align-items: center; justify-content: center; gap: calc(1.4 * var(--u)); font: 700 calc(6 * var(--u))/1.1 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.seek .by svg { width: calc(5 * var(--u)); height: calc(5 * var(--u)); fill: ${COLOUR.accent}; }
.seek .by svg.back { transform: scaleX(-1); }
.seek .at { margin-top: calc(0.6 * var(--u)); color: ${COLOUR.text2}; font-variant-numeric: tabular-nums; }
.seek .track { position: relative; height: calc(0.8 * var(--u)); margin-top: calc(1.4 * var(--u)); border-radius: calc(0.4 * var(--u)); background: ${COLOUR.track}; }
.seek .track i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: calc(0.4 * var(--u)); background: ${COLOUR.accent}; }
.seek .track b { position: absolute; top: 50%; width: calc(2.2 * var(--u)); height: calc(2.2 * var(--u)); margin: calc(-1.1 * var(--u)) 0 0 calc(-1.1 * var(--u)); border-radius: 50%; background: #fff; box-shadow: 0 0 0 calc(0.3 * var(--u)) rgba(0,0,0,.6); }
.seek .track.none, .seek .at.none { display: none; }
.loading {
  position: fixed; left: 0; top: 0; width: 100vw; height: calc(0.7 * var(--u)); overflow: hidden;
  opacity: 0; transition: opacity .2s; background: ${veil(COLOUR.surface, 0.9)}; /* or the line is lost on a white page */
}
.loading.show { opacity: 1; transition-delay: .25s; }
.loading i {
  position: absolute; top: 0; bottom: 0; left: 0; width: 34%; border-radius: calc(1 * var(--u)); background: ${COLOUR.accent};
  animation: loading 1.15s ease-in-out infinite; animation-play-state: paused;
}
.loading.show i { animation-play-state: running; }
@keyframes loading { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
.dl .line, .dl .track { background: ${COLOUR.track}; overflow: hidden; }
.dl i { display: block; height: 100%; width: 0; background: ${COLOUR.accent}; transition: width 1s linear; }
.dl .line { position: fixed; left: 0; bottom: 0; width: 100vw; height: calc(0.8 * var(--u)); display: none; }
.dl .card {
  zoom: var(--size, 1); position: fixed; right: calc(4 * var(--u)); bottom: calc(5 * var(--u)); width: min(calc(60 * var(--u)), calc(92vw / var(--size, 1))); box-sizing: border-box; display: none;
  background: ${veil(COLOUR.surface, 0.97)}; color: ${COLOUR.text}; font: 500 calc(2.4 * var(--u))/1.35 system-ui, sans-serif;
  padding: calc(2.2 * var(--u)) calc(3 * var(--u)) calc(2.6 * var(--u)); border-radius: calc(2.4 * var(--u)); box-shadow: 0 0 0 calc(0.2 * var(--u)) ${COLOUR.line}, 0 calc(1 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.6);
}
.dl .title { font-size: calc(2.8 * var(--u)); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dl .text { color: ${COLOUR.text2}; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dl .track { height: calc(0.9 * var(--u)); margin-top: calc(1.5 * var(--u)); border-radius: calc(0.45 * var(--u)); }
.dl.show .line, .dl.show.words .card { display: block; }
.dl.show.words .line, .dl.unknown .track, .dl.unknown.show .line { display: none; }
/* For a screen reader only. */
.said { position: fixed; left: 0; top: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.osk {
  /* A key is as wide as the view allows: beside a website, the menu's view is only as wide as the menu, and at 1280x800 the keyboard went past both its sides (2026-12-19). */
  --key: min(calc(7.4 * var(--u)), calc((98vw / var(--fit, 1) - calc(12.5 * var(--u))) / 10));
  position: fixed; left: 50%; bottom: calc(4 * var(--u));
  transform: translateX(-50%) scale(var(--fit, 1)); transform-origin: 50% 100%;
  /* The alphabets lay their own rows out; Arabic's already begins at the right (shared/osk-scripts.ts). */
  direction: ltr;
  display: none; grid-template-columns: repeat(10, var(--key)); gap: calc(0.9 * var(--u));
  padding: calc(2.2 * var(--u)); border-radius: calc(2.6 * var(--u)); background: ${veil(COLOUR.surface, 0.98)};
  box-shadow: 0 0 0 calc(0.2 * var(--u)) ${COLOUR.line}, 0 calc(1 * var(--u)) calc(6 * var(--u)) rgba(0,0,0,.7);
}
.osk .key.word { font-weight: 500; font-size: min(calc(3.2 * var(--u)), calc(var(--key) * .43)); white-space: nowrap; overflow: hidden; }
.osk .key.typed { background: transparent; box-shadow: inset 0 0 0 calc(0.2 * var(--u)) ${COLOUR.track}; color: ${COLOUR.accent}; }
.osk.show { display: grid; pointer-events: auto; }
.osk.top { bottom: auto; top: calc(4 * var(--u)); transform-origin: 50% 0; }
.osk .key {
  height: calc(7.4 * var(--u)); border-radius: calc(1.3 * var(--u)); background: ${COLOUR.raised2}; color: ${COLOUR.text};
  font: 500 min(calc(3.5 * var(--u)), calc(var(--key) * .47))/calc(7.4 * var(--u)) system-ui, sans-serif; text-align: center;
}
.osk .key.wide { font-size: min(calc(2.6 * var(--u)), calc(var(--key) * var(--word, .33))); font-weight: 600; white-space: nowrap; background: ${COLOUR.raised}; color: ${COLOUR.text2}; }
.osk .key.wide.go { background: ${COLOUR.accent}; color: ${COLOUR.accentInk}; }
.osk .key.on, .osk .key.wide.on { background: ${COLOUR.focus}; color: ${COLOUR.focusInk}; box-shadow: 0 0 0 calc(0.45 * var(--u)) rgba(255,255,255,.3); transform: scale(1.06); }
@media (prefers-reduced-motion: reduce) { .ring, .toast, .seek, .loading i, .dl i { animation: none !important; transition: none !important; } }
`;

/** About how many Latin letters' room a word takes: Chinese, Japanese and Korean signs are twice as broad, and marks on a letter take none. */
const breadth = (word: string): number =>
  [...word].reduce((n, c) => n + (/\p{M}/u.test(c) ? 0 : /[\u2E80-\uD7AF]/.test(c) ? 1.8 : 1), 0);

/** How long the ring is followed frame by frame after it was last seen to move. */
const FOLLOW_MS = 700;
/** How often a ring at rest is looked at. */
const WATCH_MS = 500;

/** Draws on one document. Nothing here decides what is highlighted or typed: the parts tell it. */
export class Overlay {
  private readonly ring: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly oskEl: HTMLElement;
  private readonly pointerEl: SVGSVGElement;
  private readonly marksEl: HTMLElement;
  private readonly loadingEl: HTMLElement;
  private readonly seekEl: HTMLElement;
  private readonly dlEl: HTMLElement;
  private readonly bar: PlayerBar;
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private target: Element | null = null;
  private readonly saidEl: HTMLElement;
  /** The keys that are drawn, and what they were drawn from. */
  private keys: { rows: readonly (readonly OskKey[])[]; submit: string | undefined; els: HTMLElement[][] } | null =
    null;
  private toastTimer: number | undefined;
  private seekTimer: number | undefined;
  private loadingTimer: number | undefined;
  private raf = 0;
  private placed = 'none';
  private followUntil = 0;
  private watch: number | undefined;

  /** `size`: how large the messages are drawn over a website. Crumpet Browser's own screens say so in their own styles. */
  constructor(
    private readonly doc: Document,
    size?: number,
  ) {
    const host = doc.createElement(HOST_TAG);
    if (size !== undefined) host.style.setProperty('--size', String(size));
    const root = host.attachShadow({ mode: 'closed' });
    const view = doc.defaultView;
    const Sheet =
      view && 'CSSStyleSheet' in view
        ? (view as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet
        : undefined;
    if (Sheet && 'adoptedStyleSheets' in root) {
      const sheet = new Sheet();
      sheet.replaceSync(CSS + BAR_CSS);
      root.adoptedStyleSheets = [sheet];
    }
    this.ring = doc.createElement('div');
    this.ring.className = 'ring';
    this.toastEl = doc.createElement('div');
    this.toastEl.className = 'toast';
    this.toastEl.setAttribute('role', 'status');
    this.saidEl = doc.createElement('div');
    this.saidEl.className = 'said';
    this.saidEl.setAttribute('role', 'status');
    this.oskEl = doc.createElement('div');
    this.oskEl.className = 'osk';
    this.oskEl.setAttribute('role', 'group');
    this.oskEl.setAttribute('aria-label', l('On-screen keyboard'));
    // The pointer: a plain arrow drawn here, with its tip at the top-left corner.
    const SVG = 'http://www.w3.org/2000/svg';
    this.pointerEl = doc.createElementNS(SVG, 'svg');
    this.pointerEl.setAttribute('class', 'pointer');
    this.pointerEl.setAttribute('viewBox', '0 0 24 24');
    const arrow = doc.createElementNS(SVG, 'path');
    arrow.setAttribute('d', 'M2 1 L2 19 L7 14.5 L10.5 22.5 L13.5 21.2 L10 13.3 L16.5 13.3 Z');
    this.pointerEl.append(arrow);
    this.marksEl = doc.createElement('div');
    this.loadingEl = doc.createElement('div');
    this.loadingEl.className = 'loading';
    this.loadingEl.append(doc.createElement('i'));
    this.seekEl = this.buildSeek(SVG);
    this.dlEl = this.buildDownloading();
    this.bar = new PlayerBar(doc);
    root.append(
      this.marksEl,
      this.ring,
      this.bar.el,
      this.loadingEl,
      this.dlEl,
      this.seekEl,
      this.toastEl,
      this.saidEl,
      this.oskEl,
      this.pointerEl,
    );
    doc.documentElement.append(host);
    this.host = host;
    this.root = root;
    this.stayInPage();
    // Anything that scrolls may be carrying the target (a row, a list); the
    // page's own scrolling needs nothing, since the ring scrolls with it.
    doc.addEventListener(
      'scroll',
      (e) => {
        if (e.target !== doc) this.wake();
      },
      { capture: true, passive: true },
    );
    view?.addEventListener('resize', () => this.wake(), { passive: true });
    // When the site puts its player in fullscreen, only that element and the
    // browser's top layer are drawn, so the ring and keyboard would vanish.
    // A manual popover lives in the top layer; showing it again after each
    // fullscreen change puts it back in front.
    if (typeof host.showPopover === 'function') {
      host.setAttribute('popover', 'manual');
      this.raise();
      doc.addEventListener('fullscreenchange', () => this.raise());
      // The same when the page opens something else in the top layer after
      // it: a dialog shown as modal, or a popover of its own. Whatever came
      // last is in front, so the overlay is shown again to be last. (Seen
      // on a film service's sign-in prompt, a modal dialog: the highlight,
      // the pointer and the keyboard were all drawn underneath it.)
      const lift = (): void => void view?.setTimeout(() => this.raise(), 0);
      doc.addEventListener(
        'toggle',
        (e) => {
          if (e.target !== host && (e as Event & { newState?: string }).newState === 'open') lift();
        },
        true,
      );
      if (typeof MutationObserver === 'function') {
        new MutationObserver((records) => {
          if (records.some((r) => r.target instanceof HTMLDialogElement && r.target.open && r.target.matches(':modal')))
            lift();
        }).observe(doc, { subtree: true, attributes: true, attributeFilter: ['open'] });
      }
    }
  }

  /**
   * A page may throw its whole tree away and draw it again, and what the
   * layer draws goes with it, unseen: the arrows still moved a highlight
   * nobody could see. (React 18, given the whole document, does so when it
   * finds an element it did not make: this one. 2026-12-24.) So when the
   * layer's element has left the page it is put back, on the root there is now.
   */
  private stayInPage(): void {
    if (typeof MutationObserver !== 'function') return;
    const view = this.doc.defaultView;
    let waiting = false;
    let last = -Infinity;
    const back = (): void => {
      waiting = false;
      const root = this.doc.documentElement;
      if (!root || this.host.isConnected) return;
      last = view?.performance.now() ?? 0;
      root.append(this.host);
      if (this.host.hasAttribute('popover')) this.raise();
      this.wake();
    };
    const look = (): void => {
      if (this.doc.documentElement) watcher.observe(this.doc.documentElement, { childList: true });
      if (this.host.isConnected || waiting || !view) return;
      waiting = true;
      // Once a second at most: a page that means to have nothing there would otherwise be fought without end.
      view.setTimeout(back, Math.max(0, last + 1000 - view.performance.now()));
    };
    const watcher = new MutationObserver(look);
    watcher.observe(this.doc, { childList: true });
    look();
  }

  /** What sizes are given in, in the stylesheet's words: for a view that is only part of the window (sizeUnit in shared/chrome.ts). */
  unit(css: string): void {
    this.host.style.setProperty('--u', css);
  }

  /** Puts the overlay back in front of whatever else is in the browser's top layer. */
  private raise(): void {
    try {
      if (this.host.matches(':popover-open')) this.host.hidePopover();
      this.host.showPopover();
    } catch {
      // Not connected yet, or no popover support: the overlay still works outside fullscreen.
    }
  }

  /** Draws the ring round `el` and keeps it there as the element moves; `null` takes the ring away. */
  track(given: Element | null): void {
    const view = this.doc.defaultView;
    // A card whose only link is its title is ringed whole.
    const el = given && view ? (cardAround(given, view) ?? given) : given;
    this.target = el;
    // The ring's corners follow the corners of what it is round, so it sits evenly round a pill or a card.
    const corner = el && view ? parseFloat(view.getComputedStyle(el).borderTopLeftRadius) : 0;
    const most = el ? Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height) / 2 : 0;
    this.ring.style.borderRadius = `${Math.round(Math.max(10, Math.min(Number.isFinite(corner) ? corner : 0, most) + 6))}px`;
    this.wake();
  }

  /**
   * Puts the ring on its target. Returns true when anything had to change.
   * In page coordinates: the host sits at the page's origin and scrolls with
   * it, so while the page scrolls the browser moves the ring with its target
   * in the same frame. Placed by script alone it trailed a frame behind and
   * seemed to bounce.
   */
  private place(): boolean {
    const view = this.doc.defaultView;
    const t = this.target;
    let box = 'none';
    if (view && t && t.isConnected) {
      const r = boxOf(t, view);
      const pad = 6;
      // Kept on the screen sideways and below the page's top: round a control
      // at the very edge the ring was cut off by the edge.
      const edge = 3;
      const wide = this.doc.documentElement.clientWidth || view.innerWidth;
      const left = Math.max(r.left - pad, edge);
      const right = Math.max(Math.min(r.right + pad, wide - edge), left + 1);
      const top = Math.max(r.top - pad + view.scrollY, edge);
      const bottom = Math.max(r.bottom + pad + view.scrollY, top + 1);
      box = `${left + view.scrollX},${top},${right - left},${bottom - top}`;
    }
    if (box === this.placed) return false;
    this.placed = box;
    if (box === 'none') {
      this.ring.style.display = 'none';
      return true;
    }
    const [left, top, width, height] = box.split(',');
    this.ring.style.display = 'block';
    this.ring.style.left = `${left}px`;
    this.ring.style.top = `${top}px`;
    this.ring.style.width = `${width}px`;
    this.ring.style.height = `${height}px`;
    return true;
  }

  /**
   * Follows the target frame by frame for a short while, and for as long as
   * it keeps moving (a row sliding, a card growing). Then it stops: a ring
   * that sits still must not cost a measurement and a wake-up every frame for
   * as long as the app is open. A slow look, twice a second, catches a page
   * that shifts by itself (pictures loading above the target).
   */
  private wake(): void {
    const view = this.doc.defaultView;
    if (!view) return;
    this.followUntil = view.performance.now() + FOLLOW_MS;
    if (this.raf !== 0) return;
    const step = (): void => {
      this.raf = 0;
      if (this.place()) this.followUntil = view.performance.now() + FOLLOW_MS;
      if (this.target && view.performance.now() < this.followUntil) this.raf = view.requestAnimationFrame(step);
    };
    step();
    if (this.watch === undefined) {
      this.watch = view.setInterval(() => {
        if (!this.target) {
          view.clearInterval(this.watch);
          this.watch = undefined;
        } else if (this.raf === 0 && !this.doc.hidden && this.place()) this.wake();
      }, WATCH_MS);
    }
  }

  /**
   * A quick movement of the ring as feedback: a nudge toward an edge that
   * cannot be passed, or a squeeze when the focused control is pressed.
   */
  feedback(kind: 'left' | 'right' | 'up' | 'down' | 'press'): void {
    const name = kind === 'press' ? 'pulse' : `bump-${kind}`;
    const classes = this.ring.classList;
    classes.remove('bump-left', 'bump-right', 'bump-up', 'bump-down', 'pulse');
    // Reading a layout property restarts the animation when the same one repeats.
    void this.ring.offsetWidth;
    classes.add(name);
  }

  /** Draws the on-screen keyboard with one key highlighted; `null` hides it. */
  keyboard(
    rows: readonly (readonly OskKey[])[] | null,
    active?: { row: number; index: number },
    submitLabel?: string,
    place: OskPlace = { side: 'bottom', scale: 1 },
  ): void {
    if (!rows) {
      this.oskEl.classList.remove('show');
      return;
    }
    // The keys stay and only the highlight goes from one to another: made
    // anew at every press, they were all new to a screen reader each time.
    if (this.keys?.rows !== rows || this.keys.submit !== submitLabel) {
      const els = rows.map((row, r) => row.map((key, i) => this.keyFor(key, r, i, submitLabel)));
      this.keys = { rows, submit: submitLabel, els };
      this.oskEl.replaceChildren(...els.flat());
    }
    this.keys.els.forEach((row, r) =>
      row.forEach((el, i) => el.classList.toggle('on', active?.row === r && active.index === i)),
    );
    this.oskEl.classList.toggle('top', place.side === 'top');
    this.oskEl.style.setProperty('--fit', String(place.scale));
    this.oskEl.classList.add('show');
  }

  private keyFor(key: OskKey, row: number, index: number, submitLabel: string | undefined): HTMLElement {
    const el = this.doc.createElement('div');
    const written = key.kind === 'char' || key.kind === 'word' || key.kind === 'typed';
    const look =
      key.kind === 'char' ? '' : key.kind === 'word' ? ' word' : key.kind === 'typed' ? ' word typed' : ' wide';
    el.className = `key${look}${key.kind === 'submit' ? ' go' : ''}`;
    el.dataset.row = String(row);
    el.dataset.index = String(index);
    el.setAttribute('role', 'button');
    el.style.gridColumn = `span ${key.span}`;
    el.textContent = key.kind === 'submit' && submitLabel ? submitLabel : written ? key.label : l(key.label);
    const said = key.kind === 'submit' ? el.textContent : sayKey(key);
    if (said !== el.textContent) el.setAttribute('aria-label', said);
    // A long word on a narrow key is drawn smaller, or it runs over the key's edges.
    if (!written) el.style.setProperty('--word', String(Math.min(0.33, (1.5 * key.span) / breadth(el.textContent))));
    return el;
  }

  /**
   * Tells a screen reader something the screen shows in a way it has no
   * words for. Nothing is drawn. The empty text takes the last words away.
   */
  say(text: string): void {
    if (this.saidEl.textContent !== text) this.saidEl.textContent = text;
  }

  /** Which key of the on-screen keyboard is drawn at a place in the view, or null (between two keys, or beside them). */
  keyAt(x: number, y: number): { row: number; index: number } | null {
    const at = this.root.elementFromPoint(x, y);
    const key = at instanceof HTMLElement ? at.closest<HTMLElement>('.osk .key') : null;
    return key ? { row: Number(key.dataset.row), index: Number(key.dataset.index) } : null;
  }

  /**
   * The profile editor's boxes: one round each element given, coloured by
   * what it is marked as. An empty list takes them all away. Drawn in page
   * coordinates, like the ring, so they stay on their elements as the page scrolls.
   */
  marks(list: ReadonlyArray<{ el: Element; kind: string }>): void {
    const view = this.doc.defaultView;
    const boxes: HTMLElement[] = [];
    for (const { el, kind } of list) {
      if (!view || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const box = this.doc.createElement('div');
      box.className = `mark ${kind}`;
      box.style.left = `${r.left + view.scrollX}px`;
      box.style.top = `${r.top + view.scrollY}px`;
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
      const word = MARK_WORDS[kind];
      if (word) {
        const said = this.doc.createElement('b');
        said.textContent = word;
        box.append(said);
      }
      boxes.push(box);
    }
    this.marksEl.replaceChildren(...boxes);
  }

  /** Draws the pointer with its tip at a point of the page (CSS pixels); `null` hides it. */
  pointer(spot: { x: number; y: number } | null): void {
    if (!spot) {
      this.pointerEl.setAttribute('class', 'pointer');
      return;
    }
    this.pointerEl.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    this.pointerEl.setAttribute('class', 'pointer show');
  }

  /** The line along the top while a page is arriving. Shown after a moment, so a page that comes at once shows nothing. */
  loading(on: boolean): void {
    this.loadingEl.classList.toggle('show', on);
    const view = this.doc.defaultView;
    view?.clearTimeout(this.loadingTimer);
    // Said too, and later than it is shown: a page that comes soon speaks for itself.
    if (on) this.loadingTimer = view?.setTimeout(() => this.say(LOADING), 1200);
    else if (this.saidEl.textContent === LOADING) this.say('');
  }

  private buildSeek(SVG: string): HTMLElement {
    const doc = this.doc;
    const el = doc.createElement('div');
    el.className = 'seek';
    el.setAttribute('role', 'status');
    const by = doc.createElement('div');
    by.className = 'by';
    // Two triangles pointing the way the video is going, drawn here.
    const icon = doc.createElementNS(SVG, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(SVG, 'path');
    path.setAttribute('d', 'M2 5 L12 12 L2 19 Z M12 5 L22 12 L12 19 Z');
    icon.append(path);
    const label = doc.createElement('span');
    by.append(icon, label);
    const at = doc.createElement('div');
    at.className = 'at';
    const track = doc.createElement('div');
    track.className = 'track';
    track.append(doc.createElement('i'), doc.createElement('b'));
    el.append(by, at, track);
    return el;
  }

  /**
   * The indicator of a seek under way: how far (`by`, "+30 s"), where to
   * (`at`, "12:34 / 1:40:00") and that as a share of the whole, along a
   * track. Null hides it.
   */
  seekHint(hint: { by: string; dir: 1 | -1; at: string | null; share: number | null } | null): void {
    if (!hint) {
      this.seekEl.classList.remove('show');
      // As with a message: once it has faded, its words go too.
      const view = this.doc.defaultView;
      view?.clearTimeout(this.seekTimer);
      this.seekTimer = view?.setTimeout(() => {
        for (const words of this.seekEl.querySelectorAll('span, .at')) words.textContent = '';
      }, FADED_MS);
      return;
    }
    this.doc.defaultView?.clearTimeout(this.seekTimer);
    const [by, at, track] = [...this.seekEl.children] as HTMLElement[];
    by!.firstElementChild!.setAttribute('class', hint.dir < 0 ? 'back' : '');
    by!.lastElementChild!.textContent = hint.by;
    at!.textContent = hint.at ?? '';
    at!.classList.toggle('none', hint.at === null);
    track!.classList.toggle('none', hint.share === null);
    const share = `${Math.round(Math.min(1, Math.max(0, hint.share ?? 0)) * 1000) / 10}%`;
    (track!.firstElementChild as HTMLElement).style.width = share;
    (track!.lastElementChild as HTMLElement).style.left = share;
    this.seekEl.classList.add('show');
  }

  /** Crumpet Browser's own controls over a video, as they are now; `null` takes them away. */
  playerBar(view: BarView | null): void {
    this.bar.show(view);
    this.toastEl.classList.toggle('high', view !== null);
  }

  private buildDownloading(): HTMLElement {
    const make = (cls: string, ...inside: HTMLElement[]): HTMLElement => {
      const el = this.doc.createElement('div');
      el.className = cls;
      el.append(...inside);
      return el;
    };
    const bar = (cls: string): HTMLElement => {
      const el = make(cls, this.doc.createElement('i'));
      el.setAttribute('role', 'progressbar');
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '100');
      return el;
    };
    return make('dl', bar('line'), make('card', make('title'), make('text'), bar('track')));
  }

  /** How far downloads have got: the card in the corner, or only the line along the bottom. Null takes both away. */
  downloading(glance: DownloadGlance | null): void {
    const classes = this.dlEl.classList;
    classes.toggle('show', glance !== null);
    if (!glance) return;
    classes.toggle('words', glance.card);
    classes.toggle('unknown', glance.share === null);
    this.dlEl.querySelector('.title')!.textContent = glance.title;
    this.dlEl.querySelector('.text')!.textContent = glance.text;
    const percent = Math.floor((glance.share ?? 0) * 100);
    for (const bar of this.dlEl.querySelectorAll<HTMLElement>('[role=progressbar]')) {
      bar.setAttribute('aria-label', glance.title);
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-valuetext', glance.text);
      (bar.firstElementChild as HTMLElement).style.width = `${percent}%`;
    }
  }

  /** Shows a short message at the bottom of the screen for `ms` milliseconds, or longer when it takes longer to read. */
  toast(message: string, ms = 2500): void {
    const view = this.doc.defaultView;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    if (this.toastTimer !== undefined) view?.clearTimeout(this.toastTimer);
    this.toastTimer = view?.setTimeout(
      () => {
        this.toastEl.classList.remove('show');
        // Only see-through, the words stayed for a screen reader as if they were still true, and the
        // same message a second time was no change and was not said.
        this.toastTimer = view.setTimeout(() => this.toastEl.replaceChildren(), FADED_MS);
      },
      noticeMs(message, ms),
    );
  }
}
