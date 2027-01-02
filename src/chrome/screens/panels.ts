// The smaller panels: find in page, the PIN, reader view, tabs, history, downloads, About, questions, typing from a phone.
import { aboutTitle, background, HELP, notice, SHORTCUT_HELP } from '../../shared/about';
import { type ChromeState } from '../../shared/chrome';
import { tooMany } from '../../shared/lock';
import { HARMFUL_WORDS } from '../../shared/harmful';
import { PROTECTED_VIDEO_WORDS } from '../../shared/protected-video';
import { button, el, heading, icon, note, progressBar, row, setProgress, stepButton, systemsWords } from '../parts';
import { render } from './render';
import { tell, ui } from './ui';
import { onToNext } from './settings/rows';
import { l, ln } from '../../shared/i18n';

/** Find words on the page in front: a field, and next and previous. What was typed stays while the panel is open. */
export function findPanel(): Node[] {
  const field = el('input', { id: 'find-text' });
  field.type = 'text';
  field.value = ui.finding;
  field.placeholder = l('Words to find');
  field.setAttribute('aria-label', l('Words to find'));
  field.setAttribute('enterkeyhint', 'search');
  field.autocapitalize = 'off';
  field.spellcheck = false;
  const look = (forward: boolean) => (): void => {
    if (ui.finding.trim()) tell({ kind: 'find', text: ui.finding, forward });
  };
  field.addEventListener('input', () => (ui.finding = field.value));
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    field.blur();
    look(true)();
    const next = document.getElementById('find-next');
    if (next) ui.layer?.focus(next);
  });
  return [
    heading(l('Find on this page'), 'search'),
    field,
    el('div', { cls: 'pair' }, [
      button('find-previous', l('Previous'), look(false), false, 'back'),
      button('find-next', l('Next'), look(true), false, 'forward'),
    ]),
    note(
      l(
        'Each place the words are found is marked on the page. The part of the page under this panel cannot be seen until it is closed.',
      ),
    ),
    row('find-close', l('Close'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }),
  ];
}

/**
 * A dot for each of the four digits, filled for those entered. The digits
 * themselves are never drawn or said; how many there are is, by words that
 * stay in place and change, which is what a screen reader listens for.
 */
function pinDots(): HTMLElement {
  const dots = el('p', { id: 'pin-dots' }, [
    ...[0, 1, 2, 3].map(() => el('i')),
    el('span', { id: 'pin-said', cls: 'said' }),
  ]);
  dots.setAttribute('role', 'status');
  fillDots(dots);
  return dots;
}
function fillDots(dots: HTMLElement): void {
  dots.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('in', i < ui.pinDigits.length));
  dots.querySelector('.said')!.textContent = `${ui.pinDigits.length} of 4 digits entered`;
}

/** One press on the PIN screen: a digit or 'delete'. The fourth digit sends the PIN to the shell and empties the dots. */
export function pinKey(key: string): void {
  if (ui.state?.panel !== 'pin') return;
  if (key === 'delete') ui.pinDigits = ui.pinDigits.slice(0, -1);
  else if (/^\d$/.test(key) && ui.pinDigits.length < 4) ui.pinDigits += key;
  if (ui.pinDigits.length === 4) {
    const digits = ui.pinDigits;
    ui.pinDigits = '';
    tell({ kind: 'pin', digits });
  }
  const dots = document.getElementById('pin-dots');
  if (dots) fillDots(dots);
}

/** The PIN screen: ten digits to press with OK (or the number buttons of a remote), shown only as dots. */
export function pinPanel(s: ChromeState): Node[] {
  const p = s.pin;
  const word = (b: HTMLButtonElement): HTMLButtonElement => {
    b.className = 'word';
    return b;
  };
  const pad = el(
    'div',
    { cls: 'pinpad' },
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => button(`pin-${d}`, d, () => pinKey(d))),
  );
  const last = el('div', { cls: 'pinpad' }, [
    word(button('pin-delete', l('Delete'), () => pinKey('delete'))),
    button('pin-0', '0', () => pinKey('0')),
    word(button('pin-cancel', l('Cancel'), () => tell({ kind: 'menu', action: 'close' }))),
  ]);
  const items: Node[] = [heading('PIN', 'lock'), el('p', { cls: 'lead', text: p?.title ?? '' }), pinDots()];
  if (p && p.waitSeconds > 0)
    items.push(
      el('p', {
        id: 'pin-wait',
        cls: 'where warn',
        text: tooMany(p.waitSeconds * 1000),
      }),
    );
  items.push(pad, last);
  if (p?.note) items.push(note(p.note));
  return items;
}

