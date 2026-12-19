// Seeking through a video with the remote: a press, a hold, the media keys,
// and a player that refuses; and the page keys on a long page.
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const state = (page) => page.evaluate('({ ...window.__seek, t: document.querySelector("video").currentTime })');

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario('seeking with the remote', { url: `${site.origin}/seek.html` }, async (app) => {
    const page = await app.page(`${site.origin}/seek.html`);
    await until(
      () => page.evaluate('document.querySelector("video").currentTime'),
      (t) => t > 0.5,
      50,
    );

    // A press: shown at once, one of the site's own keys at once, the rest once it stops.
    let before = await state(page);
    await page.keyDown('ArrowRight');
    await page.keyUp('ArrowRight');
    await sleep(120);
    const hint = await page.seekText();
    check('a press shows how far at once', hint?.startsWith('+10 s') ? 'shown' : hint, 'shown');
    check('and the site is asked for one of its own presses at once', (await state(page)).keys - before.keys, 1);
    await sleep(900);
    let after = await state(page);
    check('then the rest, in its own five-second steps', after.keys - before.keys, 2);
    check('and the video is ten seconds on', Math.round(after.t - before.t - 1), 10);

    // A hold: nothing is asked of the site while it is held, then the whole way in one go.
    await sleep(1800);
    before = await state(page);
    const holding = page.hold('ArrowRight', 1700);
    await sleep(1400);
    const mid = await state(page);
    const shown = await page.seekText();
    await holding;
    check('while held, the site is asked only the first press', mid.keys - before.keys, 1);
    check('and the indicator runs ahead in minutes', /^\+\d+:\d\d/.test(shown ?? '') ? 'minutes' : shown, 'minutes');
    await sleep(1000);
    after = await state(page);
    check('let go, the video lands more than a minute and a half on', after.t - before.t > 90, true);
    check('without a seek for every step on the way', after.seeks - before.seeks < after.keys - before.keys + 1, true);

    // A remote's skip key: the same.
    await sleep(1800);
    before = await state(page);
    await page.keyDown('MediaTrackNext');
    await page.keyUp('MediaTrackNext');
    await sleep(1000);
    after = await state(page);
    check("the next-track key skips ten seconds through the site's own keys", after.keys - before.keys, 2);
    await page.keyDown('MediaTrackPrevious');
    await page.keyUp('MediaTrackPrevious');
    await sleep(1000);
    check('and previous skips back', (await state(page)).keys - after.keys, 2);
  });

  await scenario('a player that refuses a seek', { url: `${site.origin}/seek.html?refuse` }, async (app) => {
    const page = await app.page(`${site.origin}/seek.html?refuse`);
    await until(
      () => page.evaluate('document.querySelector("video").currentTime'),
      (t) => t > 0.5,
      50,
    );
    const before = await state(page);
    await page.hold('ArrowRight', 1200);
    await sleep(1000);
    const after = await state(page);
    check('the site is asked with its own keys', after.keys - before.keys > 1, true);
    check('and the video stays where the site keeps it', after.seeks - before.seeks, 0);
  });

  await scenario('a long list and the page keys', { url: `${site.origin}/longlist.html` }, async (app) => {
    const page = await app.page(`${site.origin}/longlist.html`);
    await sleep(800);
    await page.press('ArrowDown');
    const first = await page.focused();
    await page.press('PageDown', 500);
    const down = await page.focused();
    const y = await page.evaluate('scrollY');
    check('page down moves the page a screen', y > 200 ? 'moved' : y, 'moved');
    check(
      'and the highlight goes along to what is on screen',
      [first !== down, /^l\d+$/.test(down ?? '')],
      [true, true],
    );
    await page.press('PageUp', 500);
    check('page up comes back', await page.evaluate('scrollY'), 0);
  });
}
