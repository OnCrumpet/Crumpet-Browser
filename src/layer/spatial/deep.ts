// Helpers that see through open shadow roots. A site built from web
// components keeps its controls inside them (seen on Steamboat's service: every
// control of the player), where `querySelectorAll`, `closest` and `contains`
// on the document do not reach. Closed roots stay closed: nothing here pries.

/** The parent in the tree as drawn: the host, when `el` is at the top of a shadow root. */
export function composedParent(el: Element): Element | null {
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/**
 * The elements under `root` that host an open shadow root. Finding them means
 * looking at every element, which on a page of ten thousand elements is most
 * of the cost of a key press, and most pages have none. So the answer is
 * kept for a short while: a component that appears is seen a moment later.
 *
 * The document itself is asked about several times a second for as long as a
 * page is open (is there a video?), and there the whole is looked at less
 * often: in between, only what the page has added since. So a page that
 * stands still costs next to nothing (measured 2026-12-24 on 3,000 cards:
 * 1.1 % of a processor before). A component drawn some time after it was
 * added is among the `maybe`: only a name with a dash can be one. A plain
 * element given a shadow root late, which nothing announces, is found by the
 * next whole look; a caller that is listing what can be reached asks for one
 * as recent as it always was (`oldest`).
 */
export const HOSTS_KEPT_MS = 1500;
/** The same for a document that is watched, when the caller does not say. */
export const WHOLE_LOOK_MS = 4000;
/** How often components not drawn yet are looked at again: some sites have thousands of such names and draw none this way. */
const MAYBE_LOOK_MS = 500;
/** More additions than this at once, and the whole is looked at instead. */
const MOST_ADDED = 400;
/** What a document has added since the last whole look. */
interface Since {
  added: Element[];
  /** Too much to go through one by one. */
  tooMany: boolean;
  /** Elements with a component's name and no shadow root yet, and when they were last looked at. */
  maybe: Set<Element>;
  maybeAt: number;
}
interface Hosts {
  at: number;
  hosts: Element[];
  /** For a document only. */
  since?: Since;
}
const hostsOf = new WeakMap<ParentNode, Hosts>();
function shadowHosts(root: ParentNode, oldest = WHOLE_LOOK_MS): Element[] {
  const now = typeof performance === 'undefined' ? Date.now() : performance.now();
  const kept = hostsOf.get(root);
  if (kept) {
    const since = kept.since && !kept.since.tooMany ? kept.since : null;
    if (now - kept.at < (since ? oldest : HOSTS_KEPT_MS)) {
      if (since) takeIn(kept, since, now);
      return kept.hosts.filter((el) => el.isConnected);
    }
  }
  const next: Hosts = { at: now, hosts: [] };
  if (root.nodeType === 9 && typeof MutationObserver === 'function') {
    next.since = { added: [], tooMany: false, maybe: new Set(), maybeAt: now };
    watchAdded(root as Document);
  }
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) next.hosts.push(el);
    else if (el.localName.includes('-')) next.since?.maybe.add(el);
  }
  hostsOf.set(root, next);
  return next.hosts;
}

/** Brings `kept` up to date with what the page has added, and with components drawn since. */
function takeIn(kept: Hosts, since: Since, now: number): void {
  const { maybe } = since;
  const found: Element[] = [];
  const seen = new Set<Element>();
  for (const top of since.added.splice(0)) {
    // One added inside another that was added too has been gone through with it.
    if (!top.isConnected || seen.has(top)) continue;
    for (const el of [top, ...top.getElementsByTagName('*')]) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.shadowRoot) found.push(el);
      else if (el.localName.includes('-')) maybe.add(el);
    }
  }
  if (now - since.maybeAt >= MAYBE_LOOK_MS) {
    since.maybeAt = now;
    for (const el of maybe) {
      if (el.isConnected && !el.shadowRoot) continue;
      maybe.delete(el);
      if (el.isConnected) found.push(el);
    }
  }
  if (!found.length) return;
  // In the order of the page, as a whole look gives them.
  kept.hosts = [...new Set([...kept.hosts, ...found])]
    .filter((el) => el.isConnected)
    .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
}