/** How big the reader view's words are; kept while Crumpet Browser is open. */
const READER_SIZES = [3, 3.6, 4.4, 5.4, 6.6] as const;
let readerSize = 1;

/** Reader view: the words of the article, big, on a screen of their own. Up and Down move through it. */
export function readerPanel(s: ChromeState): Node[] {
  const r = s.reader;
  if (!r) return [heading(l('Reader view'), 'book')];
  const size = (step: number) => (): void => {
    readerSize = Math.min(READER_SIZES.length - 1, Math.max(0, readerSize + step));
    render();
  };
  const tags = { heading: 'h2', text: 'p', item: 'li', quote: 'blockquote', code: 'pre' } as const;
  const minutes = Math.max(1, Math.round(r.blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0) / 220));
  // Items that follow one another are one list, so a screen reader says "list" and counts them.
  const body: HTMLElement[] = [];
  for (const b of r.blocks.filter((b, i) => !(i === 0 && b.kind === 'heading' && b.text.trim() === r.title.trim()))) {
    const block = el(tags[b.kind] ?? 'p', { text: b.text });
    const last = body[body.length - 1];
    if (b.kind !== 'item') body.push(block);
    else if (last?.tagName === 'UL') last.append(block);
    else body.push(el('ul', {}, [block]));
  }
  const article = el('article', { id: 'reader-text' }, [
    el('h1', { text: r.title || r.site }),
    el('p', {
      cls: 'where',
      text: ln(minutes, '{site} · about {n} minute to read', '{site} · about {n} minutes to read', { site: r.site }),
    }),
    ...body,
  ]);
  article.style.fontSize = `${READER_SIZES[readerSize]}vh`;
  return [
    el('div', { cls: 'pair', id: 'reader-bar' }, [
      button('reader-close', l('Close reader view'), () => tell({ kind: 'menu', action: 'close' }), false, 'back'),
      el('span', { cls: 'spacer' }),
      stepButton(
        'reader-smaller',
        l('Smaller words'),
        size(-1),
        readerSize === 0 ? l('these are the smallest') : null,
        'minus',
      ),
      stepButton(
        'reader-bigger',
        l('Bigger words'),
        size(1),
        readerSize === READER_SIZES.length - 1 ? l('these are the biggest') : null,
        'plus',
      ),
    ]),
    article,
  ];
}

/** The open tabs: bring one in front, close one, or open another. */
export function tabsPanel(s: ChromeState): Node[] {
  const items: Node[] = [
    heading(l('Tabs'), 'tabs'),
    el('div', { cls: 'pair' }, [
      button('tab-new', l('New tab'), () => tell({ kind: 'tab', op: 'new' }), false, 'plus'),
      button('tab-private', l('New private tab'), () => tell({ kind: 'tab', op: 'private' }), false, 'private'),
    ]),
  ];
  s.tabs.forEach((t, i) => {
    const what = t.site ? (t.title ? `${t.title} (${t.site})` : t.site) : l('Empty tab');
    const name = t.private ? l('Private: {what}', { what }) : what;
    const open = row(
      `tab-${i}`,
      t.site ? t.title || t.site : l('Empty tab'),
      () => tell({ kind: 'tab', op: 'switch', id: t.id }),
      {
        ...(t.private ? { icon: 'private' as const } : {}),
        named: Boolean(t.site),
        sub: [t.private ? l('Private') : '', t.site, t.current ? l('In front now') : ''].filter(Boolean).join(' · '),
        cls: `grow${t.current ? ' chosen' : ''}`,
        say: t.current ? l('{name}: in front now', { name }) : name,
      },
    );
    if (s.tabs.length < 2) return void items.push(open);
    const close = button(`tab-close-${i}`, '', () => tell({ kind: 'tab', op: 'close', id: t.id }));
    close.append(icon('close'));
    close.setAttribute('aria-label', l('Close: {name}', { name }));
    items.push(el('div', { cls: 'pair' }, [open, close]));
  });
  if (s.closedTabs > 0)
    items.push(
      row('tab-reopen', l('Open the tab closed last'), () => tell({ kind: 'tab', op: 'reopen' }), { icon: 'history' }),
    );
  items.push(row('tabs-close', l('Close this list'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }));
  return items;
}

