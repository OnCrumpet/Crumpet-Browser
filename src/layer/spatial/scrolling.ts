// The things on a page that scroll by themselves: a row that scrolls
// sideways and its arrows, a pane or list that scrolls up and down, and the
// page when it has turned its own scrolling off.
import { composedParent, deepContains } from './deep';

/**
 * The sideways-scrolling strip an element sits in, if any: the nearest
 * ancestor that is wider inside than outside and clips or scrolls. Plain
 * grids have none and keep purely geometric movement.
 */
export function rowOf(el: Element, view: Window): Element | null {
  let node = composedParent(el);
  for (let i = 0; node && i < 8; i++, node = composedParent(node)) {
    // A strip, not a page: on the live site a page-sized container also
    // clips sideways, and taking it for a row sent focus to the top of the page.
    if (node.clientHeight > view.innerHeight * 0.9) return null;
    if (node.scrollWidth > node.clientWidth + 8 && view.getComputedStyle(node).overflowX !== 'visible') return node;
  }
  return null;
}

/** A control that says it cannot be used now: disabled, or marked so for assistive technology. */
function isOff(control: Element): boolean {
  return (control as HTMLButtonElement).disabled === true || control.getAttribute('aria-disabled') === 'true';
}

/**
 * The carousel arrow to press when sideways movement runs out: a match for
 * `selectors` in the nearest ancestor of `from` that has one. That ancestor
 * must be no taller than the viewport, so a press in one strip never turns
 * another strip. The arrow only needs to be laid out: on the live site the
 * arrows are transparent until the pointer hovers, and still work.
 */
export function edgeControl(
  from: Element,
  selectors: readonly string[],
  view: Window,
): { control: Element; container: Element } | null {
  const maxHeight = view.innerHeight * 1.2;
  let node = from.parentElement;
  for (let i = 0; node && i < 14; i++, node = node.parentElement) {
    for (const sel of selectors) {
      try {
        for (const control of node.querySelectorAll(sel)) {
          const r = control.getBoundingClientRect();
          if (r.width < 4 || r.height < 4 || isOff(control)) continue;
          return node.getBoundingClientRect().height > maxHeight ? null : { control, container: node };
        }
      } catch {
        // A bad selector must never break navigation.
      }
    }
  }
  return null;
}

/**
 * The arrow of a row that cuts its cards off and cannot be scrolled, found
 * without a profile: a button no wider than a quarter of the row, level
 * with it, lying at the end of it that `dir` points to. Asked only when a
 * card of the row is known to lie hidden that way.
 *
 * Something about as tall as the window is the page, not a row. (Seen on a
 * music site: its body hides what overflows, and a list further up had cards
 * past the window's edge. Right from the "Sign up" bar at the bottom took
 * whatever button lay near that edge for the page's arrow and pressed it: the
 * cookie notice's X, then a song's card, which opened its album.)
 */
export function rowArrow(row: Element, dir: 'left' | 'right', view: Window): Element | null {
  const box = row.getBoundingClientRect();
  if (box.width < 1 || box.height > view.innerHeight * 0.9) return null;
  const margin = box.width * 0.15;
  let best: Element | null = null;
  let bestGap = Infinity;
  let holder: Element | null = row;
  for (let i = 0; holder && i < 4 && !best; i++, holder = holder.parentElement) {
    if (holder.getBoundingClientRect().height > view.innerHeight * 1.2) break;
    for (const control of holder.querySelectorAll('button, [role="button"]')) {
      const r = control.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.width > box.width / 4 || isOff(control)) continue;
      // One inside the row itself is the row's even when the site hangs it
      // just outside the row's box: Sportsnet+ puts its Right arrow at the
      // row's height, touching the bottom edge or a fraction of a pixel under it.
      const slack = deepContains(row, control) ? r.height : 0;
      if (r.bottom <= box.top - slack || r.top >= box.bottom + slack) continue;
      // A card's own button (add to list, like) is not the row's arrow, even on the last card cut off.
      if (deepContains(row, control) && control.parentElement?.closest('a[href], [role="link"], li, article')) continue;
      const middle = (r.left + r.right) / 2;
      const gap = dir === 'right' ? box.right - middle : middle - box.left;
      if (gap > margin || gap < -margin || Math.abs(gap) >= bestGap) continue;
      best = control;
      bestGap = Math.abs(gap);
    }
  }
  return best;
}

