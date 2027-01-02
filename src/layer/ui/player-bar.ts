// How Crumpet Browser's controls over a video look: the title, how far the
// video is, a row of big buttons, and the question that is asked when the
// site's own controls are wanted. Drawn in the overlay's closed shadow root.
// Nothing here knows what a button does (parts/player-bar.ts).
//
// The bar reads from left to right in every language: play points to the
// right and the line fills that way on every player, Arabic ones too.
import type { BarButton, BarPlace } from '../../shared/player-bar';
import { COLOUR, veil } from '../../shared/colours';
import { l } from '../../shared/i18n';

/** What the bar shows now. */
export interface BarView {
  title: string;
  /** Where the video is and how long it is, in words, and that as a share of the whole; null for a live stream. */
  place: { at: string; length: string; share: number } | null;
  buttons: Array<{ id: BarButton; label: string }>;
  playing: boolean;
  at: BarPlace;
  /** The question, while it is open: its answers, and which one the highlight is on. */
  question: { title: string; answers: Array<{ label: string; note?: string }>; at: number } | null;
}

export const BAR_CSS = `
.bar {
  zoom: var(--size, 1); position: fixed; left: 0; bottom: 0; width: calc(100vw / var(--size, 1)); box-sizing: border-box;
  --edge: calc(5vw / var(--size, 1)); padding: calc(16 * var(--u)) var(--edge) calc(5vh / var(--size, 1)); direction: ltr;
  /* Solid where the words and buttons are: the site's own controls may be showing underneath. */
  background: linear-gradient(transparent, ${veil(COLOUR.bg, 0.9)} calc(13 * var(--u)), ${COLOUR.bg} calc(20 * var(--u)));
  color: ${COLOUR.text}; font: 500 calc(2.9 * var(--u))/1.3 system-ui, sans-serif;
  opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s .15s;
}
.bar.show { opacity: 1; visibility: visible; transition: opacity .15s; }
.bar .name { font: 700 calc(3.7 * var(--u))/1.25 system-ui, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bar .line { display: flex; align-items: center; gap: calc(2.2 * var(--u)); margin: calc(1.4 * var(--u)) 0 calc(2 * var(--u)); padding: calc(.8 * var(--u)) 0; border-radius: calc(1.4 * var(--u)); color: ${COLOUR.text2}; font-variant-numeric: tabular-nums; }
.bar .track { flex: 1; position: relative; height: calc(1 * var(--u)); border-radius: calc(.5 * var(--u)); background: ${COLOUR.track}; }
.bar .track i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: calc(.5 * var(--u)); background: ${COLOUR.accent}; }
.bar .track b { position: absolute; top: 50%; width: calc(2.6 * var(--u)); height: calc(2.6 * var(--u)); margin: calc(-1.3 * var(--u)) 0 0 calc(-1.3 * var(--u)); border-radius: 50%; background: #fff; }
.bar .live { display: none; background: ${COLOUR.danger}; color: ${COLOUR.bg}; border-radius: calc(.8 * var(--u)); padding: 0 calc(1.2 * var(--u)); font-weight: 700; }
.bar .line.now .live { display: block; }
.bar .line.now .at, .bar .line.now .length, .bar .line.now .track { display: none; }
.bar .row { display: flex; gap: calc(1.6 * var(--u)); }
.bar .b {
  flex: 1 1 0; min-width: 0; background: ${COLOUR.raised}; border-radius: calc(1.6 * var(--u)); padding: calc(1.6 * var(--u)) calc(.8 * var(--u));
  text-align: center; font: 600 calc(2.4 * var(--u))/1.25 system-ui, sans-serif; overflow-wrap: anywhere;
}
.bar .b svg { display: block; margin: 0 auto calc(.8 * var(--u)); width: calc(4.4 * var(--u)); height: calc(4.4 * var(--u)); fill: ${COLOUR.accent}; stroke: ${COLOUR.accent}; }
.bar .on, .bar .ask .a.on { background: ${COLOUR.focus}; color: ${COLOUR.focusInk}; box-shadow: 0 0 0 calc(.45 * var(--u)) rgba(255,255,255,.35); }
.bar .on svg { fill: ${COLOUR.accentDeep}; stroke: ${COLOUR.accentDeep}; }
.bar .line.on { margin-left: calc(-1.6 * var(--u)); margin-right: calc(-1.6 * var(--u)); padding-left: calc(1.6 * var(--u)); padding-right: calc(1.6 * var(--u)); }
.bar .line.on .track { background: #8b95a3; }
.bar .line.on .track i { background: ${COLOUR.accentDeep}; }
.bar .line.on .track b { background: ${COLOUR.bg}; }
.bar .ask {
  position: absolute; right: var(--edge); bottom: calc(5vh / var(--size, 1)); width: min(calc(70 * var(--u)), calc(90vw / var(--size, 1))); box-sizing: border-box; display: none;
  background: ${COLOUR.surface}; border-radius: calc(2.4 * var(--u)); padding: calc(2.6 * var(--u)); box-shadow: 0 0 0 calc(.2 * var(--u)) ${COLOUR.line}, 0 calc(1 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.6);
}
.bar .ask.show { display: block; }
.bar .ask h1 { font: 700 calc(3.4 * var(--u))/1.25 system-ui, sans-serif; margin: 0; }
.bar .ask .a { background: ${COLOUR.raised}; border-radius: calc(1.6 * var(--u)); padding: calc(1.5 * var(--u)) calc(2 * var(--u)); margin-top: calc(1.2 * var(--u)); }
.bar .ask small { display: block; color: ${COLOUR.text2}; font-size: calc(2.3 * var(--u)); }
.bar .ask .on small { color: ${COLOUR.focusInk2}; }
@media (prefers-reduced-motion: reduce) { .bar { transition: none !important; } }
`;

