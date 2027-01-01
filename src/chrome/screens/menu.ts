// The menu panel, and its second page about the site in front.
import { offers, type ChromeState, type MenuAction } from '../../shared/chrome';
import { badge, button, el, heading, icon, keptField, note, row, titled } from '../parts';
import { addressField } from './home';
import { render } from './render';
import { tell, ui } from './ui';
import { sure, sureApp } from './settings/rows';
import { l } from '../../shared/i18n';

/** The site in front, at the top of the menu: its icon, the page's title, and whether the page was sent privately. */
function siteBlock(page: NonNullable<ChromeState['page']>): HTMLElement {
  const line = page.secure
    ? el('span', {}, [icon('lock'), el('span', { text: page.site })])
    : el('span', { cls: 'warn' }, [icon('warn'), el('span', { text: l('{site}: not secure', { site: page.site }) })]);
  return el('div', { cls: 'site' }, [
    badge(page.icon, page.site),
    el('div', { cls: 'text' }, [titled('b', page.title || page.site), line]),
  ]);
}

/** The menu. What it offers depends on whether a website or Home is in front; `ui.menuPage` says which of its two pages. */
/** Gives a button whose text is only a number the words a screen reader says for it. */
const named = (b: HTMLButtonElement, words: string): HTMLButtonElement => {
  b.setAttribute('aria-label', words);
  return b;
};

/** The switch between Crumpet Browser's controls over this site's videos and the site's own: the way back that works whatever the bar does. */
const controlsRow = (on: boolean): HTMLElement =>
  row('menu-player-bar', l("{app}'s video controls"), () => tell({ kind: 'menu', action: 'playerBar' }), {
    icon: 'remote',
    on,
    sub: on ? l('Off brings back the ones this site has') : l("Off: this site's own controls"),
  });

