// Home: the address field with its suggestions, the clock, and the tiles.
import { siteName } from '../../shared/address';
import { offers, type ChromeState } from '../../shared/chrome';
import { PRODUCT } from '../../shared/product';
import { type Suggestion } from '../../shared/suggest';
import { badge, button, el, icon, logo, note, systemsWords, type IconName, titled } from '../parts';
import { render } from './render';
import { tell, ui } from './ui';
import { l, ln } from '../../shared/i18n';

/** The tile with the highlight on Home, worked out from the id of the button drawn for it. */
export function focusedTile(s: ChromeState): typeof ui.menuFor {
  const id = document.querySelector('[data-longboard-focus]')?.id ?? '';
  const m = /^(tile|app|saved|starter)-(\d+)$/.exec(id);
  if (!m) return null;
  if (m[1] === 'saved') {
    const p = s.home.saved[Number(m[2])];
    return p ? { kind: 'saved', url: p.url, name: p.title || siteName(p.url) } : null;
  }
  if (m[1] === 'starter') {
    const st = s.home.starters[Number(m[2])];
    return st ? { kind: 'starter', url: st.url, name: st.name } : null;
  }
  if (m[1] === 'tile') {
    const r = s.home.recents[Number(m[2])];
    return r ? { kind: 'recent', url: r.url, name: siteName(r.url) } : null;
  }
  const a = s.home.apps[Number(m[2])];
  return a ? { kind: 'app', id: a.id, name: a.name, ownSession: a.ownSession } : null;
}

const searchWords = (): string => l('Search or enter an address');

/** A field for an address or search words; Enter opens what was typed. */
export function addressField(id: string): HTMLInputElement {
  const input = el('input', { id });
  input.type = 'text';
  input.placeholder = searchWords();
  input.setAttribute('aria-label', searchWords());
  input.setAttribute('enterkeyhint', 'go');
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    ui.typing = false;
    input.blur();
    tell({ kind: 'open', input: text });
  });
  // Places the person already knows that match what has been typed so far, offered under the field.
  input.addEventListener('input', () => tell({ kind: 'suggest', text: input.value }));
  return input;
}

/** The address field on screen, if there is one: Home's, or the menu's. */
export const typedIn = (): HTMLElement | null =>
  document.getElementById('address') ?? document.getElementById('menu-address');
/** What the suggestions for a field come after: on Home the field has a frame with an icon round it. */
export const suggestionsAfter = (field: HTMLElement): HTMLElement =>
  field.id === 'address' ? (field.parentElement ?? field) : field;

/** The suggestions for what is typed in an address field: a few buttons under it, replaced as the typing goes on. */
export function showSuggestions(list: Suggestion[]): void {
  const input = typedIn();
  if (!input) return;
  const field = suggestionsAfter(input);
  let box = document.getElementById('suggestions');
  if (!box) {
    box = el('div', { id: 'suggestions' });
    field.after(box);
  }
  // They come under the field with nothing said: the cursor is still in it.
  const n = list.length;
  ui.layer?.say(n === 0 ? '' : ln(n, '{n} suggestion', '{n} suggestions'));
  box.replaceChildren(
    ...list.map((sug, i) => {
      const press = (): void => {
        ui.typing = false;
        tell({ kind: 'openSuggestion', url: sug.url });
      };
      if (!sug.title || !sug.site)
        return button(`suggest-${i}`, sug.text, press, false, sug.search ? 'search' : 'history');
      // The page chose its title and may name another site in it. Where it really is stands on a line of its own, whole.
      const b = button(`suggest-${i}`, '', press);
      b.append(
        icon('history'),
        el('span', { cls: 'text' }, [
          el('span', { cls: 'label', text: sug.title }),
          el('span', { cls: 'sub', text: sug.site }),
        ]),
      );
      b.setAttribute('aria-label', sug.text);
      return b;
    }),
  );
}

/** The time and the day, at the top of Home, as a TV's own screens show them. */
function clockWords(now = new Date()): [string, string] {
  return [
    now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }),
  ];
}

const dayLine = (day: string): HTMLElement => systemsWords(el('small', { text: day }));

