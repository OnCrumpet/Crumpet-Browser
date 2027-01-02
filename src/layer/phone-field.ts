// What a phone that types for the TV is told of the page it types into: which
// field has the cursor, and whether it belongs to a sign-in form. And the
// filling of that form with what the phone sent. It runs in the isolated
// world of the page's preload, and in Crumpet Browser's own screens. Nothing
// here reads what is in a field.
import type { PhoneField } from '../shared/phone';
import { loginPlace } from '../shared/passwords';
import { fillLogin, findLogin, type LoginFields } from './logins';
import { isTextEntry } from './parts/core';
import { composedParent, deepActiveElement } from './spatial/deep';
import { FOCUS_ATTR } from './spatial/navigator';
import { isOnScreen, isVisible } from './spatial/visibility';
import { isSecretField } from '../shared/osk';

/** A number for each field that was told of, so that what is sent for one never goes into another. Made up, so a page loaded anew shares none. */
const numbers = new WeakMap<Element, number>();
const numberOf = (el: Element): number => {
  const known = numbers.get(el);
  if (known !== undefined) return known;
  const made = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
  numbers.set(el, made);
  return made;
};

/** What the page calls the field: the words a screen reader would say, or the grey words in it. */
function labelOf(el: Element): string {
  const by = (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? '')
    .join(' ');
  const labels = [...((el as HTMLInputElement).labels ?? [])].map((x) => x.textContent ?? '').join(' ');
  const tried = [by, el.getAttribute('aria-label'), labels, el.getAttribute('placeholder'), el.getAttribute('title')];
  return tried.map((text) => (text ?? '').replace(/\s+/g, ' ').trim()).find(Boolean) ?? '';
}

/**
 * Whether a person can see the field, or could by scrolling down to it. The
 * highlight's rules (isVisible) come first. This asks for more, since a
 * password put in a field nobody sees is worse than one not offered: a
 * wrapper folded to a pixel or two counts as closed, and so does a step that
 * has slid out sideways, off the window or out of the card that holds it.
 * Without a layout engine (the unit tests) nothing has a size, and all is seen.
 */
function seen(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  const page = el.ownerDocument;
  const root = page.documentElement.getBoundingClientRect();
  if (!view || (root.width === 0 && root.height === 0)) return true;
  // The map makes it look all the way up, not twelve levels.
  if (!isVisible(el, view, new Map())) return false;
  let { left, right, top, bottom } = el.getBoundingClientRect();
  const own = view.getComputedStyle(el).position;
  let pinned = own === 'fixed';
  let loose = own === 'absolute';
  // In a web component, what is really around a field is where the component puts it.
  const around = (node: Element): Element | null => node.assignedSlot ?? composedParent(node);
  // What is pinned to the window is not cut off by what is around it.
  for (let node = around(el); node && !pinned; node = around(node)) {
    // Clipping set on the page itself is the window's.
    if (node === page.body || node === page.documentElement) break;
    const style = view.getComputedStyle(node);
    // Nor is a panel laid over the page by what it does not hang from: a bar that clips, with its sign-in dropped down below it.
    const holds = style.position !== 'static' || style.transform !== 'none' || style.filter !== 'none';
    if (loose && !holds && style.contain === 'none') continue;
    loose = style.position === 'absolute';
    pinned = style.position === 'fixed';
    if (style.display === 'contents' || style.display === 'inline') continue;
    const cutsX = style.overflowX !== 'visible';
    const cutsY = style.overflowY !== 'visible';
    const box = node.getBoundingClientRect();
    if ((cutsX && box.width <= 2) || (cutsY && box.height <= 2)) return false;
    if (cutsX) {
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
      // Further down in a list that scrolls is still to be seen; above its start is not.
      if (bottom - box.top + node.scrollTop <= 0) return false;
      top = box.top;
      bottom = box.bottom;
    } else if (cutsY) {
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
    }
    if (right - left < 1 || bottom - top < 1) return false;
  }
  if (right <= 0 || left >= view.innerWidth) return false;
  // Nothing scrolls to what is pinned. Of the rest, only what is above the page's start is out of reach.
  if (pinned) return bottom > 0 && top < view.innerHeight;
  return bottom + Math.max(view.scrollY, page.body?.scrollTop ?? 0) > 0;
}