/** The history's rows that have the words searched for, under the day each was opened. At most 80 are drawn. */
function historyRows(s: ChromeState): Node[] {
  const words = ui.historyWords.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = s.history ?? [];
  const items: Node[] = [];
  let day = '';
  let shown = 0;
  // Rows go by the page's address, not by their place: a page that arrives meanwhile moves the places.
  all.forEach((v) => {
    const hay = `${v.title} ${v.site} ${v.url}`.toLowerCase();
    if (!words.every((w) => hay.includes(w)) || shown >= 80) return;
    shown += 1;
    if (v.day !== day) {
      const head = el('h2', { text: (day = v.day) });
      // The two of these words that are the program's own (shared/history.ts, dayHeading).
      items.push(day === l('Today') || day === l('Yesterday') ? head : systemsWords(head));
    }
    const open = row(`visit-${v.url}`, v.title || v.site, () => tell({ kind: 'openVisit', url: v.url }), {
      sub: v.site,
      named: true,
      value: v.time,
      cls: 'grow',
      say: v.text,
    });
    const forget = button(`forget-visit-${v.url}`, '', () => {
      onToNext('forget-visit-', `forget-visit-${v.url}`);
      tell({ kind: 'forgetVisit', url: v.url });
    });
    forget.append(icon('close'));
    forget.setAttribute('aria-label', l('Take out of the history: {site}', { site: v.title || v.site }));
    items.push(el('div', { cls: 'pair' }, [open, forget]));
  });
  if (!shown && all.length) items.push(note(l('No page in the history has those words.')));
  return items;
}

/** The pages opened lately. Pressing one opens it; the cross beside it takes it out of the history. */
export function historyPanel(s: ChromeState): Node[] {
  const items: Node[] = [heading(l('History'), 'history')];
  const list = s.history ?? [];
  if (!list.length)
    items.push(
      el('p', { cls: 'lead', text: l('No pages yet.') }),
      note(l('Settings, under Privacy, says whether a history is kept.')),
    );
  else {
    const field = el('input', { id: 'history-find' });
    field.type = 'text';
    field.value = ui.historyWords;
    field.placeholder = l('Search the history');
    field.setAttribute('aria-label', l('Search the history'));
    field.setAttribute('enterkeyhint', 'search');
    field.autocapitalize = 'off';
    field.spellcheck = false;
    // Only the list is drawn again as words are typed, so the field keeps what is in it.
    field.addEventListener('input', () => {
      ui.historyWords = field.value;
      document.getElementById('visits')?.replaceChildren(...historyRows(s));
    });
    items.push(field, el('div', { id: 'visits', cls: 'list' }, historyRows(s)));
  }
  items.push(row('history-close', l('Close'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }));
  return items;
}

type Download = ChromeState['downloads'][number];
const underWay = (d: Download): boolean => d.state === 'going' || d.state === 'saving';
/** How a download stands, in a line. */
function downloadLine(d: Download): string {
  const said = { saved: 'Saved', unsaved: 'Not saved', cancelled: 'Cancelled', failed: 'Failed' } as const;
  return `${d.name}: ${underWay(d) ? d.progress : said[d.state as keyof typeof said]}`;
}
/** What the downloads panel is made of. While it stays the same, only words and bars in it change. */
const downloadsShape = (s: ChromeState): string =>
  JSON.stringify([s.surface, s.downloads.map((d) => [d.id, d.name, d.state, d.share !== null]), s.pastDownloads]);
let drawnDownloads = '';

/**
 * Brings the open downloads panel up to date in place; false when it has to
 * be drawn again. The shell sends how far each has got every second, and a
 * panel drawn again is, to a screen reader, a new one: it started from the
 * top each second and nothing else could be heard.
 */
