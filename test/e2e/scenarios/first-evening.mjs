// What an audience trying Crumpet Browser on a TV ran into (2026-12-25): a page
// without colours, a video begun again after closing, sites shown as letters,
// YouTube in a child's place, and a site that gives up without a microphone.
import { scryptSync } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { check, serveFixtures, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** The colour of the last pixel of a screenshot of the view: its bottom right corner, where a short page has nothing. */
async function corner(view) {
  const { data } = await view.cdp.send('Page.captureScreenshot', { format: 'png' });
  const png = Buffer.from(data, 'base64');
  const parts = [];
  let channels = 3;
  let width = 0;
  for (let at = 8; at < png.length;) {
    const size = png.readUInt32BE(at);
    const kind = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + size);
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      channels = body[9] === 6 ? 4 : 3;
    }
    if (kind === 'IDAT') parts.push(body);
    at += 12 + size;
  }
  const raw = inflateSync(Buffer.concat(parts));
  // Rows are stored as differences: undone here for the last row, with the rows above it.
  const line = width * channels;
  let above = Buffer.alloc(line);
  for (let y = 0; y * (line + 1) < raw.length; y++) {
    const filter = raw[y * (line + 1)];
    const row = Buffer.from(raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1)));
    for (let x = 0; x < line; x++) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = above[x];
      const c = x >= channels ? above[x - channels] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      row[x] = (row[x] + guess) & 255;
    }
    above = row;
  }
  return [...above.subarray(line - channels, line - channels + 3)];
}

const chooseIn = async (chrome, id, key = 'ArrowDown') => {
  for (let i = 0; i < 40 && (await chrome.focused()) !== id; i++) await chrome.press(key);
  const on = await chrome.focused();
  if (on !== id) throw new Error(`"${id}" was not reached, but "${on}"`);
  await chrome.press('Enter', 400);
};

/** The sites to try in English, as their folders are named (`siteKey`). */
const STARTERS = [
  'youtube.com',
  'netflix.com',
  'primevideo.com',
  'disneyplus.com',
  'tv.apple.com',
  'pluto.tv',
  'watch.plex.tv',
  'twitch.tv',
  'open.spotify.com',
];

