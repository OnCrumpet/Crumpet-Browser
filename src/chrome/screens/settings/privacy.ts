// The pages of Settings about what sites get and what is kept: ad blocking
// and its list, privacy and site data, what sites may ask for, the parental
// lock, and passwords. The wording here is how Hard rules 5, 10 and 12 are
// told to the person: change it with them in mind.
import { background } from '../../../shared/about';
import { el, heading, keptField, note, row } from '../../parts';
import { tell } from '../ui';
import { back, backTo, flip, go, onToNext, once, pick, set, sure, twice, type Settings } from './rows';
import { l, ln } from '../../../shared/i18n';

/** Ad blocking: how it is set for every site, the way to the list, and the filter list's age. */
export function adsPage(st: Settings): Node[] {
  const words = {
    sites: l('each site has its own switch'),
    everywhere: l('on for every site'),
    off: l('off for every site'),
  } as const;
  const short = { sites: l('Per site'), everywhere: l('Everywhere'), off: l('Off') } as const;
  const mode = st.adBlocking.mode;
  const off = st.adBlocking.startsOff.filter((e) => e.off).length;
  return [
    heading(l('Ad blocking'), 'block'),
    row('set-ads', l('Ad blocking'), pick('ads'), {
      value: short[mode],
      chevron: true,
      say: l('Ad blocking: {mode}', { mode: words[mode] }),
    }),
    row('set-ads-list', l('Sites where it starts off'), go('adsList'), {
      value: String(off),
      chevron: true,
      say: l('Sites where it starts off ({off})', { off }),
    }),
    note(st.adBlocking.listsNote),
    once('set-ads-update', l('Download the filter list now'), 'updateFilters', 'download'),
    back(),
  ];
}

/** The field a site is added to that list with. */
function startsOffField(): HTMLInputElement {
  const add = el('input', { id: 'starts-off-add' });
  add.type = 'text';
  add.placeholder = l('Add a site: example.com');
  add.setAttribute('aria-label', l('Add a site'));
  add.setAttribute('enterkeyhint', 'done');
  add.autocapitalize = 'off';
  add.spellcheck = false;
  add.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const text = add.value.trim();
    if (!text) return;
    add.value = '';
    add.blur();
    tell({ kind: 'startsOff', op: 'add', domain: text });
  });
  return add;
}

/** The sites where ad blocking starts off: the reviewed list, with what the person added or took off. */
export function adsListPage(st: Settings): Node[] {
  const items: Node[] = [
    heading(l('Sites where ad blocking starts off')),
    note(
      l(
        'Sites whose advertising is left alone unless you switch blocking on for them. The reviewed list comes with {app}; you can add to it and take sites off it. Press a site to change it.',
      ),
    ),
    keptField('starts-off-add', startsOffField),
  ];
  st.adBlocking.startsOff.forEach((entry, i) => {
    const what =
      entry.from === 'you'
        ? l('added by you: press to remove')
        : entry.off
          ? l('reviewed list: press to take off')
          : l('taken off by you: press to put back');
    items.push(
      row(`starts-off-${i}`, entry.domain, () => tell({ kind: 'startsOff', op: 'toggle', domain: entry.domain }), {
        sub: what.charAt(0).toUpperCase() + what.slice(1),
        say: `${entry.domain} (${what})`,
      }),
    );
  });
  if (!st.adBlocking.startsOff.length) items.push(note(l('The list is empty.')));
  items.push(backTo(l('Back to ad blocking'), 'ads'));
  return items;
}