const onScreen = (el: Element): boolean => {
  const view = el.ownerDocument.defaultView;
  return !view || el.getBoundingClientRect().width === 0 || isOnScreen(el, view);
};

/**
 * The page's sign-in form, when it is surely one. findLogin takes the last
 * text field before the password for the name's; with the two in no form
 * together that may be the search box at the top of the page. And a password
 * being made is not one to sign in with. Nor is one that is not showing: one
 * step of a sign-in may hold the next one's password field already, whole but
 * inside a wrapper folded to no height (Netflix, 2027-01-01).
 */
function signIn(doc: Document): LoginFields | null {
  const found = findLogin(doc);
  if (!found || /new-password/i.test(found.pass.autocomplete) || !seen(found.pass)) return null;
  const { user, pass } = found;
  const sure =
    user &&
    user.type !== 'search' &&
    (pass.form !== null || /user|email|login/i.test(`${user.type} ${user.autocomplete} ${user.name} ${user.id}`));
  // The step before may still be in the page with its name field, out of sight: that one is not asked for, or written over.
  return { pass, user: sure && seen(user) ? user : null };
}

/**
 * The text field that is selected: the one with the cursor, or the one the
 * highlight is on when the page has given the cursor to something that is not
 * typed into. A cookie question that appears takes it so, and the person
 * still sees the box selected (Crunchyroll, 2027-01-01). Not one that the
 * page has since moved off the screen, as the first step of a sign-in is.
 */
export function selectedField(doc: Document): HTMLElement | null {
  const el = deepActiveElement(doc);
  if (isTextEntry(el)) return el as HTMLElement;
  // In a frame inside this one: that frame answers for itself.
  if (el?.tagName === 'IFRAME') return null;
  const lit = doc.querySelector<HTMLElement>(`[${FOCUS_ATTR}]`);
  return lit && isTextEntry(lit) && seen(lit) && onScreen(lit) ? lit : null;
}

/** The selected field as a phone is told of it, or null when none is. */
export function phoneField(doc: Document): PhoneField | null {
  const el = selectedField(doc);
  if (!el) return null;
  const type = (el.getAttribute('type') ?? '').toLowerCase();
  const auto = (el.getAttribute('autocomplete') ?? '').toLowerCase();
  const name = `${el.getAttribute('name') ?? ''} ${el.id}`;
  const secret = isSecretField(type, auto, name);
  // Also one whose words the page is showing for now.
  const password = type === 'password' || /passw/i.test(`${auto} ${name}`);
  const form = signIn(doc);
  const wants = `${type} ${el.getAttribute('inputmode') ?? ''}`.toLowerCase();
  return {
    id: numberOf(el),
    label: labelOf(el).slice(0, 60),
    password,
    code: !password && (auto.includes('one-time-code') || (secret && !auto.includes('cc-'))),
    user: type === 'email' || /(^|\s)(username|email)(\s|$)/.test(auto),
    digits: /numeric|number|decimal|tel/.test(wants),
    // Only while the cursor is in the form: many pages have a small one at the top that nobody asked for.
    login:
      form && (el === form.pass || el === form.user) ? { id: numberOf(form.pass), user: form.user !== null } : null,
  };
}

/**
 * Fills the sign-in form the phone was told of. `place` and `id` are what it
 * was told: with another site or another form here now, nothing is filled.
 * Nor after `until`: the phone has been told by then that it was not.
 */
export function phoneFill(
  doc: Document,
  address: string,
  asked: { place: string; id: number; user: string; password: string; until: number },
): boolean {
  if (Date.now() > asked.until) return false;
  const form = signIn(doc);
  if (!form || (asked.user && !form.user) || loginPlace(address) !== asked.place || numbers.get(form.pass) !== asked.id)
    return false;
  return fillLogin(doc, asked.user, asked.password);
}