export function downloadsGoOn(s: ChromeState): boolean {
  if (downloadsShape(s) !== drawnDownloads) return false;
  for (const d of s.downloads) {
    const line = document.getElementById(`dl-line-${d.id}`);
    if (!line) return false;
    if (line.textContent !== downloadLine(d)) line.textContent = downloadLine(d);
    const bar = document.getElementById(`dl-bar-${d.id}`);
    if (bar && d.share !== null) setProgress(bar, d.progress, d.share);
  }
  return true;
}

/** What was downloaded in this run and how each one went. Crumpet Browser does not open the files. */
export function downloadsPanel(s: ChromeState): Node[] {
  drawnDownloads = downloadsShape(s);
  const items: Node[] = [heading(l('Downloads'), 'download')];
  for (const d of s.downloads) {
    const going = underWay(d);
    const line = note(downloadLine(d));
    line.id = `dl-line-${d.id}`;
    items.push(line);
    if (going && d.share !== null) {
      const bar = progressBar(d.name, d.progress, d.share);
      bar.id = `dl-bar-${d.id}`;
      items.push(bar);
    }
    if (d.state === 'unsaved')
      items.push(
        row(
          `dl-save-${d.id}`,
          l('Try to save {name} again', { name: d.name }),
          () => tell({ kind: 'saveDownload', id: d.id }),
          {
            icon: 'download',
            sub: l('Kept until {app} closes. Settings has the folder'),
          },
        ),
      );
    if (going)
      items.push(
        row(
          `dl-cancel-${d.id}`,
          l('Cancel {name}', { name: d.name }),
          () => tell({ kind: 'cancelDownload', id: d.id }),
          {
            icon: 'close',
          },
        ),
      );
  }
  if (s.pastDownloads.length) {
    items.push(el('h2', { text: l('Saved earlier') }));
    for (const name of s.pastDownloads) items.push(note(name));
  }
  items.push(row('downloads-close', l('Close'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }));
  return items;
}

/** About and help: the notice, what each button does, and what is fetched in the background (Hard rule 12). */
export function aboutPanel(s: ChromeState): Node[] {
  const list = el('dl');
  for (const [keys, what] of HELP) list.append(el('dt', { text: l(what) }), el('dd', { text: l(keys) }));
  const more = el('dl');
  for (const [keys, what] of SHORTCUT_HELP) more.append(el('dt', { text: l(what) }), el('dd', { text: l(keys) }));
  return [
    heading(aboutTitle(s.version)),
    el('p', { text: notice() }),
    el('h2', { text: l('Buttons') }),
    list,
    el('h2', { text: l('With a keyboard plugged in') }),
    more,
    ...(s.unsandboxed
      ? [
          el('h2', { text: l('Running without the sandbox') }),
          el('p', {
            text: l(
              "This copy started without its sandbox, because this system did not let it make one. On Ubuntu 24.04 and later the AppImage is kept from making one by the system's AppArmor rules, and starts without it. To have it back: use the Flatpak file, which has its sandbox there; or the tar.gz, set up as its instructions on the project's page say (the sandbox helper made owned by the system, or an AppArmor profile for it). {app} does not change the system's rules for you.",
            ),
          }),
        ]
      : []),
    el('h2', { text: l('What {app} fetches by itself') }),
    el('p', { text: s.shell?.fetches ?? background() }),
    // Always in sight, at the foot of the panel: the arrows move the words (index.ts), and the highlight stays here.
    el('div', { id: 'about-foot' }, [
      row('about-close', l('Close'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }),
    ]),
  ];
}

/**
 * A question from the shell that needs a yes or a no. The no always has the
 * id 'prompt-deny', which is where render() puts the highlight first (but for
 * the question about protected video).
 */
export function promptPanel(s: ChromeState): Node[] {
  const said = questionOf(s);
  // The answers stay in sight at the foot while a long question is read above them.
  const from = said.findIndex((n) => n instanceof HTMLButtonElement);
  return [...said.slice(0, from), el('div', { id: 'prompt-answers', cls: 'list' }, said.slice(from))];
}