/** Privacy and site data: what sites are told, what is kept, clearing it, and what is fetched in the background. */
export function privacyPage(st: Settings): Node[] {
  return [
    heading(l('Privacy and site data'), 'shield'),
    el('h2', { text: l('Protection') }),
    flip(
      'set-dnt',
      l('Ask sites not to track you or sell your data'),
      st.doNotTrack,
      set('doNotTrack', st.doNotTrack ? null : true),
      l('Sends the "Do Not Track" and "Global Privacy Control" signals. Each site decides whether to honour them'),
    ),
    flip(
      'set-trackers',
      l('Refuse known trackers as well as ads'),
      st.blockTrackers,
      set('blockTrackers', st.blockTrackers ? null : true),
      l("Uses the public EasyPrivacy list, and each site's own ad-blocking switch"),
    ),
    flip(
      'set-local-address',
      l("Hide this device's home-network address from sites"),
      st.hideLocalAddress,
      set('hideLocalAddress', st.hideLocalAddress ? null : true),
    ),
    flip(
      'set-phone-sign-in',
      l('Offer typing from a phone when another program asks for a sign-in'),
      st.phoneAtSignIn,
      set('phoneAtSignIn', st.phoneAtSignIn ? false : null),
      l(
        'A code for your phone comes up by itself, and {app} answers on your home network until that sign-in is over, ten minutes at most. Off: only when you ask for the code',
      ),
    ),
    flip(
      'set-https',
      l('Open only pages sent privately (https)'),
      st.httpsOnly,
      set('httpsOnly', st.httpsOnly ? null : true),
    ),
    flip(
      'set-harmful',
      l('Warn before sites that may be harmful'),
      st.harmfulSites,
      set('harmfulSites', st.harmfulSites ? false : null),
      l('Goes by public lists fetched twice a day. No address you open is sent anywhere'),
    ),
    ...(st.harmfulSites ? st.harmfulLists.map((credit) => note(credit)) : []),
    flip(
      'set-icons',
      l('Fetch the icons of sites on Home'),
      st.siteIcons,
      set('siteIcons', st.siteIcons ? false : null),
      l('From each site itself, when you open it, and again after a week. Off: each tile shows its letter'),
    ),
    ...(st.siteIcons && st.siteSuggestions
      ? [
          flip(
            'set-starter-icons',
            l('Pictures for the sites to try'),
            st.starterIcons,
            set('starterIcons', !st.starterIcons),
            l(
              'Asks each of those sites for its picture before you have been there, once a week. They then see that this device asked, nothing else',
            ),
          ),
        ]
      : []),
    ...(st.protectedVideo === null
      ? []
      : [
          flip(
            'set-protected-video',
            l('Download Google Widevine, for protected films and series'),
            st.protectedVideo,
            set('protectedVideo', !st.protectedVideo),
            l(
              "Most streaming services need it. It comes straight from Google and is kept up to date; Google's own terms apply to it. Off: a copy already here still plays, but is no longer updated. On: takes effect the next time it starts",
            ),
          ),
        ]),
    el('h2', { text: l('What is kept') }),
    flip(
      'set-history',
      l('Keep a history of pages opened'),
      st.history,
      set('history', st.history ? false : null),
      st.history || !st.visits
        ? undefined
        : ln(
            st.visits,
            'Off: nothing is added. One page from before can be cleared below',
            'Off: nothing is added. {n} pages from before can be cleared below',
          ),
    ),
    flip(
      'set-keep-tabs',
      l('Keep the open tabs for next time'),
      st.keepTabs && !st.clearOnExit,
      set('keepTabs', st.keepTabs ? false : null),
      st.clearOnExit
        ? l('Not while what sites stored is cleared when {app} closes')
        : l('With how far a video had got. Private tabs are never kept'),
    ),
    flip(
      'set-clear-exit',
      l('Clear what sites stored when {app} closes'),
      st.clearOnExit,
      set('clearOnExit', st.clearOnExit ? null : true),
    ),
    ...keyringRows(st),
    el('h2', { text: l('Clear') }),
    twice(
      'clear-history',
      l('Clear the history ({visits})', { visits: st.visits }),
      l('Press again to clear the history'),
      'clearHistory',
    ),
    twice('clear-home', l('Clear the recently opened sites on Home'), l('Press again to clear them'), 'clearHome'),
    twice('clear-cache', l('Clear saved copies of pages and pictures'), l('Press again to clear them'), 'clearCache'),
    twice(
      'clear-data',
      l('Sign out of every site and clear what sites have stored'),
      l('Press again to sign out everywhere'),
      'clearSiteData',
    ),
    twice(
      'clear-sites',
      l("Forget every site's own settings ({sitesWithChoices})", { sitesWithChoices: st.sitesWithChoices }),
      l("Press again to forget every site's settings"),
      'forgetSites',
    ),
    note(l("A site's own settings are what you allowed it, its size and its ad-blocking switch.")),
    twice(
      'clear-all',
      l('Clear everything: history, recent sites, and what sites stored'),
      l('Press again to clear everything'),
      'clearAll',
    ),
    el('h2', { text: l('What {app} fetches by itself') }),
    el('p', { text: background() }),
    back(),
  ];
}

