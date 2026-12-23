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
 */
const HOSTS_KEPT_MS = 1500;
const hostsOf = new WeakMap<ParentNode, { at: number; hosts: Element[] }>();
function shadowHosts(root: ParentNode): Element[] {
  const now = typeof performance === 'undefined' ? Date.now() : performance.now();
  const kept = hostsOf.get(root);
  if (kept && now - kept.at < HOSTS_KEPT_MS) return kept.hosts.filter((el) => el.isConnected);
  const hosts: Element[] = [];
  for (const el of root.querySelectorAll('*')) if (el.shadowRoot) hosts.push(el);
  hostsOf.set(root, { at: now, hosts });
  return hosts;
}

/** Forgets what is remembered about shadow roots; for tests, which build pages faster than any person does. */
export function forgetShadowHosts(root: ParentNode): void {
  hostsOf.delete(root);
}

/** `root.querySelectorAll(selector)`, carried on into every open shadow root below `root`. */
export function deepQueryAll(root: ParentNode, selector: string): Element[] {
  const out: Element[] = [...root.querySelectorAll(selector)];
  // An element that is itself a shadow root's host may also be `root`.
  const own = (root as Element).shadowRoot;
  if (own) out.push(...deepQueryAll(own, selector));
  for (const el of shadowHosts(root)) {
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
