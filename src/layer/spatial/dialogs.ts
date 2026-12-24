// What a page puts in front of itself: a modal dialog, an unmarked layer
// over the whole screen, a notice pinned to an edge, a menu's entries. A
// dialog or a covering layer holds the highlight; a pinned notice does not.
import { composedParent, deepClosest, deepContains, deepElementFromPoint, deepQueryAll } from './deep';
import { isPinned, isVisible } from './visibility';

/** What a menu's entries are. */
export const MENU_ENTRY =
  '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], [role="radio"]';

/**
 * True for a control whose only job is to shut what it is in: its whole
 * name is "close" or "dismiss", alone or with one word for the thing shut
 * ("Close dialog"), that word then saying what for ("Close modal for
 * <the game>", seen on a sports service), or it shows nothing but a cross.
 * A name that goes on otherwise ("Close account", "Dismiss all
 * notifications") is something else, and Back presses what this says yes
 * to. English and the symbols only.
 */
export function isCloser(el: Element): boolean {
  const named = (attr: string): string | null => {
    const v = el.getAttribute(attr)?.trim();
    return v ? v : null;
  };
  const name = (named('aria-label') ?? named('title') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ');
  return (
    /^(close|dismiss)( (dialog|window|this|panel|popup|pop-up|modal|overlay|message|banner|notice)( for .+)?)?$/i.test(
      name,
    ) || /^[x\u00d7\u2715\u2716\u2a2f]$/i.test(name)
  );
}

/**
 * True for a control whose whole name says it starts watching: "Play",
 * "Watch live", "Resume". A pop-up about something to watch is gone into
 * there when it has one. (Andrew, 2026-11-29, of a film service: start "on
 * play or resume"; and on a sports service the pop-up's first control was
 * the choice of broadcast, above "Watch Live".) English only.
 */
export function isWatchAction(el: Element): boolean {
  const name = (el.getAttribute('aria-label')?.trim() || el.textContent || '').trim().replace(/\s+/g, ' ');
  return /^(play|play now|watch|watch now|watch live|resume|resume watching|resume playing|continue watching|start watching)$/i.test(
    name,
  );
}

/**
 * The pop-up menu `el` is in, or has opened, with the button that opened
 * it: a list that calls itself a menu and is tied to a control that says it
 * is expanded. A list that is simply part of the page is not one.
 */
export function openMenuOf(el: Element, doc: Document): { menu: Element; trigger: Element } | null {
  const expanded = (t: Element | null): t is Element => !!t && t.getAttribute('aria-expanded') === 'true';
  const shows = (m: Element): boolean => {
    const r = m.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4 && doc.defaultView?.getComputedStyle(m).visibility !== 'hidden';
  };
  const triggerOf = (menu: Element): Element | null => {
    const named = menu.getAttribute('aria-labelledby');
    const byName = named ? doc.getElementById(named.split(/\s+/)[0] ?? '') : null;
    if (expanded(byName)) return byName;
    if (menu.id) {
      for (const t of doc.querySelectorAll('[aria-expanded="true"][aria-controls]'))
        if ((t.getAttribute('aria-controls') ?? '').split(/\s+/).includes(menu.id)) return t;
    }
    return null;
  };
  const menu = el.closest('[role="menu"], [role="listbox"]');
  if (menu && shows(menu)) {
    const trigger = triggerOf(menu);
    return trigger ? { menu, trigger } : null;
  }
  if (!expanded(el) || !el.hasAttribute('aria-haspopup')) return null;
  for (const m of doc.querySelectorAll('[role="menu"], [role="listbox"]'))
    if (shows(m) && triggerOf(m) === el) return { menu: m, trigger: el };
  return null;
}

/**
 * True when a dialog that does not call itself modal is one all the same:
 * shown, over the middle of the screen, and inside a layer over the whole
 * screen that takes the pointer at each corner, so nothing of the page
 * beneath can be reached. (Seen on a sports service: its "watch live"
 * pop-up is a dialog without `aria-modal`, on a backdrop over the whole
 * page, and the highlight stayed on the page underneath it.) A notice in a
 * corner, a side panel or a dialog parked out of sight is none of this.
 */
function actsModal(el: Element, doc: Document, view: Window): boolean {
  if (typeof doc.elementFromPoint !== 'function') return false;
  if (el.closest('[aria-hidden="true"], [inert]') || !isVisible(el, view)) return false;
  const r = el.getBoundingClientRect();
  const w = view.innerWidth;
  const h = view.innerHeight;
  if (r.left > w / 2 || r.right < w / 2 || r.top > h / 2 || r.bottom < h / 2) return false;
  let layer: Element | null = null;
  for (let node: Element | null = el, i = 0; node && node !== doc.body && i < 20; node = composedParent(node), i++) {
    if (view.getComputedStyle(node).position !== 'fixed') continue;
    const b = node.getBoundingClientRect();
    if (b.left <= 2 && b.top <= 2 && b.right >= w - 2 && b.bottom >= h - 2) layer = node;
  }
  // A layer of its own over the whole screen, or one beside it: a dimming
  // layer next to the dialog rather than round it is just as much in the way.
  return layer
    ? cornersUnder(doc, view, { inLayer: (hit) => deepContains(layer, hit) })
    : cornersUnder(doc, view, { outside: el });
}

/** What a notice holds that can be pressed. */
const CONTROLS =
  'a[href], button, input, select, textarea, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])';

/**
 * True when at each corner of the screen what is on top is in a layer fixed
 * over the whole screen, or in a part of the page made inert: the page
 * cannot be used there. `inLayer` narrows it to one layer; what is in
 * `outside` does not count; `found` is given each layer over the whole
 * screen that was met.
 */
function cornersUnder(
  doc: Document,
  view: Window,
  { inLayer, outside, found }: { inLayer?: (hit: Element) => boolean; outside?: Element; found?: Set<Element> } = {},
): boolean {
  const w = view.innerWidth;
  const h = view.innerHeight;
  const corners = [
    [0.03, 0.03],
    [0.97, 0.03],
    [0.03, 0.97],
    [0.97, 0.97],
  ] as const;
  return corners.every(([x, y]) => {
    const hit = deepElementFromPoint(doc, w * x, h * y);
    if (!hit || (outside && deepContains(outside, hit))) return false;
    if (inLayer) return inLayer(hit);
    for (let n: Element | null = hit, i = 0; n && i < 60; n = composedParent(n), i++) {
      if (n.hasAttribute('inert')) return true;
      if (view.getComputedStyle(n).position !== 'fixed') continue;
      const b = n.getBoundingClientRect();
      if (b.left <= 2 && b.top <= 2 && b.right >= w * 0.97 && b.bottom >= h * 0.97) {
        found?.add(n);
        return true;
      }
    }
    return false;
  });
}

/**
 * A box in the middle of the screen, smaller than it, with something in it
 * to press, while the page round it cannot be used: each corner is under a
 * layer over the whole screen (a dimming layer, beside the box or round it)
 * or in a part of the page made inert. Nothing in its markup need say it is
 * a dialog. (Andrew, 2026-12-15, of a streaming service's notice on a
 * profile for children: "the kids notice that pops up is hard to navigate
 * to". Its markup was not seen; the shapes tried are in
 * test/fixtures/kidsnotice.html.) A cookie bar, a notice in a corner, or a
 * page in one fixed box over the whole screen is none of this.
 */
function noticeInFront(doc: Document, view: Window): Element | null {
  const w = view.innerWidth;
  const h = view.innerHeight;
  const hit = deepElementFromPoint(doc, w / 2, h / 2);
  if (!hit) return null;
  // The outermost box positioned on its own (fixed or absolute) that is
  // smaller than the screen: the notice, not a button in it.
  let box: Element | null = null;
  for (
    let n: Element | null = hit, i = 0;
    n && n !== doc.body && n !== doc.documentElement && i < 60;
    n = composedParent(n), i++
  ) {
    const position = view.getComputedStyle(n).position;
    if (position !== 'fixed' && position !== 'absolute') continue;
    const r = n.getBoundingClientRect();
    if (r.width >= w * 0.97 && r.height >= h * 0.97) break;
    box = n;
  }
  if (!box || deepClosest(box, '[aria-hidden="true"], [inert]') || !isVisible(box, view)) return null;
  const r = box.getBoundingClientRect();
  if (r.width * r.height < w * h * 0.02) return null;
  if (deepQueryAll(box, CONTROLS).length === 0) return null;
  const layers = new Set<Element>();
  if (!cornersUnder(doc, view, { outside: box, found: layers })) return null;
  // A layer that dims the page holds nothing to press but what is in the
  // notice. A player over the whole screen holds its controls round a box
  // in the middle (a big play button): that box is no notice.
  for (const layer of layers)
    if (deepQueryAll(layer, CONTROLS).some((c) => !deepContains(box, c) && isVisible(c, view))) return null;
  return box;
}

/**
 * The pop-up the page has put in front of everything, if any: the last
 * laid-out modal dialog, or one that acts as such without saying so.
 * While one is open, only its controls can be reached.
 */
export function openDialog(doc: Document): Element | null {
  let found: Element | null = null;
  for (const el of deepQueryAll(doc, '[role="dialog"], [role="alertdialog"], dialog[open]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const view = doc.defaultView;
    const modal = el.getAttribute('aria-modal') === 'true' || el.matches('dialog[open]');
    if (!modal && (!view || !actsModal(el, doc, view))) continue;
    if (view && view.innerWidth > 0 && view.innerHeight > 0) {
      // Parked off the screen: not open, whatever it says. (Seen on a shop:
      // its side menu is built when its button gets the cursor, sits off the
      // left edge until asked for, and already calls itself a modal dialog.
      // Taken at its word, nothing on the page could be reached.)
      if (r.right <= 0 || r.bottom <= 0 || r.left >= view.innerWidth || r.top >= view.innerHeight) continue;
      // A small notice in a corner that calls itself modal does not keep the
      // page from being used, so it does not keep the highlight either.
      // (Seen on a mail site: a 420 by 300 notice at the bottom right.)
      const share =
        ((Math.min(r.right, view.innerWidth) - Math.max(r.left, 0)) *
          (Math.min(r.bottom, view.innerHeight) - Math.max(r.top, 0))) /
        (view.innerWidth * view.innerHeight);
      const overMiddle =
        r.left <= view.innerWidth / 2 &&
        r.right >= view.innerWidth / 2 &&
        r.top <= view.innerHeight / 2 &&
        r.bottom >= view.innerHeight / 2;
      if (!overMiddle && share < 0.3) continue;
    }
    // It must really be in front. Seen on the live site: a station's pop-up
    // stays open underneath the player it started. Where the browser cannot
    // say what is on top (no layout), the dialog is taken at its word.
    const top =
      typeof doc.elementFromPoint === 'function'
        ? deepElementFromPoint(doc, (r.left + r.right) / 2, (r.top + r.bottom) / 2)
        : null;
    if (top && !deepContains(el, top) && !deepContains(top, el)) continue;
    found = el;
  }
  if (found) return found;
  const view = doc.defaultView;
  if (!view || typeof doc.elementFromPoint !== 'function' || view.innerWidth < 1 || view.innerHeight < 1) return null;
  return noticeInFront(doc, view);
}

/**
 * A layer fixed over the whole screen that takes the pointer everywhere, with
 * something in it to press: a gate or a notice the page has put in front of
 * itself without saying so in its markup. (Seen on a site for adults: its
 * age question is such a layer over a page that is locked from scrolling,
 * and the highlight wandered among the links hidden behind it.) A web app
 * whose whole page lives in one fixed box is also this, and loses nothing.
 *
 * It only says where the highlight may go. Back is not turned into the
 * page's "close" key for it, as it is for a real dialog: Back at a gate has
 * to leave the site.
 */
export function coveringLayer(doc: Document): Element | null {
  const view = doc.defaultView;
  if (!view || typeof doc.elementFromPoint !== 'function' || view.innerWidth < 1 || view.innerHeight < 1) return null;
  let layer: Element | null = null;
  for (const [x, y] of [
    [0.5, 0.5],
    [0.2, 0.2],
    [0.8, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
  ] as const) {
    let over: Element | null = null;
    for (
      let node = deepElementFromPoint(doc, view.innerWidth * x, view.innerHeight * y), i = 0;
      node && node !== doc.body && node !== doc.documentElement && i < 60;
      node = composedParent(node), i++
    ) {
      if (view.getComputedStyle(node).position !== 'fixed') continue;
      const r = node.getBoundingClientRect();
      if (r.left <= 2 && r.top <= 2 && r.right >= view.innerWidth - 2 && r.bottom >= view.innerHeight - 2) over = node;
    }
    if (!over || (layer && over !== layer)) return null;
    layer = over;
  }
  return layer &&
    deepQueryAll(layer, 'a[href], button, input, select, textarea, [role="button"], [role="link"], [tabindex]').length
    ? layer
    : null;
}

/**
 * A question the page has laid across the bottom of the window without
 * calling it a dialog: something fixed there, in front of the page, that
 * has words to read and a button. Told from what else lives at the bottom
 * of a window by its shape: a music player's bar and a row of tabs are
 * lower, and a field to write in is no question. No words are looked for,
 * so it works in every language. (Seen on a broadcaster's site: its cookie
 * question covered the lower half of the window, and twelve presses of Down
 * went through the page behind it.)
 */
export function questionBelow(doc: Document, view: Window): Element | null {
  if (typeof doc.elementFromPoint !== 'function' || view.innerWidth < 1 || view.innerHeight < 1) return null;
  let bar: Element | null = null;
  for (
    let n = deepElementFromPoint(doc, view.innerWidth / 2, view.innerHeight * 0.92), i = 0;
    n && n !== doc.body && n !== doc.documentElement && i < 60;
    n = composedParent(n), i++
  ) {
    if (view.getComputedStyle(n).position !== 'fixed') continue;
    // The outermost of that shape: scripts put it in a fixed box over the whole window, or in one of no height.
    const r = n.getBoundingClientRect();
    if (r.width >= view.innerWidth * 0.6 && r.height >= view.innerHeight * 0.15 && r.height <= view.innerHeight * 0.8)
      bar = n;
  }
  if (!bar) return null;
  const pressed = 'button, [role="button"], input[type="submit"], input[type="button"]';
  if (!deepQueryAll(bar, pressed).some((c) => isVisible(c, view))) return null;
  const fields =
    'video, textarea, select, input:not([type="checkbox"], [type="radio"], [type="hidden"], [type="submit"], [type="button"], [type="image"], [type="reset"])';
  if (deepQueryAll(bar, fields).some((f) => isVisible(f, view))) return null;
  return hasWords(bar, view, 40) ? bar : null;
}

/** True when `el` shows at least `least` characters to read, not counting what its links and buttons say. */
function hasWords(el: Element, view: Window, least: number): boolean {
  let found = 0;
  const read = (node: Node): void => {
    if (found >= least) return;
    if (node.nodeType === 3) found += (node.nodeValue ?? '').replace(/\s+/g, ' ').trim().length;
    if (node.nodeType !== 1) return;
    const e = node as Element;
    if (e.matches('script, style, template, noscript, button, [role="button"], a[href]')) return;
    const style = view.getComputedStyle(e);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const given = e instanceof HTMLSlotElement ? e.assignedNodes() : [];
    for (const child of given.length ? given : (e.shadowRoot ?? e).childNodes) read(child);
  };
  read(el);
  return found >= least;
}

/**
 * Notices on screen that call themselves dialogs, or ask a question across
 * the bottom of the window (`questionBelow`), and are pinned to it: a
 * cookie notice across the bottom, a sign-up prompt in a corner. Not what
 * `openDialog` or `coveringLayer` answer for; those hold the highlight.
 */
export function pinnedNotices(doc: Document, view: Window): Element[] {
  const out: Element[] = [];
  for (const el of doc.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= view.innerWidth || r.top >= view.innerHeight) continue;
    if (!isPinned(el, view) || !isVisible(el, view)) continue;
    out.push(el);
  }
  const question = questionBelow(doc, view);
  // One element for one notice, whichever way it is found.
  if (question) return [...out.filter((el) => !deepContains(question, el) && !deepContains(el, question)), question];
  return out;
}

/**
 * True when something the size of the screen has come up in front of `el`
 * (a player opening over the page, say): what the user selected is no longer
 * what they are looking at.
 */
export function coveredByScreen(el: Element, view: Window): boolean {
  const r = el.getBoundingClientRect();
  const top = el.ownerDocument.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
  // For a control inside a shadow root the browser names its outermost host.
  if (!top || deepContains(el, top) || deepContains(top, el)) return false;
  for (let c: Element | null = top; c && !deepContains(c, el); c = composedParent(c)) {
    const b = c.getBoundingClientRect();
    if (b.width >= view.innerWidth * 0.9 && b.height >= view.innerHeight * 0.9) return true;
  }
  return false;
}
