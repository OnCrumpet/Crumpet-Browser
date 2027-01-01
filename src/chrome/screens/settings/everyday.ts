// The pages of Settings about everyday use: searching and starting, size and
// video, where downloads go, and the remote's buttons.
import { LANGUAGE_CHOICES, PAGE_SIZES } from '../../../shared/settings';
import { button, el, heading, note, row, stepButton } from '../../parts';
import { tell } from '../ui';
import { back, flip, onToNext, pick, set, sure, type Settings } from './rows';
import { l } from '../../../shared/i18n';

/** Search and starting: the search site, what opens first, the language sites are asked for. */
export function generalPage(st: Settings): Node[] {
  const language = LANGUAGE_CHOICES.find((c) => c.code === st.language)?.name || (st.language ?? l("the system's"));
  return [
    heading(l('Search and starting'), 'search'),
    row('set-search', l('Search with'), pick('search'), {
      value: st.search,
      chevron: true,
      sub: l('Where words typed into the address field are looked up'),
    }),
    row('set-start', l('Open with'), set('startWith', st.startWith === 'last' ? 'home' : 'last'), {
      value: st.startWith === 'last' ? l('The last site') : l('Home'),
      say: st.startWith === 'last' ? l('Open with: the last site') : l('Open with: Home'),
    }),
    flip(
      'set-starters',
      l('Sites to try on Home'),
      st.siteSuggestions,
      set('siteSuggestions', st.siteSuggestions ? false : null),
      l('A few sites known to work with a remote. The menu takes one off'),
    ),
    row('set-language', l('Language'), pick('language'), {
      value: language,
      chevron: true,
      sub: l('For {app} and for the sites you open. Takes effect the next time it starts'),
    }),
    ...(st.openAtLogin === null
      ? []
      : [
          flip(
            'set-login',
            l('Open when Windows starts'),
            st.openAtLogin,
            set('openAtLogin', st.openAtLogin ? null : true),
            l('Full screen, as soon as you sign in to Windows'),
          ),
        ]),
    ...(st.canSuggest
      ? [
          flip(
            'set-suggest',
            l('Suggest searches as you type'),
            st.searchSuggestions,
            set('searchSuggestions', st.searchSuggestions ? null : true),
            l(
              'Sends the words you type in the address field to {search} as you type them. Addresses are not sent, and nothing is in a private tab',
              { search: st.search },
            ),
          ),
        ]
      : [note(l('Search suggestions are for the four search sites offered by name.'))]),
    note(l('Another search site can be put in config.json.')),
    back(),
  ];
}

/** Size and video: how big every site is drawn, the look sites are asked for, and how video plays. */
export function displayPage(st: Settings): Node[] {
  const at = PAGE_SIZES.reduce(
    (best, size, i) => (Math.abs(size - st.pageSize) < Math.abs(PAGE_SIZES[best]! - st.pageSize) ? i : best),
    0,
  );
  const step = (by: number): number => PAGE_SIZES[Math.min(PAGE_SIZES.length - 1, Math.max(0, at + by))]!;
  const look = st.theme === 'dark' ? l('dark') : st.theme === 'light' ? l('light') : l("the system's");
  return [
    heading(l('Size and video'), 'text'),
    el('h2', { text: l('Size of every site') }),
    el('div', { cls: 'pair' }, [
      stepButton('set-size-down', l('Smaller'), set('pageSize', step(-1)), at === 0 ? l('this is the smallest') : null),
      Object.assign(button('set-size-reset', `${Math.round(st.pageSize * 100)}%`, set('pageSize', null)), {
        ariaLabel: l('Usual size (now {percent}%)', { percent: Math.round(st.pageSize * 100) }),
      }),
      stepButton(
        'set-size-up',
        l('Bigger'),
        set('pageSize', step(1)),
        at === PAGE_SIZES.length - 1 ? l('this is the biggest') : null,
      ),
    ]),
    note(l('Each site can also be made bigger or smaller from the menu.')),
    el('h2', { text: l('Look and video') }),
    row('set-theme', l('Look sites are asked for'), pick('theme'), {
      value: look,
      chevron: true,
      sub: l('Many sites have a dark look and a light one'),
    }),
    flip(
      'set-autoplay',
      l('Videos may start by themselves'),
      st.autoplay,
      set('autoplay', st.autoplay ? false : null),
      l('Takes effect the next time it starts'),
    ),
    flip(
      'set-player-bar',
      l("{app}'s video controls"),
      st.playerBar,
      set('playerBar', st.playerBar ? false : null),
      l('Large buttons made for a remote, on every site. Off, each site shows its own'),
    ),
    ...st.playerBarSites.map(({ site, ours }) => {
      const id = `bar-site-${site}`;
      return sure(
        id,
        site,
        l('Press again to have {site} like every other site', { site }),
        () => {
          onToNext('bar-site-', id);
          tell({ kind: 'forgetPlayerBar', site });
        },
        'globe',
        ours ? l("Your choice here: {app}'s video controls") : l("Your choice here: the site's own video controls"),
      );
    }),
    flip(
      'set-decode',
      l('Decode video on the graphics chip'),
      st.hardwareDecode,
      set('hardwareDecode', !st.hardwareDecode),
      l('Smoother on some boxes, broken on others. Takes effect the next time it starts'),
    ),
    back(),
  ];
}

