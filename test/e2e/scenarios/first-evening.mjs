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

const FILM = new URL('../../fixtures/seek.html', import.meta.url);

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

/** Whether anything is said over the page that matches, in the time given. A message is gone again after a few seconds, so it is looked for all along. */
const saysWithin = async (view, words, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200))
    if (words.test((await view.toastText()) ?? '')) return true;
  return false;
};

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
  const watched = (at, address = `${site.origin}/seek.html`, length = 600) => ({
    seed: (data) =>
      writeFileSync(
        join(data, 'tabs.json'),
        JSON.stringify({
          tabs: [
            { url: `${site.origin}/article.html`, title: 'Not in front' },
            { url: address, title: 'The film', front: true, video: { at, length } },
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
    'a long film, not far in, that refuses to go on',
    watched(63, `${site.origin}/seek.html?first=7200&refuse`, 7200),
    async (app) => {
      const { view } = await carryOn(app, `${site.origin}/seek.html`);
      await until(
        () => view.evaluate('__seek.keys'),
        (n) => n > 0,
        100,
      );
      check('is not said to have gone on', await saysWithin(view, /Carrying on/, 7000), false);
    },
  );

  await scenario(
    'a video not begun yet keeps its place',
    watched(300, `${site.origin}/seek.html?paused`),
    async (app) => {
      const place = () =>
        JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.find((t) => t.front)?.video;
      const { view } = await carryOn(app, `${site.origin}/seek.html`);
      await until(
        () => view.evaluate('document.querySelector("video").readyState'),
        (n) => n > 0,
      );
      await sleep(5000);
      app.child.kill();
      await app.exited;
      check('closed before it was played', place(), { at: 300, length: 600 });
    },
  );

  await scenario(
    'a film left the last time, with another page opened since',
    { ...watched(75), url: `${site.origin}/home.html` },
    async (app) => {
      const view = await app.page(`${site.origin}/home.html`);
      const chrome = await app.chrome();
      await sleep(800);
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-tabs');
      await chooseIn(chrome, 'tab-new', 'ArrowUp');
      check(
        'is not what a new tab offers to carry on with',
        await chrome.evaluate('[!!document.getElementById("home"), !!document.getElementById("resume")]'),
        [true, false],
      );
      app.child.kill();
      await app.exited;
      check(
        'and the page left for it is the one in front the next time',
        JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8'))
          .tabs.filter((t) => t.front)
          .map((t) => new URL(t.url).pathname),
        ['/home.html'],
      );
    },
  );

  await scenario('a film gone on with by its bar', watched(45, `${site.origin}/slowseek.html?bar`), async (app) => {
    const { view } = await carryOn(app, `${site.origin}/slowseek.html`);
    await until(
      () => seconds(view),
      (t) => t >= 42,
      100,
    );
    check('one click takes it there', await view.evaluate('[__seek.clicks, __seek.keys]'), [1, 0]);
    await sleep(3000);
    const before = await seconds(view);
    for (let i = 0; i < 4; i++) await view.press('ArrowRight', 90);
    await sleep(4000);
    const by = (await seconds(view)) - before;
    check('four presses then go four steps, not one', by > 35 && by < 55 ? 'four' : by, 'four');
  });

  await scenario(
    'a film opened again after its place was cleared',
    { url: `${site.origin}/seek.html` },
    async (app) => {
      const view = await app.page(`${site.origin}/seek.html`);
      const chrome = await app.chrome();
      const place = () =>
        JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.find((t) => t.front)?.video?.at ?? 0;
      await until(
        () => seconds(view),
        (t) => t >= 1,
        100,
      );
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await chooseIn(chrome, 'settings-privacy');
      await chooseIn(chrome, 'clear-history');
      await chrome.press('Enter', 400);
      // By way of a page with no video, which says nothing about one.
      for (const name of ['article.html', 'seek.html']) {
        await view.evaluate(`location.href = "/${name}"; 0`);
        await until(
          () => view.evaluate('location.pathname + document.readyState'),
          (t) => t === `/${name}complete`,
        );
      }
      await until(
        () => view.evaluate('document.querySelector("video").readyState'),
        (n) => n > 0,
      );
      await view.evaluate('document.querySelector("video").currentTime = 70; 0');
      await sleep(5000);
      app.child.kill();
      await app.exited;
      check('has a place again', place() >= 70, true);
    },
  );

  await scenario('a place cleared before its tab is opened', watched(300), async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'resume',
    );
    await chrome.press('ContextMenu', 500);
    await chooseIn(chrome, 'menu-settings');
    await chooseIn(chrome, 'settings-privacy');
    await chooseIn(chrome, 'clear-history');
    await chrome.press('Enter', 400);
    app.child.kill();
    await app.exited;
    check(
      'is gone, and the tab is kept',
      JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.map((t) => 'video' in t),
      [false, false],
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
      const untrue = await saysWithin(view, /Carrying on/, 7000);
      check(
        'it is asked no more than a few times, and nothing untrue is said',
        [(await view.evaluate('__seek.keys')) <= 4, untrue],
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
      check('are found in its start page', [await until(pictures, (n) => n >= STARTERS.length, 80), drawn], [9, 9]);
    },
  );
  named.close();

  // The fifth site keeps its visitor waiting, so that the choice is changed in the middle of a round.
  let release = () => undefined;
  const held = new Promise((done) => (release = done));
  let waits = false;
  const icon = (_req, res) => res.writeHead(302, { location: `${site.origin}/favicon.ico` }).end();
  const halting = await serveFixtures({
    '/favicon.ico': icon,
    [`/${STARTERS[4]}/`]: (_req, res) => {
      waits = true;
      void held.then(() => res.writeHead(404).end());
    },
  });
  await scenario(
    'pictures switched off and on while they are being fetched',
    { config: { siteSuggestions: true, starterIcons: true }, args: [`--starter-pictures=${halting.origin}`] },
    async (app) => {
      const chrome = await app.chrome();
      const files = () =>
        existsSync(join(app.userData, 'icons')) ? readdirSync(join(app.userData, 'icons')).length : 0;
      await until(
        () => waits,
        (w) => w,
      );
      check('a round is half way', files(), 4);
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await chooseIn(chrome, 'settings-privacy');
      await chooseIn(chrome, 'set-starter-icons');
      check('off, they are gone', await until(files, (n) => n === 0), 0);
      await chrome.press('Enter', 400);
      release();
      check('on, all of them come', await until(files, (n) => n === 9, 80), 9);
    },
  );
  halting.close();

  // The same, with the sites themselves switched off meanwhile.
  let letGo = () => undefined;
  const kept = new Promise((done) => (letGo = done));
  const askedFor = [];
  const stopping = await serveFixtures({
    '/favicon.ico': icon,
    ...Object.fromEntries(
      STARTERS.map((name, i) => [
        `/${name}/`,
        (_req, res) => {
          askedFor.push(name);
          void (i === 4 ? kept : Promise.resolve()).then(() => res.writeHead(404).end());
        },
      ]),
    ),
  });
  await scenario(
    'the sites to try switched off while their pictures are being fetched',
    { config: { siteSuggestions: true, starterIcons: true }, args: [`--starter-pictures=${stopping.origin}`] },
    async (app) => {
      const chrome = await app.chrome();
      const files = () =>
        existsSync(join(app.userData, 'icons')) ? readdirSync(join(app.userData, 'icons')).length : 0;
      await until(
        () => askedFor.length,
        (n) => n === 5,
      );
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await chooseIn(chrome, 'settings-general');
      await chooseIn(chrome, 'set-starters');
      letGo();
      await sleep(2500);
      check('no other is asked, and none is kept', [askedFor.length, files()], [5, 0]);
    },
  );
  stopping.close();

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
  /** Whether the slow page has been answered. */
  let came = false;
  const tube = await serveFixtures({
    '/slow': (req, res) => {
      said.push(req.headers['youtube-restrict'] ?? null);
      setTimeout(() => {
        came = true;
        res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>slow</title>');
      }, 9000);
    },
    // Asked for restricted, it sends its visitor to another site, as for a sign-in.
    '/sent': (req, res) => {
      const mode = req.headers['youtube-restrict'] ?? null;
      said.push(mode);
      if (mode) res.writeHead(302, { location: `${site.origin}/article.html` }).end();
      else res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>made up</title>');
    },
    '/slowfilm': (req, res) => {
      const mode = req.headers['youtube-restrict'] ?? 'Open';
      said.push(mode);
      setTimeout(() => {
        res
          .writeHead(200, { 'content-type': 'text/html' })
          .end(`${readFileSync(FILM, 'utf8')}<script>document.title = '${mode}'</script>`);
      }, 6000);
    },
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
  const url = 'http://www.youtube-nocookie.com/';
  const seed =
    (lock, onHome = url) =>
    (data) => {
      writeFileSync(join(data, 'lock.json'), JSON.stringify({ salt, hash, ...lock }));
      writeFileSync(
        join(data, 'home.json'),
        JSON.stringify({
          saved: onHome ? [{ url: onHome, title: 'YouTube', at: 1 }] : [],
          recents: [],
        }),
      );
    };
  await scenario(
    'YouTube is asked to be restricted while locked',
    { url, args, seed: seed({ homeOnly: true }) },
    async (app) => {
      const view = await app.page(url);
      const chrome = await app.chrome();
      await until(
        () => said.length,
        (n) => n > 0,
      );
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
      // Once is enough, and in front it is loaded again at once.
      await sleep(1000);
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-home');
      await chooseIn(chrome, 'resume', 'ArrowUp');
      await sleep(1500);
      check('coming to the front again does not load it again', [...said], ['Strict']);
      said.length = 0;
      await view.press('ArrowDown');
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-settings');
      await pin(chrome);
      await chooseIn(chrome, 'settings-lock');
      await chooseIn(chrome, 'lock-youtube');
      check(
        'switched off with it in front, it is loaded again without',
        await until(
          () => [...said],
          (all) => all.length > 0,
        ),
        [null],
      );
    },
  );
  await scenario(
    'YouTube goes on with its film when the PIN is given',
    { url: `${url}seek.html`, args, seed: seed({ homeOnly: true }) },
    async (app) => {
      const view = await app.page(url);
      const chrome = await app.chrome();
      await until(
        () => seconds(view),
        (t) => t >= 1,
        100,
      );
      await view.evaluate('document.querySelector("video").currentTime = 70; 0');
      // The place is told every two seconds.
      await sleep(3000);
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      await pin(chrome);
      check(
        'it is loaded again',
        (await until(
          () => seconds(view),
          (t) => t < 10,
        )) < 10,
        true,
      );
      const at = await until(
        () => seconds(view),
        (t) => t >= 70,
        100,
      );
      check('its film goes on', at >= 70, true);
    },
  );
  said.length = 0;
  await scenario(
    'YouTube asked for before locking, and come after it',
    { args, seed: seed({ homeOnly: true }, `${url}slow`) },
    async (app) => {
      const chrome = await app.chrome();
      await until(
        () => chrome.focused(),
        (id) => id === 'saved-0',
      );
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      await pin(chrome);
      await until(
        () => chrome.focused(),
        (id) => id === 'saved-0',
      );
      await chooseIn(chrome, 'saved-0');
      await until(
        () => said.length,
        (n) => n === 1,
      );
      // Its page is not there yet, so Home's menu is asked for from outside the page.
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      check('it had not come yet', came, false);
      check(
        'it is asked for again, restricted',
        await until(
          () => [...said],
          (all) => all.length === 2,
          120,
        ),
        [null, 'Strict'],
      );
    },
  );
  said.length = 0;
  await scenario(
    'a film on YouTube gone on with, and locked before its page has come',
    {
      args,
      seed: (data) => {
        seed({ homeOnly: true }, `${url}slowfilm`)(data);
        watched(75, `${url}slowfilm`).seed(data);
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      await until(
        () => chrome.focused(),
        (id) => id === 'resume',
      );
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      await pin(chrome);
      await chooseIn(chrome, 'resume', 'ArrowUp');
      await until(
        () => said.length,
        (n) => n === 1,
      );
      await chrome.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      await until(
        () => said.length,
        (n) => n === 2,
        120,
      );
      check('it is asked for again, restricted', [...said], ['Open', 'Strict']);
      const view = await app.page(`${url}slowfilm`);
      // The page on its way out plays until the other has come.
      await until(
        () => view.evaluate('document.title'),
        (t) => t === 'Strict',
        120,
      );
      const at = await until(
        () => seconds(view),
        (t) => t >= 72,
        100,
      );
      check('and goes on where it was', at >= 72 && at <= 90 ? 'there' : at, 'there');
    },
  );
  // Another page of the same tab, and one that is not on Home.
  const away = `${site.origin}/article.html`;
  const twoPages = (data) => {
    seed({ homeOnly: true })(data);
    writeFileSync(
      join(data, 'home.json'),
      JSON.stringify({
        saved: [
          { url, title: 'YouTube', at: 2 },
          { url: `${url}slow`, title: 'Slow', at: 1 },
        ],
        recents: [],
      }),
    );
  };
  const go = (view, to) => view.evaluate(`location.href = ${JSON.stringify(to)}; 0`);
  await scenario('locked with a private tab in front and YouTube behind it', { args, seed: twoPages }, async (app) => {
    const chrome = await app.chrome();
    await sleep(800);
    await app.again([`--url=${away}`]);
    await pin(chrome);
    const view = await app.page(away);
    await sleep(500);
    said.length = 0;
    await go(view, url);
    const title = () => view.evaluate('document.title');
    await until(title, (t) => t === 'made up');
    await sleep(800);
    await view.press('ContextMenu', 500);
    await chooseIn(chrome, 'menu-tabs');
    await chooseIn(chrome, 'tab-private', 'ArrowRight');
    await chrome.press('ContextMenu', 500);
    await chooseIn(chrome, 'menu-lock');
    check(
      'YouTube comes to the front, loaded again',
      await until(
        () => [...said],
        (all) => all.length === 2,
      ),
      [null, 'Strict'],
    );
    await sleep(1000);
    await view.press('Escape', 1500);
    check('and Back does not lead to a page that is locked now', await title(), 'made up');
  });
  said.length = 0;
  await scenario(
    'locked while YouTube is on its way in a tab that shows another page',
    { args, seed: twoPages },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(800);
      await app.again([`--url=${away}`]);
      await pin(chrome);
      const view = await app.page(away);
      await sleep(500);
      await go(view, url);
      const title = () => view.evaluate('document.title');
      await until(title, (t) => t === 'made up');
      await sleep(800);
      said.length = 0;
      await go(view, `${url}slow`);
      await until(
        () => said.length,
        (n) => n === 1,
      );
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      check(
        'it still comes, and is asked for again, restricted',
        [await until(title, (t) => t === 'slow', 150), [...said]],
        ['slow', [null, 'Strict']],
      );
      await until(
        () => view.evaluate('document.readyState'),
        (t) => t === 'complete',
        150,
      );
      await sleep(10_000);
      await view.press('Escape', 1500);
      check(
        'and Back does not lead to a page that is locked now',
        (await view.evaluate('location.href')) === away,
        false,
      );
    },
  );
  // A site that is not on Home and takes its time.
  let lateAsked = 0;
  const late = await serveFixtures({
    '/late': (_req, res) => {
      lateAsked += 1;
      setTimeout(
        () => res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>late</title>'),
        6000,
      );
    },
  });
  const BLOCKED = 'Crumpet Browser: page blocked';
  for (const [what, first, then, wanted] of [
    ['a YouTube that then sends its visitor elsewhere', `${url}sent`, null, () => said.length > 0],
    ['another site on its way in a tab that shows YouTube', url, `${late.origin}/late`, () => lateAsked > 0],
  ])
    await scenario(`locked with ${what}`, { args, seed: twoPages }, async (app) => {
      const chrome = await app.chrome();
      await sleep(800);
      said.length = 0;
      await app.again([`--url=${away}`]);
      await pin(chrome);
      const view = await app.page(away);
      await sleep(500);
      const title = () => view.evaluate('document.title');
      await go(view, first);
      await until(title, (t) => t === 'made up');
      await sleep(800);
      if (then) await go(view, then);
      await until(wanted, (w) => w);
      await view.press('ContextMenu', 500);
      await chooseIn(chrome, 'menu-lock');
      check('it gives way to the notice', await until(title, (t) => t === BLOCKED, 100), BLOCKED);
      const asked = said.length;
      await sleep(2000);
      check('for good, and nothing is asked over and over', [await title(), said.length - asked], [BLOCKED, 0]);
    });
  late.close();
  tube.close();

  await scenario(
    'a film kept from the last time, of a site that is an app of its own',
    {
      seed: (data) => {
        seed({ homeOnly: true }, `${site.origin}/seek.html`)(data);
        watched(75).seed(data);
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({
            apps: [{ id: 'films', url: `${site.origin}/seek.html`, name: 'Films', launcher: true, ownSession: true }],
          }),
        );
      },
    },
    async (app) => {
      const { view } = await carryOn(app, `${site.origin}/seek.html`);
      check(
        'goes on in the app',
        (await until(
          () => seconds(view),
          (t) => t >= 72,
          100,
        )) >= 72,
        true,
      );
      app.child.kill();
      await app.exited;
      check(
        'and its tab is still kept',
        JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.some(
          (t) => t.url === `${site.origin}/seek.html` && t.video?.at === 75,
        ),
        true,
      );
    },
  );

  // Every way in which the sites to try come back to Home brings their pictures.
  const inSettings = async (chrome, id) => {
    await chrome.press('ContextMenu', 500);
    await chooseIn(chrome, 'menu-settings');
    await pin(chrome);
    await chooseIn(chrome, 'settings-lock');
    await chooseIn(chrome, id);
  };
  for (const [way, unlock] of [
    [
      'every site is unlocked',
      async (_app, chrome) => {
        await chrome.press('ContextMenu', 500);
        await chooseIn(chrome, 'menu-lock');
        await pin(chrome);
      },
    ],
    [
      'the PIN is given for a site',
      async (app, chrome) => {
        await app.again([`--url=${site.origin}/article.html`]);
        await pin(chrome);
      },
    ],
    ['every site may open', (_app, chrome) => inSettings(chrome, 'lock-home-only')],
    [
      'the lock is removed',
      async (_app, chrome) => {
        await inSettings(chrome, 'lock-remove');
        await chrome.press('Enter', 400);
      },
    ],
  ])
    await scenario(
      `pictures for the sites to try, when ${way}`,
      {
        config: { siteSuggestions: true, starterIcons: true },
        args: [`--starter-pictures=${site.origin}`],
        seed: seed({ homeOnly: true }, false),
      },
      async (app) => {
        const chrome = await app.chrome();
        const files = () =>
          existsSync(join(app.userData, 'icons')) ? readdirSync(join(app.userData, 'icons')).length : 0;
        await sleep(1000);
        check('none while locked', files(), 0);
        await unlock(app, chrome);
        // (The site opened has one of its own.)
        check('then they come', (await until(files, (n) => n >= 9, 80)) >= 9, true);
      },
    );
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
