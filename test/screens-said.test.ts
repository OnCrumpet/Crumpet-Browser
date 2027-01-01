// @vitest-environment jsdom
// What Crumpet Browser's own screens say to someone who listens to them. The
// screens are drawn as they are in the app, with nothing on the other end.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chromeStateFor } from '../src/android/screens/decide';
import { render } from '../src/chrome/screens/render';
import { pinKey } from '../src/chrome/screens/panels';
import { sureApp } from '../src/chrome/screens/settings/rows';
import { ui } from '../src/chrome/screens/ui';
import { row } from '../src/chrome/parts';
import type { ChromeState } from '../src/shared/chrome';

const { sent } = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock('electron', () => ({
  ipcRenderer: {
    sendSync: () => ({ options: {}, profile: null }),
    send: (_channel: string, msg: unknown) => sent.push(msg),
    on: () => undefined,
  },
}));

const base = chromeStateFor({
  surface: 'home',
  panel: null,
  page: null,
  recents: [],
  saved: [],
  notOffered: [],
  version: '1.2.3',
  upright: false,
});
/** Draws the screens as the desktop's shell would have them, with this much changed. */
function draw(over: Partial<ChromeState>): void {
  const { shell: _android, ...desktop } = base;
  ui.state = { ...desktop, ...over };
  render();
}
/** The words an element is described by, as a screen reader puts them together. */
const described = (el: Element | null): string =>
  (el?.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim();
const at = (id: string): HTMLElement => document.getElementById(id)!;

beforeEach(() => {
  document.body.replaceChildren();
  ui.pinDigits = '';
  sent.length = 0;
});

describe('a question', () => {
  it('is described by what is asked and which site asks', () => {
    draw({
      surface: 'page',
      panel: 'prompt',
      prompt: { what: 'permission', site: 'example.org', wants: 'use the camera' },
    });
    expect(described(at('panel'))).toMatch(/^example\.org wants to use the camera\. /);
  });
  it('and by its warnings', () => {
    draw({
      surface: 'page',
      panel: 'prompt',
      prompt: { what: 'extension', name: 'Made up', version: '1', can: ['Read pages'], cannot: ['No side panel'] },
    });
    expect(described(at('panel'))).toMatch(/Made up.*Read pages.*No side panel.*Add it only if you trust/);
  });
});

describe('a row', () => {
  it('is described by the line under its label', () => {
    document.body.append(row('a', 'Suggest', () => undefined, { on: true, sub: 'Sends the words you type' }));
    expect([at('a').getAttribute('aria-label'), described(at('a'))]).toEqual([
      'Suggest: on',
      'Sends the words you type',
    ]);
  });
  it('but not twice, when its name says that line already', () => {
    document.body.append(
      row('a', 'A page', () => undefined, {
        sub: 'Private · example.org · In front now',
        say: 'Private: A page (example.org): in front now',
      }),
    );
    expect(at('a').hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('Home and the panel over it', () => {
  it('takes Home out of use while a panel is open, and names the screen', () => {
    draw({ panel: 'menu' });
    expect([at('home').inert, document.title]).toEqual([true, 'Menu: Crumpet Browser']);
    draw({ panel: 'about' });
    expect(document.title).toBe('Crumpet Browser');
    draw({ panel: null });
    expect([at('home').inert, document.title]).toEqual([undefined, 'Crumpet Browser']);
  });
  it('marks the day as written in the system’s language', () => {
    draw({ panel: null });
    expect(document.querySelector<HTMLElement>('#clock small')!.lang).toBe(
      new Intl.DateTimeFormat().resolvedOptions().locale,
    );
  });
});

describe('the PIN screen', () => {
  it('says how many digits are in, in words that stay in place and never the digits', () => {
    draw({ panel: 'pin', pin: { title: 'Enter the PIN', note: '', waitSeconds: 0 } });
    const said = at('pin-said');
    pinKey('7');
    pinKey('9');
    expect(at('pin-said')).toBe(said);
    expect(said.textContent).toBe('2 of 4 digits entered');
    expect(document.querySelectorAll('#pin-dots i.in')).toHaveLength(2);
    expect(at('pin-dots').textContent).not.toMatch(/[79]/);
  });
  it('gives a long wait in minutes', () => {
    draw({ panel: 'pin', pin: { title: 'Enter the PIN', note: '', waitSeconds: 1800 } });
    expect(at('pin-wait').textContent).toBe('Too many wrong tries. Wait 30 minutes before trying again.');
  });
});

describe('removing an app', () => {
  const app = (ownSession: boolean) => ({ id: 'a', name: 'Films', site: 'films.example', icon: null, ownSession });
  const page = chromeStateFor({
    surface: 'page',
    panel: null,
    page: {
      url: 'https://films.example/',
      title: 'Films',
      canGoBack: false,
      canGoForward: false,
      loading: false,
      failed: false,
    },
    recents: [],
    saved: [],
    notOffered: [],
    version: '1.2.3',
    upright: false,
  }).page;
  it('says that its sign-ins go too, only when it has its own, on Home and beside its site', () => {
    for (const [own, words] of [
      [true, 'Press again to remove "Films" and its sign-ins'],
      [false, 'Press again to remove "Films"'],
    ] as const) {
      const again = (id: string): string | null => {
        ui.confirming = id;
        render();
        return at(id).textContent;
      };
      draw({ surface: 'home', panel: 'menu', home: { ...base.home, apps: [app(own)] } });
      ui.menuFor = { kind: 'app', id: 'a', name: 'Films', ownSession: own };
      expect(again('menu-remove-tile')).toBe(words);
      ui.menuFor = null;
      draw({ surface: 'page', panel: 'menu', page: { ...page!, app: app(own) } });
      expect(again('menu-remove-app')).toBe(words);
      expect(sureApp('x', app(own), () => undefined).textContent).not.toContain('Press again');
      ui.confirming = null;
    }
  });
});

describe("Crumpet Browser's controls over videos, in the menu", () => {
  const { page } = chromeStateFor({
    surface: 'page',
    panel: null,
    page: {
      url: 'https://films.example/',
      title: 'Films',
      canGoBack: false,
      canGoForward: false,
      loading: false,
      failed: false,
    },
    recents: [],
    saved: [],
    notOffered: [],
    version: '1.2.3',
    upright: false,
  });
  const menu = (playerBar: { on: boolean; video: boolean } | null): void =>
    draw({ surface: 'page', panel: 'menu', page: { ...page!, playerBar } });
  it('has the switch on its first page once a video has played, and says what it does', () => {
    menu({ on: true, video: true });
    expect([at('menu-player-bar').getAttribute('aria-label'), described(at('menu-player-bar'))]).toEqual([
      "Crumpet Browser's video controls: on",
      'Off brings back the ones this site has',
    ]);
    at('menu-player-bar').click();
    expect(sent).toContainEqual({ kind: 'menu', action: 'playerBar' });
    menu({ on: false, video: true });
    expect(described(at('menu-player-bar'))).toBe("Off: this site's own controls");
  });
  it('not before that, nor on a site with a version for TVs', () => {
    menu({ on: true, video: false });
    expect(document.getElementById('menu-player-bar')).toBeNull();
    menu(null);
    expect(document.getElementById('menu-player-bar')).toBeNull();
  });
});
