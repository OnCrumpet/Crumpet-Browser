// Builds dist/: bundles each entry point and copies the two files that are
// used as they are. Each output is a single file so the sandboxed preloads
// never need `require` at runtime.
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

import { gather, LANGUAGES, tableFor } from './i18n.mjs';
import { pinyinList } from './pinyin.mjs';

const common = {
  bundle: true,
  sourcemap: true,
  // Less for a small TV box to read at each start. The maps beside the files, which are not packaged, lead back to the source.
  minify: true,
  logLevel: 'info',
  target: 'es2022',
};

// Emptied first: whatever is in dist/ is packaged, and a file left from an older build must not be.
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

// The shell (the main process).
await build({
  ...common,
  entryPoints: ['src/main/index.ts'],
  outfile: 'dist/main.js',
  // An error is told in the terminal by its class's name. (Not for the preloads: they hand functions to a page's world as
  // text, and this would put a helper into them that is not there.)
  keepNames: true,
  platform: 'node',
  format: 'cjs',
  // The year this copy was built in, which Crumpet Browser states as its year to a site with an interface for TVs (main/useragent.ts).
  define: { LONGBOARD_BUILD_YEAR: JSON.stringify(String(new Date().getUTCFullYear())) },
  // The two extension libraries stay as they are in node_modules: they find their own preload file from where they sit.
  external: ['electron', 'electron-chrome-extensions', 'electron-chrome-web-store'],
});

// The shell's thread for reading filter lists (main/adblock.ts starts it, from beside the program).
await build({
  ...common,
  entryPoints: ['src/main/filter-worker.ts'],
  outfile: 'dist/filter-worker.js',
  platform: 'node',
  format: 'cjs',
});

// The page view's preload (the layer) and the chrome view's (Crumpet Browser's own screens).
for (const [entry, outfile] of [
  ['src/preload/index.ts', 'dist/preload.js'],
  ['src/chrome/index.ts', 'dist/chrome.js'],
  ['src/keyring/index.ts', 'dist/keyring.js'],
]) {
  await build({
    ...common,
    entryPoints: [entry],
    outfile,
    platform: 'browser',
    format: 'iife',
    external: ['electron'],
    loader: { '.css': 'text' },
  });
}

// The script of the page a phone shows to type on the TV (main/phone.ts serves it).
await build({
  ...common,
  sourcemap: false,
  entryPoints: ['src/phone/index.ts'],
  outfile: 'dist/phone.js',
  platform: 'browser',
  format: 'iife',
});

// For extensions' own workers and pages only (main/extensions.ts registers it).
await build({
  ...common,
  entryPoints: ['src/extension/preload.ts'],
  outfile: 'dist/extension-preload.js',
  platform: 'browser',
  format: 'iife',
  external: ['electron'],
});

// The listening page (main/voice.ts serves it): its script, which loads the speech engine from beside it, and its preload.
await build({
  ...common,
  entryPoints: ['src/voice/page.ts'],
  outfile: 'dist/voice.js',
  platform: 'browser',
  format: 'esm',
  external: ['/m/*'],
});
await build({
  ...common,
  entryPoints: ['src/voice/preload.ts'],
  outfile: 'dist/voice-preload.js',
  platform: 'browser',
  format: 'iife',
  external: ['electron'],
});

await copyFile('src/layer/ui/tv.css', 'dist/tv.css');
await copyFile('src/chrome/chrome.html', 'dist/chrome.html');

// The words of the other languages, one file each, and beside it the few that go to websites (main/words.ts reads them).
const { texts } = await gather();
await mkdir('dist/i18n', { recursive: true });
for (const language of LANGUAGES) {
  await writeFile(`dist/i18n/${language}.json`, JSON.stringify(tableFor(language, texts, false)));
  await writeFile(`dist/i18n/${language}.layer.json`, JSON.stringify(tableFor(language, texts, true)));
}

// The word list for typing Chinese (main/pinyin.ts reads it).
await writeFile('dist/pinyin.txt', pinyinList('.'));