/** Brings the clock up to date. Called every few seconds, so it touches the page only when the minute has changed. */
export function drawClock(): void {
  const clock = document.getElementById('clock');
  if (!clock) return;
  const [time, day] = clockWords();
  if (clock.firstChild?.textContent !== time) clock.replaceChildren(document.createTextNode(time), dayLine(day));
}

/** A tile of Home: the site's icon, a name, a line under it, and a small label at the corner. */
function tile(
  id: string,
  pic: string | null,
  name: string,
  sub: string,
  mark: string,
  onPress: () => void,
  said = mark,
): HTMLButtonElement {
  const t = button(id, '', onPress);
  // About what two lines hold.
  t.className = name.length > 28 ? 'tile long' : 'tile';
  t.append(
    badge(pic, name),
    titled('span', name, 'site'),
    el('span', { cls: 'sub title', text: sub }),
    el('span', { cls: 'mark', text: mark }),
  );
  t.setAttribute('aria-label', [name, sub, said].filter(Boolean).join(', '));
  return t;
}

/** Home's address field, in place of the "go to" button while it is typed in. */
function typingField(): HTMLInputElement {
  const input = addressField('address');
  // Leaving the field without opening anything puts the button back.
  input.addEventListener('blur', () => {
    // Losing the cursor while the screen is drawn again is not leaving it.
    if (ui.drawing) return;
    // With suggestions showing, the highlight may be on its way to one of them: the field stays.
    if (!ui.typing || document.getElementById('suggestions')?.childElementCount) return;
    ui.typing = false;
    render();
    const again = document.getElementById('go');
    if (again) ui.layer?.focus(again);
  });
  return input;
}

