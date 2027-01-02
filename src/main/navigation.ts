// Which addresses the page view may open, why one was refused, and what to
// tell the person at the screen. Pure: no Electron imports, so every rule
// here is unit-tested.
import { looksLikeSpendUrl } from '../layer/guard/purchase-guard';
import { COLOUR } from '../shared/colours';
import { PRODUCT } from '../shared/product';
import { onHomeSite } from '../shared/lock';
import { extensionOfPage } from '../shared/extensions';
import { direction, l, uiLanguage } from '../shared/i18n';

/** Why an address is not opened. Each has its own words in `blockedMessage`. */
export type BlockReason = 'not-web' | 'credentials' | 'automation-spend' | 'not-secure' | 'locked' | 'harmful';

/**
 * Crumpet Browser opens web addresses: http and https. Files on this machine,
 * script and data addresses and the browser's own internal pages are never
 * opened in the page view (ARCHITECTURE.md section 2). An address carrying a
 * user name or password is refused too: it is a common disguise for a
 * look-alike site.
 */
export function blockReason(
  url: string,
  opts: {
    automation: boolean;
    httpsOnly?: boolean;
    onlySites?: readonly string[] | null;
    extensions?: readonly string[];
    /** True for an address on a list of harmful sites that the person has not said to open anyway (shared/harmful.ts). */
    harmful?: (url: string) => boolean;
  },
): BlockReason | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'not-web';
  }
  // A blank page is what a site's own pop-up starts as.
  if (url === 'about:blank') return null;
  // An installed extension's own pages (its settings, its panel) are opened like pages.
  const extension = extensionOfPage(url);
  if (extension && opts.extensions?.includes(extension)) return null;
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'not-web';
  if (!u.hostname) return 'not-web';
  if (u.username || u.password) return 'credentials';
  // Automation must never reach a payment or sign-up flow, even by URL.
  if (opts.automation && looksLikeSpendUrl(url)) return 'automation-spend';
  // "Open only pages sent privately": plain http is refused, except on this machine, where nobody is on the way.
  if (
    opts.httpsOnly &&
    u.protocol === 'http:' &&
    u.hostname !== 'localhost' &&
    u.hostname !== '127.0.0.1' &&
    u.hostname !== '[::1]'
  )
    return 'not-secure';
  // The parental lock: only the sites on Home open until the PIN is given.
  if (opts.onlySites && !onHomeSite(url, opts.onlySites)) return 'locked';
  // Last, so that what is refused outright is never offered as "open it anyway".
  if (opts.harmful?.(url)) return 'harmful';
  return null;
}

/**
 * Whether the page at `here` may lead to `url`. An extension's own pages are
 * reached from that extension's pages alone, and by the person (its button,
 * Settings): the engine keeps websites away from them, and an address the
 * shell itself loads is not looked at by the engine.
 */
export function mayLeadTo(here: string, url: string): boolean {
  if (!/^chrome-extension:/i.test(url.trim())) return true;
  const extension = extensionOfPage(url);
  return extension !== null && extensionOfPage(here) === extension;
}

const MAX_DESCRIPTION = 80;

/** Host and path only. Queries and fragments can carry tokens, so they are never shown or logged. */
export function describeBlockedUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return l('(unreadable address)');
  }
  if (!u.host) return l('({protocol} address)', { protocol: u.protocol });
  // An address refused only for not being https looks allowed without its scheme.
  const text = (u.protocol === 'https:' ? '' : `${u.protocol}//`) + u.host + u.pathname;
  return text.length > MAX_DESCRIPTION ? `${text.slice(0, MAX_DESCRIPTION)}…` : text;
}

/** One line, shown as a toast over the page that stays on screen. */
export function blockedMessage(reason: BlockReason): string {
  if (reason === 'automation-spend') return 'Blocked: automation mode never opens purchase or sign-up pages';
  if (reason === 'credentials') return l('Blocked: that address carries a user name or password');
  if (reason === 'locked') return l('Locked: only the sites on Home can be opened. The menu can unlock with the PIN');
  if (reason === 'harmful') return l('Not opened: that site is on a list of sites that may be harmful');
  if (reason === 'not-secure')
    return l('Not opened: that page is not sent privately (http). Settings can allow such pages');
  return l('Blocked: {app} only opens web addresses');
}