export function menuPanel(s: ChromeState): Node[] {
  const act = (action: MenuAction) => (): void => tell({ kind: 'menu', action });
  /** An entry is shown only where the shell can carry it out (ChromeState.shell). */
  const has = (action: MenuAction): boolean => offers(s, action);
  const menuBack = (id: string): Node =>
    row(
      id,
      l('Back to the menu'),
      () => {
        ui.menuPage = 'main';
        render();
      },
      { icon: 'back', cls: 'quiet' },
    );
  const page = s.page;
  const onPage = s.surface === 'page';
  // The things about the page in front that are wanted now and then have a page of their own, to keep the menu short.
  if (ui.menuPage === 'site' && page && onPage) {
    const items: Node[] = [heading(l('This page')), siteBlock(page)];
    if (has('savePage'))
      items.push(
        page.saved
          ? row('menu-unsave', l('Remove this page from Home'), act('unsavePage'), { icon: 'star' })
          : row('menu-save', l('Keep this page on Home'), act('savePage'), { icon: 'star' }),
      );
    if (page.storeExtension)
      items.push(row('menu-add-extension', l('Add this extension'), act('addExtension'), { icon: 'plug' }));
    if (has('find')) items.push(row('menu-find', l('Find on this page'), act('find'), { icon: 'search' }));
    if (has('reader'))
      items.push(
        row('menu-reader', l('Reader view'), act('reader'), {
          icon: 'book',
          sub: l('Only the article, in large words'),
        }),
      );
    if (has('desktop'))
      items.push(
        row('menu-desktop', l('Desktop site'), act('desktop'), {
          icon: 'monitor',
          on: page.desktop,
          sub: l('The full-width layout, with smaller words'),
        }),
      );
    if (page.playerBar && !page.playerBar.video && has('playerBar')) items.push(controlsRow(page.playerBar.on));
    // What extensions add to the right-click menu of a page, which Crumpet Browser does not have.
    if (page.extensionEntries.length)
      items.push(
        el('h2', { text: l('From extensions') }),
        ...page.extensionEntries.map((e, i) =>
          row(`menu-extension-entry-${i}`, e.title, () => tell({ kind: 'extensionEntry', key: e.key }), {
            icon: 'plug',
            sub: e.extension,
          }),
        ),
      );
    if (page.answers && has('forgetAnswers'))
      items.push(
        el('h2', { text: l('This site') }),
        note(page.answers),
        row('menu-forget', l('Forget what this site may do'), act('forgetAnswers'), { icon: 'shield' }),
      );
    if (has('editProfile'))
      items.push(
        el('h2', { text: l('Profile') }),
        note(
          page.profile
            ? l('Profile: {profile}', { profile: page.profile })
            : page.profileOff
              ? l("This site's profile is switched off: the highlight finds its own way")
              : l('No profile for this site: the highlight finds its own way'),
        ),
        row(
          'menu-edit',
          page.profile ? l('Edit the profile for this site') : l('Make a profile for this site'),
          act('editProfile'),
          { icon: 'layers', chevron: true },
        ),
      );
    // A profile can change a site a great deal (its own interface for TVs); the person can always have the site without it.
    if ((page.profile || page.profileOff) && has('siteProfile'))
      items.push(
        row('menu-site-profile', l("Use this site's profile"), act('siteProfile'), {
          icon: 'layers',
          on: !page.profileOff,
          sub: page.profileOff ? l('Off: the site as any browser gets it') : l('On'),
        }),
      );
    if (page.profile && has('exportProfile'))
      items.push(row('menu-export', l('Export this profile'), act('exportProfile'), { icon: 'download' }));
    if (has('outline'))
      items.push(
        row('menu-outline', l('Save page outline'), act('outline'), {
          icon: 'download',
          sub: l('The structure only, for making a profile'),
        }),
      );
    items.push(menuBack('menu-site-back'));
    return items;
  }
  // The page shown small over this one, on a TV with Crumpet OS (main/browser/small-page.ts).
  if (ui.menuPage === 'small' && s.small)
    return [
      heading(l('Small picture')),
      note(s.small.site),
      row('menu-small-swap', page && !onPage ? l('Make it large') : l('Change places'), act('smallSwap'), {
        icon: 'layers',
      }),
      row('menu-small-hear', l('Hear the small one too'), act('smallHear'), { icon: 'sound', on: s.small.heard }),
      row('menu-small-move', l('Move it to another corner'), act('smallMove'), { icon: 'corner' }),
      row('menu-small-close', l('Close {name}', { name: s.small.site }), act('smallClose'), { icon: 'close' }),
      menuBack('menu-small-back'),
    ];
  const items: Node[] = [heading(l('Menu'))];
  if (page && onPage) items.push(siteBlock(page));
  if (page && onPage && !page.secure) {
    const warn = note(
      l('Not secure: this page is sent over plain http, where anyone on the way can read or change it.'),
      'warn',
    );
    warn.id = 'not-secure';
    items.push(warn);
  }
  items.push(keptField('menu-address', () => addressField('menu-address')));
  // A saved sign-in for the form on this page, or a password just typed that can be kept: first, so one press does it.
  if (page && onPage) {
    page.logins
      .slice(0, 3)
      .forEach((user, i) =>
        items.push(
          row(
            `menu-fill-${i}`,
            user ? l('Sign in as {user}', { user }) : l('Fill in the saved password'),
            () => tell({ kind: 'fillLogin', user }),
            { icon: 'lock', sub: l("Fills in the form; you press the site's own button") },
          ),
        ),
      );
    if (page.keepPassword !== null)
      items.push(
        row(
          'menu-save-password',
          page.keepPassword
            ? l('Keep the password for {keepPassword}', { keepPassword: page.keepPassword })
            : l('Keep the password you typed'),
          act('savePassword'),
          { icon: 'lock', chevron: true },
        ),
      );
  }
  // The installed extensions' toolbar buttons: what a desk browser shows beside its address bar.
  if (page && onPage)
    page.extensionButtons.forEach((b, i) =>
      items.push(
        row(
          `menu-extension-${i}`,
          b.open ? l('Close {name}', { name: b.name }) : b.name,
          () => tell({ kind: 'extensionButton', id: b.open ? null : b.id }),
          {
            icon: 'plug',
            sub: b.open
              ? l('Its panel is open beside the page')
              : b.badge
                ? l('Extension: {badge}', { badge: b.badge })
                : l('Extension'),
          },
        ),
      ),
    );
  if (onPage) items.push(row('menu-home', l('Home'), act('home'), { icon: 'home' }));
  else if (page)
    items.push(row('menu-resume', l('Back to {site}', { site: page.site }), act('resume'), { icon: 'back' }));
  if (page && onPage) {
    items.push(
      el('div', { cls: 'pair nav' }, [
        button('menu-back', l('Back'), act('back'), !page.canGoBack, 'back'),
        button('menu-forward', l('Forward'), act('forward'), !page.canGoForward, 'forward'),
        page.loading
          ? button('menu-reload', l('Stop'), act('stop'), false, 'close')
          : button('menu-reload', l('Reload'), act('reload'), false, 'reload'),
      ]),
    );
    if (has('zoomIn'))
      items.push(
        el('div', { cls: 'pair' }, [
          button('menu-zoom-out', l('Smaller'), act('zoomOut')),
          named(
            button('menu-zoom-reset', `${page.zoomPercent}%`, act('zoomReset')),
            l('Usual size (now {percent}%)', { percent: page.zoomPercent }),
          ),
          button('menu-zoom-in', l('Bigger'), act('zoomIn')),
        ]),
      );
    if (has('pointer'))
      items.push(row('menu-pointer', l('Pointer mode'), act('pointer'), { icon: 'pointer', on: page.pointer }));
    // On the first page once a video has played: whoever cannot get on with the controls should not have to look for this.
    if (page.playerBar?.video && has('playerBar')) items.push(controlsRow(page.playerBar.on));
    if (page.adBlocking)
      items.push(
        row('menu-adblock', l('Ad blocking'), act('adBlocking'), {
          icon: 'block',
          on: page.adBlocking.on,
          sub: page.adBlocking.note,
          disabled: page.adBlocking.locked,
        }),
      );
    // On the first page: making an app of a site is one of the main things the menu is for (DECISIONS.md, 2026-11-19).
    if (has('addApp'))
      items.push(
        page.app
          ? sureApp('menu-remove-app', page.app, act('removeApp'))
          : row('menu-add-app', l('Add this site as an app'), act('addApp'), {
              icon: 'apps',
              chevron: true,
              sub: l('A tile on Home that opens it directly'),
            }),
      );
    // What the page of its own holds, said in a few words: only what this shell offers there.
    const onSitePage = (
      [
        ['savePage', l('keep')],
        ['find', l('find')],
        ['reader', l('reader view')],
        ['editProfile', l('profile')],
      ] as const
    )
      .filter(([action]) => has(action))
      .map(([, words]) => words)
      .join(l(', '));
    if (onSitePage)
      items.push(
        row(
          'menu-site',
          l('This page'),
          () => {
            ui.menuPage = 'site';
            render();
          },
          { icon: 'globe', chevron: true, sub: onSitePage[0]!.toUpperCase() + onSitePage.slice(1) },
        ),
      );
  }
  if (s.small)
    items.push(
      row(
        'menu-small',
        l('Small picture'),
        () => {
          ui.menuPage = 'small';
          render();
        },
        { icon: 'corner', chevron: true, sub: s.small.site },
      ),
    );
  if (has('tabs') || has('history'))
    items.push(
      el('div', { cls: 'pair' }, [
        ...(has('tabs')
          ? [
              button(
                'menu-tabs',
                s.tabs.length > 1 ? l('Tabs ({n})', { n: s.tabs.length }) : l('Tabs'),
                act('tabs'),
                false,
                'tabs',
              ),
            ]
          : []),
        ...(has('history') ? [button('menu-history', l('History'), act('history'), false, 'history')] : []),
      ]),
    );
  if (has('voice'))
    items.push(
      row('menu-voice', l('Speak'), act('voice'), { icon: 'mic', sub: l('Say an address or what to search for') }),
    );
  if (has('phone'))
    items.push(
      row('menu-phone', l('Type from a phone'), act('phone'), {
        icon: 'remote',
        chevron: true,
        ...(s.phoneOn ? { value: l('On') } : {}),
      }),
    );
  if ((s.downloads.length > 0 || s.pastDownloads.length > 0) && has('downloads')) {
    const going = s.downloads.filter((d) => d.state === 'going' || d.state === 'saving').length;
    items.push(
      row('menu-downloads', l('Downloads'), act('downloads'), {
        icon: 'download',
        chevron: true,
        ...(going ? { value: l('{going} under way', { going }) } : {}),
        say: going ? l('Downloads ({going} under way)', { going }) : l('Downloads'),
      }),
    );
  }
  if (s.lock?.homeOnly && has('lock'))
    items.push(
      row(
        'menu-lock',
        s.lock.unlocked ? l('Lock again: only the sites on Home') : l('Unlock every site (PIN)'),
        act('lock'),
        { icon: s.lock.unlocked ? 'lock' : 'unlock' },
      ),
    );
  // Taking a tile off Home is last, never where the highlight starts, and asks twice.
  if (!onPage && ui.menuFor) {
    const tileFor = ui.menuFor;
    items.push(
      tileFor.kind === 'recent' || tileFor.kind === 'starter'
        ? sure(
            'menu-remove-tile',
            l('Remove "{name}" from Home', { name: tileFor.name }),
            l('Press again to remove "{name}"', { name: tileFor.name }),
            () => tell({ kind: tileFor.kind === 'recent' ? 'removeRecent' : 'removeStarter', url: tileFor.url }),
          )
        : tileFor.kind === 'saved'
          ? sure(
              'menu-remove-tile',
              l('Remove "{name}" from Home', { name: tileFor.name }),
              l('Press again to remove "{name}"', { name: tileFor.name }),
              () => tell({ kind: 'removeSaved', url: tileFor.url }),
            )
          : sureApp('menu-remove-tile', tileFor, () => tell({ kind: 'removeApp', id: tileFor.id })),
    );
  }
  if (has('settings'))
    items.push(row('menu-settings', l('Settings'), act('settings'), { icon: 'settings', chevron: true }));
  items.push(
    // Each on a line of its own: side by side, "Quit Crumpet Browser" was wider than
    // half the panel (it fitted when the name was shorter), and both were cut short.
    row('menu-about', l('About and help'), act('about'), { icon: 'info' }),
    row(
      'menu-quit',
      ui.confirming === 'menu-quit' ? l('Press again to quit') : l('Quit {app}'),
      () => {
        if (ui.confirming === 'menu-quit') act('quit')();
        else {
          ui.confirming = 'menu-quit';
          render();
        }
      },
      { icon: ui.confirming === 'menu-quit' ? 'warn' : 'power' },
    ),
  );
  return items;
}
