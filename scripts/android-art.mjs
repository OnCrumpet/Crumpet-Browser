// Draws the Android app's artwork as vector drawables: the launcher icon and
// the 320 x 180 banner a TV's home screen shows. Both are Crumpet Browser's
// own: the icon is assets/icon.svg redrawn for Android, and the name on the
// banner is written in a stroke alphabet defined below, so no font is
// shipped or copied (Hard rule 1). Run it after changing either; its output
// is committed (android/app/src/main/res/).
import { writeFileSync } from 'node:fs';

const RES = 'android/app/src/main/res';

/** assets/icon.svg's shapes, in its own 64-unit square. */
function logo() {
  const circle = (cx, cy, r) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;
  return `
    <path android:fillColor="#09848f" android:pathData="M0,0 H64 V64 H0 Z" />
    <path android:fillColor="#054e54" android:pathData="${circle(32, 32, 20)}" />
    <path android:fillColor="#066870" android:pathData="${circle(34.4, 33.8, 17.1)}" />
    <group android:translateX="7.244" android:translateY="7.319" android:scaleX="0.7583" android:scaleY="0.7583">
      <group android:pivotX="32" android:pivotY="32" android:rotation="-8">
        <path android:fillColor="#ffffff" android:pathData="M2,28 C2,24.5 5,22 10,21.5 C26,20 44,20.5 52,22.5 C59,24.5 63,28 63,32 C63,36 59,39.5 52,41.5 C44,43.5 26,44 10,42.5 C5,42 2,39.5 2,36 Z" />
        <path android:strokeColor="#066870" android:strokeWidth="2.8" android:strokeLineCap="round" android:pathData="M9,32 H55" />
      </group>
    </group>
    <path android:fillColor="#09848f" android:fillType="evenOdd" android:pathData="M32,64 L14,64 L11.27,63.73 L8.64,62.93 L6.22,61.64 L4.1,59.9 L2.36,57.78 L1.07,55.36 L0.27,52.73 L0,50 L0,14 L0.27,11.27 L1.07,8.64 L2.36,6.22 L4.1,4.1 L6.22,2.36 L8.64,1.07 L11.27,0.27 L14,0 L32,0 Z M32,51.8 A19.8,19.8 0 0,1 32,12.2 Z" />`;
}

/**
 * A stroke alphabet of Crumpet Browser's own, only the letters its name needs.
 * Units: capitals from 0 to 8, small letters from 3 to 8, descenders to 10.5.
 */
const GLYPHS = {
  C: { w: 6.6, d: 'M6.2,1.4 A4,4 0 1,0 6.2,6.6' },
  B: { w: 5.8, d: 'M0.5,0 V8 H3.5 A2.1,2.1 0 0,0 3.5,3.8 H0.5 M0.5,0 H3.1 A1.9,1.9 0 0,1 3.1,3.8' },
  r: { w: 3.8, d: 'M0.5,3 V8 M0.5,5.2 Q1.2,3 3.5,3.1' },
  u: { w: 5, d: 'M0.5,3 V6 Q0.5,8 2.5,8 Q4.5,8 4.5,6 M4.5,3 V8' },
  m: { w: 7.8, d: 'M0.5,8 V3 M0.5,4.8 Q0.5,3 2.2,3 Q3.9,3 3.9,4.8 V8 M3.9,4.8 Q3.9,3 5.6,3 Q7.3,3 7.3,4.8 V8' },
  p: { w: 5.2, d: 'M0.5,3 V10.5 M0.5,5.5 A2.1,2.5 0 1,0 4.7,5.5 A2.1,2.5 0 1,0 0.5,5.5' },
  e: { w: 5.2, d: 'M0.6,5.5 H4.7 A2.1,2.5 0 1,0 4.2,7.3' },
  t: { w: 3.6, d: 'M1.5,1.2 V6.8 Q1.5,8 2.7,8 H3.3 M0.2,3 H3.3' },
  o: { w: 5.2, d: 'M0.5,5.5 A2.1,2.5 0 1,0 4.7,5.5 A2.1,2.5 0 1,0 0.5,5.5' },
  w: { w: 7, d: 'M0.3,3 L1.8,8 L3.5,3.6 L5.2,8 L6.7,3' },
  s: { w: 4.5, d: 'M3.9,3.6 Q3.2,3 2.2,3 Q0.6,3 0.6,4.3 Q0.6,5.3 2.2,5.5 Q4,5.7 4,6.8 Q4,8 2.2,8 Q1,8 0.4,7.3' },
};
const GAP = 0.8;

/** A word in that alphabet, as a group at (x, y) for its top, `size` pixels to a capital. */
function word(text, x, y, size, color) {
  const scale = size / 8;
  let at = 0;
  const paths = [];
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) throw new Error(`No letter for ${ch}`);
    paths.push(
      `<group android:translateX="${at.toFixed(2)}"><path android:strokeColor="${color}" android:strokeWidth="1.15" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="${g.d}" /></group>`,
    );
    at += g.w + GAP;
  }
  return `
    <group android:translateX="${x}" android:translateY="${y}" android:scaleX="${scale}" android:scaleY="${scale}">
      ${paths.join('\n      ')}
    </group>`;
}

const HEAD =
  '<?xml version="1.0" encoding="utf-8"?>\n<!-- Made by scripts/android-art.mjs; change that and run it again. -->\n';

// The banner: the icon on the left, the name in two lines beside it, on the screens' own dark background.
writeFileSync(
  `${RES}/drawable/banner.xml`,
  `${HEAD}<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="320dp" android:height="180dp" android:viewportWidth="320" android:viewportHeight="180">
    <path android:fillColor="#0b0e13" android:pathData="M0,0 H320 V180 H0 Z" />
    <group android:translateX="22" android:translateY="44" android:scaleX="1.44" android:scaleY="1.44">${logo()}
    </group>${word('Crumpet', 136, 50, 28, '#ffffff')}${word('Browser', 136, 98, 28, '#5fd0d8')}
</vector>
`,
);

// The launcher icon's picture, for an adaptive icon: 108 units, of which the middle 72 are always shown.
writeFileSync(
  `${RES}/drawable/icon_foreground.xml`,
  `${HEAD}<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="18" android:translateY="18" android:scaleX="1.125" android:scaleY="1.125">${logo()}
    </group>
</vector>
`,
);
writeFileSync(
  `${RES}/mipmap-anydpi-v26/icon.xml`,
  `${HEAD}<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/tile" />
    <foreground android:drawable="@drawable/icon_foreground" />
</adaptive-icon>
`,
);
console.log('Drew the banner and the icon');