const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A self-contained notice page: no scripts, no remote resources. Every argument is escaped. */
function noticePage(
  title: string,
  heading: string,
  paragraphs: readonly string[],
  detail?: { label: string; value: string },
  calm = false,
  actions: readonly { label: string; href: string; held?: boolean }[] = [],
): string {
  // Links the highlight can land on: the page is otherwise only words, and a
  // remote with no Menu key had nothing to press. Web addresses only.
  const links = actions.filter((a) => /^https?:\/\//i.test(a.href));
  const html = `<!doctype html>
<html lang="${uiLanguage()}" dir="${direction(uiLanguage())}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(PRODUCT.name)}: ${escapeHtml(title)}</title>
<style>
  html, body { height: 100%; margin: 0; background: ${COLOUR.bg}; color: ${COLOUR.text}; font: 3.2vh/1.45 system-ui, sans-serif; }
  main { box-sizing: border-box; height: 100%; max-width: 72vw; margin: 0 auto; padding: 5vh 0; display: flex; flex-direction: column; justify-content: center; gap: 1.8vh; }
  .sign { width: 9vh; height: 9vh; margin-bottom: 1vh; fill: none; stroke: ${COLOUR.warn}; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .sign.calm { stroke: ${COLOUR.accent}; }
  h1 { font-size: 5.6vh; line-height: 1.15; margin: 0; }
  p { margin: 0; color: ${COLOUR.text2}; }
  p.detail { margin-top: 1vh; padding: 1.6vh 2.4vh; border-radius: 1.6vh; background: ${COLOUR.surface}; font-size: 2.5vh; }
  code { font: 2.5vh ui-monospace, monospace; color: ${COLOUR.accent}; overflow-wrap: anywhere; }
  .hint { margin-top: 2vh; color: ${COLOUR.text3}; font-size: 2.5vh; }
  .actions { display: flex; flex-wrap: wrap; gap: 2vh; margin-top: 1vh; }
  .actions a { padding: 1.6vh 3vh; border-radius: 1.6vh; background: ${COLOUR.raised}; color: ${COLOUR.text}; text-decoration: none; font-weight: 600; }
  .actions a:focus { outline: .5vh solid ${COLOUR.accent}; }
  kbd { display: inline-block; padding: .3vh 1.2vh; margin: 0 .4vh; border-radius: .8vh; background: ${COLOUR.raised}; color: ${COLOUR.text2}; font: 600 2.2vh/1.3 system-ui, sans-serif; }
</style>
</head>
<body>
<main>
  ${calm ? '<svg class="sign calm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z"/><path d="M12 8v4l3 2"/></svg>' : '<svg class="sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17v.4"/></svg>'}
  <h1>${escapeHtml(heading)}</h1>
${paragraphs.map((p) => `  <p>${escapeHtml(p)}</p>`).join('\n')}
${detail ? `  <p class="detail">${escapeHtml(detail.label)}: <code>${escapeHtml(detail.value)}</code></p>` : ''}
${links.length ? `  <p class="actions">${links.map((a) => `<a href="${escapeHtml(a.href)}"${a.held ? ' data-held' : ''}>${escapeHtml(a.label)}</a>`).join('')}</p>` : ''}
  ${calm ? '' : `<p class="hint">${hint()}</p>`}
</main>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

/** The line under a notice that says which buttons lead on; each `[key]` in it is drawn as a key. */
const hint = (): string =>
  escapeHtml(l('[Back] goes back. [Up] twice or [Menu] opens the menu. [Ctrl+Q] quits.')).replace(
    /\[([^\]]+)\]/g,
    '<kbd>$1</kbd>',
  );

/**
 * A page to show when a navigation is refused before anything has loaded, so
 * the view is not left blank.
 */
export function noticePageUrl(reason: BlockReason, url: string): string {
  const why =
    reason === 'automation-spend'
      ? `${PRODUCT.name} was started with --automation, which refuses any page that looks like a purchase, subscription or sign-up flow. ` +
        `To use such a page, quit and start ${PRODUCT.name} without --automation.`
      : reason === 'credentials'
        ? l(
            'The address carries a user name or password in front of the site name. {app} does not open such addresses.',
          )
        : reason === 'locked'
          ? l(
              '{app} is locked: only the sites on Home can be opened. Open the menu and choose "Unlock every site" to give the PIN.',
            )
          : reason === 'harmful'
            ? l(
                'This site is on a public list of sites that may be harmful. Open its address from Home or the menu to be asked whether to open it anyway. Settings, under Privacy, has the switch.',
              )
            : reason === 'not-secure'
              ? l(
                  'This page is sent over plain http, where anyone on the way can read or change it. Settings, under Privacy, has "Open only pages sent privately" turned on; turn it off to open pages like this one.',
                )
              : l(
                  '{app} only opens web addresses (http and https). Files on this machine and internal pages are not opened.',
                );
  return noticePage(l('page blocked'), l('This page was blocked'), [why], {
    label: l('Blocked address'),
    value: describeBlockedUrl(url),
  });
}

/**
 * Shown the moment the window opens, while the playback component is made
 * ready (a download on the first run). Without it nothing appears until that
 * finishes, and a slow or blocked download looks like an app that never started.
 * `fetches`: false while the person has yet to agree to that download, or has said no; then nothing is said of it.
 */
export function startingPageUrl(fetches: boolean): string {
  return noticePage(
    l('starting'),
    l('Starting'),
    fetches
      ? [l('Getting the playback component ready. On the first run this is a download and can take a moment.')]
      : [],
    undefined,
    true,
  );
}

/** Shown in place of a page whose process has ended, most often for want of memory. `url` is what "Try again" opens. */
export function crashedPageUrl(site: string, url: string): string {
  return noticePage(
    l('page stopped working'),
    l('This page stopped working'),
    [
      l(
        '{page} ended by itself. It may have needed more memory than this device could give it. Other pages are not affected.',
        { page: site || l('The page') },
      ),
    ],
    undefined,
    false,
    [{ label: l('Try again'), href: url }],
  );
}

/** Chromium's code for a navigation that was cancelled, which is what a refused navigation looks like. Not a failure. */
const ERR_ABORTED = -3;

/** True when a failed main-frame load should put up the "cannot reach" page and be retried. */
export function isLoadFailure(code: number, url: string): boolean {
  if (code === ERR_ABORTED || code >= 0) return false;
  return !url.startsWith('data:') && url !== 'about:blank';
}

/** Seconds to wait before retry number `attempt` (1, 2, 3...): quick at first, then every half minute. */
export function retryDelaySeconds(attempt: number): number {
  return Math.min(30, 5 * Math.max(1, Math.round(attempt)));
}

/**
 * Chromium's codes for a certificate that cannot be trusted: -200 to -299.
 * Such a page is never opened and there is no way to click through (Hard rule 13).
 */
export function isCertificateError(code: number): boolean {
  return code <= -200 && code > -300;
}

/** The page shown for a site whose certificate cannot be trusted. Not retried. */
export function certificatePageUrl(description: string): string {
  return noticePage(
    l('not secure'),
    l('This site is not secure'),
    [
      l(
        "The site's security certificate could not be verified, so the page was not opened. {app} has no way around this, on purpose.",
      ),
    ],
    {
      label: l('What the browser reported'),
      value: description.replace(/[^A-Za-z0-9_ :.-]/g, '').slice(0, 60) || l('no details'),
    },
  );
}

/** Chromium's code for a page the browser itself refused: the engine's own rules, or an extension's. */
const ERR_BLOCKED_BY_CLIENT = -20;
export const isRefusedHere = (code: number): boolean => code === ERR_BLOCKED_BY_CLIENT;
/** The page shown then. Not tried again: the answer would be the same, and the shell must not get round it. */
export function refusedPageUrl(url: string): string {
  return noticePage(
    l('page blocked'),
    l('This page was blocked'),
    [l('The browser, or an extension added to it, does not let this page open from where it was asked for.')],
    { label: l('Blocked address'), value: describeBlockedUrl(url) },
  );
}

/** Chromium's code for a site name that does not exist (or could not be looked up). */
const ERR_NAME_NOT_RESOLVED = -105;

/**
 * How many times a failed load is tried again. A site name that cannot be
 * found is most often a slip in typing it: three more tries, then it is left.
 * Anything else (the network down, the site down) is tried for as long as
 * the notice is showing.
 */
export function retriesFor(code: number): number {
  return code === ERR_NAME_NOT_RESOLVED ? 3 : Number.POSITIVE_INFINITY;
}

/** Whether a notice's link is the one the page said the highlight was on. The page gives it as the engine writes it out. */
function sameLink(href: string, held: string | null): boolean {
  try {
    return held !== null && new URL(href).href === held;
  } catch {
    return false;
  }
}

/**
 * The page shown while a site cannot be reached: `nextTrySeconds` until the
 * next try, or null when no more are made. `retry` and `search` are links
 * the highlight can land on; `held` is the one it was on when the notice was
 * last up, for it to start there again: a person slow with a remote lost
 * their place at every try.
 */
export function offlinePageUrl(
  description: string,
  nextTrySeconds: number | null,
  links: { retry?: string; search?: string } = {},
  held: string | null = null,
): string {
  return noticePage(
    l('cannot connect'),
    l('Cannot reach this site'),
    [
      l('Check the address and the network connection.'),
      nextTrySeconds === null
        ? l('No site by that name could be found, so it is not being tried again.')
        : l('Trying again in {nextTrySeconds} seconds, and it will keep trying.', {
            nextTrySeconds: Math.round(nextTrySeconds),
          }),
    ],
    {
      label: l('What the browser reported'),
      value: description.replace(/[^A-Za-z0-9_ :.-]/g, '').slice(0, 60) || l('no details'),
    },
    false,
    [
      ...(links.retry ? [{ label: l('Try again now'), href: links.retry, held: sameLink(links.retry, held) }] : []),
      ...(links.search
        ? [{ label: l('Search for it instead'), href: links.search, held: sameLink(links.search, held) }]
        : []),
    ],
  );
}
