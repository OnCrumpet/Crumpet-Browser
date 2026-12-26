// A site's own icon, on its way from the site to a file on disk. The bytes a
// site sends are never decoded by the shell: they are handed, as a data:
// address, to Crumpet Browser's own sandboxed screen, which draws the picture and
// hands back a PNG it made itself. These are the checks on each side. Pure.

export const MAX_ICON_BYTES = 2_000_000;
/** The PNG that comes back is small: a square of ICON_SIZE pixels. */
export const ICON_SIZE = 128;
const MAX_PNG_BYTES = 400_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * The most a picture may be on a side. One colour over 23,000 by 23,000
 * pixels is a file of 64 KB, and takes gigabytes once it is drawn, in the
 * process that also draws the menu and every question.
 */
export const MAX_ICON_SIDE = 2048;

/** The size of a JPEG, from the first of its frame headers. */
function jpegSide(b: Buffer): number | null {
  for (let at = 2; at + 9 <= b.length;) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1]!;
    // Filling, and markers with nothing after them.
    if (marker === 0xff) at += 1;
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
    // The frame headers: C0 to CF without the three that are tables and settings.
    else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return Math.max(b.readUInt16BE(at + 5), b.readUInt16BE(at + 7));
    else at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}

/** The size of a GIF: its canvas, or its first picture where that reaches further (it is then what counts). */
function gifSide(b: Buffer): number | null {
  const canvas = Math.max(b.readUInt16LE(6), b.readUInt16LE(8));
  let at = 13 + (b[10]! & 0x80 ? 3 * 2 ** ((b[10]! & 7) + 1) : 0);
  // Extensions before it: a label, then blocks with their lengths, ended by an empty one.
  while (b[at] === 0x21) {
    at += 2;
    while (b.readUInt8(at) !== 0) at += b.readUInt8(at) + 1;
    at += 1;
  }
  if (b[at] !== 0x2c) return null;
  const reaches = (from: number): number => b.readUInt16LE(from) + b.readUInt16LE(from + 4);
  return Math.max(canvas, reaches(at + 1), reaches(at + 3));
}

/**
 * The size in the header of a Windows bitmap, which starts at `at`. The height
 * is negative when the rows run downwards, and in an icon file (`pictures` 2)
 * it is that of the picture and its mask together.
 */
const bitmapSide = (b: Buffer, at: number, pictures = 1): number =>
  b.readUInt32LE(at) === 12
    ? Math.max(b.readUInt16LE(at + 4), b.readUInt16LE(at + 6) / pictures)
    : Math.max(Math.abs(b.readInt32LE(at + 4)), Math.abs(b.readInt32LE(at + 8)) / pictures);

