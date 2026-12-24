// What has to hold for people who read with the arrows alone, who see badly,
// or who listen to a screen reader: every word can be brought on screen, and
// what is on screen is said.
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
}