/** Drawn here, on a field of 24 by 24. A path of lines is drawn with a stroke, a filled one is closed. */
const PICTURES: Readonly<Record<BarButton | 'pause', { fill?: string; lines?: string }>> = {
  play: { fill: 'M7 4.5 L19.5 12 L7 19.5 Z' },
  pause: { fill: 'M6.5 5 H10 V19 H6.5 Z M14 5 H17.5 V19 H14 Z' },
  back: { lines: 'M4.5 4.5 V9.5 H9.5 M5.2 9.2 A7.6 7.6 0 1 1 4.6 14' },
  forward: { lines: 'M19.5 4.5 V9.5 H14.5 M18.8 9.2 A7.6 7.6 0 1 0 19.4 14' },
  skip: { fill: 'M3 6 L10.5 12 L3 18 Z', lines: 'M13 12 H21 M17.5 8.5 L21 12 L17.5 15.5' },
  next: { fill: 'M5 5 L15.5 12 L5 19 Z M16.5 5 H19.5 V19 H16.5 Z' },
  subtitles: { lines: 'M3.5 5.5 H20.5 V18.5 H3.5 Z M7 11.5 H11 M13.5 11.5 H17 M7 15 H15' },
  site: { lines: 'M3.5 4.5 H20.5 V16 H3.5 Z M8.5 20 H15.5 M7 12.5 H12' },
};

/** The bar itself. One is made for a layer, and shown and hidden. */
export class PlayerBar {
  readonly el: HTMLElement;
  private readonly name: HTMLElement;
  private readonly line: HTMLElement;
  private readonly row: HTMLElement;
  private readonly ask: HTMLElement;
  /** What the row and the question were last made from: made anew only when that changes, so a screen reader's place in them stays. */
  private madeOf = '';
  private askedOf = '';

