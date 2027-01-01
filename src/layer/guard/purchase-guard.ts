// Automation safety net (Hard rule 11). When the app is being driven by a
// test harness or an AI agent, no click may reach a control that could spend
// money or start a subscription. Ordinary users are never affected: this is
// only installed in automation mode. It errs toward blocking, and must never
// be weakened to get a test through.
import { deepClosest } from '../spatial/deep';

/**
 * Account matters an agent or script has no business in: leaving the account,
 * or changing who is on it. The words are here so the guard does not rest on
 * the site keeping its markup.
 */
const ACCOUNT_WORDS =
  /\b(log ?out|sign ?out|(add|edit|delete|manage) profiles?|account( settings)?|billing|payment (method|details)|cancel (subscription|membership|plan))\b/i;

/** Words on a control that buys, rents, subscribes or signs up. */
const SPEND_WORDS =
  /\b(buy|rent|rentals?|purchase|pre-?order|subscribe|subscription|free trial|start (your )?trial|try (it |for )?free|join (prime|now|today|free)|sign[- ]?up|register|get started|upgrade|(go )?ad[- ]free|add to (cart|basket)|place (your )?order|order now|pay|checkout|1-click)\b/i;
/** A price on a button: "$3.99", "€ 5", "3,99 €". */
const PRICE = /[$£€¥]\s?\d|\d\s?[$£€¥]/;
/** What counts as a control in its own right, whatever is inside it. */
const CONTROL =
  'a, button, [role="button"], [role="link"], input[type="submit"], input[type="button"], input[type="image"]';

/**
 * URL fragments that indicate a payment or sign-up flow. A heuristic, not
 * something confirmed on any one site. Not "offers" (see DECISIONS.md,
 * 2026-11-21): one service's signed-out front page lives at such an
 * address, and looking at a page of offers spends nothing. The buttons on
 * it are still never pressed (SPEND_WORDS, PRICE), and where they lead is
 * still never opened (the rest of this list).
 */
const SPEND_URL = /(checkout|\/buy\b|\/gp\/buy|purchase|signup|sign-up|subscribe|payment)/i;
/** The same for the first part of a host name: checkout.example.com. */
const SPEND_HOST = /^(checkout|pay|payments?|billing|buy|subscribe|signup)\./i;

/** True when an address looks like part of paying or signing up. One that cannot be read counts as one. */
export function looksLikeSpendUrl(url: string): boolean {
  try {
    const u = new URL(url, 'https://invalid.example');
    return SPEND_URL.test(u.pathname + u.search) || SPEND_HOST.test(u.hostname);
  } catch {
    return true; // Unparseable target: refuse rather than guess.
  }
}

/** Outside a real control, longer text than this means a container was reached, not a button. */
const BUTTON_WORDS = 80;
/** As much of a component's words as is read: enough to know them for a button's or for a page's. */
const MOST_WORDS = 2000;

/**
 * The words drawn inside `node`, web components included. A component keeps
 * its button in a shadow root of its own and the words outside it, handed in
 * through a slot: the button by itself then says nothing at all.
 */
function drawnWords(node: Node, out: string[] = [], left = { words: MOST_WORDS }): string[] {
  if (left.words <= 0) return out;
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.nodeValue ?? '').trim();
    left.words -= text.length;
    if (text) out.push(text);
    return out;
  }
  let inside: Iterable<Node> = node.childNodes;
  if (node instanceof Element) {
    if (node.matches('script, style, template')) return out;
    const name = node.getAttribute('aria-label') ?? node.getAttribute('alt');
    if (name) out.push(name);
    if (node instanceof HTMLSlotElement) {
      const given = node.assignedNodes({ flatten: true });
      if (given.length) inside = given;
    } else if (node.shadowRoot) inside = node.shadowRoot.childNodes;
  }
  for (const child of inside) drawnWords(child, out, left);
  return out;
}

/** The names a control or a component is given in its attributes, and the words of the elements that label it. */
function names(el: Element): string[] {
  const root = el.getRootNode();
  const labels = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean).slice(0, 8);
  return [
    ...['aria-label', 'title', 'label', 'value', 'alt'].map((name) => el.getAttribute(name) ?? ''),
    ...labels.map((id) =>
      root instanceof Document || root instanceof ShadowRoot ? (root.getElementById(id)?.textContent ?? '') : '',
    ),
  ];
}

const oneLine = (parts: readonly string[]): string => parts.join(' ').replace(/\s+/g, ' ').trim();

/**
 * What the web components round a control say, innermost first: a component
 * that is itself the button carries the name. One with other controls in it,
 * or with more words than a button has, is a part of the page, and it and
 * what is round it say nothing about this one.
 */
function wrapperWords(control: Element): string[] {
  const out: string[] = [];
  for (let root = control.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
    const drawn = oneLine(drawnWords(root.host));
    if (drawn.length > BUTTON_WORDS || root.querySelectorAll(CONTROL).length > 1) break;
    out.push(drawn, oneLine(names(root.host)));
  }
  return out;
}