/** How far a pane must still be able to scroll for a key to scroll it and not leave it. */
const PANE_ROOM = 8;

/**
 * The nearest pane around `el` that scrolls up and down by itself (not the
 * page) and has more to show in `dir`. Null when there is none.
 */
export function paneWithMore(el: Element, doc: Document, view: Window, dir: 'up' | 'down'): Element | null {
  const page = doc.scrollingElement ?? doc.documentElement;
  for (
    let node = composedParent(el), i = 0;
    node && node !== page && node !== doc.body && node !== doc.documentElement && i < 40;
    node = composedParent(node), i++
  ) {
    const room = dir === 'down' ? node.scrollHeight - node.clientHeight - node.scrollTop : node.scrollTop;
    if (room <= PANE_ROOM) continue;
    const overflow = view.getComputedStyle(node).overflowY;
    if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') return node;
  }
  return null;
}

/**
 * Brings `el` into view inside the nearest list that scrolls by itself, when
 * that list has it out of sight. Only that list moves. Seen on Steamboat's service:
 * the player's subtitle menu is a list taller than its box, and entries past
 * the box could be focused but not seen.
 *
 * Looked for as far up as the other searches here go. (Seen on a film
 * service: its page is a pane fifteen boxes above the banner's button. It
 * was looked for twelve up, the button stayed below the pane's edge, and the
 * ring was drawn round nothing, over the "which country" strip under it.)
 *
 * `under`: it is in the pane but a bar pinned there lies over it, which
 * counts as out of sight too.
 *
 * Returns the list and how far down it was sent, when it was moved.
 */
export function scrollWithinList(el: Element, view: Window, under = false): { list: Element; top: number } | null {
  const body = el.ownerDocument.body;
  for (
    let node = composedParent(el), i = 0;
    node && node !== body && node !== el.ownerDocument.documentElement && i < 40;
    node = composedParent(node), i++
  ) {
    if (node.scrollHeight <= node.clientHeight + 8) continue;
    const overflow = view.getComputedStyle(node).overflowY;
    if (overflow !== 'auto' && overflow !== 'scroll') continue;
    const box = node.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!under && r.top >= box.top && r.bottom <= box.bottom) return null;
    const top = node.scrollTop + (r.top + r.bottom) / 2 - (box.top + box.bottom) / 2;
    node.scrollTop = top;
    return { list: node, top };
  }
  return null;
}

/** How long a row that was sent sliding may still be on its way, in milliseconds. */
const SLIDING_MS = 1000;
/** Where a row that is sliding was sent, and when; gone once it stops, which may be beside there when the row snaps. */
const sentTo = new WeakMap<Element, { left: number; at: number }>();

/** Whether `el` goes along when `row` scrolls: not an arrow pinned to the row, or placed by something around it. */
function goesAlong(el: Element, row: Element, view: Window): boolean {
  for (let node: Element | null = el; node && node !== row; node = composedParent(node)) {
    const { position } = view.getComputedStyle(node);
    if (position === 'fixed' || position === 'sticky') return false;
    const holder = position === 'absolute' ? (node as HTMLElement).offsetParent : null;
    if (holder && !deepContains(row, holder)) return false;
  }
  return true;
}

/**
 * The rows around `el` that scroll sideways by themselves, the nearest first.
 * None beyond a box that cuts `el` off and can't be scrolled: that row is
 * turned by its own arrows, and scrolling what holds it would push the page
 * aside instead. Something as tall as the window is a page, not a row.
 */
