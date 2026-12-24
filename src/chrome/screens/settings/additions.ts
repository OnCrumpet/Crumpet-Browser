// The pages of Settings about what is added to Crumpet Browser and how it is kept
// current: profiles and apps, extensions, and new versions.
import { type ChromeState } from '../../../shared/chrome';
import { el, heading, note, row } from '../../parts';
import { tell } from '../ui';
import { back, flip, onToNext, once, set, sure, sureApp, type Settings } from './rows';
import { l, ln } from '../../../shared/i18n';

/** Profiles and apps: looking for reviewed profiles, importing them, and removing apps. */
export function profilesPage(st: Settings, s: ChromeState): Node[] {
  const items: Node[] = [
    heading(l('Profiles and apps'), 'layers'),
    note(ln(st.profiles, '{n} profile on this machine.', '{n} profiles on this machine.')),
    ...betterInNewer(st.betterInNewer),
    flip(
      'set-catalogue',
      l('Look for reviewed profiles every day'),
      st.catalogue,
      set('catalogue', st.catalogue ? false : null),
    ),
    once('set-catalogue-now', l('Look for reviewed profiles now'), 'updateCatalogue', 'update'),
    row('set-import', l('Import profiles from USB'), () => tell({ kind: 'menu', action: 'importProfiles' }), {
      icon: 'folder',
    }),
  ];
  if (s.home.apps.length) items.push(el('h2', { text: l('Apps') }));
  // By the app, not its place in the list: Crumpet Market may add or remove one between the two presses.
  for (const a of s.home.apps) {
    const id = `set-app-${a.id}`;
    items.push(
      sureApp(id, a, () => {
        onToNext('set-app-', id);
        tell({ kind: 'removeApp', id: a.id });
      }),
    );
  }
  items.push(back());
  return items;
}

/**
 * The catalogue has a profile for these sites that only a later version can
 * use (docs/VERSIONING.md). Said in Settings only: it is not worth a notice.
 */
function betterInNewer(names: readonly string[]): Node[] {
  if (!names.length) return [];
  return [
    el('p', {
      id: 'set-better-in-newer',
      cls: 'where',
      text: ln(
        names.length,
        'A newer version of {app} supports this site better: {names}.',
        'A newer version of {app} supports these sites better: {names}.',
        { names: names.join(', ') },
      ),
    }),
  ];
}

/** Extensions: the way to the store, the ones installed, and whether newer versions are looked for. */
export function extensionsPage(st: Settings): Node[] {
  const items: Node[] = [
    heading(l('Extensions'), 'plug'),
    note(
      l(
        'Extensions come from the Chrome Web Store. Open the store, go to an extension\'s page, then choose "Add this extension" on the menu\'s page about the page in front.',
      ),
    ),
    row(
      'ext-store',
      l('Open the Chrome Web Store'),
      () => tell({ kind: 'open', input: 'https://chromewebstore.google.com/category/extensions' }),
      { icon: 'globe', chevron: true },
    ),
  ];
  if (st.extensions.length) items.push(el('h2', { text: l('Installed') }));
  st.extensions.forEach((x, i) => {
    if (x.opens)
      items.push(
        row(`ext-open-${i}`, x.name, () => tell({ kind: 'extension', op: 'open', id: x.id }), {
          icon: 'plug',
          value: x.version,
          chevron: true,
          say: l('Open "{name}"', { name: x.name }),
        }),
      );
    else items.push(note(l('"{name}" ({version}) has no page of its own.', { name: x.name, version: x.version })));
    if (x.held)
      items.push(
        note(
          l(
            'Version {version} of "{name}" is out, and was not taken: it would also be able to: {things}. To take it, remove "{name}" and add it again from the store, which asks you first.',
            {
              version: x.held.version,
              name: x.name,
              things: x.held.adds.map((a) => a.charAt(0).toLowerCase() + a.slice(1)).join('; '),
            },
          ),
        ),
      );
    items.push(
      sure(
        `ext-remove-${i}`,
        l('Remove "{name}"', { name: x.name }),
        l('Press again to remove "{name}"', { name: x.name }),
        () => tell({ kind: 'extension', op: 'remove', id: x.id }),
      ),
    );
  });
  if (!st.extensions.length) items.push(note(l('None are installed.')));
  items.push(
    flip(
      'ext-updates',
      l('Look for newer versions of extensions every day'),
      st.extensionUpdates,
      set('extensionUpdates', st.extensionUpdates ? false : null),
    ),
    note(
      l(
        'Not every extension works: {app} is not Chrome, and some need things it does not have. They are made for a mouse; pointer mode helps. Extensions do not run in private tabs or in apps that keep their own sign-ins.',
      ),
    ),
    back(),
  );
  return items;
}

/** New versions: the version running, and whether newer ones are installed, announced or not looked for. */
export function updatesPage(st: Settings, s: ChromeState): Node[] {
  const u = st.update;
  if (u.withSystem)
    return [
      heading(l('New versions'), 'update'),
      el('p', { cls: 'lead', text: l('This is version {version}.', { version: s.version }) }),
      note(u.howTo),
      back(),
    ];
  const words = {
    install: u.canInstall ? l('installed by themselves') : l('looked for, and you are told'),
    tell: l('looked for, and you are told'),
    off: l('not looked for'),
  } as const;
  const short = {
    install: u.canInstall ? l('Installed for you') : l('You are told'),
    tell: l('You are told'),
    off: l('Not looked for'),
  } as const;
  const next = { install: 'tell', tell: 'off', off: null } as const;
  return [
    heading(l('New versions'), 'update'),
    el('p', { cls: 'lead', text: l('This is version {version}. {words}', { version: s.version, words: u.words }) }),
    row('set-updates', l('New versions are'), set('updates', next[u.mode]), {
      value: short[u.mode],
      say: l('New versions are: {mode}', { mode: words[u.mode] }),
    }),
    note(u.howTo),
    note(l('The request names this project and nothing about you or the sites you visit.')),
    once('check-update', l('Look for a new version now'), 'checkUpdate', 'update'),
    back(),
  ];
}