/** The words of the question on screen, and after them its answers. */
function questionOf(s: ChromeState): Node[] {
  const answer = (allow: boolean) => (): void => tell({ kind: 'answer', allow });
  const lead = (text: string): HTMLElement => el('p', { cls: 'lead', text });
  const yes = (text: string): HTMLButtonElement => row('prompt-allow', text, answer(true), { icon: 'check' });
  const no = (text: string): HTMLButtonElement => row('prompt-deny', text, answer(false), { icon: 'close' });
  if (s.prompt?.what === 'profile') {
    return [
      heading(l('Use this profile?'), 'layers'),
      lead(
        l('"{name}" (version {version}) is a profile someone gave you. Nobody has reviewed it.', {
          name: s.prompt.name,
          version: s.prompt.version,
        }),
      ),
      el('p', {
        text: s.prompt.more
          ? ln(s.prompt.more, 'It applies to: {sites} and {n} more site', 'It applies to: {sites} and {n} more sites', {
              sites: s.prompt.hosts.join(', '),
            })
          : l('It applies to: {sites}', { sites: s.prompt.hosts.join(', ') }),
      }),
      el('p', {
        text: l(
          'A profile is settings, not a program: it tells {app} where things are on a site and cannot run anything. Your answer is remembered.',
        ),
      }),
      yes(l('Use it')),
      no(l('Do not use it')),
    ];
  }
  if (s.prompt?.what === 'extension') {
    return [
      heading(l('Add this extension?'), 'plug'),
      note(l('{name} (version {version})', { name: s.prompt.name, version: s.prompt.version })),
      lead(l('It will be able to:')),
      ...s.prompt.can.map((c) => el('p', { text: `• ${c}` })),
      ...s.prompt.cannot.map((c) => el('p', { cls: 'warn', text: c })),
      el('p', {
        text: l(
          'An extension is a program written by someone else. {app} has not looked at it. Add it only if you trust who made it.',
        ),
      }),
      yes(l('Add it')),
      no(l('Do not add it')),
    ];
  }
  if (s.prompt?.what === 'harmful') {
    return [
      heading(l(HARMFUL_WORDS.title), 'warn'),
      lead(HARMFUL_WORDS.lead(s.prompt.site)),
      el('p', { text: l(HARMFUL_WORDS.more) }),
      no(l(HARMFUL_WORDS.no)),
      yes(l(HARMFUL_WORDS.yes)),
    ];
  }
  if (s.prompt?.what === 'protectedVideo') {
    return [
      heading(l(PROTECTED_VIDEO_WORDS.title), 'download'),
      lead(l(PROTECTED_VIDEO_WORDS.lead)),
      el('p', { text: l(PROTECTED_VIDEO_WORDS.whose) }),
      el('p', { text: [l(PROTECTED_VIDEO_WORDS.install), PROTECTED_VIDEO_WORDS.when(s.prompt.restarts)].join(' ') }),
      el('p', { text: l(PROTECTED_VIDEO_WORDS.without) }),
      yes(l(PROTECTED_VIDEO_WORDS.yes)),
      row(
        'prompt-later',
        l(PROTECTED_VIDEO_WORDS.later),
        () => tell({ kind: 'answer', allow: false, remember: false }),
        {
          icon: 'history',
          sub: l(PROTECTED_VIDEO_WORDS.laterSub),
        },
      ),
      no(l(PROTECTED_VIDEO_WORDS.no)),
    ];
  }
  if (s.prompt?.what === 'window') {
    return [
      heading(l('Open this site?'), 'globe'),
      lead(l('{page} wants to open {site}.', { page: s.prompt.from || l('This page'), site: s.prompt.site })),
      el('p', {
        text: l(
          'An advertisement can do this, to put another site in place of the one you are on. If you did not ask for it, stay here.',
        ),
      }),
      yes(l('Open it')),
      no(l('Stay here')),
    ];
  }
  if (s.prompt?.what === 'certificate') {
    const { site, choices } = s.prompt;
    return [
      heading(l('Say who you are?'), 'shield'),
      lead(l('{site} asks for a certificate from this device.', { site })),
      el('p', {
        text: l(
          'A certificate names you, often in full, and proves it is you. Work and government sites use them to sign you in. Send one only to a site you know.',
        ),
      }),
      ...choices.map((c, i) =>
        row(
          `prompt-choice-${i}`,
          l('Send "{name}"', { name: c.name }),
          () => tell({ kind: 'answer', allow: true, choice: i }),
          {
            icon: 'check',
            sub: l('From {issuer}', { issuer: c.issuer }),
            say: l('Send "{name}", from {issuer}', { name: c.name, issuer: c.issuer }),
          },
        ),
      ),
      no(l('Do not send any')),
    ];
  }
  if (s.prompt?.what === 'login') return loginPanel(s.prompt);
  if (s.prompt?.what === 'voiceModel') {
    return [
      heading(l('Fetch the speech model?'), 'mic'),
      lead(
        l(
          'To understand speech, {app} needs a model of {size}. It is fetched once, from its makers at download.moonshine.ai.',
          { size: s.prompt.size },
        ),
      ),
      el('p', {
        text: l(
          'After that, what you say is worked out on this machine and is never sent anywhere. English only for now. Settings, under Remote and keyboard buttons, removes the model.',
        ),
      }),
      yes(l('Fetch it')),
      no(l('Not now')),
    ];
  }
  if (s.prompt?.what === 'password') {
    return [
      heading(l('Keep this password?'), 'lock'),
      lead(
        s.prompt.user
          ? l('For {user} at {site}.', { user: s.prompt.user, site: s.prompt.site })
          : l('For {site}.', { site: s.prompt.site }),
      ),
      el('p', {
        text: l(
          "It is kept on this machine only, encrypted by the system's keyring, and offered back on that site's sign-in page. Settings, under Passwords, removes it.",
        ),
      }),
      yes(l('Keep it')),
      no(l('Not now')),
      row('prompt-never', l('Never for this site'), () => tell({ kind: 'answer', allow: false, never: true }), {
        cls: 'quiet',
      }),
    ];
  }
  if (s.prompt?.what === 'handBack' && s.prompt.kind === 'signIn') {
    return [
      heading(l('Sign that program in?'), 'shield'),
      lead(l('The program that opened {app} is asking {wants}.', { wants: s.prompt.wants })),
      // Said in plain words: this is more than a list.
      el('p', {
        text: s.prompt.whole
          ? l(
              'It would be able to use your whole {site} account as you do, not only your games, until you sign it out. Your password is not shared.',
              { site: s.prompt.site },
            )
          : l(
              'It would be able to act as you on {site}: to see what you own there and download it, until you sign it out. Your password is not shared.',
              { site: s.prompt.site },
            ),
      }),
      note(
        l('{app} cannot tell which program that is. The sign-in would be written to this file: {to}', {
          to: s.prompt.to,
        }),
      ),
      yes(l('Sign it in')),
      no(l('Do not share')),
    ];
  }
  if (s.prompt?.what === 'handBack') {
    return [
      heading(l('Share this?'), 'shield'),
      lead(l('The program that opened {app} is asking for {wants}.', { wants: s.prompt.wants })),
      el('p', {
        text: l(
          'Only that list is shared, once, with that program on this device. Your password and your sign-in to {site} are not.',
          { site: s.prompt.site },
        ),
      }),
      // Crumpet Browser cannot know which program asked. Where the answer goes is what it does know, and it says so.
      note(
        l('{app} cannot tell which program that is. The list would be written to this file: {to}', { to: s.prompt.to }),
      ),
      yes(l('Share the list')),
      no(l('Do not share')),
    ];
  }
  if (s.prompt?.what === 'download') {
    return [
      heading(l('Download this file?'), 'download'),
      // The name is the site's to choose, so it stands apart from what Crumpet Browser says about it.
      note(s.prompt.name),
      lead(
        s.prompt.size
          ? l('{size}, from {site}.', { size: s.prompt.size, site: s.prompt.site })
          : l('From {site}.', { site: s.prompt.site }),
      ),
      el('p', {
        text: l('It will be saved in {folder}. {app} does not open downloaded files.', { folder: s.prompt.folder }),
      }),
      yes(l('Download')),
      no(l('Cancel')),
    ];
  }
  const site = s.prompt?.what === 'permission' ? s.prompt.site : l('This site');
  const wants = s.prompt?.what === 'permission' ? s.prompt.wants : l('do something');
  return [
    heading(l('Allow this?'), 'shield'),
    lead(l('{site} wants to {wants}.', { site, wants })),
    el('p', {
      text: l(
        'Your answer is remembered for this site. Settings, under What sites may ask for, can forget it. Back asks again next time.',
      ),
    }),
    yes(l('Allow')),
    no(l('Do not allow')),
  ];
}

