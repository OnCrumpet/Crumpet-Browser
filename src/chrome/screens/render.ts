// Draws whichever screen the state calls for.
import { sizeUnit, type ChromeState } from '../../shared/chrome';
import { PRODUCT } from '../../shared/product';
import { el } from '../parts';
import { home, suggestionsAfter, typedIn } from './home';
import { menuPanel } from './menu';
import {
  aboutPanel,
  downloadsGoOn,
  downloadsPanel,
  findPanel,
  historyPanel,
  phonePanel,
  pinPanel,
  promptPanel,
  readerPanel,
  tabsPanel,
} from './panels';
import { settingsPanel } from './settings';
import { addAppPanel, editPanel } from './site-panels';
import { ui } from './ui';
import { l } from '../../shared/i18n';

/** The panel last drawn: one that is already open does not slide in again each time something on it changes. */
let drawnPanel: string | null = null;

/**
 * Draws everything again from `ui.state`: Home or the strip beside a website,
 * and the open panel. The highlight goes back to the control it was on, by id,
 * when that control is still there.
 */
export function render(): void {
  // Home's field is kept as it is while it is typed in (home.ts), and loses
  // the cursor as it is moved into the screen being put together: that is
  // not leaving it, and the cursor goes back to it once it is in place.
  const cursor = document.activeElement;
  ui.drawing = true;
  try {
    draw();
  } finally {
    ui.drawing = false;
  }
  if (
    cursor instanceof HTMLElement &&
    cursor !== document.body &&
    cursor.isConnected &&
    document.activeElement !== cursor
  )
    cursor.focus({ preventScroll: true });
}

/** Whether these screens are a strip beside a website, and so what their sizes are given in; and how large they are drawn. */
function fitView(strip: boolean, s: ChromeState): void {
  document.body.classList.toggle('strip', strip);
  const unit = sizeUnit(strip, s.stripShare);
  document.documentElement.style.setProperty('--u', unit);
  ui.layer?.unit(unit);
  document.documentElement.style.setProperty('--size', String(s.size));
  // With larger words a tile of the usual width has no room for a name.
  document.body.classList.toggle('large', s.size >= 1.25);
}