/** The longer side of a WebP picture, in each of its three kinds. */
function webpSide(b: Buffer): number | null {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return 1 + Math.max(b.readUIntLE(24, 3), b.readUIntLE(27, 3));
  if (kind === 'VP8 ') return Math.max(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
  if (kind !== 'VP8L') return null;
  const bits = b.readUInt32LE(21);
  return 1 + Math.max(bits & 0x3fff, (bits >>> 14) & 0x3fff);
}

/** The longest side any picture in an AVIF file says it has. */
function avifSide(b: Buffer): number | null {
  let most: number | null = null;
  for (let at = b.indexOf('ispe', 0, 'latin1'); at >= 0; at = b.indexOf('ispe', at + 4, 'latin1'))
    most = Math.max(most ?? 0, b.readUInt32BE(at + 8), b.readUInt32BE(at + 12));
  return most;
}

/**
 * The longer side of a picture in pixels, as its own first bytes say, in
 * whatever kind the browser would take it for: it goes by the bytes too, not
 * by what the site calls them. Null for anything it does not draw, and for a
 * file cut short. Only numbers are read here; nothing is decoded.
 */
export function pictureSide(b: Buffer): number | null {
  const starts = (at: number, text: string): boolean => b.toString('latin1', at, at + text.length) === text;
  try {
    if (b.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return starts(12, 'IHDR') ? Math.max(b.readUInt32BE(16), b.readUInt32BE(20)) : null;
    }
    if (b[0] === 0xff && b[1] === 0xd8) return jpegSide(b);
    if (starts(0, 'GIF8')) return gifSide(b);
    if (starts(0, 'RIFF') && starts(8, 'WEBP')) return webpSide(b);
    if (starts(4, 'ftyp')) return avifSide(b);
    if (starts(0, 'BM')) return bitmapSide(b, 14);
    // An icon file: several pictures, each a PNG or a bitmap without its file header.
    if (b.readUInt16LE(0) === 0 && [1, 2].includes(b.readUInt16LE(2)) && b.readUInt16LE(4) > 0) {
      let most = 0;
      for (let i = 0; i < b.readUInt16LE(4); i++) {
        const at = b.readUInt32LE(6 + 16 * i + 12);
        const inside = b.subarray(at, at + 8).equals(PNG_SIGNATURE)
          ? pictureSide(b.subarray(at))
          : bitmapSide(b, at, 2);
        if (inside === null) return null;
        most = Math.max(most, inside);
      }
      return most;
    }
  } catch {
    // it ends before its own header does
  }
  return null;
}

/** What a site sent as its icon, as a data: address for a picture element, or null when it cannot be one. */
export function iconDataUrl(bytes: Buffer, contentType: string | null): string | null {
  if (bytes.length === 0 || bytes.length > MAX_ICON_BYTES) return null;
  const said = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  // Drawings are left out: an SVG is a document, decoded in Crumpet Browser's own
  // screen, which is the most trusted page there is. Pictures made of
  // pixels only; a site with no other icon gets its letter.
  if (said === 'image/svg+xml' || /^\s*</.test(bytes.subarray(0, 64).toString('latin1'))) return null;
  const side = pictureSide(bytes);
  if (side === null || side < 1 || side > MAX_ICON_SIDE) return null;
  // Anything that is not declared as a picture is offered as one anyway (many sites mislabel icons); the browser works out which kind.
  const type = /^image\/[a-z0-9.+-]{1,40}$/.test(said) ? said : 'image/x-icon';
  return `data:${type};base64,${bytes.toString('base64')}`;
}

/** The PNG Crumpet Browser's own screen made from an icon, or null when what came back is not one. */
export function pngFromDataUrl(value: unknown): Buffer | null {
  const prefix = 'data:image/png;base64,';
  if (typeof value !== 'string' || !value.startsWith(prefix)) return null;
  const body = value.slice(prefix.length);
  if (body.length === 0 || body.length > MAX_PNG_BYTES * 1.4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
  const bytes = Buffer.from(body, 'base64');
  if (
    bytes.length > MAX_PNG_BYTES ||
    bytes.length < PNG_SIGNATURE.length + 12 ||
    !bytes.subarray(0, 8).equals(PNG_SIGNATURE)
  )
    return null;
  return bytes;
}

/** One of the icons a page says are its own (a `link` element), or its web-app manifest. */
export interface IconLink {
  href: string;
  /** The link's `rel`, lower case: "icon", "apple-touch-icon", "manifest"... */
  rel: string;
  /** The link's `sizes`, as written: "180x180", "any", or nothing. */
  sizes: string;
}
const MAX_LINKS = 24;
const isWeb = (url: unknown): url is string =>
  typeof url === 'string' && url.length <= 2000 && /^https?:\/\//i.test(url);

/** What a page reported about its icons, checked. Anything unusable is dropped. */
export function parseIconLinks(raw: unknown): IconLink[] {
  if (!Array.isArray(raw)) return [];
  const out: IconLink[] = [];
  for (const item of raw.slice(0, MAX_LINKS)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (!isWeb(r['href']) || typeof r['rel'] !== 'string') continue;
    out.push({
      href: r['href'],
      rel: r['rel'].toLowerCase().slice(0, 80),
      sizes: typeof r['sizes'] === 'string' ? r['sizes'].slice(0, 80) : '',
    });
  }
  return out;
}

/**
 * The icon links in a page's text, for a site that is asked for its picture
 * without being opened. The page is not run or built, only searched for its
 * `link` elements, so this finds what most sites write and no more.
 */
export function iconLinksIn(html: string, pageUrl: string): IconLink[] {
  const found: IconLink[] = [];
  for (const [tag] of html.slice(0, MAX_ICON_BYTES).matchAll(/<link\s[^<>]{1,3000}>/gi)) {
    const value = (name: string): string => {
      const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
      return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').replace(/&amp;/gi, '&');
    };
    const rel = value('rel');
    if (!/(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/i.test(rel)) continue;
    try {
      found.push({ href: new URL(value('href'), pageUrl).href, rel, sizes: value('sizes') });
    } catch {
      // not an address
    }
  }
  return parseIconLinks(found);
}

/** The largest size in a `sizes` value ("48x48 96x96"), in pixels; 0 when it names none. "any" is a drawing that fits every size. */
export function declaredSize(sizes: string): number {
  if (/\bany\b/i.test(sizes)) return 512;
  let best = 0;
  for (const m of sizes.matchAll(/(\d{1,4})x(\d{1,4})/gi)) best = Math.max(best, Math.min(Number(m[1]), Number(m[2])));
  return best;
}

const relHas = (rel: string, word: string): boolean => rel.split(/\s+/).includes(word);

/** The address of the page's web-app manifest, when it names one. */
export function manifestLink(links: readonly IconLink[]): string | null {
  return links.find((l) => relHas(l.rel, 'manifest'))?.href ?? null;
}

/** The icons a web-app manifest lists, with their sizes. `manifestUrl` is where the manifest came from: its addresses are relative to it. */
export function manifestIcons(manifest: unknown, manifestUrl: string): Array<{ url: string; size: number }> {
  const list = manifest && typeof manifest === 'object' ? (manifest as Record<string, unknown>)['icons'] : null;
  if (!Array.isArray(list)) return [];
  const out: Array<{ url: string; size: number }> = [];
  for (const item of list.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r['src'] !== 'string' || r['src'].length > 2000) continue;
    // An icon made only to be cut to a shape ("maskable") has its picture in the middle of a wide border.
    const purpose = typeof r['purpose'] === 'string' ? r['purpose'].toLowerCase().split(/\s+/) : ['any'];
    if (!purpose.includes('any')) continue;
    try {
      const url = new URL(r['src'], manifestUrl).href;
      if (isWeb(url)) out.push({ url, size: declaredSize(typeof r['sizes'] === 'string' ? r['sizes'] : '') });
    } catch {
      // not an address
    }
  }
  return out;
}

/**
 * The addresses to try for a site's icon, best first. A Home tile is drawn
 * ICON_SIZE pixels wide on a TV, so the best is the smallest picture that is
 * at least that big; after those come the smaller ones, biggest first, then
 * what the browser itself found, and last the place icons have always been.
 */
export function iconCandidates(
  links: readonly IconLink[],
  fromManifest: ReadonlyArray<{ url: string; size: number }>,
  favicons: readonly string[],
  pageUrl: string,
): string[] {
  const sized: Array<{ url: string; size: number }> = [...fromManifest];
  for (const link of links) {
    const touch = relHas(link.rel, 'apple-touch-icon') || relHas(link.rel, 'apple-touch-icon-precomposed');
    if (!touch && !relHas(link.rel, 'icon')) continue;
    // Without a size: a touch icon is by custom 180 pixels, an ordinary one small.
    sized.push({ url: link.href, size: declaredSize(link.sizes) || (touch ? 180 : 32) });
  }
  const big = sized.filter((i) => i.size >= ICON_SIZE).sort((a, b) => a.size - b.size);
  const small = sized.filter((i) => i.size < ICON_SIZE).sort((a, b) => b.size - a.size);
  const out: string[] = [];
  const add = (url: string): void => {
    if (isWeb(url) && !out.includes(url)) out.push(url);
  };
  for (const i of [...big, ...small]) add(i.url);
  for (const url of favicons) add(url);
  try {
    add(new URL('/favicon.ico', pageUrl).href);
  } catch {
    // not an address
  }
  return out.slice(0, 10);
}
