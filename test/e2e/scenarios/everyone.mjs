// What has to hold for people who read with the arrows alone, who see badly,
// or who listen to a screen reader: every word can be brought on screen, and
// what is on screen is said.
import { createServer } from 'node:http';
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** Presses an arrow until `id` has the highlight. */
const reach = async (view, id, key = 'ArrowDown', most = 40) => {
  for (let i = 0; i < most && (await view.focused()) !== id; i++) await view.press(key, 80);
  return (await view.focused()) === id;
};
/** True when the panel's last words are on the screen. */
const endShows = (view) =>
  view.evaluate(
    '(() => { const p = document.getElementById("panel"); return p.scrollHeight - p.clientHeight - p.scrollTop < 2; })()',
  );
const scrolled = (view) => view.evaluate('document.getElementById("panel").scrollTop');

/** What the layer last told a screen reader. */
const said = (view) => view.overlay(({ cls, text }) => (cls === 'said' ? text() : undefined));

export default async function everyone() {
  await scenario('every word of the panels over Home, with the arrows', { width: 1280, height: 720 }, async (app) => {
    const chrome = await app.chrome();
    await sleep(1500);
    await chrome.press('ContextMenu', 500);
    await reach(chrome, 'menu-about');
    await chrome.press('Enter', 600);
    check(
      'About opens at its top, with its button in sight',
      [
        await scrolled(chrome),
        await chrome.focused(),
        await chrome.evaluate(
          'document.getElementById("about-close").getBoundingClientRect().bottom <= innerHeight && document.getElementById("panel").scrollHeight > 2 * innerHeight',
        ),
      ],
      [0, 'about-close', true],
    );
    for (let i = 0; i < 20 && !(await endShows(chrome)); i++) await chrome.press('ArrowDown', 500);
    check('Down reads it to its end', [await endShows(chrome), await chrome.focused()], [true, 'about-close']);
    for (let i = 0; i < 20 && (await scrolled(chrome)) > 0; i++) await chrome.press('ArrowUp', 500);
    check('and Up back to its top', await scrolled(chrome), 0);
    await chrome.press('Enter', 500);
    check('OK closes it', await until(() => chrome.evaluate('!document.getElementById("about-close")'), Boolean), true);
    if (!(await chrome.evaluate('!!document.getElementById("panel")'))) await chrome.press('ContextMenu', 500);
    // This machine may have no network for a phone to come over; then there is no such panel to read.
    if (await reach(chrome, 'menu-phone')) {
      await chrome.press('Enter', 1200);
      if (await reach(chrome, 'phone-off', 'ArrowDown', 5)) {
        await chrome.press('ArrowDown', 600);
        check(
          'words after the last button are scrolled to before the highlight goes round',
          [await endShows(chrome), await chrome.focused()],
          [true, 'phone-off'],
        );
        await chrome.press('ArrowDown', 600);
        check('and then it goes round', await chrome.focused(), 'phone-close');
        await chrome.press('Enter', 500);
        check(
          '"Done" puts the panel away',
          await until(
            () => chrome.evaluate('!document.getElementById("phone-close")'),
            (gone) => gone,
          ),
          true,
        );
      }
    }
  });

  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
  ])
    await scenario(
      `the panel beside a website, at ${width} by ${height}`,
      { url: `${site.origin}/home.html`, width, height },
      async (app) => {
        const page = await app.page(site.origin);
        const chrome = await app.chrome();
        await sleep(1000);
        const size = () =>
          chrome.evaluate(
            '[...document.querySelectorAll("#panel .label, #panel .sub, #panel h1")].map((e) => Math.round((parseFloat(getComputedStyle(e).fontSize) / innerHeight) * 1000) / 10).filter((v, i, all) => all.indexOf(v) === i).sort()',
          );
        await page.press('ContextMenu', 600);
        const beside = await size();
        await reach(chrome, 'menu-home');
        await chrome.press('Enter', 600);
        await chrome.press('ContextMenu', 600);
        check(
          'its words are the size DESIGN.md gives, as they are over Home',
          [beside, await size()],
          [
            [2.4, 2.9, 3.7],
            [2.4, 2.9, 3.7],
          ],
        );
      },
    );

  await scenario('sizes pressed to their end', { url: `${site.origin}/article.html` }, async (app) => {
    const page = await app.page(site.origin);
    const chrome = await app.chrome();
    await sleep(1000);
    await page.press('ContextMenu', 500);
    await reach(chrome, 'menu-site');
    await chrome.press('Enter', 400);
    await reach(chrome, 'menu-reader');
    await chrome.press('Enter', 1000);
    await reach(chrome, 'reader-bigger', 'ArrowRight', 4);
    for (let i = 0; i < 6; i++) await chrome.press('Enter', 200);
    check(
      'the largest words in the reader view, and more presses close nothing',
      [await chrome.focused(), await chrome.evaluate('document.getElementById("reader-bigger")?.ariaLabel')],
      ['reader-bigger', 'Bigger words: these are the biggest'],
    );
    await chrome.press('ArrowLeft', 200);
    await chrome.press('Enter', 300);
    check(
      'and one smaller again',
      [await chrome.focused(), await chrome.evaluate('document.getElementById("reader-bigger")?.ariaDisabled')],
      ['reader-smaller', null],
    );
    await chrome.press('Escape', 500);

    // The highlight is light: what is on it has to be dark (4.5 to 1 is what WCAG asks of small words).
    const contrast = (of, pseudo) =>
      chrome.evaluate(`(() => {
        const lum = (c) => {
          const [r, g, b] = c.match(/[\\d.]+/g).slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const e = document.querySelector(${JSON.stringify(of)});
        const on = e.closest('button, input');
        const [a, b] = [getComputedStyle(e, ${JSON.stringify(pseudo ?? null)}).color, getComputedStyle(on).backgroundColor].map(lum).sort((x, y) => y - x);
        return (a + 0.05) / (b + 0.05);
      })()`);
    await page.press('ContextMenu', 500);
    await reach(chrome, 'menu-address', 'ArrowUp');
    await sleep(200);
    check(
      'the hint in the highlighted address field can be read',
      (await contrast('#menu-address', '::placeholder')) > 4.5,
      true,
    );
    await reach(chrome, 'menu-home');
    await chrome.press('Enter', 600);
    await reach(chrome, 'resume', 'ArrowDown', 4);
    await sleep(300);
    check(
      'and the site under the title of the page left behind Home',
      [await chrome.focused(), (await contrast('#resume .sub')) > 4.5],
      ['resume', true],
    );
  });

  // A port nothing listens on: taken from the system for a moment, then let go.
  const probe = createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const nobody = `http://127.0.0.1:${probe.address().port}/`;
  await new Promise((r) => probe.close(r));
  await scenario('the notice about a site that cannot be reached, tried again', { url: nobody }, async (app) => {
    const notice = await app.view((u) => u.startsWith('data:'));
    const words = () => notice.evaluate('document.body?.innerText ?? ""');
    // "Starting" stays until the protected-playback component is ready, which the app waits up to 45 s for.
    await until(words, (t) => t?.includes('Trying again in 5 seconds'), 500);
    const on = () => notice.evaluate('document.querySelector("[data-longboard-focus]")?.textContent ?? null');
    check('nothing is highlighted until a key is pressed', await on(), null);
    await notice.press('ArrowDown', 300);
    check('Down goes to the first link', await on(), 'Try again now');
    await until(words, (t) => t?.includes('Trying again in 10 seconds'), 100);
    check('which is still highlighted after the next try', await until(on, Boolean, 20), 'Try again now');
  });

  await scenario('what is said while typing with the on-screen keyboard', {}, async (app) => {
    const chrome = await app.chrome();
    await sleep(1500);
    await chrome.evaluate('document.getElementById("go").click(); 0');
    await sleep(500);
    check(
      'that it is there, and on which key',
      [await chrome.keyboardShown(), await said(chrome)],
      [true, 'On-screen keyboard: a'],
    );
    const keys = () => chrome.overlay(({ cls, node }) => (/(^| )key( |$)/.test(cls) ? node.backendNodeId : undefined));
    const first = await keys();
    await chrome.press('ArrowRight', 100);
    check(
      'the key the highlight comes to, with the cursor left in the field',
      [await said(chrome), await chrome.evaluate('document.activeElement?.id'), (await keys()) === first],
      ['b', 'address', true],
    );
    const shift = await chrome.keyboardKey('shift');
    await chrome.click(shift);
    check('the capitals, when they come', await said(chrome), 'capitals: shift');
    await chrome.press('Escape', 300);
    check('and nothing once it is away', [await chrome.keyboardShown(), await said(chrome)], [false, '']);
  });
}
