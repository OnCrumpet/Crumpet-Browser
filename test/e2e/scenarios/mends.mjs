// What Crumpet Browser does when something of its own goes wrong: a file of
// the person's that cannot be read, its own screens' process gone, a name the
// disk does not take, a microphone that opens after it was told to stop.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, root, sleep, until } from '../harness.mjs';
import { scenario, sayYes, site } from './setup.mjs';

/** The speech model's files by name and size, read from where they are written down, so nothing is fetched. */
const modelFiles = [
  ...readFileSync(join(root, 'src/shared/voice.ts'), 'utf8').matchAll(/name: '([^']+)',\s*size: (\d+)/g),
].map((m) => ({ name: m[1], size: Number(m[2]) }));

/** Runs this file's scenarios, one after another. */
export default async function run() {
  const mine = '{ "search": "https://search.invalid/find?q=%s", "keys": { "F9": "menu" }, }';
  const cut = '{ "recents": [], "saved": [{ "url": "https://kept.te';
  await scenario(
    'files of the person that cannot be read',
    {
      seed: (data) => {
        writeFileSync(join(data, 'config.json'), mine);
        writeFileSync(join(data, 'home.json'), cut);
        // A folder used before, as one with such files is: a new one would start with the question about Widevine.
        writeFileSync(join(data, 'Local State'), '{}');
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      const reach = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      check(
        'a mistake in config.json is said on screen at start',
        /^config\.json has a mistake in it/.test(
          await until(
            () => chrome.toastText(),
            (t) => typeof t === 'string' && t.length > 0,
          ),
        ),
        true,
      );
      const file = (name) => readFileSync(join(app.userData, name), 'utf8');
      check('and starting changes nothing', [file('config.json'), file('home.json')], [mine, cut]);
      await chrome.press('ContextMenu', 500);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      await reach('settings-general');
      await chrome.press('Enter', 400);
      await reach('set-start');
      await chrome.press('Enter', 400);
      check(
        'a change in Settings keeps the file beside the new one',
        [JSON.parse(file('config.json')), file('config.json.broken')],
        [{ startWith: 'last' }, mine],
      );
    },
  );

  await scenario("the process of Crumpet Browser's own screens ends", {}, async (app) => {
    const before = await app.chrome();
    await until(
      () => before.focused(),
      (id) => id === 'go',
    );
    await before.press('ContextMenu', 500);
    // Each time the screens are put there anew, by the engine's own word.
    const loads = [];
    before.cdp.listen((method, params) => {
      if (method === 'Page.frameNavigated' && !params.frame.parentId) loads.push(params.frame.url);
    });
    await before.cdp.send('Page.enable');
    // Never answered: what would answer is what ends.
    before.cdp.send('Page.crash').catch(() => undefined);
    await until(
      () => app.log,
      (log) => log.includes('own screens ended (crashed)'),
    );
    await sleep(1500);
    const chrome = await app.chrome();
    check(
      'they are there again, where they were, with the highlight',
      [
        await until(
          () => chrome.evaluate('document.getElementById("menu-settings") !== null'),
          (there) => there === true,
        ),
        typeof (await until(
          () => chrome.focused(),
          (id) => id !== null,
        )),
      ],
      [true, 'string'],
    );
    // Loaded again, they would lose what the person has begun to type.
    check('and they were loaded once, not twice', loads.length, 1);
    await chrome.press('Escape', 500);
    check(
      'and they take keys: Back closes the menu',
      await chrome.evaluate('document.getElementById("panel") === null'),
      true,
    );
  });

  {
    const name = `${'あ'.repeat(100)}.mp4`;
    const server = createServer((req, res) => {
      if (req.url !== '/film') {
        res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><a href="/film" id="film">film</a>');
        return;
      }
      res
        .writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
          'content-length': 4,
        })
        .end('data');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    // In a language setting that has such letters: without one (as on a bare test machine) the engine replaces them.
    const env = { LC_ALL: 'C.UTF-8' };
    await scenario('a download with a long Japanese name', { url: `${origin}/`, env }, async (app) => {
      const page = await app.page(origin);
      const chrome = await app.chrome();
      await sleep(800);
      await page.evaluate('document.getElementById("film").click()');
      await until(
        () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null'),
        (t) => t !== null,
      );
      await sayYes(chrome, 1000);
      const saved = await until(
        () => (existsSync(join(app.userData, 'downloads')) ? readdirSync(join(app.userData, 'downloads')) : []),
        (files) => files.some((f) => f.endsWith('.mp4')),
      );
      check('is saved, its name cut to what the disk takes', [saved.length, /^あ+\.mp4$/.test(saved[0])], [1, true]);
    });
    server.close();
  }

  await scenario(
    'Speak pressed again while the microphone is still being opened',
    {
      url: `${site.origin}/form.html`,
      config: { keys: { F7: 'voice' } },
      // A folder that looks like the model: enough to listen, which is all there is to see here.
      seed: (data) => {
        mkdirSync(join(data, 'voice-model'));
        for (const f of modelFiles) {
          writeFileSync(join(data, 'voice-model', f.name), '');
          truncateSync(join(data, 'voice-model', f.name), f.size);
        }
      },
      args: ['--use-fake-device-for-media-stream'],
    },
    async (app) => {
      const page = await app.page(site.origin);
      await sleep(800);
      const said = (text) =>
        until(
          () => page.toastText(),
          (t) => t === text,
        );
      await page.press('F7', 0);
      check('Speak listens', await said('Listening. Speak now'), 'Listening. Speak now');
      await page.press('F7', 0);
      check('and pressed again stops, and says so', await said('Stopped listening'), 'Stopped listening');
      // From here on this page's microphone takes a while to open, as a Bluetooth one does.
      const listening = await app.view((u) => u.startsWith('voice:'));
      await listening.evaluate(`
        window.opened = [];
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (what) => {
          await new Promise((r) => setTimeout(r, 1500));
          const stream = await real(what);
          window.opened.push(stream);
          return stream;
        };
        0`);
      await sleep(500);
      await page.press('F7', 300);
      await page.press('F7', 0);
      check(
        'stopped before the microphone is open, it says so too',
        await said('Stopped listening'),
        'Stopped listening',
      );
      await sleep(2500);
      check(
        'and the microphone is closed again as soon as it opens, without listening',
        [
          await listening.evaluate('window.opened.map((s) => s.getTracks().map((t) => t.readyState).join())'),
          await page.toastText(),
        ],
        [['ended'], 'Stopped listening'],
      );
    },
  );

  // Spell-checking is off, and the privacy text says that its dictionaries are not fetched.
  const records = mkdtempSync(join(tmpdir(), 'longboard-net-'));
  const netLog = join(records, 'net.json');
  await scenario(
    'no dictionary for spell-checking',
    { url: `${site.origin}/home.html`, args: [`--log-net-log=${netLog}`] },
    async (app) => {
      const chrome = await app.chrome();
      await app.page(site.origin);
      // 0.7.0 asked within a tenth of a second of the engine being ready, long before there was a page.
      await sleep(2000);
      // The engine's own record of what it asked the network for is whole once it has closed.
      await chrome.cdp.send('Browser.close').catch(() => undefined);
      check('it closes', await Promise.race([app.exited.then(() => true), sleep(20_000).then(() => false)]), true);
      const record = readFileSync(netLog, 'utf8');
      check('the engine asks nobody for one', [record.includes(site.origin), record.includes('.bdic')], [true, false]);
    },
  );
  rmSync(records, { recursive: true, force: true });
}