/** A site that asks for a name and password and has no page for it: routers, printers and home servers do. */
function loginPanel(asked: { site: string; secure: boolean; again: boolean }): Node[] {
  const send = (): void => {
    // Nothing entered yet: to the first field, not to the site.
    if (!ui.login.user && !ui.login.password) {
      ui.layer?.focus(user);
      user.focus();
      return;
    }
    const { user: name, password } = ui.login;
    ui.login = { user: '', password: '' };
    tell({ kind: 'login', user: name, password });
  };
  const field = (id: string, label: string, which: 'user' | 'password', enter: () => void): HTMLInputElement => {
    const input = el('input', { id });
    input.type = which === 'password' ? 'password' : 'text';
    input.value = ui.login[which];
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    input.setAttribute('enterkeyhint', which === 'password' ? 'go' : 'next');
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.addEventListener('input', () => (ui.login[which] = input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      input.blur();
      enter();
    });
    return input;
  };
  const password = field('login-password', l('Password'), 'password', send);
  const user = field('login-user', l('Name'), 'user', () => {
    ui.layer?.focus(password);
    password.focus();
  });
  return [
    heading(l('Sign in'), 'lock'),
    el('p', {
      cls: 'lead',
      text: asked.again
        ? l('{site} did not take that name and password.', { site: asked.site })
        : l('{site} asks for a name and password.', { site: asked.site }),
    }),
    ...(asked.secure
      ? []
      : [
          el('p', {
            cls: 'warn',
            text: l('They are not sent privately: someone on the same network could read them.'),
          }),
        ]),
    user,
    password,
    row('login-send', l('Sign in'), send, { icon: 'check' }),
    row('login-cancel', l('Do not sign in'), () => tell({ kind: 'answer', allow: false }), { icon: 'close' }),
    note(l('{app} does not keep them. The site stays signed in until {app} closes.')),
  ];
}

