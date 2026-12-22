import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { icoFromPng, pngSize } from '../src/shared/ico';

// Crumpet Browser's own picture, which is 512 a side: too big for an icon file's entry.
const own = new Uint8Array(readFileSync(join(__dirname, '..', 'assets', 'icon.png')));
/** The start of a PNG of the given size: enough for its size to be read. */
function pngOf(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(b.buffer);
  v.setUint32(16, width);
  v.setUint32(20, height);
  return b;
}

describe("a web app's picture as a Windows icon file", () => {
  it('reads the size a PNG says it has', () => {
    expect(pngSize(own)).toEqual({ width: 512, height: 512 });
    expect(pngSize(pngOf(48, 32))).toEqual({ width: 48, height: 32 });
    expect(pngSize(new TextEncoder().encode('GIF89a and the rest of a file'))).toBeNull();
    expect(pngSize(new Uint8Array(3))).toBeNull();
  });

  it('puts the PNG unchanged behind the one entry Windows reads', () => {
    const png = pngOf(256, 256);
    const ico = icoFromPng(png)!;
    const v = new DataView(ico.buffer);
    expect([v.getUint16(0, true), v.getUint16(2, true), v.getUint16(4, true)]).toEqual([0, 1, 1]);
    // 256 is written as 0.
    expect([ico[6], ico[7]]).toEqual([0, 0]);
    expect(v.getUint16(12, true)).toBe(32);
    expect(v.getUint32(14, true)).toBe(png.length);
    expect(v.getUint32(18, true)).toBe(22);
    expect(ico.subarray(22)).toEqual(png);
    expect([...icoFromPng(pngOf(48, 32))!.subarray(6, 8)]).toEqual([48, 32]);
  });

  it('refuses what an entry cannot describe', () => {
    expect(icoFromPng(own)).toBeNull();
    expect(icoFromPng(pngOf(0, 16))).toBeNull();
    expect(icoFromPng(new Uint8Array(30))).toBeNull();
  });
});
