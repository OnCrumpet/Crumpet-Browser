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
    // The one box is named by what it is for just now (below).
    for (const input of document.querySelectorAll<HTMLInputElement>('input:not(#text)'))
      expect([input.id, !!input.labels?.[0]?.textContent?.trim()]).toEqual([input.id, true]);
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
  /** How the TV answers anything but a look, when not as it should. */
  let fault: 'none' | 'gone' | 'refused' | 'another' | 'slow';

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    vi.stubGlobal('TextEncoder', Encoder);
    // jsdom has none.
    Element.prototype.scrollIntoView = () => undefined;
    const key = newPhoneKey();
    location.hash = key;
    document.documentElement.innerHTML = phonePage().replace(/<script src[^>]*><\/script>/, '');
    view = { kind: 'none' };
    takes = true;
    heard = [];
    fault = 'none';
    vi.stubGlobal('fetch', (_to: string, init: { body: string }) => {
      const got = openPhoneMessage(key, init.body, () => 0)!;
      if (got.message.t !== 'look' && got.message.t !== 'hello') heard.push(got.message);
      const asks = got.message.t === 'look';
      const sealed = (n: number): string => sealPhoneAnswer(key, n, got.phone, { ok: asks || takes, view })!;
      if (!asks && fault === 'gone') return Promise.reject(new Error('no TV'));
      if (!asks && fault === 'refused') return Promise.resolve(new Response('', { status: 403 }));
      if (!asks && fault === 'another') return Promise.resolve(new Response(sealed(got.n - 1)));
      const wait = !asks && fault === 'slow' ? 3000 : 0;
      return new Promise((done) => setTimeout(() => done(new Response(sealed(got.n))), wait));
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
    expect(at<HTMLInputElement>('text').labels?.[0]?.textContent?.trim()).toBe('Text');
    await select(LOGIN);
    expect([showing(), at('box').textContent]).toEqual([['login', 'send'], 'shop.example']);
    // Where it is on the screen is measured in the real page (test/e2e/scenarios/phone.mjs).
    expect([at('remote').innerHTML, at('remote').hidden]).toEqual([remote, false]);
    expect([...document.querySelector('main')!.children].map((x) => x.id)).toEqual(['above', 'remote']);
  });
  it('keeps what was typed whenever the TV did not do it, or cannot be known to have', async () => {
    for (const how of ['gone', 'refused', 'another'] as const) {
      fault = how;
      await select(SEARCH);
      type('text', 'harbour');
      await submit('typing');
      expect([how, at<HTMLInputElement>('text').value, at('state').className]).toEqual([how, 'harbour', 'bad']);
      await select(LOGIN);
      type('user', 'me');
      type('password', 'made up');
      await submit('login');
      const held = ['user', 'password'].map((id) => at<HTMLInputElement>(id).value);
      expect([how, ...held, at('state').className]).toEqual([how, 'me', 'made up', 'bad']);
    }
    fault = 'none';
    takes = false;
    await select(LOGIN);
    await submit('login');
    expect([at<HTMLInputElement>('password').value, at('login-warn').hidden]).toEqual(['made up', false]);
  });
  it('sends once for two presses, and leaves what was typed while the TV was answering', async () => {
    fault = 'slow';
    await select(SEARCH);
    type('text', 'harbour');
    await submit('typing');
    await submit('typing');
    type('text', 'harbour lights');
    await vi.advanceTimersByTimeAsync(4000);
    expect(heard).toEqual([{ t: 'text', v: 'harbour', field: 4 }]);
    expect(at<HTMLInputElement>('text').value).toBe(' lights');
  });
  it('lets go of a password a minute after its own field was last showing, whatever shows since', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get');
    const PASSWORD: PhoneView = { kind: 'password', field: 1, label: 'Password', site: 'shop.example', digits: false };
    const held = (): string[] => ['text', 'user', 'password'].map((id) => at<HTMLInputElement>(id).value);
    await select(LOGIN);
    type('user', 'me');
    type('password', 'made up');
    at('show').click();
    await select(PASSWORD);
    expect(held()).toEqual(['', 'me', 'made up']);
    await vi.advanceTimersByTimeAsync(61_000);
    expect([...held(), at<HTMLInputElement>('password').type]).toEqual(['', '', '', 'password']);
    // Also with the phone's page put away.
    type('text', 'made up');
    await select({ kind: 'none' });
    expect(held()[0]).toBe('made up');
    hidden.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(held()).toEqual(['', '', '']);
    hidden.mockRestore();
  });
  it('lets go of it too when the page is put away with the sign-in still selected, and not when it is soon back', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get');
    const away = async (ms: number): Promise<void> => {
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(ms);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(61_000);
    };
    const PASSWORD: PhoneView = { kind: 'password', field: 1, label: 'Password', site: 'shop.example', digits: false };
    for (const [next, id] of [
      [LOGIN, 'password'],
      [PASSWORD, 'text'],
    ] as const) {
      await select(next);
      type(id, 'made up');
      await away(20_000);
      expect([id, at<HTMLInputElement>(id).value]).toEqual([id, 'made up']);
      await away(61_000);
      expect([id, at<HTMLInputElement>(id).value]).toEqual([id, '']);
    }
    hidden.mockRestore();
  });
  it('looks at the clock when it is back in front: a phone stops the timers of a page that is away', async () => {
    await select(LOGIN);
    type('password', 'made up');
    await select({ kind: 'none' });
    vi.setSystemTime(Date.now() + 120_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(at<HTMLInputElement>('password').value).toBe('');
  });
  it('drops a sign-in at once when a field of another site is selected, and a password in the plain box for a sign-in', async () => {
    await select(LOGIN);
    type('user', 'me');
    type('password', 'made up');
    await select(SEARCH);
    expect(['user', 'password'].map((id) => at<HTMLInputElement>(id).value)).toEqual(['', '']);
    await select({ kind: 'password', field: 1, label: 'Password', site: 'shop.example', digits: false });
    type('text', 'made up');
    await select(LOGIN);
    expect(at<HTMLInputElement>('text').value).toBe('');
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
    type('user', 'me');
    type('password', 'made up');
    await select({ ...LOGIN, field: 9, place: 'https://other.example', site: 'other.example' });
    expect(['user', 'password'].map((id) => at<HTMLInputElement>(id).value)).toEqual(['', '']);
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
  it('is the one the highlight is on when a cookie question has taken the cursor', () => {
    page('<input id="name" placeholder="Name" data-longboard-focus><div id="cookies" tabindex="0"></div>');
    at('cookies').focus();
    expect(phoneField(document)).toMatchObject({ label: 'Name' });
    page('<button data-longboard-focus>Go</button><div id="cookies" tabindex="0"></div>');
    at('cookies').focus();
    expect(phoneField(document)).toBeNull();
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
    const ask = { place: 'https://shop.example', id, user: 'me', password: 'made up', until: Date.now() + 700 };
    const now = (): string[] => ['email', 'secret'].map((x) => at<HTMLInputElement>(x).value);
    expect(phoneFill(document, 'https://other.example/login', ask)).toBe(false);
    expect(phoneFill(document, 'https://shop.example/login', { ...ask, id: id + 1 })).toBe(false);
    // A page that was busy reads it too late: the phone was told that nothing was filled in.
    expect(phoneFill(document, 'https://shop.example/login', { ...ask, until: Date.now() - 1 })).toBe(false);
    expect(now()).toEqual(['', '']);
    expect(phoneFill(document, 'https://shop.example/login', ask)).toBe(true);
    expect(now()).toEqual(['me', 'made up']);
    // The name alone leaves what is in the other field.
    expect(phoneFill(document, 'https://shop.example/login', { ...ask, user: 'you', password: '' })).toBe(true);
    expect(now()).toEqual(['you', 'made up']);
  });
});
