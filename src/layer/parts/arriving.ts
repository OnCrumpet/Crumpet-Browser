// Coming to a page: the highlight starts where the site's profile says a page
// starts (a title's Play button), without a key being pressed for it first.
import { deepActiveElement, deepQueryAll } from '../spatial/deep';
import type { Rect } from '../spatial/geometry';
import { openDialog } from '../spatial/dialogs';
import type { LayerCore } from './core';
import { isTextEntry } from './core';
import { acrossTheWindow } from '../spatial/visibility';

/** How often the page is looked at for the place to start, and for how long: a title's page fills in over a few seconds. */
const LOOK_MS = 250;
const LOOK_MOST_MS = 12_000;

/** What this part adds for the other parts to use. */
export interface ArrivingPart {
  /** The person has done something: where the highlight goes is theirs to say from here on. */
  stopArriving: () => void;
}

/** A place in the page's history: `key` is its own for as long as the history has it. */
interface Entry {
  key: string;
  url: string | null;
}
/** The part of the browser's Navigation API used here. The TypeScript in use does not describe it yet. */
interface Navigation extends EventTarget {
  currentEntry: Entry | null;
}
interface EntryChange extends Event {
  navigationType: 'push' | 'replace' | 'reload' | 'traverse' | null;
  from: Entry;
}

export function createArriving(core: LayerCore): ArrivingPart {
  let timer: number | undefined;
  const stopArriving = (): void => {
    core.view.clearInterval(timer);
    timer = undefined;
  };
  // Crumpet Browser's own screens put the highlight where it belongs
  // themselves, and a frame has it only when it is sent there.
  if (core.hooks || core.frame) return { stopArriving };

  /** Notices' buttons the highlight has been taken to once: someone who went past one is not sent back on every page. */
  const offered = new WeakSet<Element>();
  /** The button that closes a notice the profile knows, once it stands still on the screen. It comes before the page's own start, as it does for a first key press. */
  const closer = (): Element | null => {
    const el = core.visibleMatch(core.rules.selectors.dismiss);
    if (!el || offered.has(el) || !acrossTheWindow(el, core.view)) return null;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= core.view.innerHeight ? el : null;
  };

  const arrive = (): void => {
    stopArriving();
    const until = Date.now() + LOOK_MOST_MS;
    let seen: Element | null = null;
    /** Where the highlight was put from here, while a notice may still come. */
    let placed: Element | null = null;
    timer = core.view.setInterval(() => {
      if (Date.now() > until) return stopArriving();
      // A notice of Crumpet Browser's own that is drawn again marks the link the highlight was on (main/navigation.ts).
      const start = core.view.location.protocol === 'data:' ? '[data-held]' : core.rules.initial;
      if (!start || core.doc.hidden) return;
      if (core.pointerOn || core.oskOpen || core.inPlayer() || openDialog(core.doc)) return;
      if (isTextEntry(deepActiveElement(core.doc)) || (!core.nav.nowhere() && core.nav.focused !== placed)) return;
      const close = closer();
      if (close) {
        if (close === seen) {
          stopArriving();
          offered.add(close);
          core.nav.focus(close);
        }
        seen = close;
        return;
      }
      // A question across the bottom of the window comes before the page's own start too, but only at a key press:
      // the highlight would stand on one of its answers by itself.
      if (core.nav.newQuestion()) {
        if (placed) core.nav.clear();
        placed = seen = null;
        return;
      }
      if (placed && core.nav.focused === placed) return;
      // The quick question first: listing what can be reached is slow on a long page.
      if (!deepQueryAll(core.doc, start).length) return;
      const first = core.nav.candidates(true).find((el) => el.matches(start)) ?? null;
      // Seen twice in the same place: a page still being drawn replaces what it has just drawn.
      if (first && first === seen) {
        // A notice is often drawn a second or two after the page. (Seen on a music
        // site: the highlight was on its first link by then, and the notice's X was
        // five presses away or more.) Until a key is pressed, it can still move there.
        placed = first;
        core.nav.focus(first);
      }
      seen = first;
    }, LOOK_MS);
  };

  // Most video sites go from one page to the next without loading anything:
  // the address changes and the page draws itself again.
  const navigation = (core.view as unknown as { navigation?: Navigation }).navigation;
  /** Where the highlight was on each page left, by its place in the history. */
  const places = new Map<string, Rect>();
  const pathOf = (url: string | null | undefined): string => (url ? new URL(url).pathname : '');
  navigation?.addEventListener('currententrychange', (e) => {
    const change = e as EntryChange;
    // The same page with something else chosen in it (a filter, a tab, a place further down).
    if (pathOf(change.from.url) === pathOf(navigation.currentEntry?.url)) return;
    const now = navigation.currentEntry;
    // Back (or forward) goes to a page the person has been on: they carry on
    // from where they were on it, the card they opened.
    const back = change.navigationType === 'traverse';
    const was = core.nav.pageChanged((back && now && places.get(now.key)) || null);
    if (was) places.set(change.from.key, was);
    stopArriving();
    if (back) return;
    // Only for someone using keys: a ring that comes up by itself is in the way of a mouse.
    if (core.doc.documentElement.classList.contains('longboard-no-pointer')) arrive();
  });
  core.view.addEventListener('mousedown', stopArriving, true);
  core.view.addEventListener('pagehide', stopArriving, { once: true });
  arrive();
  return { stopArriving };
}
