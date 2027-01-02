// The question asked before the component for protected video is downloaded.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
  await scenario(
    'protected video: no, with the arrows and OK',
    { url: `${site.origin}/home.html`, config: unsaid },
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
    },
  );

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