function rowsAround(el: Element, view: Window): Element[] {
  const body = el.ownerDocument.body;
  const r = el.getBoundingClientRect();
  const rows: Element[] = [];
  for (
    let node = composedParent(el), i = 0;
    node && node !== body && node !== el.ownerDocument.documentElement && i < 40;
    node = composedParent(node), i++
  ) {
    if (node.scrollWidth <= node.clientWidth + 8) continue;
    const overflow = view.getComputedStyle(node).overflowX;
    if (overflow === 'auto' || overflow === 'scroll') {
      if (node.clientHeight <= view.innerHeight * 0.9 && goesAlong(el, node, view)) rows.push(node);
    } else if (overflow !== 'visible' && rows.length === 0) {
      const box = node.getBoundingClientRect();
      if (r.left < box.left - 4 || r.right > box.right + 4) break;
    }
  }
  return rows;
}

/**
 * Brings `el` into view sideways inside the rows that scroll by themselves,
 * when it lies past their edge. Only they move, never the page. Seen on Apple
 * TV's page of plans: what fits on the first screenful by its height was only
 * ever brought into view up and down, so Right put the highlight on a third
 * plan that lay off the screen.
 *
 * Everything is reckoned from where a row still sliding from the press before
 * will stop: a card that shows at this moment may be about to be carried off.
 *
 * `down`: what scrollWithinList just moved. A box that scrolls both ways, a TV
 * guide, is sent there in the same breath, or going sideways would stop it.
 *
 * Returns how far `el` will have moved across the screen once all is still.
 */
export function scrollWithinRow(
  el: Element,
  view: Window,
  behavior: ScrollBehavior,
  down: { list: Element; top: number } | null = null,
): number {
  const now = view.performance.now();
  const r = el.getBoundingClientRect();
  let moved = 0;
  rowsAround(el, view).forEach((row, i, rows) => {
    const sent = sentTo.get(row);
    const sliding = sent && now - sent.at < SLIDING_MS ? sent : null;
    const rest = sliding ? sliding.left : row.scrollLeft;
    moved += row.scrollLeft - rest;
    const box = row.getBoundingClientRect();
    let { left, right } = box;
    // The outermost can only show what the window shows of it. One inside another is brought there by that one.
    if (i === rows.length - 1 && box.right > 0 && box.left < view.innerWidth) {
      left = Math.max(left, 0);
      right = Math.min(right, view.innerWidth);
    }
    const from = r.left + moved;
    const to = r.right + moved;
    // Something as wide as the row, a banner, can never show whole: it is
    // out of sight when less than half of the row is given to it.
    const out =
      r.width >= right - left
        ? Math.min(to, right) - Math.max(from, left) < (right - left) / 2
        : from < left - 4 || to > right + 4;
    // While it slides where it stops is not sure (rows snap to their cards), so it is always sent anew.
    if (!out && !sliding) return;
    const room = row.scrollWidth - row.clientWidth;
    // A row that runs from right to left starts at 0 and goes below it.
    const { direction, display, flexDirection } = view.getComputedStyle(row);
    const turned = display.includes('flex') && flexDirection === 'row-reverse';
    const least = (direction === 'rtl') !== turned ? -room : 0;
    const goal = Math.min(Math.max(rest + (from + to) / 2 - (left + right) / 2, least), least + room);
    moved += rest - goal;
    if (!sliding && Math.abs(goal - rest) < 1) return;
    const going = { left: goal, at: now };
    sentTo.set(row, going);
    row.addEventListener('scrollend', () => sentTo.get(row) === going && sentTo.delete(row), { once: true });
    row.scrollTo({ left: goal, ...(down?.list === row && { top: down.top }), behavior });
  });
  return moved;
}

/** False when the page has turned the window's own scrolling off (an app of panes, a page behind a prompt). */
export function pageScrolls(doc: Document, view: Window): boolean {
  const root = view.getComputedStyle(doc.documentElement).overflowY;
  const used = root && root !== 'visible' ? root : doc.body ? view.getComputedStyle(doc.body).overflowY : root;
  return used !== 'hidden' && used !== 'clip';
}
