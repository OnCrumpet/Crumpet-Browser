// Which sites an extension asked for, and whether an address is on one of
// them. Pure, so the rules are unit-tested; main/extensions.ts asks before
// it tells an extension about a page or a cookie, or does something to one.
//
// The patterns are Chrome's "match patterns":
// https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
// A pattern is a scheme, a host and a path. A `*` for the scheme is http or
// https; a host may be `*`, or start with `*.` for a name and all names under
// it; a port that is not written is any port. For access to a site the path
// is ignored; it counts only when an extension looks for a tab by address.

/** One pattern, taken apart. */
export interface SitePattern {
  /** 'http' or 'https'; null for either. */
  scheme: 'http' | 'https' | null;
  /** The host in lower case; '' for any host. */
  host: string;
  /** Whether names under the host count too. */
  under: boolean;
  /** The port as text; '' for any. */
  port: string;
  path: string;
}

const PORT: Record<string, string> = { http: '80', https: '443' };
/** A socket's address counts as the web address of the same host: a site's sockets are the site's. */
const plainScheme = (scheme: string): string => scheme.replace(/^ws/, 'http');

/** Reads a pattern; null for one that is not well formed or is for something other than websites (files, for example). */
export function readSitePattern(pattern: unknown): SitePattern | null {
  if (typeof pattern !== 'string') return null;
  if (pattern === '<all_urls>') return { scheme: null, host: '', under: false, port: '', path: '/*' };
  const m = /^(\*|https?|wss?):\/\/(\*|(?:\*\.)?[^/*:[\]@?#%\\\s]+|\[[0-9a-f:.]+\])(?::(\d{1,5}|\*))?(\/.*)$/i.exec(
    pattern,
  );
  if (!m) return null;
  const [, scheme = '', written = '', port = '', path = ''] = m;
  const under = written.startsWith('*.');
  let host = '';
  if (written !== '*') {
    try {
      // Written as an address writes it: lower case, and names in other alphabets in their plain form.
      host = new URL(`http://${under ? written.slice(2) : written}/`).hostname.replace(/\.$/, '');
    } catch {
      return null;
    }
    if (!host) return null;
  }
  return {
    scheme: scheme === '*' ? null : (plainScheme(scheme.toLowerCase()) as 'http' | 'https'),
    host,
    under,
    port: port === '*' ? '' : port,
    path,
  };
}

/** True when `text` fits `pattern`, where `*` stands for any run of characters. Its time grows only with the two lengths. */
export function fitsWildcards(pattern: string, text: string): boolean {
  const parts = pattern.split('*');
  const first = parts.shift() ?? '';
  const last = parts.pop();
  if (last === undefined) return text === first;
  if (!text.startsWith(first)) return false;
  let at = first.length;
  for (const part of parts) {
    const found = text.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return text.length - last.length >= at && text.endsWith(last);
}

function fitsPattern(p: SitePattern, url: URL, withPath: boolean): boolean {
  const scheme = plainScheme(url.protocol.slice(0, -1));
  if (scheme !== 'http' && scheme !== 'https') return false;
  if (p.scheme && p.scheme !== scheme) return false;
  if (p.port && p.port !== (url.port || PORT[scheme])) return false;
  const host = url.hostname.replace(/\.$/, '');
  if (p.host && host !== p.host && !(p.under && host.endsWith(`.${p.host}`))) return false;
  return !withPath || fitsWildcards(p.path, url.pathname + url.search);
}

const parsed = (url: unknown): URL | null => {
  try {
    return typeof url === 'string' ? new URL(url) : null;
  } catch {
    return null;
  }
};

/** True when an address is on one of the sites an extension asked for. Anything that is not a website's address is on none. */
export function onSites(sites: readonly SitePattern[], url: unknown): boolean {
  const u = parsed(url);
  return !!u && sites.some((p) => fitsPattern(p, u, false));
}

/**
 * True when every address `pattern` stands for, path and all, is among those
 * `had` stand for, so that an extension that had those gains nothing by it.
 */
export function covered(had: readonly SitePattern[], pattern: SitePattern): boolean {
  return (pattern.scheme ? [pattern.scheme] : (['http', 'https'] as const)).every((scheme) =>
    had.some(
      (p) =>
        (p.scheme === null || p.scheme === scheme) &&
        (p.host === '' ||
          (p.host === pattern.host && (p.under || !pattern.under)) ||
          (p.under && pattern.host.endsWith(`.${p.host}`))) &&
        (p.port === '' || p.port === pattern.port) &&
        // A `*` in the path asked about is taken as written: it fits only where a `*` was.
        fitsWildcards(p.path, pattern.path),
    ),
  );
}

/** True for an address of an extension's own files. */
const ownPage = (id: string, url: unknown): boolean =>
  id !== '' && typeof url === 'string' && url.startsWith(`chrome-extension://${id}/`);

/**
 * True when an address is one of an extension's own pages and fits one of
 * `patterns`. It may look for those by address too, to go back to its
 * settings page rather than open a second one. A pattern for anything but its
 * own files fits none.
 */
export function fitsOwnPage(id: string, patterns: unknown, url: unknown): boolean {
  if (!ownPage(id, url)) return false;
  const [address = ''] = (url as string).split('#');
  return (Array.isArray(patterns) ? patterns : [patterns]).some(
    (p) => ownPage(id, p) && fitsWildcards(p as string, address),
  );
}

/** True when an address fits one of `patterns` with its path, as an extension looks for a tab by address. */
export function fitsAddress(patterns: unknown, url: unknown): boolean {
  const u = parsed(url);
  if (!u) return false;
  return (Array.isArray(patterns) ? patterns : [patterns]).some((written: unknown) => {
    const p = readSitePattern(written);
    return !!p && fitsPattern(p, u, true);
  });
}

/**
 * True when a cookie is of a site the extension asked for: its own domain is
 * what counts, not the page that happens to be sent it. A cookie that is not
 * marked "secure" goes along over http and https alike, so either will do;
 * and cookies know no ports, so a port in a pattern is not looked at.
 */
export function cookieOnSites(sites: readonly SitePattern[], cookie: unknown): boolean {
  if (!cookie || typeof cookie !== 'object') return false;
  const c = cookie as { domain?: unknown; secure?: unknown };
  if (typeof c.domain !== 'string' || !c.domain) return false;
  const host = c.domain.replace(/^\./, '');
  const anyPort = sites.map((p) => ({ ...p, port: '' }));
  return onSites(anyPort, `https://${host}/`) || (c.secure !== true && onSites(anyPort, `http://${host}/`));
}

/**
 * Whether an extension's rule may send a request elsewhere. It needs the
 * site the request is to; and, unless the request is for a page or a frame's
 * page, the site of the document that asks. `asker` is that document's
 * origin: 'null' for one that has no site of its own (a sandboxed frame),
 * where the request's own address decides, and null when it is not known,
 * where only an extension that asked for every site may.
 */
export function mayRedirectRequest(
  sites: readonly SitePattern[],
  extensionId: string,
  request: { url: string; type: string },
  asker: string | null,
): boolean {
  if (!onSites(sites, request.url)) return false;
  if (request.type === 'main_frame' || request.type === 'sub_frame' || asker === 'null') return true;
  // An invented address nobody would name in a pattern: only "every site" covers it.
  if (asker === null) return onSites(sites, 'http://any.invalid:1/') && onSites(sites, 'https://any.invalid:1/');
  return asker === `chrome-extension://${extensionId}` || onSites(sites, asker);
}
