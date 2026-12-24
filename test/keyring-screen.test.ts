// @vitest-environment jsdom
// The keyring's screen as someone who listens to it hears it. Drawn by its own code, with made-up
// states: no keyring is asked and nothing is typed.
import { beforeAll, expect, it, vi } from 'vitest';
import type { KeyringAsk } from '../src/shared/keyrings';

const { heard } = vi.hoisted(() => ({ heard: new Map<string, (event: unknown, arg: unknown) => void>() }));
const first: KeyringAsk = { kind: 'gnome', making: false, busy: false, waiting: false, problem: null };
vi.mock('electron', () => ({
  ipcRenderer: {
    sendSync: () => ({ options: {}, profile: null, ask: first }),
    send: () => undefined,
    on: (channel: string, does: (event: unknown, arg: unknown) => void) => heard.set(channel, does),
  },
}));

let overlay: ShadowRoot;
beforeAll(async () => {
  Element.prototype.scrollIntoView = () => undefined;
  window.scrollTo = () => undefined;
  Object.assign(navigator, { getGamepads: () => [] });
  const attach = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (this: Element, init) {
    return (overlay = attach.call(this, init));
  });
  await import('../src/keyring/index');
  document.dispatchEvent(new Event('DOMContentLoaded'));
});

const panel = (): HTMLElement => document.getElementById('panel')!;
const named = (what: string): string =>
  document.getElementById(panel().getAttribute(what) ?? '')?.textContent?.trim() ?? '';
const now = (ask: Partial<KeyringAsk>): void => heard.get('longboard:keyring-ask')!(null, { ...first, ...ask });

it('has the name and the reason of what it asks for', () => {
  now({});
  expect(named('aria-labelledby')).toMatch(/ is locked$/);
  expect(named('aria-describedby')).toMatch(/Enter its password to carry on\.$/);
  expect(document.querySelector('[role=alert]')).toBeNull();
});

it('says that the password was wrong as it comes up', () => {
  now({ problem: 'That is not its password. Try again.' });
  expect(document.querySelector('[role=alert]')?.textContent).toBe('That is not its password. Try again.');
});

it('says that it is asking, while nothing on it can be chosen', () => {
  now({ busy: true });
  expect(overlay.querySelector('.said')?.textContent).toBe('One moment');
  now({});
  expect(overlay.querySelector('.said')?.textContent).toBe('');
});

it('names the page of Settings that has the switch', () => {
  now({});
  expect(panel().textContent).toContain('under Privacy and site data');
  now({ waiting: true });
  expect(panel().textContent).toContain('under Privacy and site data');
});