/**
 * Whether something that is no control by itself can be a button all the
 * same: a component with one inside. The page's body, which the keys go to
 * while nothing has the cursor, or a box of several is not one.
 */
function mayBeOneButton(el: Element): boolean {
  if (el === el.ownerDocument.body || el === el.ownerDocument.documentElement) return false;
  return el.querySelectorAll(CONTROL).length + (el.shadowRoot?.querySelectorAll(CONTROL).length ?? 0) <= 1;
}

/** Everything a control says about itself in the page's own tree: its words, and the names given to it and to the pictures in it. */
function describe(el: Element): string {
  const parts = [
    el.textContent ?? '',
    el.getAttribute('aria-label') ?? '',
    el.getAttribute('title') ?? '',
    el.getAttribute('value') ?? '',
    el.getAttribute('alt') ?? '',
    // A button that is only a picture says what it is in the picture's description.
    ...[...el.querySelectorAll('img[alt], svg[aria-label], [aria-label]')]
      .slice(0, 8)
      .map((n) => n.getAttribute('alt') ?? n.getAttribute('aria-label') ?? ''),
  ];
  return oneLine(parts);
}

/** True when pressing `control` would send the form it is in. */
function submits(control: Element): boolean {
  const type = (control.getAttribute('type') ?? '').toLowerCase();
  if (control.matches('input')) return type === 'submit' || type === 'image';
  return control.matches('button') && type !== 'button' && type !== 'reset';
}

/**
 * True when activating `target` could plausibly spend money. Errs toward
 * blocking. `pageUrl` is the address of the page the control is on: a form
 * that names nowhere to go sends to its own page. Looks out through shadow
 * roots, so a button inside a web component is judged as the button it is.
 */
export function isSpendControl(target: Element, extraSelectors: readonly string[] = [], pageUrl = ''): boolean {
  const found = deepClosest(target, CONTROL);
  const control = found ?? target;
  for (const sel of extraSelectors) {
    try {
      if (deepClosest(control, sel)) return true;
    } catch {
      // A selector this browser cannot parse names nothing.
    }
  }
  const spends = (text: string): boolean =>
    SPEND_WORDS.test(text) || ACCOUNT_WORDS.test(text) || (text.length <= BUTTON_WORDS && PRICE.test(text));
  // Each on its own: put together they would be longer than a button's words.
  const drawn = found || mayBeOneButton(control) ? oneLine(drawnWords(control)) : '';
  for (const text of [describe(control), drawn, oneLine(names(control))])
    if ((found || text.length <= BUTTON_WORDS) && spends(text)) return true;
  if (wrapperWords(control).some(spends)) return true;
  const href = control.getAttribute('href');
  if (href && looksLikeSpendUrl(href)) return true;
  const form = deepClosest(control, 'form');
  if (form && (submits(control) || form.hasAttribute('action'))) {
    if (looksLikeSpendUrl(form.getAttribute('action') || pageUrl)) return true;
  }
  return false;
}

/**
 * Stops every click, press of Enter or Space, and form submission that
 * isSpendControl refuses, before the page hears of it. `onBlocked` is told
 * each time. Returns the function that takes the guard away.
 */
export function installPurchaseGuard(
  doc: Document,
  extraSelectors: readonly string[],
  onBlocked: (el: Element) => void,
): () => void {
  const here = (): string => doc.defaultView?.location.href ?? '';
  const handler = (e: Event): void => {
    // Seen from the window, something inside a web component looks like the
    // component itself; the path says what was really pressed.
    const first = typeof e.composedPath === 'function' ? e.composedPath()[0] : null;
    const t = first instanceof Element ? first : e.target;
    if (!(t instanceof Element)) return;
    if (isSpendControl(t, extraSelectors, here())) {
      e.preventDefault();
      e.stopImmediatePropagation();
      onBlocked(t);
    }
  };
  const submit = (e: Event): void => {
    const form = e.target;
    if (form instanceof HTMLFormElement && looksLikeSpendUrl(form.getAttribute('action') || here())) {
      e.preventDefault();
      e.stopImmediatePropagation();
      onBlocked(form);
    }
  };
  // Capture phase on the window, so this runs before any handler of the page's.
  const view = doc.defaultView;
  const events = ['click', 'pointerdown', 'mousedown', 'mouseup', 'pointerup', 'keydown'] as const;
  const keyFilter = (e: Event): void => {
    if (e.type === 'keydown') {
      const k = (e as KeyboardEvent).key;
      if (k !== 'Enter' && k !== ' ') return;
    }
    handler(e);
  };
  for (const name of events) view?.addEventListener(name, keyFilter, true);
  view?.addEventListener('submit', submit, true);
  return () => {
    for (const name of events) view?.removeEventListener(name, keyFilter, true);
    view?.removeEventListener('submit', submit, true);
  };
}
