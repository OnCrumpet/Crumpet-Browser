// The Android shell's part in Crumpet Browser's own screens: it holds what the
// desktop's main process holds for them (where the person is, the page in
// front, Home's tiles), answers what the screens ask, and tells the app what
// to show and where to go. It runs in the screens' own page, an extension
// page no website can reach; the app is the hands, this is where it is
// decided (decide.ts).
import { ui } from '../../chrome/screens/ui';
import { DEFAULT_SEARCH, resolveAddress, siteKey } from '../../shared/address';
import type { BridgeMessage } from '../../shared/actions';
import { MENU_ACTIONS, type ChromeMessage, type MenuAction } from '../../shared/chrome';
import {
  addRecent,
  addSaved,
  parseRecents,
  parseSaved,
  removeRecent,
  removeSaved,
  titleRecent,
} from '../../shared/home';
import { parseRemoved } from '../../shared/starters';
import { suggest } from '../../shared/suggest';
import { typeInto } from '../typing';
import { connectNative, toScreens, type FromScreens, type Showing } from '../native';
import {
  androidOffers,
  arrivedAt,
  backOnScreens,
  chromeStateFor,
  showingFor,
  startSurface,
  type AndroidModel,
} from './decide';
import { takeSends, tellScreens } from './electron';
import { l } from '../../shared/i18n';

declare const CRUMPET_VERSION: string;

const port = connectNative();
const toApp = (msg: FromScreens): void => port?.postMessage(msg);

/** Home's tiles are kept in this page's own storage, which only Crumpet Browser's extension can read. */
const KEPT = 'crumpet-home';
function load(): Pick<AndroidModel, 'recents' | 'saved' | 'notOffered'> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '{}');
    return { recents: parseRecents(raw), saved: parseSaved(raw), notOffered: parseRemoved(raw) };
  } catch {
    return { recents: [], saved: [], notOffered: [] };
  }
}
function keep(): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify({ recents: model.recents, saved: model.saved, notOffered: model.notOffered }));
  } catch {
    // Storage full or refused: Home starts empty next time, nothing worse.
  }
}

/** Asked of the screen, not of this view, which is narrow beside a page on a wide screen too. */
function isUpright(): boolean {
  return screen.height > screen.width;
}

const model: AndroidModel = {
  surface: startSurface(location.hash),
  panel: null,
  page: null,
  ...load(),
  version: CRUMPET_VERSION,
  upright: isUpright(),
};
// Turned round, or given its place at the page's side: the panel may have the other share of the screen now.
window.addEventListener('resize', () => {
  model.upright = isUpright();
  update();
});
let showing: Showing | null = null;
/** Whether the on-screen keyboard is up on these screens (the layer says). */
let keyboardUp = false;

/** What the screens were last told to draw. */
let drawn = '';
/** Draws the screens again if anything changed, and tells the app how much of the screen they now take. */
function update(): void {
  // Drawn again only when something on the screens changed: drawing again
  // empties a field being typed in, and the app says how a page is coming
  // along many times a second.
  const state = chromeStateFor(model);
  const key = JSON.stringify(state);
  if (key !== drawn) {
    drawn = key;
    tellScreens('longboard:chrome-state', state);
  }
  const now = showingFor(model);
  if (now !== showing) {
    showing = now;
    toApp({ do: 'show', showing: now });
  }
}

function open(url: string): void {
  model.surface = 'page';
  model.panel = null;
  toApp({ do: 'open', url });
  update();
}

/** What Back on a website means when the page has nothing of its own left to close. */
function pageBack(): void {
  if (model.page?.canGoBack) toApp({ do: 'back' });
  else {
    model.surface = 'home';
    model.panel = null;
    update();
  }
}

function toggleMenu(): void {
  model.panel = model.panel === 'menu' ? null : 'menu';
  update();
}

