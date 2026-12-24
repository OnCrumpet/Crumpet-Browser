// The question asked before the component for protected video is downloaded.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const LET_GO = 'widevine component: "not downloaded';
/** Nothing said about protected video in config.json, as on a new device. */
const unsaid = { protectedVideo: undefined };
const kept = (app) => JSON.parse(readFileSync(join(app.userData, 'config.json'), 'utf8')).protectedVideo;
const title = (chrome) => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
const asked = 'Play protected films and series?';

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
      check('the highlight is on yes', await chrome.focused(), 'prompt-allow');
      await chrome.press('ArrowDown');
      check('Down goes to no', await chrome.focused(), 'prompt-deny');
      await chrome.press('Enter', 500);
      const page = await app.page(site.origin);
      check('after a no the site opens', !!page, true);
      check('the no is kept', kept(app), false);
    },
  );

  const data = mkdtempSync(join(tmpdir(), 'longboard-protected-'));
  await scenario('protected video: Back is not now', { config: unsaid, keep: data }, async (app) => {
    const chrome = await app.chrome();
    await until(() => title(chrome), Boolean);
    await chrome.press('Escape', 500);
    check('Back leaves Home, and keeps no answer', [await title(chrome), kept(app)], [null, undefined]);
    // The engine writes its own settings a few seconds after they change.
    await sleep(12_000);
  });
  await scenario('protected video: Back is not now, the next start', { config: unsaid, keep: data }, async (app) => {
    const chrome = await app.chrome();
    check('the next start asks again', await until(() => title(chrome), Boolean), asked);
  });
  rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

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
}
