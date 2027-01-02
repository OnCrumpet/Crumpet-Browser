import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { COLOUR, veil } from '../src/shared/colours';

// The accent is Crumpet's Sea salt. It comes with the other colours from Crumpet's
// shared design, and the website and the phone's page still write it out. Words set on it must stay readable from a couch: WCAG's 4.5:1
// for text, worked out with WCAG's own formula from the values in the files.
const read = (path: string): string => readFileSync(join(__dirname, '..', path), 'utf8');
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};
const contrast = (a: string, b: string): number => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** A stylesheet with its colours' names, ${COLOUR.x} and var(--x), replaced by the colours. */
const spelt = (css: string): string => {
  const names = new Map([...css.matchAll(/--([a-z0-9-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2] as string]));
  return css
    .replace(/\$\{COLOUR\.(\w+)\}/g, (_, name: string) => COLOUR[name as keyof typeof COLOUR])
    .replace(/var\(--([a-z0-9-]+)\)/g, (whole, name: string) => names.get(name) ?? whole);
};
/** Every "background: #xxxxxx; color: #yyyyyy" pair in a stylesheet, with white written out. */
const pairs = (css: string): [string, string][] =>
  [...css.matchAll(/background: (#[0-9a-f]{3,6}); color: (#[0-9a-f]{3,6})/gi)].map((m) => {
    const whole = (c: string): string => (c.length === 4 ? `#${[...c.slice(1)].map((d) => d + d).join('')}` : c);
    return [whole(m[1] as string), whole(m[2] as string)];
  });

describe('the accent', () => {
  it('is worked out as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
  it("is Sea salt in Crumpet Browser's own screens, with words on it that can be read", () => {
    const chrome = read('src/chrome/chrome.html');
    const accent = /--accent: (#[0-9a-f]{6});/.exec(chrome)?.[1] ?? '';
    const ink = /--accent-ink: (#[0-9a-f]{6});/.exec(chrome)?.[1] ?? '';
    expect(accent).toBe('#5fd0d8');
    expect(contrast(accent, ink)).toBeGreaterThanOrEqual(4.5);
  });
  it('has readable words wherever a stylesheet sets words on a colour of its own', () => {
    for (const file of [
      'src/chrome/chrome.html',
      'src/shared/phone.ts',
      'src/layer/ui/overlay.ts',
      'src/layer/ui/player-bar.ts',
      'src/main/navigation.ts',
    ]) {
      const found = pairs(spelt(read(file)));
      expect(found.length, file).toBeGreaterThan(0);
      for (const [background, color] of found)
        expect(contrast(background, color), `${file}: ${color} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('is not asked for by a name that nothing has: what is drawn in it would have no colour at all', () => {
    const chrome = read('src/chrome/chrome.html');
    const given = new Set([...chrome.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
    given.add('--size'); // the layer and render.ts set it on the root
    const asked = [...chrome.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((name) => !given.has(name))).toEqual([]);
  });
  it('shows the white knob of a switch, on or off', () => {
    const chrome = spelt(read('src/chrome/chrome.html'));
    const tracks = [...chrome.matchAll(/\.switch(?:\.on)? \{[^}]*background: (#[0-9a-f]{6})/g)].map(
      (m) => m[1] as string,
    );
    expect(tracks).toHaveLength(4); // off and on, each also on the highlighted row
    for (const track of tracks) expect(contrast('#ffffff', track), track).toBeGreaterThanOrEqual(3);
  });
  it('is the same on the website, in its dark look and its light one', () => {
    const site = read('site/style.css');
    const found = [...site.matchAll(/--accent: (#[0-9a-f]{6});\s+--accent-ink: (#[0-9a-f]{6});/g)];
    expect(found.map((m) => m[1])).toEqual(['#5fd0d8', '#066870']);
    for (const m of found) expect(contrast(m[1] as string, m[2] as string)).toBeGreaterThanOrEqual(4.5);
  });
  it('has left none of the colour it replaced behind', () => {
    for (const file of [
      'src/chrome/chrome.html',
      'src/shared/phone.ts',
      'src/layer/ui/overlay.ts',
      'src/main/navigation.ts',
      'site/style.css',
    ])
      expect(read(file)).not.toMatch(/#1ba896|#5fd6c4|#5ed6c5|#0f8f7e|#0f766e/i);
  });
});

describe("Crumpet's shared design", () => {
  // The copies are written by brand/design.py in OnCrumpet/.github, which leaves a checksum with each.
  const copies = ['src/chrome/chrome.html', 'src/shared/colours.ts', 'android/app/src/main/res/values/colors.xml'];
  const copy = (path: string): { sum: string; body: string } => {
    const marks = /^[^\n]*crumpet-design:begin \d+ ([0-9a-f]{16})[^\n]*\n[^\n]*\n(.*?)^[^\n]*crumpet-design:end/gms;
    const found = [...read(path).replace(/\r\n/g, '\n').matchAll(marks)];
    expect(found, `${path} has its copy once`).toHaveLength(1);
    return { sum: found[0]?.[1] ?? '', body: found[0]?.[2] ?? '' };
  };
  it('was not changed by hand in any of its copies: change it in OnCrumpet/.github', () => {
    for (const path of copies) {
      const { sum, body } = copy(path);
      expect(createHash('sha256').update(body).digest('hex').slice(0, 16), path).toBe(sum);
    }
  });
  it('is the same in every copy', () => {
    const named = (path: string, pattern: RegExp): Record<string, string> =>
      Object.fromEntries([...copy(path).body.matchAll(pattern)].map((m) => [m[1] as string, m[2] as string]));
    const camel = (name: string): string => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
    const css = named('src/chrome/chrome.html', /--([a-z0-9-]+): (#[0-9a-f]{6});/g);
    expect(Object.fromEntries(Object.entries(css).map(([name, hex]) => [camel(name), hex]))).toEqual(COLOUR);
    const android = named('android/app/src/main/res/values/colors.xml', /name="(\w+)">(#[0-9a-f]{6})</g);
    expect(android).toEqual({ background: COLOUR.bg, accent: COLOUR.accent, tile: COLOUR.switchOn });
  });
  it('can be seen through where a stylesheet asks for that', () => {
    expect(veil('#141920', 0.95)).toBe('rgba(20,25,32,.95)');
  });
});

describe('the store this browser works with', () => {
  // Crumpet Store is Crumpet Market from its 0.10 (Andrew, 2026-12-13). What
  // Crumpet Browser ships and shows says the new name; the old one may stand
  // only beside it, saying what it was called before.
  const shipped = (dir: string): string[] =>
    readdirSync(join(__dirname, '..', dir), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && /\.(ts|html|css|js|json|md|txt|svg)$/.test(f.name))
      .map((f) => join(f.parentPath, f.name));
  it('is called Crumpet Market in the code, the website and the documents people read first', () => {
    const files = [
      ...shipped('src'),
      ...shipped('site'),
      ...['README.md', 'PRIVACY.md', 'SECURITY.md', 'SUPPORT.md', 'CONTRIBUTING.md'].map((f) =>
        join(__dirname, '..', f),
      ),
    ];
    const old: string[] = [];
    for (const file of files)
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/crumpet[ -]store|oncrumpet\.store/i.test(line) && !/crumpet market|oncrumpet\.market/i.test(line))
            old.push(`${file}:${i + 1}`);
        });
    expect(old).toEqual([]);
  });
});
