import { describe, expect, it } from 'vitest';
import {
  declaredSize,
  iconCandidates,
  iconDataUrl,
  manifestIcons,
  manifestLink,
  MAX_ICON_BYTES,
  parseIconLinks,
  pictureSide,
  pngFromDataUrl,
} from '../src/shared/icons';

/** The first bytes of a PNG that says it has this size. */
const pngOf = (width: number, height: number): Buffer => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(b);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
};
const small = pngOf(32, 32);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]);

describe('iconDataUrl', () => {
  it("wraps what the site sent under the site's own description of it", () => {
    expect(iconDataUrl(small, 'IMAGE/PNG')).toBe(`data:image/png;base64,${small.toString('base64')}`);
  });
  it('never offers a drawing (SVG), whatever it is called: it is a document, not a picture', () => {
    expect(iconDataUrl(Buffer.from('abc'), 'image/svg+xml; charset=utf-8')).toBeNull();
    expect(iconDataUrl(Buffer.from('  <svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/png')).toBeNull();
    expect(iconDataUrl(Buffer.from('<?xml version="1.0"?><svg/>'), null)).toBeNull();
  });
  it('offers anything not described as a picture as an icon, never as a page or a script', () => {
    for (const type of ['text/html', 'application/javascript', '', null, 'image/png" onload="x', 'image/']) {
      expect(iconDataUrl(small, type)).toBe(`data:image/x-icon;base64,${small.toString('base64')}`);
    }
  });
  it('refuses nothing at all and too much', () => {
    expect(iconDataUrl(Buffer.alloc(0), 'image/png')).toBeNull();
    expect(iconDataUrl(Buffer.alloc(MAX_ICON_BYTES + 1), 'image/png')).toBeNull();
  });
});

describe('how big a picture says it is', () => {
  const bytes = (...parts: Array<string | number[]>): Buffer =>
    Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
  const le16 = (n: number): number[] => [n & 255, n >> 8];
  const le32 = (n: number): number[] => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
  const bitmap = (w: number, h: number): Buffer => bytes(le32(40), le32(w), le32(h), Array<number>(28).fill(0));
  const ico = (...inside: Buffer[]): Buffer => {
    let at = 6 + 16 * inside.length;
    const entries = inside.map((b) => {
      const entry = [16, 16, 0, 0, 1, 0, 32, 0, ...le32(b.length), ...le32(at)];
      at += b.length;
      return entry;
    });
    return Buffer.concat([bytes([0, 0, 1, 0], le16(inside.length)), bytes(...entries), ...inside]);
  };
  const gif = (w: number, h: number, pw: number, ph: number): Buffer =>
    bytes(
      'GIF89a',
      le16(w),
      le16(h),
      [0x80, 0, 0],
      [0, 0, 0, 1, 1, 1],
      [0x21, 0xf9, 2, 1, 1, 0],
      [0x2c, 0, 0, 0, 0],
      le16(pw),
      le16(ph),
      [0],
    );

  it('is read from the first bytes of every kind the browser draws', () => {
    const kinds: Record<string, [Buffer, number]> = {
      png: [pngOf(16, 48), 48],
      jpeg: [bytes([0xff, 0xd8, 0xff, 0xe0, 0, 4, 9, 9, 0xff, 0xc2, 0, 17, 8, 0, 30, 1, 44, 3]), 300],
      gif: [gif(20, 10, 20, 10), 20],
      'a gif whose picture is larger than its canvas': [gif(1, 1, 10, 9000), 9000],
      'webp, plain': [
        bytes('RIFF', le32(0), 'WEBP', 'VP8 ', le32(0), [0, 0, 0, 0x9d, 1, 0x2a], le16(500), le16(40)),
        500,
      ],
      'webp, lossless': [
        bytes('RIFF', le32(0), 'WEBP', 'VP8L', le32(0), [0x2f], le32((9 - 1) | ((700 - 1) << 14))),
        700,
      ],
      'webp, with more in it': [
        bytes('RIFF', le32(0), 'WEBP', 'VP8X', le32(10), le32(0), [255, 89, 0], [0, 0, 0]),
        23_040,
      ],
      avif: [
        bytes([0, 0, 0, 20], 'ftypavif', le32(0), [0, 0, 0, 20], 'ispe', le32(0), [0, 0, 90, 0], [0, 0, 1, 0]),
        23_040,
      ],
      bmp: [Buffer.concat([bytes('BM', Array<number>(12).fill(0)), bitmap(40, -64)]), 64],
      'ico, of bitmaps': [ico(bitmap(16, 32), bitmap(48, 64)), 48],
      'ico, with a png in it': [ico(bitmap(16, 32), pngOf(23_000, 1)), 23_000],
    };
    for (const [kind, [b, side]] of Object.entries(kinds)) expect(pictureSide(b), kind).toBe(side);
  });
  it('is not known for anything else, or for a file cut short', () => {
    for (const b of [
      Buffer.from('abc'),
      Buffer.from('GIF89a'),
      pngOf(9, 9).subarray(0, 18),
      ico(Buffer.alloc(0)),
      Buffer.alloc(0),
    ])
      expect(pictureSide(b)).toBeNull();
  });
  it('decides whether it is drawn at all, whatever the site calls it', () => {
    expect(iconDataUrl(pngOf(2048, 2048), 'image/png')).not.toBeNull();
    for (const type of ['image/png', 'image/x-icon', null]) {
      expect(iconDataUrl(pngOf(23_000, 23_000), type)).toBeNull();
      expect(iconDataUrl(ico(pngOf(23_000, 23_000)), type)).toBeNull();
      expect(iconDataUrl(Buffer.from('abc'), type)).toBeNull();
    }
  });
});

describe('pngFromDataUrl', () => {
  it('takes a PNG and nothing else', () => {
    expect(pngFromDataUrl(`data:image/png;base64,${png.toString('base64')}`)?.equals(png)).toBe(true);
    expect(pngFromDataUrl(`data:image/jpeg;base64,${png.toString('base64')}`)).toBeNull();
    expect(pngFromDataUrl(`data:image/png;base64,${Buffer.alloc(48, 1).toString('base64')}`)).toBeNull();
    expect(pngFromDataUrl(`data:image/png;base64,${png.toString('base64')}<script>`)).toBeNull();
    expect(pngFromDataUrl('data:image/png;base64,')).toBeNull();
    for (const bad of [null, undefined, 5, {}, 'file:///x.png']) expect(pngFromDataUrl(bad)).toBeNull();
  });
  it('refuses one that is far bigger than an icon Crumpet Browser draws', () => {
    const big = Buffer.concat([png, Buffer.alloc(500_000, 1)]);
    expect(pngFromDataUrl(`data:image/png;base64,${big.toString('base64')}`)).toBeNull();
  });
});

describe("which of a site's icons is fetched for its tile", () => {
  const page = 'https://news.example/story/1';
  const links = parseIconLinks([
    { href: 'https://news.example/f16.png', rel: 'icon', sizes: '16x16' },
    { href: 'https://news.example/touch.png', rel: 'apple-touch-icon', sizes: '' },
    { href: 'https://news.example/f512.png', rel: 'ICON', sizes: '512x512' },
    { href: 'https://news.example/app.webmanifest', rel: 'manifest', sizes: '' },
    { href: 'https://news.example/style.css', rel: 'stylesheet', sizes: '' },
  ]);
  it('reads sizes as written', () => {
    expect(declaredSize('48x48 192x192')).toBe(192);
    expect(declaredSize('any')).toBe(512);
    expect(declaredSize('')).toBe(0);
    expect(declaredSize('big')).toBe(0);
  });
  it('takes only web addresses from what a page reports, and never throws', () => {
    expect(
      parseIconLinks([
        { href: 'javascript:alert(1)', rel: 'icon' },
        { href: 'file:///etc/passwd', rel: 'icon' },
        { href: 'https://a.example/i.png' },
        null,
        5,
      ]),
    ).toEqual([]);
    for (const bad of [null, undefined, 'x', {}, 5]) expect(parseIconLinks(bad)).toEqual([]);
    expect(
      parseIconLinks(Array.from({ length: 100 }, () => ({ href: 'https://a.example/i.png', rel: 'icon', sizes: '' })))
        .length,
    ).toBeLessThanOrEqual(24);
  });
  it('finds the manifest', () => {
    expect(manifestLink(links)).toBe('https://news.example/app.webmanifest');
    expect(manifestLink([])).toBeNull();
  });
  it("reads a manifest's icons relative to the manifest, and leaves out ones made only for cutting to a shape", () => {
    const manifest = {
      icons: [
        { src: 'icons/192.png', sizes: '192x192' },
        { src: '/m.png', sizes: '512x512', purpose: 'maskable' },
        { src: 'javascript:1', sizes: '64x64' },
        { src: 5 },
        { src: 'both.png', sizes: '256x256', purpose: 'any maskable' },
      ],
    };
    expect(manifestIcons(manifest, 'https://news.example/pwa/app.webmanifest')).toEqual([
      { url: 'https://news.example/pwa/icons/192.png', size: 192 },
      { url: 'https://news.example/pwa/both.png', size: 256 },
    ]);
    for (const bad of [null, 5, 'x', [], { icons: 'all' }])
      expect(manifestIcons(bad, 'https://news.example/m.json')).toEqual([]);
  });
  it('tries the smallest picture big enough for a tile first, then smaller ones, then what the browser found, then the usual place', () => {
    expect(
      iconCandidates(
        links,
        [{ url: 'https://news.example/m192.png', size: 192 }],
        ['https://news.example/f16.png', 'https://news.example/other.ico'],
        page,
      ),
    ).toEqual([
      'https://news.example/touch.png',
      'https://news.example/m192.png',
      'https://news.example/f512.png',
      'https://news.example/f16.png',
      'https://news.example/other.ico',
      'https://news.example/favicon.ico',
    ]);
  });
  it('still has somewhere to look when the page names nothing', () => {
    expect(iconCandidates([], [], [], page)).toEqual(['https://news.example/favicon.ico']);
    expect(iconCandidates([], [], [], 'nonsense')).toEqual([]);
  });
});