/** What sites may ask for: a switch for each kind of permission. Off means no site can even ask. */
export function accessPage(st: Settings): Node[] {
  const items: Node[] = [
    heading(l('What sites may ask for'), 'shield'),
    note(
      l(
        'A site has to ask before it gets any of these, and you answer for that site. Switch one off here and no site can even ask.',
      ),
    ),
  ];
  for (const kind of st.askable) {
    const never = st.neverAsk.includes(kind.name);
    const next = never ? st.neverAsk.filter((n) => n !== kind.name) : [...st.neverAsk, kind.name];
    items.push(
      flip(
        `ask-${kind.name}`,
        l('Sites may ask to {things}', { things: kind.words }),
        !never,
        set('neverAsk', next.length ? next : null),
      ),
    );
  }
  if (st.sitesAnswered.length)
    items.push(
      el('h2', { text: l('What you answered') }),
      note(l('A site shown inside another one is here under its own name.')),
    );
  for (const { site, words } of st.sitesAnswered) {
    const id = `answered-${site}`;
    const again = l('Press again to forget what {site} may do', { site });
    items.push(
      sure(
        id,
        site,
        again,
        () => {
          onToNext('answered-', id);
          tell({ kind: 'forgetAnswers', site });
        },
        'globe',
        words,
      ),
    );
  }
  items.push(back());
  return items;
}

/** Parental lock: setting, changing and removing the PIN, and what it does not protect against. */
export function lockPage(st: Settings): Node[] {
  const items: Node[] = [heading(l('Parental lock'), 'lock')];
  if (!st.lock) {
    items.push(
      note(
        l(
          'Set a PIN and it is asked for before Settings opens. You can also have it asked for before any site that is not on Home.',
        ),
      ),
      row('lock-set', l('Set a PIN'), () => tell({ kind: 'lock', op: 'set' }), { icon: 'lock', chevron: true }),
    );
  } else {
    items.push(
      note(l('A PIN is set: it is asked for before Settings opens.')),
      flip('lock-home-only', l('Only the sites on Home open without the PIN'), st.lock.homeOnly, () =>
        tell({ kind: 'lock', op: 'homeOnly' }),
      ),
      note(
        l(
          'The sites on Home are your apps and saved pages. With this on, adding to Home or taking off it asks for the PIN too, and the menu has "Unlock every site". A site that sends you elsewhere to sign in needs unlocking for that.',
        ),
      ),
      flip('lock-youtube', l('Ask YouTube for its Restricted Mode'), st.lock.youtube, () =>
        tell({ kind: 'lock', op: 'youtube' }),
      ),
      note(
        l(
          'YouTube then leaves out what it takes for unsuitable for children, and comments. It decides what that is, and can miss some. Giving the PIN to unlock every site lifts it until you lock again.',
        ),
      ),
      row('lock-change', l('Change the PIN'), () => tell({ kind: 'lock', op: 'set' }), {
        icon: 'lock',
        chevron: true,
      }),
      sure('lock-remove', l('Remove the PIN'), l('Press again to remove the PIN'), () =>
        tell({ kind: 'lock', op: 'remove' }),
      ),
    );
  }
  items.push(
    note(
      l(
        'This keeps a child with the remote out. It does not stop someone with a keyboard and the files: deleting lock.json in {dataFolder} removes the lock, which is also what to do if the PIN is forgotten.',
        { dataFolder: st.dataFolder },
      ),
    ),
    back(),
  );
  return items;
}

