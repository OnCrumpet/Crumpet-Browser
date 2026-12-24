// A page that asks for a new window: whether it is opened in the view, asked
// about or refused, and the form sent with it. There are no pop-up windows
// here, so what a page opens takes the place of the page itself, and on a TV
// with no address bar the person could not tell a look-alike. Pure, so the
// rules are unit-tested; main/browser/going-places.ts acts on them.

/** How long after a press what a page opens is taken to be what the press asked for. The engine's own measure for its pages. */
export const PRESS_COUNTS_MS = 5000;

/** What is known of a request for a window. Sites are keys (shared/address.ts, siteKey). */
export interface WindowAsk {
  /** The site that asked, by the referrer it gave; null when it gave none. */
  asker: string | null;
  /** The site of the page in front; null when it is not a website (an extension's own page). */
  here: string | null;
  /** The site to be opened. */
  target: string | null;
  /** Milliseconds since the person last pressed something on this page; null when they have not. */
  sincePress: number | null;
  /** True when the page holds a frame of another site, or one whose site cannot be told. */
  strangers: boolean;
}

/**
 * - Another site's frame (an advertisement's) may not put a page in place of
 *   the site: refused.
 * - One that hides who it is, on a page that holds other sites' frames, may
 *   be such a frame: the person is asked.
 * - The page's own is opened when the person has just pressed something, or
 *   when it stays on the same site. Any other opens by itself: asked about.
 */
export function windowAnswer(ask: WindowAsk): 'open' | 'ask' | 'refuse' {
  if (ask.here === null) return 'open';
  if (ask.asker !== null && ask.asker !== ask.here) return 'refuse';
  if (ask.asker === null && ask.strangers) return 'ask';
  if (ask.target === ask.here) return 'open';
  return ask.sincePress !== null && ask.sincePress <= PRESS_COUNTS_MS ? 'open' : 'ask';
}

/**
 * A form as it was sent, to be sent again by the page itself. Names and
 * values are bytes, one character each: the form is in the page's own
 * character set, which is not known here.
 */
export interface SentForm {
  type: 'application/x-www-form-urlencoded' | 'multipart/form-data';
  /** `file` is a file field nothing was chosen in. */
  fields: Array<{ name: string; value: string; file?: true }>;
}

const MOST_FIELDS = 2000;

/** The bytes a percent-encoded word stands for. */
function decoded(word: string): string {
  return word
    .replace(/\+/g, ' ')
    .replace(/%([0-9a-f]{2})/gi, (_all, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** A name in a multipart part's heading: the engine writes these three characters this way, and no others. */
function partName(text: string): string {
  return text.replace(/%22/g, '"').replace(/%0D/g, '\r').replace(/%0A/g, '\n');
}

/**
 * Reads a sent form's body (given as one character for each byte). Null when
 * it cannot be sent again as it was: a kind of form not known here, or one
 * with a file in it.
 */
export function readForm(contentType: string, body: string, boundary?: string): SentForm | null {
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  if (type === 'application/x-www-form-urlencoded') {
    const pairs = body === '' ? [] : body.split('&');
    if (pairs.length > MOST_FIELDS) return null;
    return {
      type,
      fields: pairs.map((pair) => {
        const at = pair.indexOf('=');
        return {
          name: decoded(at < 0 ? pair : pair.slice(0, at)),
          value: at < 0 ? '' : decoded(pair.slice(at + 1)),
        };
      }),
    };
  }
  if (type !== 'multipart/form-data') return null;
  const mark = boundary ?? /boundary="?([^";]+)"?/i.exec(contentType)?.[1];
  if (!mark) return null;
  const parts = `\r\n${body}`.split(`\r\n--${mark}`);
  // Before the first mark there is nothing, and after the last only its two dashes.
  if (parts.length < 2 || parts.shift() !== '' || !parts.pop()?.startsWith('--') || parts.length > MOST_FIELDS)
    return null;
  const fields: SentForm['fields'] = [];
  for (const part of parts) {
    const gap = part.indexOf('\r\n\r\n');
    if (!part.startsWith('\r\n') || gap < 0) return null;
    const heading = part.slice(2, gap);
    const value = part.slice(gap + 4);
    const named = /^content-disposition: form-data; name="([^"]*)"(?:; filename="([^"]*)")?/im.exec(heading);
    if (!named) return null;
    const name = partName(named[1]!);
    if (named[2] === undefined) fields.push({ name, value });
    else if (named[2] === '' && value === '') fields.push({ name, value, file: true });
    else return null;
  }
  return { type, fields };
}

/** What the shell tells the page's layer to open: an address, with a form when one was sent. */
export interface GoThere {
  url: string;
  /** The page asked for the site not to be told where the person comes from. */
  quiet: boolean;
  form: SentForm | null;
}