/** Downloads: where files are saved. While the shell is listing folders, the page is the folder chooser instead. */
export function downloadsPage(st: Settings): Node[] {
  const f = st.folders;
  if (!f) {
    return [
      heading(l('Downloads'), 'download'),
      note(
        l('Files are saved in {downloads}. Each download is asked about first, and nothing downloaded is opened.', {
          downloads: st.downloads,
        }),
      ),
      row('set-folder', l('Choose another folder'), () => tell({ kind: 'folder', path: st.downloads }), {
        icon: 'folder',
        chevron: true,
      }),
      row('set-folder-usual', l("Use the desktop's Downloads folder"), set('downloads', null)),
      back(),
    ];
  }
  const items: Node[] = [
    heading(l('Choose a folder'), 'folder'),
    note(f.path),
    row('folder-use', l('Save downloads in this folder'), set('downloads', f.path), { icon: 'check' }),
  ];
  if (f.up)
    items.push(
      row('folder-up', l('Up to the folder above'), () => tell({ kind: 'folder', path: f.up }), { icon: 'back' }),
    );
  f.inside.forEach(({ name, path }, i) =>
    items.push(
      row(`folder-${i}`, name, () => tell({ kind: 'folder', path }), {
        icon: 'folder',
        chevron: true,
        say: l('Open: {name}', { name }),
      }),
    ),
  );
  if (!f.inside.length) items.push(note(l('There are no folders in here.')));
  f.places.forEach((place, i) =>
    items.push(
      row(`place-${i}`, place.name, () => tell({ kind: 'folder', path: place.path }), {
        icon: 'folder',
        say: l('Go to: {name}', { name: place.name }),
      }),
    ),
  );
  items.push(row('folder-cancel', l('Cancel'), () => tell({ kind: 'folder', path: null }), { cls: 'quiet' }));
  return items;
}

/** Remote and keyboard buttons: extra buttons for each job, and the speech model. While a button is being waited for, only that is said. */
export function remotePage(st: Settings): Node[] {
  const items: Node[] = [heading(l('Remote and keyboard buttons'), 'remote')];
  if (st.capturing) {
    const words = st.buttons.find((b) => b.action === st.capturing)?.words ?? st.capturing;
    items.push(
      el('p', { cls: 'lead', text: l('Press the button to use for "{words}". Back cancels.', { words }) }),
      note(
        l(
          'The arrows, OK, Back and plain letters and numbers cannot be given another job. Nothing is set if no button is pressed within 30 seconds.',
        ),
      ),
      row('capture-cancel', l('Cancel'), () => tell({ kind: 'captureButton', action: null }), {
        icon: 'back',
        cls: 'quiet',
      }),
    );
    return items;
  }
  items.push(
    note(l('Give a button on your remote a job. The built-in buttons keep working; About and help lists them.')),
  );
  const speech: Node[] = [
    el('h2', { text: l('Speaking') }),
    note(
      st.voiceModel
        ? l('The speech model is on this machine. What you say is worked out here and never sent anywhere.')
        : l('The speech model has not been fetched. "Speak" on the menu offers to fetch it.'),
    ),
  ];
  if (st.voiceModel)
    speech.push(
      sure('voice-remove', l('Remove the speech model'), l('Press again to remove the speech model'), () =>
        tell({ kind: 'settingsAction', action: 'removeVoiceModel' }),
      ),
    );
  for (const b of st.buttons) {
    items.push(
      row(`button-${b.action}`, b.words, () => tell({ kind: 'captureButton', action: b.action }), {
        value: b.keys.length ? b.keys.join(', ') : l('Add a button'),
        say: b.keys.length
          ? l('{words}: also {keys}', { words: b.words, keys: b.keys.join(', ') })
          : l('{words}: add a button', { words: b.words }),
      }),
    );
    if (b.keys.length)
      items.push(
        row(
          `unbutton-${b.action}`,
          l('Take the extra buttons away from "{words}"', { words: b.words }),
          () => tell({ kind: 'clearButtons', action: b.action }),
          { cls: 'quiet', icon: 'close' },
        ),
      );
  }
  items.push(...speech);
  items.push(back());
  return items;
}