/** The desktop's keyring: a switch, and what turning it off costs. Nothing where Crumpet Browser cannot choose. */
function keyringRows(st: Settings): Node[] {
  const kr = st.keyring;
  if (!kr) return [];
  return [
    flip(
      'set-keyring',
      l("Lock cookies and passwords with the desktop's keyring"),
      kr.on,
      set('keyring', !kr.on),
      kr.on !== kr.now
        ? l('Takes effect the next time it starts')
        : l(
            'KDE Wallet or GNOME Keyring. Needed to keep passwords. When it is locked, {app} asks for its password on a screen of its own as it starts',
          ),
    ),
    note(
      l(
        "Off, cookies are still stored encrypted, with the engine's own fixed key: safe from a glance at the files, not from a program on this machine. Turning it off may sign you out of sites you signed into while it was on.",
      ),
    ),
    ...(kr.on
      ? [
          note(
            l(
              'To never be asked: have the desktop unlock its keyring when you sign in to it. A keyring {app} makes for you can be given no password, and then never asks. Any other keyring asks in a window of its own, which needs a keyboard; choosing Cancel there signs you out of sites.',
            ),
          ),
        ]
      : []),
  ];
}

/** Passwords: whether keeping them is offered, the ones kept, and the sites it is never offered for. */
export function passwordsPage(st: Settings): Node[] {
  const pw = st.passwords;
  const items: Node[] = [heading(l('Passwords'), 'lock')];
  if (!pw.available && st.keyring && !st.keyring.now) {
    const kept = pw.logins.length;
    items.push(
      el('p', { cls: 'lead', text: l("Passwords are kept only with the desktop's keyring, which is not in use.") }),
      st.keyring.on
        ? note(l('It is turned on, and is used from the next time {app} starts.'))
        : flip(
            'set-keyring-pw',
            l("Use the desktop's keyring"),
            false,
            set('keyring', true),
            l('Takes effect the next time it starts. When it is locked, {app} then asks for its password as it starts'),
          ),
      ...(kept
        ? [
            note(
              ln(
                kept,
                'One password kept before is still in passwords.json in {folder}, and can be filled in again once the keyring is in use.',
                '{n} passwords kept before are still in passwords.json in {folder}, and can be filled in again once the keyring is in use.',
                { folder: st.dataFolder },
              ),
            ),
          ]
        : []),
      back(),
    );
    return items;
  }
  if (!pw.available) {
    items.push(
      el('p', { cls: 'lead', text: l('Passwords cannot be kept on this system.') }),
      note(
        l(
          "{app} only keeps a password encrypted by the system's keyring (GNOME Keyring, KWallet or the like), and this system has none running. Nothing is saved, and nothing saved before can be read, until there is one.",
        ),
      ),
      back(),
    );
    return items;
  }
  items.push(
    flip(
      'set-passwords',
      l('Offer to keep passwords, and to fill them in'),
      pw.offer,
      set('passwords', pw.offer ? false : null),
      l('After you sign in somewhere, the menu offers to keep the password. Nothing is kept unless you say so'),
    ),
    note(
      l(
        "Kept on this machine only, in passwords.json in {dataFolder}, each one encrypted by the system's keyring. Never synced or sent anywhere. Not offered in private tabs.",
        { dataFolder: st.dataFolder },
      ),
    ),
  );
  if (pw.logins.length) items.push(el('h2', { text: l('Kept') }));
  pw.logins.forEach((p, i) =>
    items.push(
      sure(
        `pw-remove-${i}`,
        p.user ? `${p.site}: ${p.user}` : p.site,
        l('Press again to forget the password for {site}', { site: p.site }),
        () => tell({ kind: 'password', op: 'remove', place: p.place, user: p.user }),
      ),
    ),
  );
  if (!pw.logins.length) items.push(note(l('None are kept.')));
  if (pw.never.length) items.push(el('h2', { text: l('Never offered for') }));
  pw.never.forEach((site, i) =>
    items.push(
      row(`pw-never-${i}`, site, () => tell({ kind: 'password', op: 'offerAgain', place: site }), {
        value: l('Offer again'),
      }),
    ),
  );
  if (pw.logins.length > 1)
    items.push(
      sure('pw-remove-all', l('Forget every password'), l('Press again to forget every password'), () =>
        tell({ kind: 'password', op: 'removeAll' }),
      ),
    );
  items.push(back());
  return items;
}
