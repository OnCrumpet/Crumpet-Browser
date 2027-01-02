// The question asked before the component for protected video is downloaded.
import { scryptSync } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, launch, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const LET_GO = 'widevine component: "not downloaded';
/** Nothing said about protected video in config.json, as on a new device. */
const unsaid = { protectedVideo: undefined };
const readConfig = (app) => JSON.parse(readFileSync(join(app.userData, 'config.json'), 'utf8'));
const kept = (app) => readConfig(app).protectedVideo;
const title = (chrome) => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
const asked = 'Install Google Widevine?';

/** Runs this file's scenarios, one after another. */
export default async function run() {
  const records = mkdtempSync(join(tmpdir(), 'longboard-net-'));
  const netLog = join(records, 'net.json');
  await scenario(
    'protected video: no, with the arrows and OK',
    { url: `${site.origin}/home.html`, config: unsaid, args: [`--log-net-log=${netLog}`] },
    async (app) => {
      const chrome = await app.chrome();
      check('a first start asks', await until(() => title(chrome), Boolean), asked);
      await sleep(1500);
      check(
        'nothing is downloaded, and the site is not opened, before the answer',
        [app.log.includes(LET_GO), await app.frontPage(site.origin, 3)],
        [true, null],
      );
      check('the highlight is on Install', await chrome.focused(), 'prompt-allow');
      await chrome.press('ArrowDown');
      await chrome.press('ArrowDown');
      check('Down twice goes to no', await chrome.focused(), 'prompt-deny');
      await chrome.press('Enter', 500);
      const page = await app.page(site.origin);
      check('after a no the site opens', !!page, true);
      check('the no is kept', kept(app), false);
      // The engine's own record of what it asked the network for is whole once it has closed.
      await sleep(3000);
      await chrome.cdp.send('Browser.close').catch(() => undefined);
      await app.exited;
      const record = readFileSync(netLog, 'utf8');
      check(
        'and Google was asked for nothing of it',
        [record.includes(site.origin), /update\.googleapis\.com|chrome_component/.test(record)],
        [true, false],
      );
    },
  );

  rmSync(records, { recursive: true, force: true });

  // Each pair of starts is one scenario, so that `--part` never splits it, and
  // the second is given the config.json the first left: launch() writes it anew.
  const nextStart = async (app, body) => {
    const next = await launch({ keep: app.userData, config: readConfig(app) });
    try {
      await body(next);
    } finally {
      await next.close();
    }
  };
  const data = (name) => mkdtempSync(join(tmpdir(), `longboard-${name}-`));
  const gone = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

  const later = data('later');
  await scenario('protected video: not now', { config: unsaid, keep: later }, async (app) => {
    const chrome = await app.chrome();
    await until(() => title(chrome), Boolean);
    await chrome.press('ArrowDown');
    check('Down goes to "Not now"', await chrome.focused(), 'prompt-later');
    await chrome.press('Enter', 500);
    check('it leaves Home, and the question stays to be asked', [await title(chrome), kept(app)], [null, 'ask']);
    await app.close();
    await nextStart(app, async (next) => {
      const again = await next.chrome();
      check('the next start asks again', await until(() => title(again), Boolean), asked);
      await again.press('Escape', 500);
      check('Back is "not now" too', [await title(again), kept(next)], [null, 'ask']);
    });
  });
  gone(later);

  const cut = data('cut');
  await scenario('protected video: switched off at the question', { config: unsaid, keep: cut }, async (app) => {
    await until(async () => title(await app.chrome()), Boolean);
    // At once, before the engine has written down that it may not download: as when the power goes.
    app.child.kill('SIGKILL');
    await app.exited;
    check('the question is kept as one still to be answered', kept(app), 'ask');
    await nextStart(app, async (next) => {
      const chrome = await next.chrome();
      check('the next start asks, and takes nothing for a yes', await until(() => title(chrome), Boolean), asked);
      check('nothing is downloaded there', await until(() => next.log.includes(LET_GO), Boolean), true);
    });
  });
  gone(cut);

  await scenario('protected video: yes', { url: `${site.origin}/home.html`, config: unsaid }, async (app) => {
    const chrome = await app.chrome();
    await until(() => title(chrome), Boolean);
    await sleep(750);
    // Not waited for: the browser may be gone before it says the key arrived.
    const again = app.startedAgain();
    chrome.press('Enter', 0).catch(() => undefined);
    check('a yes closes the browser and opens it again', await again, true);
    check('the yes is kept', kept(app), true);
    const page = await app.page(site.origin);
    check('and the site asked for at the start is opened', !!page, true);
    check('without the question', await title(await app.chrome()), null);
  });

  await scenario(
    'protected video: something else opened at the question',
    { url: `${site.origin}/home.html`, config: unsaid },
    async (app) => {
      const chrome = await app.chrome();
      await until(() => title(chrome), Boolean);
      const starting = await app.frontPage('data:', 20);
      check(
        'the page behind the question does not say that something is being downloaded',
        /download/i.test((await starting?.evaluate('document.body.textContent')) ?? 'no page: download'),
        false,
      );
      await app.again([`--url=${site.origin}/article.html`]);
      check(
        'the question makes way for it',
        await until(
          () => title(chrome),
          (t) => t === null,
        ),
        null,
      );
      await sleep(1500);
      check(
        'the site of the first start is not opened over it',
        await app.frontPage(`${site.origin}/home.html`, 3),
        null,
      );
      check('what was asked for last is in front', !!(await app.frontPage(`${site.origin}/article.html`)), true);
    },
  );

  // [That the time counts from when the screens have loaded is not shown here: they load too fast on a test machine.]
  await scenario('protected video: OK in the first moments of the question', { config: unsaid }, async (app) => {
    const chrome = await app.chrome();
    await until(() => title(chrome), Boolean, 400, 10);
    await chrome.press('Enter', 1200);
    check('it is not taken for an answer', [await title(chrome), kept(app)], [asked, 'ask']);
  });

  // Once from Home and once on the way to a site, whose page takes the place of the one the answer was given over.
  for (const url of [undefined, `${site.origin}/home.html`])
    await scenario(
      `protected video: a yes that cannot be written down, ${url ? 'with a site to open' : 'on Home'}`,
      { url, config: unsaid },
      async (app) => {
        const chrome = await app.chrome();
        await until(() => title(chrome), Boolean);
        await sleep(750);
        // A folder where the new file is first written makes every save fail.
        mkdirSync(join(app.userData, 'config.json.tmp'));
        await chrome.press('Enter', 300);
        check('the browser stays open', app.child.exitCode, null);
        check('the question is gone', await title(chrome), null);
        const front = url ? await app.page(url) : chrome;
        const said = await until(() => front.toastText(), Boolean);
        check('it says that it could not be written down', !!said?.includes('could not be written down'), true);
      },
    );

  await scenario(
    'protected video: a site behind the PIN, opened at the question',
    {
      url: `${site.origin}/home.html`,
      config: unsaid,
      seed: (folder) => {
        const home = { url: `${site.origin}/home.html`, title: 'Home', at: 1 };
        writeFileSync(join(folder, 'home.json'), JSON.stringify({ recents: [], saved: [home], notOffered: [] }));
        const salt = 'ab'.repeat(16);
        const hash = scryptSync('1234', Buffer.from(salt, 'hex'), 32).toString('hex');
        writeFileSync(join(folder, 'lock.json'), JSON.stringify({ salt, hash, homeOnly: true }));
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      await until(() => title(chrome), Boolean);
      // The same machine by its other name is another site, and not on Home.
      await app.again([`--url=http://localhost:${new URL(site.origin).port}/article.html`]);
      check(
        'the PIN is asked for',
        /PIN/.test(
          await until(
            () => title(chrome),
            (t) => !!t && t !== asked,
          ),
        ),
        true,
      );
      await chrome.press('Escape', 700);
      check('refused, no page that only says "Starting" is left', await app.frontPage('data:', 3), null);
      check('and Home has the highlight', !!(await chrome.focused()), true);
    },
  );

  // A site whose first page sends on to another, which never finishes loading: its picture is never answered. And an app, whose first page brings the tip
  // about the menu, which once took the place of these words.
  const slow = createServer((req, res) => {
    if (req.url === '/never') return;
    const on =
      req.url === '/' ? '<script>setTimeout(() => location.replace("/on"), 400)</script>' : '<img src="/never">';
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>slow</title><button>b</button>${on}`);
  });
  await new Promise((done) => slow.listen(0, '127.0.0.1', done));
  const slowUrl = `http://127.0.0.1:${slow.address().port}/`;
  const saidNo = 'Without Widevine, most streaming services will not play';
  await scenario(
    'protected video: no, with an app that is slow to load',
    {
      config: unsaid,
      args: ['--app=slow'],
      env: { LONGBOARD_TIPS: '1' },
      seed: (folder) =>
        writeFileSync(
          join(folder, 'apps.json'),
          JSON.stringify({ apps: [{ id: 'slow', url: slowUrl, name: 'Slow', ownSession: false, launcher: false }] }),
        ),
    },
    async (app) => {
      const chrome = await app.chrome();
      await until(() => title(chrome), Boolean);
      await chrome.press('ArrowDown');
      await chrome.press('ArrowDown');
      await chrome.press('Enter');
      const page = await app.page(`${slowUrl}on`);
      const said = await until(() => page.toastText(), Boolean, 20);
      check('what a no means is said though the page is still loading', !!said?.includes(saidNo), true);
      await sleep(2800);
      const then = await page.toastText();
      check('and the tip about the menu does not take its place', then === null || then.includes(saidNo), true);
    },
  );
  await scenario(
    'protected video: not now, and the tip about the menu',
    { url: `${site.origin}/home.html`, config: unsaid, env: { LONGBOARD_TIPS: '1' } },
    async (app) => {
      const chrome = await app.chrome();
      await until(() => title(chrome), Boolean);
      // Longer than the tip takes to come: it is not to be lost behind the question.
      await sleep(3000);
      await chrome.press('Escape', 300);
      const page = await app.page(`${site.origin}/home.html`);
      const tip = await until(() => page.toastText(), Boolean, 60);
      check(
        'the site opens, and the tip comes as at any start',
        !!tip?.startsWith('For the menu, press Up twice'),
        true,
      );
    },
  );
  slow.closeAllConnections();
  slow.close();

  // Told it is a Flatpak by the name alone: nothing here runs in one.
  await scenario(
    'protected video: yes in a Flatpak',
    { url: `${site.origin}/home.html`, config: unsaid, env: { FLATPAK_ID: 'io.github.oncrumpet.browser' } },
    async (app) => {
      const chrome = await app.chrome();
      await until(() => title(chrome), Boolean);
      const said = await chrome.evaluate('document.getElementById("panel").textContent');
      check('it says when the download comes', said.includes('The download starts the next time you open'), true);
      await sleep(750);
      await chrome.press('Enter', 500);
      check('the yes is kept', kept(app), true);
      check('the browser stays, and the site opens', !!(await app.page(site.origin)), true);
    },
  );
}