/** Home: the top bar, the address field, the page left behind, and the tiles, or a welcome when there are none. */
export function home(s: ChromeState): HTMLElement {
  let go: HTMLElement;
  if (ui.typing) {
    // Drawn again while it is typed in (the shell may send a new state at
    // any moment), the field is the same one: what is typed stays, and so
    // does the cursor (render.ts). (Seen in a test, 2026-12-14: a state that
    // came as the field opened drew a new field, the old one's losing the
    // cursor was taken for leaving it, and Home was left showing a field
    // that Back could not put away.)
    const had = document.getElementById('address');
    const input = had instanceof HTMLInputElement && had.closest('#home') ? had : typingField();
    go = el('div', { cls: 'field typing' }, [icon('search'), input]);
  } else {
    go = button(
      'go',
      searchWords(),
      () => {
        ui.typing = true;
        render();
        const field = document.getElementById('address');
        if (field) ui.layer?.typeIn(field);
      },
      false,
      'search',
    );
    go.className = 'field';
  }
  const tiles = s.home.recents.map((r, i) => {
    // Short words on the tile, where the label shares a row with the site's icon; the whole phrase is read out.
    const mark = r.profile === 'own' ? l('Yours') : r.profile === 'reviewed' ? l('Reviewed') : '';
    const said = r.profile === 'own' ? l('Your profile') : r.profile === 'reviewed' ? l('Reviewed profile') : '';
    return tile(
      `tile-${i}`,
      r.icon,
      siteName(r.url),
      r.title,
      mark,
      () => tell({ kind: 'openRecent', url: r.url }),
      said,
    );
  });
  const apps = s.home.apps.map((a, i) =>
    tile(`app-${i}`, a.icon, a.name, a.site, a.ownSession ? l('Own sign-ins') : '', () =>
      tell({ kind: 'openApp', id: a.id }),
    ),
  );
  const savedTiles = s.home.saved.map((p, i) => {
    const site = siteName(p.url);
    return tile(`saved-${i}`, p.icon, p.title || site, site, '', () => tell({ kind: 'openSaved', url: p.url }));
  });

  const starters = s.home.starters.map((x, i) =>
    tile(`starter-${i}`, x.icon, x.name, l(x.line), '', () => tell({ kind: 'openStarter', url: x.url })),
  );

  const [time, day] = clockWords();
  const top = el('header', { id: 'top' }, [logo(), el('h1', { text: PRODUCT.name })]);
  if (s.home.privateTab)
    top.append(
      el('span', { id: 'private-badge', cls: 'badge private' }, [
        icon('private'),
        el('span', { text: l('Private tab') }),
      ]),
    );
  if (s.tabs.length > 1)
    top.append(
      el('span', { cls: 'badge' }, [icon('tabs'), el('span', { text: ln(s.tabs.length, '{n} tab', '{n} tabs') })]),
    );
  top.append(el('div', { id: 'clock' }, [document.createTextNode(time), dayLine(day)]));
  // The menu, for a remote that has no button for it: everything else (Settings, the pointer, giving a button a job) is behind it.
  const menuButton = button('home-menu', l('Menu'), () => tell({ kind: 'menu', action: 'open' }), false, 'menu');
  top.append(menuButton);

  const main = el('main', { id: 'home' }, [top, go]);
  if (s.home.privateTab)
    main.append(
      el('p', {
        id: 'private',
        cls: 'where',
        text: l(
          'Nothing opened in this tab is kept: no history, no recent sites, and what its sites store goes when the tab is closed.',
        ),
      }),
    );
  if (s.unsandboxed)
    main.append(
      el('p', {
        id: 'unsandboxed',
        cls: 'where',
        text: l(
          '{app} is running without its sandbox, which keeps a website that breaks into the browser away from the rest of this computer. This system did not let it make one. About and help, in the menu, says how to have it back.',
        ),
      }),
    );
  // The page left behind Home is one press away; at a start, the one that was in front at the last closing.
  const behind = s.page ?? (s.home.privateTab ? null : s.home.left);
  if (behind && !ui.typing) {
    const back = button('resume', '', () => tell({ kind: 'menu', action: 'resume' }));
    back.append(
      badge(behind.icon, behind.site),
      el('span', { cls: 'text' }, [
        el('span', { cls: 'label', text: behind.title || behind.site }),
        el('span', { cls: 'sub', text: l('Carry on at {site}', { site: behind.site }) }),
      ]),
      icon('chevron'),
    );
    back.setAttribute('aria-label', l('Carry on at {site}', { site: behind.site }));
    main.append(back);
  }
  if (savedTiles.length)
    main.append(el('h2', { text: l('Saved pages') }), el('div', { id: 'saved', cls: 'tiles' }, savedTiles));
  if (apps.length) main.append(el('h2', { text: l('Apps') }), el('div', { id: 'apps', cls: 'tiles' }, apps));
  if (tiles.length)
    main.append(el('h2', { text: l('Recently opened') }), el('div', { id: 'tiles', cls: 'tiles' }, tiles));
  const isNew = !tiles.length && !apps.length && !savedTiles.length && !s.home.privateTab;
  if (isNew) main.append(el('p', { id: 'welcome-title', text: l('Welcome to {app}') }));
  if (starters.length)
    main.append(
      el('h2', { text: l('Sites to try') }),
      el('div', { id: 'starters', cls: 'tiles' }, starters),
      ...(s.home.offerPictures
        ? [
            button('starter-pictures', l("Show these sites' pictures"), () => tell({ kind: 'starterPictures' })),
            note(l('Each of them is then asked for its picture, and sees that this device asked.')),
          ]
        : []),
    );
  if (isNew) {
    const card = (pic: IconName, title: string, text: string): HTMLElement =>
      el('div', {}, [icon(pic), el('b', { text: title }), el('span', { text })]);
    main.append(
      el('div', { id: 'welcome' }, [
        card(
          'search',
          l('Search or go to a site'),
          l('Press OK on the bar above and type with the on-screen keyboard. A keyboard that is plugged in works too.'),
        ),
        card(
          'apps',
          l('Your sites live here'),
          offers(s, 'addApp')
            ? l(
                'Sites you open will appear here. The menu can keep a page on Home, or add a site as an app. On a website, press Up twice at the top of the page for the menu.',
              )
            : l(
                'Sites you open will appear here. The menu can keep a page on Home. On a website, press Up twice at the top of the page for the menu.',
              ),
        ),
        // Only where the shell has pointer mode (the Android one has not; a remote's own pointer works there).
        offers(s, 'pointer')
          ? card(
              'pointer',
              l('A pointer when you need one'),
              l(
                'The arrows move between links and buttons. For a site that needs a mouse, "Pointer mode" in the menu puts an arrow on the screen that you steer.',
              ),
            )
          : card(
              'menu',
              l('Back and the menu'),
              l("Back closes what is open, then goes back a page. The remote's menu button opens the menu anywhere."),
            ),
      ]),
    );
  }
  return main;
}
