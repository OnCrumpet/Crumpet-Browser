// A Windows icon file (.ico) holding one PNG picture, for a web app's
// shortcut in the Start menu: Windows' shortcuts take an .ico, not a PNG.
// Since Windows Vista an icon file may carry its picture as PNG data
// unchanged, so nothing is drawn again; this only writes the 22 bytes in
// front of it (the format as Microsoft documents it, "Icons" in the Win32
// documentation: ICONDIR, then one ICONDIRENTRY). Pure, so it is tested.

/** The width and height a PNG says it has, or null when `png` is not one. */
export function pngSize(png: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 24 || sig.some((b, i) => png[i] !== b)) return null;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  // The first chunk is IHDR, whose first two numbers are the size.
  if (String.fromCharCode(...png.subarray(12, 16)) !== 'IHDR') return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** An .ico file with `png` as its one picture, or null when `png` is not a PNG or is larger than 256 pixels a side. */
export function icoFromPng(png: Uint8Array): Uint8Array | null {
  const size = pngSize(png);
  if (!size || size.width < 1 || size.height < 1 || size.width > 256 || size.height > 256) return null;
  const out = new Uint8Array(22 + png.length);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // 1: an icon (2 would be a cursor)
  view.setUint16(4, 1, true); // one picture
  // 0 stands for 256 in the one byte each side has.
  out[6] = size.width === 256 ? 0 : size.width;
  out[7] = size.height === 256 ? 0 : size.height;
  out[8] = 0; // not a palette picture
  out[9] = 0; // reserved
  view.setUint16(10, 1, true); // colour planes
  view.setUint16(12, 32, true); // bits a pixel
  view.setUint32(14, png.length, true);
  view.setUint32(18, 22, true); // where the picture starts
  out.set(png, 22);
  return out;
}