/** Runs this file's scenarios, one after another. */
export default async function run() {
  // ---- A page that sets no colours of its own ----
  const page = (head) => (_req, res) =>
    res
      .writeHead(200, { 'content-type': 'text/html' })
      .end(`<!doctype html>${head}<title>${head}</title><p>Black words, as every browser gives them.</p>`);
  const plain = await serveFixtures({
    '/plain': page(''),
    '/own': page('<style>body { background: #203040; }</style>'),
    // Half see-through: what is behind it shows in its colour.
    '/half': page('<style>body { background: rgb(255 255 255 / 0.5); }</style>'),
  });
  await scenario('a page with no colours of its own is on white', { url: `${plain.origin}/plain` }, async (app) => {
    const view = await app.page(plain.origin);
    const white = (rgb) => rgb.join() === '255,255,255';
    check('behind black words is white', await until(() => corner(view), white, 20, 200), [255, 255, 255]);
    await view.evaluate('location.href = "/own"; 0');
    await until(
      () => view.evaluate('location.pathname'),
      (p) => p === '/own',
    );
    const own = (rgb) => rgb.join() === '32,48,64';
    check('a page with its own background keeps it', await until(() => corner(view), own, 20, 200), [32, 48, 64]);
    await view.evaluate('location.href = "/half"; 0');
    const half = (rgb) => rgb[0] > 120 && rgb[0] < 136;
    check('with black behind it again', half(await until(() => corner(view), half, 20, 200)), true);
    await view.evaluate('location.href = "/plain"; 0');
    check(
      'and white comes back with the next that has none',
      await until(() => corner(view), white, 30, 200),
      [255, 255, 255],
    );
  });
  plain.close();

  // ---- A video is gone on with ----
  // What a run that ended with a film at five minutes leaves behind, and a second tab nobody was in.
  const watched = (at, address = `${site.origin}/seek.html`) => ({
    seed: (data) =>
      writeFileSync(
        join(data, 'tabs.json'),
        JSON.stringify({
          tabs: [
            { url: `${site.origin}/article.html`, title: 'Not in front' },
            { url: address, title: 'The film', front: true, video: { at, length: 600 } },
          ],
        }),
      ),
  });
  const seconds = (view) => view.evaluate('Math.round(document.querySelector("video").currentTime)');
  /** Presses "Carry on" on Home, and gives the page that comes. */
  const carryOn = async (app, prefix) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.evaluate('document.getElementById("resume")?.ariaLabel'),
      (t) => !!t,
    );
    const words = await chrome.evaluate(
      '[document.getElementById("resume")?.ariaLabel, document.querySelector("#resume .label")?.textContent]',
    );
    // The highlight starts there: one press goes on.
    check(
      'with the highlight on it',
      await until(
        () => chrome.focused(),
        (id) => id === 'resume',
        20,
      ),
      'resume',
    );
    await chrome.press('Enter', 400);
    app.left = { chrome };
    return { words, view: await app.page(prefix), chrome };
  };

  await scenario('a video goes on after closing', watched(75), async (app) => {
    const { words, view } = await carryOn(app, `${site.origin}/seek.html`);
    check('Home offers the page that was in front', words, ['Carry on at 127.0.0.1', 'The film']);
    const at = await until(
      () => seconds(view),
      (t) => t >= 72,
      100,
    );
    check('the site was asked to go where the video was', at >= 72 && at <= 85 ? 'there' : at, 'there');
    check('by its own keys, not by reaching into the video', (await view.evaluate('__seek.keys')) >= 14, true);
    check(
      'and Crumpet Browser says so',
      await until(
        () => view.toastText(),
        (t) => t !== null,
      ),
      'Carrying on at 1:15',
    );
    // What is written for the next time: once as it plays, and again where it is paused.
    const written = () =>
      JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.find((t) => t.front)?.video?.at ?? 0;
    const first = await until(written, (n) => n > 76, 100);
    await until(
      () => seconds(view),
      (t) => t > first + 3,
      100,
    );
    await view.evaluate('document.querySelector("video").pause(); 0');
    const now = await seconds(view);
    const tabs = await until(
      () => JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs,
      (all) => Math.abs((all.find((t) => t.front)?.video?.at ?? 0) - now) <= 1,
      80,
    );
    const front = tabs.find((t) => t.front);
    check(
      'a pause writes down where it is, with the tab in front',
      [new URL(front?.url ?? 'x:').pathname, Math.abs((front?.video?.at ?? 0) - now) <= 1, front?.video?.length],
      ['/seek.html', true, 600],
    );
    // Cleared while the film is still open: it is not written down again.
    const { chrome } = app.left;
    await view.press('ContextMenu', 500);
    await chooseIn(chrome, 'menu-settings');
    await chooseIn(chrome, 'settings-privacy');
    await chooseIn(chrome, 'clear-history');
    await chrome.press('Enter', 400);
    await until(written, (n) => n === 0);
    await view.evaluate('document.querySelector("video").play(); 0');
    await sleep(5000);
    app.child.kill();
    await app.exited;
    check('cleared with the history, also once closed', written(), 0);
  });

  await scenario('a video too far to go on with by keys is left', watched(400), async (app) => {
    const { view } = await carryOn(app, `${site.origin}/seek.html`);
    await until(
      () => seconds(view),
      (t) => t >= 5,
      100,
    );
    check(
      'nothing is pressed, and nothing said',
      [await view.evaluate('__seek.keys'), (await seconds(view)) < 20, await view.toastText()],
      [0, true, null],
    );
  });

  await scenario('a video too far for the steps its site takes', watched(195), async (app) => {
    const { view } = await carryOn(app, `${site.origin}/seek.html`);
    await until(
      () => view.evaluate('__seek.keys'),
      (n) => n > 0,
      100,
    );
    // Time for twenty more, had it gone on.
    await sleep(4000);
    check(
      'one press tells, and it is left at that',
      [await view.evaluate('__seek.keys'), await view.toastText()],
      [1, null],
    );
  });

  await scenario('an advertisement before a video', watched(300, `${site.origin}/seek.html?first=40`), async (app) => {
    const { view } = await carryOn(app, `${site.origin}/seek.html`);
    await until(
      () => seconds(view),
      (t) => t >= 14,
      200,
    );
    check('is left alone', await view.evaluate('__seek.keys'), 0);
    app.child.kill();
    await app.exited;
    check(
      "and the film's place is kept, closed in the middle of it",
      JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.find((t) => t.front)?.video,
      { at: 300, length: 600 },
    );
  });

  await scenario(
    'a video that refuses to go on plays from where it is',
    watched(75, `${site.origin}/seek.html?refuse`),
    async (app) => {
      const { view } = await carryOn(app, `${site.origin}/seek.html`);
      await until(
        () => view.evaluate('__seek.keys'),
        (n) => n > 0,
        100,
      );
      // Its answers are waited for: longer than all of them together.
      await sleep(7000);
      check(
        'it is asked no more than a few times, and nothing untrue is said',
        [(await view.evaluate('__seek.keys')) <= 4, /Carrying on/.test((await view.toastText()) ?? '')],
        [true, false],
      );
    },
  );

  // ---- Pictures for the sites to try ----
  await scenario(
    'pictures for the sites to try, once asked for',
    { config: { siteSuggestions: true }, args: [`--starter-pictures=${site.origin}`] },
    async (app) => {
      const chrome = await app.chrome();
      const pictures = () =>
        chrome.evaluate('document.querySelectorAll("#starters img.icon[src^=\'data:image/png\']").length');
      const tiles = await until(
        () => chrome.evaluate('document.querySelectorAll("#starters .tile").length'),
        (n) => n > 0,
      );
      await sleep(1500);
      const files = () =>
        existsSync(join(app.userData, 'icons')) ? readdirSync(join(app.userData, 'icons')).length : 0;
      check('nothing is fetched unasked', [tiles > 5, await pictures(), files()], [true, 0, 0]);
      await chooseIn(chrome, 'starter-pictures');
      check('then every one has its picture', await until(pictures, (n) => n === tiles, 80), tiles);
      check(
        'the button has gone, and the highlight is still somewhere',
        [
          await chrome.evaluate('document.getElementById("starter-pictures")'),
          (await chrome.focused()) !== null,
          JSON.parse(readFileSync(join(app.userData, 'config.json'), 'utf8')).starterIcons,
        ],
        [null, true, true],
      );
      // Switched off again in Settings.
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await chooseIn(chrome, 'settings-privacy');
      await chooseIn(chrome, 'set-starter-icons');
      check('switched off, they are taken off the disk', await until(files, (n) => n === 0), 0);
      await chrome.press('Enter', 400);
      check('and on again, they come again', await until(files, (n) => n === tiles, 80), tiles);
    },
  );

  // A start page that names its picture, a site with nothing at the usual place, and a run that begins with the choice made.
  let drawn = 0;
  const named = await serveFixtures(
    Object.fromEntries([
      ...STARTERS.map((name) => [
        `/${name}/`,
        (_req, res) =>
          res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><link rel="icon" href="own.png">'),
      ]),
      ...STARTERS.map((name) => [
        `/${name}/own.png`,
        (_req, res) => {
          drawn += 1;
          res.writeHead(302, { location: `${site.origin}/favicon.ico` }).end();
        },
      ]),
    ]),
  );
  await scenario(
    'pictures a site names itself, at the next start',
    { config: { siteSuggestions: true, starterIcons: true }, args: [`--starter-pictures=${named.origin}`] },
    async (app) => {
      const chrome = await app.chrome();
      const pictures = () =>
        chrome.evaluate('document.querySelectorAll("#starters img.icon[src^=\'data:image/png\']").length');
      check('are found in its start page', [await until(pictures, (n) => n >= 8, 80), drawn], [9, 9]);
    },
  );
  named.close();

  const silent = await serveFixtures();
  await scenario(
    'pictures that do not come are not passed over in silence',
    { config: { siteSuggestions: true }, args: [`--starter-pictures=${silent.origin}`] },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(1000);
      await chooseIn(chrome, 'starter-pictures');
      const text = await until(
        () => chrome.toastText(),
        (t) => t !== null,
        100,
      );
      check('it says that none came', /^No picture came/.test(text ?? ''), true);
    },
  );
  silent.close();

  // ---- YouTube with the parental lock on ----
  /** What each request to the made-up YouTube carried, newest last. */
  const said = [];
  const tube = await serveFixtures({
    '/': (req, res) => {
      said.push(req.headers['youtube-restrict'] ?? null);
      res
        .writeHead(200, { 'content-type': 'text/html' })
        .end('<!doctype html><title>made up</title><button>b</button>');
    },
  });
  // The one of its names that the engine also opens without a certificate, which a made-up server has none of.
  // Straight to it, also where the machine goes out by a proxy.
  const args = [
    `--host-resolver-rules=MAP www.youtube-nocookie.com:80 ${new URL(tube.origin).host}`,
    '--no-proxy-server',
  ];
  const salt = 'cd'.repeat(16);
  const hash = scryptSync('1234', Buffer.from(salt, 'hex'), 32).toString('hex');
  const seed =
    (lock, onHome = true) =>
    (data) => {
      writeFileSync(join(data, 'lock.json'), JSON.stringify({ salt, hash, ...lock }));
      writeFileSync(
        join(data, 'home.json'),
        JSON.stringify({
          saved: onHome ? [{ url: 'http://www.youtube-nocookie.com/', title: 'YouTube', at: 1 }] : [],
          recents: [],
        }),
      );
    };
  const url = 'http://www.youtube-nocookie.com/';
  await scenario(
    'YouTube is asked to be restricted while locked',
    { url, args, seed: seed({ homeOnly: true }) },
    async (app) => {
      const view = await app.page(url);
      const chrome = await app.chrome();
      check('locked: every request asks for it', [said.length > 0, [...new Set(said)]], [true, ['Strict']]);
      said.length = 0;
      await sleep(800);
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      for (const digit of '1234')
        await chooseIn(chrome, `pin-${digit}`, 'ArrowRight').catch(() => chooseIn(chrome, `pin-${digit}`));
      check(
        'with the PIN given, it is loaded again without',
        await until(
          () => [...said],
          (all) => all.length > 0,
        ),
        [null],
      );
      said.length = 0;
      await sleep(800);
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      check(
        'and locked again, with',
        await until(
          () => [...said],
          (all) => all.length > 0,
        ),
        ['Strict'],
      );
    },
  );
  said.length = 0;
  await scenario(
    'YouTube is left alone where the lock says so',
    { url, args, seed: seed({ homeOnly: true, youtube: false }) },
    async (app) => {
      await app.page(url);
      check(
        'nothing is asked of it',
        await until(
          () => [...said],
          (all) => all.length > 0,
        ),
        [null],
      );
    },
  );
  const pin = async (chrome) => {
    await until(
      () => chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
      (t) => t === 'PIN',
    );
    for (const digit of '1234')
      await chooseIn(chrome, `pin-${digit}`, 'ArrowRight').catch(() => chooseIn(chrome, `pin-${digit}`));
  };
  said.length = 0;
  await scenario(
    'YouTube is left when it is not on Home and the lock is put on again',
    { args, seed: seed({ homeOnly: true }, false) },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(800);
      await app.again([`--url=${url}`]);
      await pin(chrome);
      const view = await app.page(url);
      await sleep(800);
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      const title = () => view.evaluate('document.title');
      check(
        'its page gives way to the notice',
        await until(title, (t) => /blocked/.test(t)),
        'Crumpet Browser: page blocked',
      );
      await sleep(1500);
      check('and stays away', await title(), 'Crumpet Browser: page blocked');
    },
  );
  said.length = 0;
  await scenario(
    'YouTube goes by its own switch, and is not woken behind Home',
    { url, args, seed: seed({ homeOnly: false }) },
    async (app) => {
      const view = await app.page(url);
      const chrome = await app.chrome();
      await until(
        () => [...said],
        (all) => all.length > 0,
      );
      check('a lock that opens every site leaves it alone', [...new Set(said)], [null]);
      await sleep(800);
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-home');
      said.length = 0;
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await pin(chrome);
      await chooseIn(chrome, 'settings-lock');
      await chooseIn(chrome, 'lock-youtube');
      check('switched on', JSON.parse(readFileSync(join(app.userData, 'lock.json'), 'utf8')).youtube, true);
      await sleep(1500);
      check('the page behind Home is not loaded meanwhile', [...said], []);
      await chrome.press('Escape', 400);
      await chrome.press('Escape', 400);
      await chooseIn(chrome, 'resume', 'ArrowUp');
      check(
        'and is, restricted, when it comes to the front',
        await until(
          () => [...said],
          (all) => all.length > 0,
        ),
        ['Strict'],
      );
    },
  );
  tube.close();
  await scenario(
    'behind the PIN: the pictures, and a film kept from the last time',
    {
      config: { siteSuggestions: true },
      args: [`--starter-pictures=${site.origin}`],
      seed: (data) => {
        writeFileSync(join(data, 'lock.json'), JSON.stringify({ salt, hash, homeOnly: false }));
        watched(75).seed(data);
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      const heading = () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
      await until(
        () => chrome.focused(),
        (id) => id === 'resume',
      );
      await chooseIn(chrome, 'starter-pictures');
      check('the pictures are fetched only with it', await until(heading, (t) => t !== null), 'PIN');
      // From here on only the sites on Home open without it, and the film's is not there.
      await pin(chrome);
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await pin(chrome);
      await chooseIn(chrome, 'settings-lock');
      await chooseIn(chrome, 'lock-home-only');
      await chrome.press('Escape', 400);
      await chrome.press('Escape', 400);
      check(
        'Home does not offer what would be refused',
        await chrome.evaluate('!!document.getElementById("resume")'),
        false,
      );
      const film = async () => {
        await chrome.press('ContextMenu', 500);
        await chooseIn(chrome, 'menu-tabs');
        await chooseIn(chrome, 'tab-2');
      };
      await film();
      check('the film asks for it', await until(heading, (t) => t === 'PIN'), 'PIN');
      await chrome.press('Escape', 500);
      await film();
      await pin(chrome);
      const view = await app.page(`${site.origin}/seek.html`);
      check(
        'and goes on where it was, a no before that or not',
        (await until(
          () => seconds(view),
          (t) => t >= 72,
          100,
        )) >= 72,
        true,
      );
    },
  );

  // ---- A site that listens, and a machine that cannot ----
  const listen =
    'window.__heard = null; { const s = new webkitSpeechRecognition(); s.onerror = (e) => { window.__heard = e.error; }; s.start(); } 0';
  for (const [name, more] of [
    ['none', []],
    ['one', ['--use-fake-device-for-media-stream']],
  ])
    await scenario(
      `a site wants the microphone, and there is ${name}`,
      { url: `${site.origin}/article.html`, args: more },
      async (app) => {
        const view = await app.page(site.origin);
        const chrome = await app.chrome();
        const devices = await view.evaluate(
          'navigator.mediaDevices.enumerateDevices().then((all) => all.filter((d) => d.kind === "audioinput").length)',
        );
        if (name === 'none' && devices > 0) return void console.log('     skipped: this machine has a microphone');
        await sleep(800);
        await view.evaluate(listen);
        const heading = () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
        if (name === 'one') {
          check('it is asked about', await until(heading, (t) => t !== null), 'Allow this?');
          return;
        }
        check(
          'that is said, and nothing is asked about it',
          [
            await until(
              () => view.toastText(),
              (t) => t !== null,
            ),
            await heading(),
          ],
          ['No microphone could be used on this machine', null],
        );
        check(
          'the site hears that it may not',
          await until(
            () => view.evaluate('__heard'),
            (e) => e !== null,
          ),
          'not-allowed',
        );
      },
    );
}
