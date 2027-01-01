// What a phone that types for the TV is told of the page it types into: which
// field has the cursor, and whether it belongs to a sign-in form. And the
// filling of that form with what the phone sent. It runs in the isolated
// world of the page's preload, and in Crumpet Browser's own screens. Nothing
// here reads what is in a field.
import type { PhoneField } from '../shared/phone';
import { loginPlace } from '../shared/passwords';
import { fillLogin, findLogin, type LoginFields } from './logins';
import { isTextEntry } from './parts/core';
import { deepActiveElement } from './spatial/deep';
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
 * The page's sign-in form, when it is surely one. findLogin takes the last
 * text field before the password for the name's; with the two in no form
 * together that may be the search box at the top of the page. And a password
 * being made is not one to sign in with.
 */
function signIn(doc: Document): LoginFields | null {
  const found = findLogin(doc);
  if (!found || /new-password/i.test(found.pass.autocomplete)) return null;
  const { user, pass } = found;
  const sure =
    user &&
    user.type !== 'search' &&
    (pass.form !== null || /user|email|login/i.test(`${user.type} ${user.autocomplete} ${user.name} ${user.id}`));
  return { pass, user: sure ? user : null };
}

/** The field with the cursor as a phone is told of it, or null when no text field has it. */
export function phoneField(doc: Document): PhoneField | null {
  const el = deepActiveElement(doc);
  if (!el || !isTextEntry(el)) return null;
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