function draw(): void {
  const s = ui.state;
  if (!s) return;
  if (s.panel === 'downloads' && drawnPanel === 'downloads' && downloadsGoOn(s)) return;
  // Suggestions stay under the field they were offered for, as long as that field does.
  const offered = document.getElementById('suggestions');
  const askedFor = typedIn();
  // Coming back up a page, the highlight goes to the row it went down from (settings/rows.ts).
  const keep = ui.focusNext ?? document.querySelector('[data-longboard-focus]')?.id;
  ui.focusNext = null;
  // A site arriving in place of another: the whole window, with its name and a moving line, and nothing to choose.
  if (s.cover !== null && s.surface === 'page' && !s.panel) {
    fitView(false, s);
    drawnPanel = null;
    const name = el('p', { id: 'cover-site' });
    name.textContent = s.cover;
    const cover = el('div', { id: 'cover' }, [name, el('div', { cls: 'cover-line' }, [el('i', {})])]);
    cover.setAttribute('role', 'status');
    cover.setAttribute('aria-label', l('Opening {cover}', { cover: s.cover }));
    document.body.replaceChildren(cover, ...document.querySelectorAll('longboard-overlay'));
    return;
  }
  if (s.prompt?.what !== 'login') ui.login = { user: '', password: '' };
  const reader = s.panel === 'reader';
  const strip = s.surface === 'page' && !reader;
  fitView(strip, s);
  const parts: Node[] = [];
  // Behind a website the view is only as wide as the panel; Home is not drawn.
  if (!strip && !reader) parts.push(home(s));
  let panel: HTMLElement | null = null;
  if (s.panel) {
    panel = el(
      'aside',
      { id: 'panel' },
      s.panel === 'menu'
        ? menuPanel(s)
        : s.panel === 'about'
          ? aboutPanel(s)
          : s.panel === 'addApp'
            ? addAppPanel(s)
            : s.panel === 'edit'
              ? editPanel(s)
              : s.panel === 'downloads'
                ? downloadsPanel(s)
                : s.panel === 'settings'
                  ? settingsPanel(s)
                  : s.panel === 'history'
                    ? historyPanel(s)
                    : s.panel === 'tabs'
                      ? tabsPanel(s)
                      : s.panel === 'find'
                        ? findPanel()
                        : s.panel === 'reader'
                          ? readerPanel(s)
                          : s.panel === 'pin'
                            ? pinPanel(s)
                            : s.panel === 'phone'
                              ? phonePanel(s)
                              : promptPanel(s),
    );
    if (reader) panel.classList.add('reader');
    if (drawnPanel === s.panel) panel.classList.add('still');
    // The layer keeps the highlight inside an open modal dialog.
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    // Named by its heading, so a screen reader says which panel opened.
    const title = panel.querySelector('h1');
    if (title) {
      title.id ||= 'panel-title';
      panel.setAttribute('aria-labelledby', title.id);
    }
    // A question's heading is short ("Allow this?") and the highlight starts on an answer:
    // what is asked, and by which site, is in the words between, which are its description.
    if (s.panel === 'prompt') {
      const before = [...panel.children].slice(
        0,
        [...panel.children].findIndex((e) => e.matches('button, #prompt-answers')),
      );
      const words = before.filter((e) => e.matches('p'));
      words.forEach((p, i) => (p.id ||= `prompt-words-${i}`));
      panel.setAttribute('aria-describedby', words.map((p) => p.id).join(' '));
    }
    // Behind a panel Home cannot be used. The highlight keeps to the panel by itself; a screen reader's own keys do not.
    if (!strip && !reader) (parts[0] as HTMLElement).inert = true;
    parts.push(panel);
  }
  drawnPanel = s.panel;
  // Which screen this is, for a screen reader asked where it is.
  const at = panel?.querySelector('h1')?.textContent ?? '';
  document.title = at && !at.startsWith(PRODUCT.name) ? `${at}: ${PRODUCT.name}` : PRODUCT.name;
  // Where a long list had been scrolled to is kept when it is drawn again.
  const scrolled = document.getElementById('panel')?.scrollTop ?? 0;
  const homeScrolled = document.getElementById('home')?.scrollTop ?? 0;
  document.body.replaceChildren(...parts, ...document.querySelectorAll('longboard-overlay'));
  if (offered && askedFor && askedFor === typedIn()) suggestionsAfter(askedFor).after(offered);
  if (panel && panel.classList.contains('still')) panel.scrollTop = scrolled;
  const homeNow = document.getElementById('home');
  if (homeNow) homeNow.scrollTop = homeScrolled;
  if (!ui.layer || ui.typing) return;
  const same = keep ? document.getElementById(keep) : null;
  const inScope = same && (!panel || panel.contains(same)) && !(same as HTMLButtonElement).disabled;
  if (inScope) ui.layer.focus(same, { scroll: s.panel !== 'about' });
  else if (panel) {
    // A question starts on the answer that changes nothing: a page can time
    // its request for when OK is about to be pressed for something else.
    // Any other panel starts on its first button, not a text field: landing
    // on a field would put the keyboard up before anything was asked for.
    // The question about protected video is Crumpet Browser's own, asked at
    // the start and not by a page; its no is remembered and stops films from
    // playing, so a quick OK must not give it.
    const first =
      document.getElementById(s.prompt?.what === 'protectedVideo' ? 'prompt-allow' : 'prompt-deny') ??
      [...panel.querySelectorAll('button')].find((b) => !b.disabled);
    // About is read from its top; its one button, at the foot, is in sight all the while.
    if (first) ui.layer.focus(first, { scroll: s.panel !== 'about' });
  } else {
    // After a start, the page left at the last closing comes first: OK goes on with it.
    const left = s.page ? null : document.getElementById('resume');
    const first = left ?? document.querySelector('.tiles button') ?? document.getElementById('go');
    if (first) ui.layer.focus(first);
  }
}
