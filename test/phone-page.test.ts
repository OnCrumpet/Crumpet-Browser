// @vitest-environment jsdom
// The phone's page as it runs, against a made-up TV; and what a page tells of
// the field that is selected, and takes for it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { phoneField, phoneFill } from '../src/layer/phone-field';
import {
  newPhoneKey,
  openPhoneMessage,
  phonePage,
  sealPhoneAnswer,
  type PhoneMessage,
  type PhoneView,
} from '../src/shared/phone';

// jsdom's own makes arrays of another realm, which the sealing does not take.
class Encoder {
  encode(text: string): Uint8Array {
    return Uint8Array.from(Buffer.from(text));
  }
}

const at = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

describe('the page a phone is given', () => {
  it('says how the connection is to a screen reader, and names every field and button', () => {
    expect(phonePage()).toMatch(/<p id="state" class="wait" role="status">/);
    document.documentElement.innerHTML = phonePage();
    for (const input of document.querySelectorAll('input'))
      expect((input.labels?.[0]?.textContent ?? '').trim() || input.id).not.toBe('password');
    for (const button of document.querySelectorAll('button'))
      expect(button.getAttribute('aria-label') ?? button.textContent?.trim()).toBeTruthy();
  });

  it('asks a password app for a name and a password by the names such apps know', () => {
    document.documentElement.innerHTML = phonePage();
    const how = (id: string): unknown[] => {
      const el = document.getElementById(id) as HTMLInputElement;
      return [el.type, el.getAttribute('autocomplete')];
    };
    expect([how('user'), how('password')]).toEqual([
      ['text', 'username'],
      ['password', 'current-password'],
    ]);
  });
});

describe("the phone's page", () => {
  const SEARCH: PhoneView = { kind: 'text', field: 4, label: 'Search', site: 'films.example', digits: false };
  const LOGIN: PhoneView = {
    kind: 'login',
    field: 8,
    place: 'https://shop.example',
    site: 'shop.example',
    user: true,
  };
  let view: PhoneView;
  let takes: boolean;
  let heard: PhoneMessage[];

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    vi.stubGlobal('TextEncoder', Encoder);
    const key = newPhoneKey();
    location.hash = key;
    document.documentElement.innerHTML = phonePage().replace(/<script src[^>]*><\/script>/, '');
    view = { kind: 'none' };
    takes = true;
    heard = [];
    vi.stubGlobal('fetch', (_to: string, init: { body: string }) => {
      const got = openPhoneMessage(key, init.body, () => 0)!;
      if (got.message.t !== 'look' && got.message.t !== 'hello') heard.push(got.message);
      const ok = takes || got.message.t === 'look';
      return Promise.resolve(new Response(sealPhoneAnswer(key, got.n, got.phone, { ok, view })));
    });
    await import('../src/phone/index');
    await vi.advanceTimersByTimeAsync(100);
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const select = async (next: PhoneView): Promise<void> => {
    view = next;
    await vi.advanceTimersByTimeAsync(2000);
  };
  const type = (id: string, value: string): void => {
    at<HTMLInputElement>(id).value = value;
    at(id).dispatchEvent(new Event('input', { bubbles: true }));
  };
  const submit = async (id: string): Promise<void> => {
    at(id).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(50);
  };
  const showing = (): string[] => ['typing', 'login', 'edit', 'warn', 'send'].filter((id) => !at(id).hidden);

  it('shows what is selected on the TV, and the remote in the same place every time', async () => {
    const remote = at('remote').innerHTML;
    expect([showing(), at('box').textContent]).toEqual([['typing'], 'Use the remote']);
    await select(SEARCH);
    expect([showing(), at('box').textContent]).toEqual([['typing', 'edit', 'send'], 'Search on films.example']);
    await select(LOGIN);
    expect([showing(), at('box').textContent]).toEqual([['login', 'send'], 'shop.example']);
    expect(at('remote').innerHTML).toBe(remote);
  });
  it('sends text for the box it named, and empties its own only once the TV took it', async () => {
    await select(SEARCH);
    type('text', 'harbour lights');
    takes = false;
    await submit('typing');
    expect([at<HTMLInputElement>('text').value, at('warn').hidden]).toEqual(['harbour lights', false]);
    takes = true;
    await submit('typing');
    expect([at<HTMLInputElement>('text').value, at('warn').hidden]).toEqual(['', true]);
    expect(at('state').textContent).toContain('Sent to the TV');
    expect(heard.at(-1)).toEqual({ t: 'text', v: 'harbour lights', field: 4 });
  });
  it('is for searching again once the text was sent and nothing is selected', async () => {
    await select({ ...SEARCH, kind: 'password' });
    type('text', 'made up');
    await submit('typing');
    await select({ kind: 'none' });
    type('text', 'films');
    expect([showing(), at<HTMLInputElement>('text').type]).toEqual([['typing', 'send'], 'text']);
    takes = false;
    await submit('typing');
    expect(at('warn').textContent).toMatch(/did not open it/);
    expect(heard.at(-1)).toEqual({ t: 'open', v: 'films' });
  });
  it('leaves no password behind when the page is left', async () => {
    await select({ ...SEARCH, kind: 'password' });
    type('text', 'made up');
    await select({ kind: 'none' });
    type('user', 'me');
    type('password', 'made up');
    window.dispatchEvent(new Event('pagehide'));
    expect(['text', 'user', 'password'].map((id) => at<HTMLInputElement>(id).value)).toEqual(['', '', '']);
  });
  it('sends a name without a password, and brings number keys up only for a field that asks for them', async () => {
    await select(LOGIN);
    type('user', 'me');
    await submit('login');
    expect(heard.at(-1)).toMatchObject({ t: 'login', user: 'me', password: '' });
    await select({ ...SEARCH, kind: 'code' });
    expect(at<HTMLInputElement>('text').inputMode).toBe('text');
    await select({ ...SEARCH, kind: 'code', digits: true });
    expect(at<HTMLInputElement>('text').inputMode).toBe('numeric');
  });
  it('keeps the text when the box is no longer selected, and does not open it as an address', async () => {
    await select(SEARCH);
    type('text', 'harbour');
    await select({ kind: 'none' });
    expect([at<HTMLInputElement>('text').value, showing()]).toEqual(['harbour', ['typing', 'warn']]);
    await submit('typing');
    expect(heard).toEqual([]);
    // Emptied, the box is for searching.
    type('text', '');
    type('text', 'films');
    await submit('typing');
    expect(heard).toEqual([{ t: 'open', v: 'films' }]);
  });
  it('sends a sign-in for the site it named, and forgets it', async () => {
    await select(LOGIN);
    type('user', ' someone@example.test ');
    type('password', 'made up');
    await submit('login');
    expect(heard).toEqual([
      { t: 'login', user: 'someone@example.test', password: 'made up', field: 8, place: 'https://shop.example' },
    ]);
    expect([at<HTMLInputElement>('user').value, at<HTMLInputElement>('password').value]).toEqual(['', '']);
  });
  it('never offers a password typed for one site to another, nor keeps one that is not showing', async () => {
    await select(LOGIN);
    type('password', 'made up');
    await select({ ...LOGIN, field: 9, place: 'https://other.example', site: 'other.example' });
    expect(at<HTMLInputElement>('password').value).toBe('');
    type('password', 'made up');
    await select({ kind: 'none' });
    expect(at<HTMLInputElement>('password').value).toBe('made up');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(at<HTMLInputElement>('password').value).toBe('');
  });
  it('drops a password typed into the plain box as soon as another box is selected', async () => {
    await select({ kind: 'password', field: 1, label: 'Password', site: 'shop.example', digits: false });
    expect(at<HTMLInputElement>('text').type).toBe('password');
    type('text', 'made up');
    await select(SEARCH);
    expect([at<HTMLInputElement>('text').value, at<HTMLInputElement>('text').type]).toEqual(['', 'text']);
  });
  it('does so too when nothing was selected in between', async () => {
    await select({ kind: 'password', field: 1, label: 'Password', site: 'shop.example', digits: false });
    type('text', 'made up');
    await select({ kind: 'none' });
    await select(SEARCH);
    expect(at<HTMLInputElement>('text').value).toBe('');
  });
});

