// Settings: which page to draw, the first page of headings, and the lists to
// choose one thing from. The other pages are in ./settings/, grouped by
// subject, built from the rows in ./settings/rows.
import { type ChromeState } from '../../shared/chrome';
import { LANGUAGE_CHOICES, SEARCH_CHOICES } from '../../shared/settings';
import { heading, icon, note, row } from '../parts';
import { render } from './render';
import { extensionsPage, profilesPage, updatesPage } from './settings/additions';
import { displayPage, downloadsPage, generalPage, remotePage } from './settings/everyday';
import { accessPage, adsListPage, adsPage, lockPage, passwordsPage, privacyPage } from './settings/privacy';
import { go, twice, type Settings } from './settings/rows';
import { tell, ui } from './ui';
import { l } from '../../shared/i18n';

/** A list to choose one from: the one in use is marked, and choosing goes back to the page it came from. */
function choose(
  title: string,
  name: string,
  options: Array<{ text: string; value: unknown; chosen: boolean; note?: string }>,
): Node[] {
  const items: Node[] = [heading(title)];
  options.forEach((o, i) => {
    const pickIt = (): void => {
      ui.choosing = null;
      ui.focusNext = ui.choosingFrom;
      tell({ kind: 'setting', name, value: o.value });
    };
    const b = row(`pick-${i}`, o.text, pickIt, {
      ...(o.note ? { sub: o.note } : {}),
      ...(o.chosen ? { cls: 'chosen', say: l('{text} (in use)', { text: o.text }) } : {}),
    });
    if (o.chosen) b.append(icon('check'));
    items.push(b);
  });
  items.push(
    row(
      'pick-cancel',
      l('Cancel'),
      () => {
        ui.choosing = null;
        render();
      },
      { cls: 'quiet' },
    ),
  );
  return items;
}

/** The list that `ui.choosing` names, with what is in use now marked. */
function choiceList(what: NonNullable<typeof ui.choosing>, st: Settings): Node[] {
  if (what === 'search') {
    return choose(
      l('Search with'),
      'search',
      SEARCH_CHOICES.map((c) => ({ text: c.name, value: c.template, chosen: c.template === st.searchTemplate })),
    );
  }
  if (what === 'language') {
    return choose(
      l('Language'),
      'language',
      LANGUAGE_CHOICES.map((c) => ({
        text: c.name || l("The system's language"),
        value: c.code,
        chosen: c.code === st.language,
      })),
    );
  }
  if (what === 'theme') {
    return choose(l('Look sites are asked for'), 'theme', [
      { text: l("The system's"), value: null, chosen: st.theme === null },
      { text: l('Dark'), value: 'dark', chosen: st.theme === 'dark' },
      { text: l('Light'), value: 'light', chosen: st.theme === 'light' },
    ]);
  }
  const mode = st.adBlocking.mode;
  return choose(l('Ad blocking'), 'adBlocking', [
    {
      text: l('Each site has its own switch'),
      value: null,
      chosen: mode === 'sites',
      note: l(
        'It starts off on the sites in the list and on everywhere else. The menu has the switch for the site in front.',
      ),
    },
    {
      text: l('On for every site'),
      value: 'everywhere',
      chosen: mode === 'everywhere',
      note: l('The list is ignored. A site you switch off yourself from the menu stays off.'),
    },
    {
      text: l('Off for every site'),
      value: 'off',
      chosen: mode === 'off',
      note: l('Nothing is refused anywhere, and the filter list is not downloaded.'),
    },
  ]);
}

/** The first page: a row for each of the others, with what is set now where one value says it. */
function firstPage(st: Settings, s: ChromeState): Node[] {
  return [
    heading(l('Settings'), 'settings'),
    row('settings-general', l('Search and starting'), go('general'), {
      icon: 'search',
      chevron: true,
      value: st.search,
    }),
    row('settings-display', l('Size and video'), go('display'), {
      icon: 'text',
      chevron: true,
      value: `${Math.round(st.pageSize * 100)}%`,
    }),
    row('settings-ads', l('Ad blocking'), go('ads'), { icon: 'block', chevron: true, say: l('Ad blocking') }),
    row('settings-privacy', l('Privacy and site data'), go('privacy'), { icon: 'shield', chevron: true }),
    row('settings-passwords', l('Passwords'), go('passwords'), {
      icon: 'lock',
      chevron: true,
      value: st.passwords.available ? String(st.passwords.logins.length) : l('No keyring'),
    }),
    row('settings-access', l('What sites may ask for'), go('access'), { icon: 'globe', chevron: true }),
    row('settings-lock', l('Parental lock'), go('lock'), {
      icon: 'shield',
      chevron: true,
      value: st.lock ? l('PIN set') : l('Off'),
      say: `${l('Parental lock')}: ${st.lock ? l('PIN set') : l('no PIN')}`,
    }),
    row('settings-profiles', l('Profiles and apps'), go('profiles'), { icon: 'layers', chevron: true }),
    row('settings-downloads', l('Downloads'), go('downloads'), { icon: 'download', chevron: true }),
    row('settings-extensions', l('Extensions'), go('extensions'), {
      icon: 'plug',
      chevron: true,
      value: String(st.extensions.length),
      say: l('Extensions ({n})', { n: st.extensions.length }),
    }),
    row('settings-remote', l('Remote and keyboard buttons'), go('remote'), { icon: 'remote', chevron: true }),
    row('settings-updates', l('New versions'), go('updates'), { icon: 'update', chevron: true, value: s.version }),
    row('settings-about', l('About and help'), () => tell({ kind: 'menu', action: 'about' }), {
      icon: 'info',
      chevron: true,
    }),
    note(l('Settings are kept in config.json in {dataFolder}.', { dataFolder: st.dataFolder })),
    twice(
      'settings-reset',
      l('Put every setting back to the usual'),
      l('Press again to put every setting back'),
      'reset',
    ),
    row('settings-close', l('Close'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }),
  ];
}

/**
 * Settings: a first page of headings, and a page for each. Every change is
 * sent to the shell, which checks it, keeps it in config.json and sends the
 * new state back; nothing is decided here.
 */
export function settingsPanel(s: ChromeState): Node[] {
  const st = s.settings;
  if (!st) return [heading(l('Settings'), 'settings')];
  if (ui.choosing) return choiceList(ui.choosing, st);
  switch (ui.settingsPage) {
    case 'general':
      return generalPage(st);
    case 'display':
      return displayPage(st);
    case 'ads':
      return adsPage(st);
    case 'adsList':
      return adsListPage(st);
    case 'privacy':
      return privacyPage(st);
    case 'access':
      return accessPage(st);
    case 'profiles':
      return profilesPage(st, s);
    case 'downloads':
      return downloadsPage(st);
    case 'lock':
      return lockPage(st);
    case 'passwords':
      return passwordsPage(st);
    case 'extensions':
      return extensionsPage(st);
    case 'updates':
      return updatesPage(st, s);
    case 'remote':
      return remotePage(st);
    default:
      return firstPage(st, s);
  }
}