  constructor(private readonly doc: Document) {
    this.el = this.make('div', 'bar');
    this.el.setAttribute('role', 'group');
    this.name = this.make('div', 'name');
    this.name.dir = 'auto';
    this.line = this.make('div', 'line');
    this.line.setAttribute('role', 'slider');
    this.line.setAttribute('aria-valuemin', '0');
    this.line.setAttribute('aria-valuemax', '100');
    const track = this.make('div', 'track');
    track.append(doc.createElement('i'), doc.createElement('b'));
    this.line.append(this.make('span', 'live'), this.make('span', 'at'), track, this.make('span', 'length'));
    this.row = this.make('div', 'row');
    this.ask = this.make('div', 'ask');
    this.ask.setAttribute('role', 'group');
    this.el.append(this.name, this.line, this.row, this.ask);
  }

  private make(tag: string, cls: string, text?: string): HTMLElement {
    const el = this.doc.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  private picture(of: BarButton | 'pause'): SVGSVGElement {
    const SVG = 'http://www.w3.org/2000/svg';
    const svg = this.doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const { fill, lines } = PICTURES[of];
    const add = (d: string, as: Record<string, string>): void => {
      const path = this.doc.createElementNS(SVG, 'path');
      path.setAttribute('d', d);
      for (const [name, value] of Object.entries(as)) path.setAttribute(name, value);
      svg.append(path);
    };
    if (fill) add(fill, { stroke: 'none' });
    if (lines)
      add(lines, { fill: 'none', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    return svg;
  }

  /** Draws the bar as `view` says; `null` takes it away. */
  show(view: BarView | null): void {
    this.el.classList.toggle('show', view !== null);
    if (!view) {
      // Nothing is left for a screen reader to find over the video.
      this.row.replaceChildren();
      this.ask.replaceChildren();
      this.ask.classList.remove('show');
      this.name.textContent = '';
      this.madeOf = this.askedOf = '';
      return;
    }
    this.el.setAttribute('aria-label', l('Video controls'));
    this.name.textContent = view.title;
    this.drawLine(view);
    const madeOf = JSON.stringify([view.buttons, view.playing]);
    if (madeOf !== this.madeOf) {
      this.madeOf = madeOf;
      this.row.replaceChildren(
        ...view.buttons.map(({ id, label }) => {
          const b = this.make('div', 'b');
          b.dataset.id = id;
          b.setAttribute('role', 'button');
          b.append(this.picture(id === 'play' && view.playing ? 'pause' : id), this.make('span', '', label));
          return b;
        }),
      );
    }
    for (const b of this.row.children as HTMLCollectionOf<HTMLElement>)
      b.classList.toggle('on', !view.question && b.dataset.id === view.at);
    this.drawQuestion(view.question);
  }

  private drawLine(view: BarView): void {
    const { place } = view;
    this.line.classList.toggle('now', place === null);
    this.line.classList.toggle('on', !view.question && view.at === 'progress');
    this.line.setAttribute('aria-label', l('Place in the video'));
    this.line.setAttribute('aria-valuetext', place ? `${place.at} / ${place.length}` : l('Live'));
    const [live, at, track, length] = [...this.line.children] as HTMLElement[];
    live!.textContent = place ? '' : l('Live');
    at!.textContent = place?.at ?? '';
    length!.textContent = place?.length ?? '';
    const percent = Math.round(Math.min(1, Math.max(0, place?.share ?? 1)) * 1000) / 10;
    this.line.setAttribute('aria-valuenow', String(percent));
    (track!.firstElementChild as HTMLElement).style.width = `${percent}%`;
    (track!.lastElementChild as HTMLElement).style.left = `${percent}%`;
  }

  private drawQuestion(question: BarView['question']): void {
    this.ask.classList.toggle('show', question !== null);
    const askedOf = question ? JSON.stringify([question.title, question.answers]) : '';
    if (askedOf !== this.askedOf) {
      this.askedOf = askedOf;
      this.ask.replaceChildren(
        ...(question
          ? [
              this.make('h1', '', question.title),
              ...question.answers.map(({ label, note }) => {
                const a = this.make('div', 'a', label);
                a.setAttribute('role', 'button');
                if (note) a.append(this.make('small', '', note));
                return a;
              }),
            ]
          : []),
      );
    }
    this.ask.querySelectorAll('.a').forEach((a, i) => a.classList.toggle('on', question?.at === i));
  }
}
