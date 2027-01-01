// Builds what the Android app carries of the repository's own code: the
// layer as a content script, Crumpet Browser's own screens as a page of the
// same built-in extension, and the extension's manifest. It all goes into
// android/app/src/main/assets/crumpet/, which the app installs with
// GeckoView's ensureBuiltIn (android/.../Engine.kt). Run before Gradle.
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

import { gather, LANGUAGES, tableFor } from './i18n.mjs';

const OUT = 'android/app/src/main/assets/crumpet';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));

// Emptied first: a file left from an older build must not be packaged.
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const common = {
  bundle: true,
  sourcemap: false,
  logLevel: 'info',
  target: 'firefox140',
  platform: 'browser',
  format: 'iife',
};

// The words in every language: all of them for the screens, the layer's few for a website (src/android/words.ts).
const { texts } = await gather();
const tables = (only) => JSON.stringify(Object.fromEntries(LANGUAGES.map((x) => [x, tableFor(x, texts, only)])));
const words = (only) => ({ CRUMPET_WORDS: tables(only) });

// The layer on every website.
await build({
  ...common,
  define: words('layer'),
  entryPoints: ['src/android/content.ts'],
  outfile: `${OUT}/content.js`,
});

// Home, the menu and About: the desktop's screens, talking to the Android shell in place of Electron's.
await build({
  ...common,
  entryPoints: ['src/android/screens/index.ts'],
  outfile: `${OUT}/screens.js`,
  alias: { electron: fileURLToPath(new URL('../src/android/screens/electron.ts', import.meta.url)) },
  loader: { '.css': 'text' },
  define: { CRUMPET_VERSION: JSON.stringify(version), ...words() },
});

// The app's own few (android/.../Words.kt).
await writeFile(`${OUT}/words.json`, tables('app'));

await copyFile('src/layer/ui/tv.css', `${OUT}/tv.css`);
await copyFile('LICENSE', `${OUT}/LICENSE`);

// The screens' page is the desktop's, with its one script named: an extension page may run only its own files.
// And with the size of the screen as its width: without that a phone lays a page out about 980 wide and shrinks it.
const html = await readFile('src/chrome/chrome.html', 'utf8');
const csp = `content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"`;
if (!html.includes(csp))
  throw new Error('chrome.html: its Content-Security-Policy has changed; update build-android.mjs');
await writeFile(
  `${OUT}/screens.html`,
  html
    .replace(csp, `content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:"`)
    .replace('<meta charset="utf-8">', '$&\n<meta name="viewport" content="width=device-width, initial-scale=1">')
    .replace('<body></body>', '<body><script src="screens.js"></script></body>'),
);

await writeFile(
  `${OUT}/manifest.json`,
  JSON.stringify(
    {
      manifest_version: 2,
      name: 'Crumpet Browser',
      description: "Crumpet Browser's navigation layer and own screens, built into the app.",
      version,
      browser_specific_settings: { gecko: { id: 'layer@browser.oncrumpet.github.io' } },
      // The layer runs in the top frame of every website, in a world of its own (Hard rule 13).
      content_scripts: [{ matches: ['<all_urls>'], js: ['content.js'], css: ['tv.css'], run_at: 'document_end' }],
      // The native port to the app; the last two are given only to an extension built into it.
      permissions: ['nativeMessaging', 'nativeMessagingFromContent', 'geckoViewAddons'],
    },
    null,
    2,
  ),
);
console.log(`Built the Android extension in ${OUT}`);
