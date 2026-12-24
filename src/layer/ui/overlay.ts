// What the layer itself draws over a page: the focus ring, the on-screen
// keyboard, the pointer, messages, the loading line and the profile
// editor's marks. They live in a closed shadow root, so the site's styles
// cannot affect them and theirs cannot leak out. The styles are a
// constructed stylesheet, which a page's content security policy does not block.
import type { DownloadGlance } from '../../shared/downloads';
import type { OskKey, OskPlace } from '../../shared/osk';
import { boxOf } from '../spatial/box';
import { cardAround } from '../spatial/controls';

/** The tag of the one element the layer adds to a page. Everything it draws is inside it. */
export const HOST_TAG = 'longboard-overlay';

const CSS = `
:host {
  all: initial; position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: visible;
  pointer-events: none; z-index: 2147483647;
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
@keyframes bump-left { 50% { transform: translateX(-1.4vmin); } }
@keyframes bump-right { 50% { transform: translateX(1.4vmin); } }
@keyframes bump-up { 50% { transform: translateY(-1.4vmin); } }
@keyframes bump-down { 50% { transform: translateY(1.4vmin); } }
@keyframes pulse { 50% { transform: scale(.96); } }
.pointer {
  position: fixed; left: 0; top: 0; width: 4.4vmin; height: 4.4vmin; display: none;
  filter: drop-shadow(0 .3vmin .5vmin rgba(0,0,0,.7));
}
.pointer.show { display: block; }
.pointer path { fill: #fff; stroke: #111; stroke-width: 1.6; stroke-linejoin: round; }
.mark { position: absolute; box-sizing: border-box; border: 3px solid; border-radius: 6px; }
.mark.picked { border: 4px dashed #fff; box-shadow: 0 0 0 2px rgba(0,0,0,.8); }
.mark.include { border-color: #58d68d; background: rgba(88,214,141,.12); }
.mark.exclude { border-color: #ec7063; background: rgba(236,112,99,.14); }
.mark.row { border-color: #5dade2; }
.mark.player { border-color: #f4d03f; }
.toast {
  /* Crumpet Browser's own screens say how big theirs are: beside a website their view is only a strip of the screen. */
  --unit: var(--longboard-unit, 1vmin);
  position: fixed; left: 50%; bottom: calc(7 * var(--unit)); transform: translate(-50%, calc(1.2 * var(--unit)));
  background: rgba(20,25,32,.97); color: #f1f3f6; font: 500 calc(3 * var(--unit))/1.3 system-ui, sans-serif;
  padding: calc(1.8 * var(--unit)) calc(3.2 * var(--unit)); border-radius: calc(10 * var(--unit)); max-width: 80vw; text-align: center; opacity: 0;
  box-shadow: 0 0 0 calc(.2 * var(--unit)) #2b3441, 0 var(--unit) calc(4 * var(--unit)) rgba(0,0,0,.6); transition: opacity .18s, transform .18s ease-out;
}
.toast.show { opacity: 1; transform: translate(-50%, 0); }
.seek {
  position: fixed; left: 50%; top: 9vmin; transform: translateX(-50%); min-width: 34vmin;
  background: rgba(20,25,32,.94); color: #f1f3f6; font: 500 2.6vmin/1.3 system-ui, sans-serif;
  padding: 2vmin 3.4vmin 2.2vmin; border-radius: 2.4vmin; text-align: center; opacity: 0;
  box-shadow: 0 0 0 .2vmin #2b3441, 0 1vmin 4vmin rgba(0,0,0,.6); transition: opacity .12s;
}
.seek.show { opacity: 1; }
.seek .by { display: flex; align-items: center; justify-content: center; gap: 1.4vmin; font: 700 6vmin/1.1 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.seek .by svg { width: 5vmin; height: 5vmin; fill: #5fd0d8; }
.seek .by svg.back { transform: scaleX(-1); }
.seek .at { margin-top: .6vmin; color: #b7bfcb; font-variant-numeric: tabular-nums; }
.seek .track { position: relative; height: .8vmin; margin-top: 1.4vmin; border-radius: .4vmin; background: #3a4554; }
.seek .track i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: .4vmin; background: #5fd0d8; }
.seek .track b { position: absolute; top: 50%; width: 2.2vmin; height: 2.2vmin; margin: -1.1vmin 0 0 -1.1vmin; border-radius: 50%; background: #fff; box-shadow: 0 0 0 .3vmin rgba(0,0,0,.6); }
.seek .track.none, .seek .at.none { display: none; }
.loading {
  position: fixed; left: 0; top: 0; width: 100vw; height: .7vmin; overflow: hidden;
  opacity: 0; transition: opacity .2s; filter: drop-shadow(0 0 .3vmin rgba(0,0,0,.7));
}
.loading.show { opacity: 1; transition-delay: .25s; }
.loading i {
  position: absolute; top: 0; bottom: 0; left: 0; width: 34%; border-radius: 1vmin; background: #5fd0d8;
  animation: loading 1.15s ease-in-out infinite; animation-play-state: paused;
}
.loading.show i { animation-play-state: running; }
@keyframes loading { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
.dl .line, .dl .track { background: #3a4554; overflow: hidden; }
.dl i { display: block; height: 100%; width: 0; background: #5fd0d8; transition: width 1s linear; }
.dl .line { position: fixed; left: 0; bottom: 0; width: 100vw; height: .8vmin; display: none; }
.dl .card {
  position: fixed; right: 4vmin; bottom: 5vmin; width: min(60vmin, 92vw); box-sizing: border-box; display: none;
  background: rgba(20,25,32,.97); color: #f1f3f6; font: 500 2.4vmin/1.35 system-ui, sans-serif;
  padding: 2.2vmin 3vmin 2.6vmin; border-radius: 2.4vmin; box-shadow: 0 0 0 .2vmin #2b3441, 0 1vmin 4vmin rgba(0,0,0,.6);
}
.dl .title { font-size: 2.8vmin; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dl .text { color: #b7bfcb; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dl .track { height: .9vmin; margin-top: 1.5vmin; border-radius: .45vmin; }
.dl.show .line, .dl.show.words .card { display: block; }
.dl.show.words .line, .dl.unknown .track, .dl.unknown.show .line { display: none; }
.osk {
  /* A key is as wide as the view allows: beside a website, the menu's view is only as wide as the menu, and at 1280x800 the keyboard went past both its sides (2026-12-19). */
  --key: min(7.4vmin, calc((100vw - 2vw - 12.5vmin) / 10));
  position: fixed; left: 50%; bottom: 4vmin;
  transform: translateX(-50%) scale(var(--fit, 1)); transform-origin: 50% 100%;
  display: none; grid-template-columns: repeat(10, var(--key)); gap: .9vmin;
  padding: 2.2vmin; border-radius: 2.6vmin; background: rgba(20,25,32,.98);
  box-shadow: 0 0 0 .2vmin #2b3441, 0 1vmin 6vmin rgba(0,0,0,.7);
}
.osk.show { display: grid; pointer-events: auto; }
.osk.top { bottom: auto; top: 4vmin; transform-origin: 50% 0; }
.osk .key {
  height: 7.4vmin; border-radius: 1.3vmin; background: #283140; color: #f1f3f6;
  font: 500 min(3.5vmin, calc(var(--key) * .47))/7.4vmin system-ui, sans-serif; text-align: center;
}
.osk .key.wide { font-size: min(2.6vmin, calc(var(--key) * .33)); font-weight: 600; background: #1d242e; color: #b7bfcb; }
/* A five-letter word on a key one column wide ("phone"): smaller, or it touches the key's edges. */
.osk .key.wide.long { font-size: min(2.15vmin, calc(var(--key) * .28)); }
.osk .key.wide.go { background: #5fd0d8; color: #054e54; }
.osk .key.on, .osk .key.wide.on { background: #f1f3f6; color: #0b0e13; box-shadow: 0 0 0 .45vmin rgba(255,255,255,.3); transform: scale(1.06); }
@media (prefers-reduced-motion: reduce) { .ring, .toast, .seek, .loading i, .dl i { animation: none !important; transition: none !important; } }
`;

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
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private target: Element | null = null;
  private toastTimer: number | undefined;
  private raf = 0;
  private placed = 'none';
  private followUntil = 0;
  private watch: number | undefined;

  constructor(private readonly doc: Document) {
    const host = doc.createElement(HOST_TAG);
    const root = host.attachShadow({ mode: 'closed' });
    const view = doc.defaultView;
    const Sheet =
      view && 'CSSStyleSheet' in view
        ? (view as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet
        : undefined;
    if (Sheet && 'adoptedStyleSheets' in root) {
      const sheet = new Sheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    }
    this.ring = doc.createElement('div');
    this.ring.className = 'ring';
    this.toastEl = doc.createElement('div');
    this.toastEl.className = 'toast';
    this.toastEl.setAttribute('role', 'status');
    this.oskEl = doc.createElement('div');
    this.oskEl.className = 'osk';
    this.oskEl.setAttribute('role', 'group');
    this.oskEl.setAttribute('aria-label', 'On-screen keyboard');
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
    root.append(
      this.marksEl,
      this.ring,
      this.loadingEl,
      this.dlEl,
      this.seekEl,
      this.toastEl,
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
    const keys: HTMLElement[] = [];
    rows.forEach((row, r) =>
      row.forEach((key, i) => {
        const el = this.doc.createElement('div');
        el.className = `key${key.kind !== 'char' ? ' wide' : ''}${key.kind === 'submit' ? ' go' : ''}${key.span === 1 && key.label.length > 4 ? ' long' : ''}${active && active.row === r && active.index === i ? ' on' : ''}`;
        el.dataset.row = String(r);
        el.dataset.index = String(i);
        el.setAttribute('role', 'button');
        if (key.name) el.setAttribute('aria-label', key.name);
        el.style.gridColumn = `span ${key.span}`;
        el.textContent = key.kind === 'submit' && submitLabel ? submitLabel : key.label;
        keys.push(el);
      }),
    );
    this.oskEl.replaceChildren(...keys);
    this.oskEl.classList.toggle('top', place.side === 'top');
    this.oskEl.style.setProperty('--fit', String(place.scale));
    this.oskEl.classList.add('show');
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
      return;
    }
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

  /** Shows a short message at the bottom of the screen for `ms` milliseconds. */
  toast(message: string, ms = 2500): void {
    const view = this.doc.defaultView;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    if (this.toastTimer !== undefined) view?.clearTimeout(this.toastTimer);
    this.toastTimer = view?.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