function menu(action: MenuAction): void {
  if (!androidOffers(action)) {
    toApp({ do: 'notice', text: l('Not in {app} for Android yet') });
    return;
  }
  switch (action) {
    case 'open':
      model.panel = 'menu';
      break;
    case 'close':
      model.panel = null;
      break;
    case 'about':
      model.panel = 'about';
      break;
    case 'home':
      model.surface = 'home';
      model.panel = null;
      break;
    case 'resume':
      if (model.page) model.surface = 'page';
      model.panel = null;
      break;
    case 'back':
    case 'forward':
    case 'reload':
    case 'stop':
      model.panel = null;
      toApp({ do: action });
      break;
    case 'savePage':
      if (model.page) model.saved = addSaved(model.saved, model.page.url, model.page.failed ? '' : model.page.title);
      keep();
      break;
    case 'unsavePage':
      if (model.page) model.saved = removeSaved(model.saved, model.page.url);
      keep();
      break;
    case 'quit':
      toApp({ do: 'quit' });
      return;
    default:
      return;
  }
  update();
}

function fromScreens(msg: ChromeMessage): void {
  switch (msg.kind) {
    case 'open': {
      const url = resolveAddress(msg.input, DEFAULT_SEARCH);
      if (url) open(url);
      return;
    }
    case 'openRecent':
    case 'openStarter':
    case 'openSaved':
    case 'openSuggestion':
    case 'openVisit':
      if (/^https?:\/\//i.test(msg.url)) open(msg.url);
      return;
    case 'removeRecent':
      model.recents = removeRecent(model.recents, msg.url);
      keep();
      update();
      return;
    case 'removeStarter': {
      const key = siteKey(msg.url);
      if (key) model.notOffered = [...new Set([...model.notOffered, key])];
      keep();
      update();
      return;
    }
    case 'removeSaved':
      model.saved = removeSaved(model.saved, msg.url);
      keep();
      update();
      return;
    case 'suggest': {
      const known = [...model.saved, ...model.recents];
      tellScreens('longboard:suggestions', { text: msg.text, list: suggest(msg.text, known) });
      return;
    }
    case 'menu':
      if (MENU_ACTIONS.includes(msg.action)) menu(msg.action);
      return;
    case 'answer':
      model.panel = null;
      update();
      return;
    default:
      toApp({ do: 'notice', text: l('Not in {app} for Android yet') });
  }
}

/** A message of the layer that runs on these screens: the few the shell decides, the rest carried out by the app. */
function fromLayer(msg: BridgeMessage): void {
  if (msg.kind === 'keyboard') keyboardUp = msg.up;
  else if (msg.kind === 'menu') toggleMenu();
  else if (msg.kind === 'exit') toApp({ do: 'quit' });
  else if (msg.kind === 'typeText') typeInto(document, msg.text);
  else if (msg.kind === 'back') {
    // Nothing on the screens took Back: the same as Back on a page with nowhere to go.
    if (model.surface === 'page') pageBack();
  } else toApp({ do: 'layer', msg });
}

takeSends((channel, msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (channel === 'longboard:chrome') fromScreens(msg as ChromeMessage);
  else if (channel === 'longboard:msg') fromLayer(msg as BridgeMessage);
});

port?.onMessage.addListener((raw) => {
  const m = toScreens(raw);
  if (!m) return;
  if (m.do === 'page') {
    const before = model.page;
    model.page = m.page;
    // (A failed address has the title of the page that says so, which is not its own.)
    if (m.page && !m.page.failed && /^https?:\/\//i.test(m.page.url)) {
      if (arrivedAt(before, m.page)) model.recents = addRecent(model.recents, m.page.url, Date.now());
      if (m.page.title) model.recents = titleRecent(model.recents, m.page.url, m.page.title);
      keep();
    }
    update();
  } else if (m.do === 'open') open(m.url);
  else if (m.do === 'layer') {
    if (m.msg.kind === 'back') pageBack();
    else if (m.msg.kind === 'menu') toggleMenu();
    else toApp({ do: 'quit' });
  } else if (m.what === 'menu') toggleMenu();
  else if (
    backOnScreens({
      surface: model.surface,
      panel: model.panel,
      typing: ui.typing,
      keyboardUp,
      hasPage: model.page !== null,
    }) === 'leave'
  )
    toApp({ do: 'leave' });
  else ui.layer?.dispatch({ type: 'back' });
});

// The first state, once the screens are listening (they start on DOMContentLoaded).
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', update, { once: true });
else queueMicrotask(update);