/** A square code for a phone's camera, drawn as one path of little squares, dark on white with a clear border. */
function scanCode(rows: string[]): SVGSVGElement {
  const SVG = 'http://www.w3.org/2000/svg';
  const size = rows.length;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('id', 'scan-code');
  svg.setAttribute('viewBox', `-4 -4 ${size + 8} ${size + 8}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', l('A code for a phone camera to scan'));
  const back = document.createElementNS(SVG, 'rect');
  for (const [k, v] of Object.entries({
    x: '-4',
    y: '-4',
    width: String(size + 8),
    height: String(size + 8),
    fill: '#fff',
  }))
    back.setAttribute(k, v);
  const dots = document.createElementNS(SVG, 'path');
  let d = '';
  rows.forEach((line, y) => [...line].forEach((bit, x) => (d += bit === '1' ? `M${x} ${y}h1v1h-1z` : '')));
  dots.setAttribute('d', d);
  dots.setAttribute('fill', '#000');
  svg.append(back, dots);
  return svg;
}

/** Typing from a phone: the code to scan, the address, and how to turn it off. */
export function phonePanel(s: ChromeState): Node[] {
  const p = s.phone;
  const items: Node[] = [heading(l('Type from a phone'), 'remote')];
  if (!p) return items;
  items.push(
    el('p', {
      cls: 'lead',
      id: 'phone-state',
      text: p.connected ? l('A phone is connected.') : l("Point your phone's camera at this code."),
    }),
    scanCode(p.code),
    note(
      l(
        'Use a phone on the same home network. It becomes a remote, and a keyboard for the box selected here. The code opens {url}',
        { url: p.url },
      ),
    ),
    row('phone-close', l('Done'), () => tell({ kind: 'menu', action: 'close' }), { icon: 'check' }),
    row('phone-off', l('Turn typing from a phone off'), () => tell({ kind: 'menu', action: 'phoneOff' }), {
      icon: 'close',
      cls: 'quiet',
    }),
    note(
      p.offered
        ? l(
            'This came up by itself because a program asked for this sign-in. {app} answers on your home network at that address until the sign-in is over. What a phone sends is sealed, so someone only listening on the network cannot read it; someone able to change traffic on your network could read it and interfere.',
          )
        : l(
            'While it is on, {app} answers on your home network at that address. What a phone sends is sealed, so someone only listening on the network cannot read it; someone able to change traffic on your network could read it and interfere. It goes off when {app} closes.',
          ),
    ),
  );
  return items;
}
