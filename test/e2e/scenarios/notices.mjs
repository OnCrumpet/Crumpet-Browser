// A notice that a site puts up by itself over a dimmed page, as a streaming
// service may on a profile for children (Andrew, 2026-12-15: "for browser on
// kid's account for Disney the kids notice that pops up is hard to navigate
// to"). Built in the ways such a notice is built (test/fixtures/kidsnotice.html),
// and beside it a cookie bar that must not keep the highlight.
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** What has the highlight, inside the notice's shadow root too. */
const marked = (page) =>
  page.evaluate(
    '(document.querySelector("[data-longboard-focus]") ?? document.querySelector("kids-notice")?.shadowRoot?.querySelector("[data-longboard-focus]"))?.id ?? null',
  );

/** The checks every way of building the notice must pass. */
async function walk(app, query, { escape = false } = {}) {
  const page = await app.page(`${site.origin}/kidsnotice.html`);
  const { evaluate, press } = page;
  await evaluate('history.pushState({}, "", location.search + "#further"); 0');
  check(
    `${query}: the highlight goes into the notice by itself, on its first button`,
    await until(
      () => marked(page),
      (id) => id === 'ok',
      50,
    ),
    'ok',
  );
  await press('ArrowRight', 300);
  check(`${query}: the arrows move among its buttons`, await marked(page), 'more');
  // (Up once only: Up twice at the top opens the browser's menu, a remote may have no key for it.)
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowLeft']) await press(key, 250);
  check(`${query}: and do not leave it for the page behind`, await marked(page), 'ok');
  if (escape) {
    await press('Escape', 1200);
    check(
      `${query}: Back closes it the site's own way, and the page stays`,
      [await evaluate('__n.open'), await evaluate('location.hash')],
      [false, '#further'],
    );
  } else {
    await press('Enter', 800);
    check(`${query}: OK on its button closes it`, [await evaluate('__n.ok'), await evaluate('__n.open')], [1, false]);
  }
  await press('ArrowDown', 400);
  const at = await marked(page);
  check(
    `${query}: afterwards the page can be walked again`,
    ['nav-home', 'nav-search', 'nav-films', 't1', 't2', 't3', 't4'].includes(at ?? ''),
    true,
  );
}

/** Runs this file's scenarios, one after another. */
export default async function run() {
  for (const query of ['', '?dialog', '?nested', '?shadow', '?inert'])
    await scenario(
      `a notice over a dimmed page${query ? ` (${query.slice(1)})` : ''}`,
      { url: `${site.origin}/kidsnotice.html${query}`, args: ['--zoom=1'] },
      (app) => walk(app, query || 'two boxes'),
    );

  await scenario(
    'a notice over a dimmed page that closes on Escape',
    { url: `${site.origin}/kidsnotice.html?escape`, args: ['--zoom=1'] },
    (app) => walk(app, '?escape', { escape: true }),
  );

  await scenario(
    'a notice over a dimmed page that does not close on Escape: Back',
    { url: `${site.origin}/kidsnotice.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(`${site.origin}/kidsnotice.html`);
      const { evaluate, press } = page;
      await evaluate('history.pushState({}, "", "#further"); 0');
      await until(
        () => marked(page),
        (id) => id === 'ok',
        50,
      );
      await press('Escape', 1500);
      check(
        'Back tells the site Escape; with nothing to close it by, it stays, and so do the page and the highlight',
        [
          await evaluate('__n.escapes'),
          await evaluate('__n.open'),
          await evaluate('location.hash'),
          await marked(page),
        ],
        [1, true, '#further', 'ok'],
      );
      await press('Enter', 800);
      check('OK on its button closes it', await evaluate('__n.open'), false);
    },
  );

  await scenario(
    'a cookie bar does not keep the highlight',
    { url: `${site.origin}/kidsnotice.html?bar`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(`${site.origin}/kidsnotice.html`);
      const { press } = page;
      await sleep(1500);
      await press('ArrowDown', 300);
      const first = await marked(page);
      check('the first press lands on the page', ['nav-home', 'nav-search', 'nav-films', 't1'].includes(first), true);
      for (let i = 0; i < 3; i++) await press('ArrowDown', 300);
      await press('ArrowUp', 300);
      await press('ArrowUp', 300);
      await press('ArrowUp', 300);
      check(
        'the page is walked up and down past the bar',
        ['nav-home', 'nav-search', 'nav-films'].includes(await marked(page)),
        true,
      );
    },
  );

  await scenario(
    'a box in the middle with the page usable round it does not keep the highlight',
    { url: `${site.origin}/kidsnotice.html?toast`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(`${site.origin}/kidsnotice.html`);
      const { evaluate, press } = page;
      await until(
        () => evaluate('__n.open'),
        (open) => open === true,
      );
      await sleep(2500);
      check('the highlight is not taken into it', await marked(page), null);
      await press('ArrowDown', 300);
      await press('ArrowDown', 300);
      await press('ArrowDown', 300);
      const at = await marked(page);
      check(
        'the page round it can be walked',
        ['t4', 't5', 't6', 't1', 't2', 't3', 'ok', 'more'].includes(at ?? ''),
        true,
      );
    },
  );

  await scenario(
    "a player's layer with a button in its middle is no notice",
    { url: `${site.origin}/kidsnotice.html?player`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(`${site.origin}/kidsnotice.html`);
      const { press } = page;
      await sleep(2500);
      check('the highlight is not taken anywhere by itself', await marked(page), null);
      await press('ArrowDown', 300);
      await press('ArrowDown', 300);
      check(
        'the arrows reach the bar of controls, not only the button in the middle',
        ['rewind', 'subtitles'].includes((await marked(page)) ?? ''),
        true,
      );
    },
  );
}