describe('the field a page tells of', () => {
  const page = (html: string): void => {
    document.body.innerHTML = html;
  };
  const FORM =
    '<input id="find" placeholder="Find"><form><label>Email <input id="email" type="email"></label><input id="secret" type="password"></form>';
  it('goes by its label, its kind and its form, and never by what is in it', () => {
    page(FORM);
    expect(phoneField(document)).toBeNull();
    at('find').focus();
    expect(phoneField(document)).toMatchObject({ label: 'Find', user: false, login: null });
    at<HTMLInputElement>('email').value = 'someone@example.test';
    at('email').focus();
    const email = phoneField(document)!;
    expect(email).toMatchObject({ label: 'Email', user: true, login: { user: true } });
    expect(JSON.stringify(email)).not.toContain('someone');
    at('secret').focus();
    // The same form, whichever of its fields has the cursor.
    expect(phoneField(document)?.login).toEqual(email.login);
  });
  it('knows a one-time code', () => {
    page('<input id="a" autocomplete="one-time-code"><input id="b" name="verification_code"><input id="c" name="zip">');
    const code = (id: string): boolean => {
      at(id).focus();
      return phoneField(document)!.code;
    };
    expect([code('a'), code('b'), code('c')]).toEqual([true, true, false]);
  });
  it('does not take a shown password for a code, nor a search box for a name', () => {
    page('<input id="a" name="password" type="text">');
    at('a').focus();
    expect(phoneField(document)).toMatchObject({ password: true, code: false, digits: false });
    page('<input id="find"><input id="secret" type="password">');
    at('find').focus();
    expect(phoneField(document)?.login).toBeNull();
    at('secret').focus();
    expect(phoneField(document)?.login).toMatchObject({ user: false });
    page('<form><input id="a" type="email"><input type="password" autocomplete="new-password"></form>');
    at('a').focus();
    expect(phoneField(document)?.login).toBeNull();
  });
  it('fills the form that was told of, at the site that was told of, and no other', () => {
    page(FORM);
    at('email').focus();
    const id = phoneField(document)!.login!.id;
    const ask = { place: 'https://shop.example', id, user: 'me', password: 'made up' };
    const now = (): string[] => ['email', 'secret'].map((x) => at<HTMLInputElement>(x).value);
    expect(phoneFill(document, 'https://other.example/login', ask)).toBe(false);
    expect(phoneFill(document, 'https://shop.example/login', { ...ask, id: id + 1 })).toBe(false);
    expect(now()).toEqual(['', '']);
    expect(phoneFill(document, 'https://shop.example/login', ask)).toBe(true);
    expect(now()).toEqual(['me', 'made up']);
    // The name alone leaves what is in the other field.
    expect(phoneFill(document, 'https://shop.example/login', { ...ask, user: 'you', password: '' })).toBe(true);
    expect(now()).toEqual(['you', 'made up']);
  });
});