/** How often each document has been added to or scrolled, as far as it is watched. */
const changes = new WeakMap<Document, number>();
/** A number that differs once the page has been added to or anything in it has scrolled. */
export const pageChanges = (doc: Document): number => changes.get(doc) ?? 0;

/** Notes from now on what the page adds, for the next look. Once for each document. */
function watchAdded(doc: Document): void {
  if (changes.has(doc)) return;
  changes.set(doc, 0);
  const changed = (): void => void changes.set(doc, pageChanges(doc) + 1);
  doc.addEventListener('scroll', changed, { capture: true, passive: true });
  new MutationObserver((records) => {
    changed();
    const since = hostsOf.get(doc)?.since;
    if (!since || since.tooMany) return;
    for (const record of records)
      for (const node of record.addedNodes) if (node.nodeType === 1) since.added.push(node as Element);
    if (since.added.length <= MOST_ADDED) return;
    since.tooMany = true;
    since.added = [];
  }).observe(doc, { childList: true, subtree: true });
}

/** Forgets what is remembered about shadow roots; for tests, which build pages faster than any person does. */
export function forgetShadowHosts(root: ParentNode): void {
  hostsOf.delete(root);
}

/**
 * `root.querySelectorAll(selector)`, carried on into every open shadow root
 * below `root`. `oldest`: how old, in milliseconds, what is known of a
 * document's shadow roots may be.
 */
export function deepQueryAll(root: ParentNode, selector: string, oldest?: number): Element[] {
  // The engine keeps its list of a document's elements of one kind for as
  // long as the page does not change; a selector is looked for afresh.
  const out: Element[] =
    root.nodeType === 9 && /^[a-z]+$/.test(selector)
      ? [...(root as Document).getElementsByTagName(selector)]
      : [...root.querySelectorAll(selector)];
  // An element that is itself a shadow root's host may also be `root`.
  const own = (root as Element).shadowRoot;
  if (own) out.push(...deepQueryAll(own, selector));
  for (const el of shadowHosts(root, oldest)) {
    if (el.shadowRoot) out.push(...deepQueryAll(el.shadowRoot, selector));
  }
  return out;
}

/** `el.closest(selector)`, carried on out through shadow hosts. */
export function deepClosest(el: Element, selector: string): Element | null {
  for (let node: Element | null = el; node;) {
    const hit = node.closest(selector);
    if (hit) return hit;
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return null;
}

/** True when `inner` is `outer` or is drawn inside it, shadow roots included. */
export function deepContains(outer: Element, inner: Element): boolean {
  // One native check per shadow root on the way out, not one per ancestor:
  // this runs for every pair of candidates on every move.
  for (let node: Element | null = inner; node;) {
    if (outer.contains(node)) return true;
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

/**
 * What is on top at a point, inside open shadow roots too: the document
 * alone names only the outermost host. (A notice built as a web component
 * was a plain element to the document, and its dimming layer no layer at
 * all: test/fixtures/kidsnotice.html, 2026-12-15.)
 */
export function deepElementFromPoint(doc: Document, x: number, y: number): Element | null {
  let hit = doc.elementFromPoint(x, y);
  for (let i = 0; hit?.shadowRoot && i < 20; i++) {
    const inner = hit.shadowRoot.elementFromPoint(x, y);
    if (!inner || inner === hit) break;
    hit = inner;
  }
  return hit;
}

/** The element that really has keyboard focus, however many shadow roots deep. */
export function deepActiveElement(doc: Document): Element | null {
  let active: Element | null = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/**
 * A place in the frame that has the cursor, in the coordinates of the page
 * that holds the frame (`doc`). As it was given when no frame of `doc` has it.
 */
export function throughFrame(doc: Document, at: { top: number; bottom: number }): { top: number; bottom: number } {
  const frame = deepActiveElement(doc);
  if (frame?.localName !== 'iframe') return at;
  const el = frame as HTMLIFrameElement;
  const box = el.getBoundingClientRect();
  // A frame drawn larger or smaller than it is laid out: so is what is in it.
  const scale = el.offsetHeight > 0 ? box.height / el.offsetHeight : 1;
  const out = (y: number): number => box.top + (el.clientTop + y) * scale;
  return { top: out(at.top), bottom: out(at.bottom) };
}
