// Crumpet Browser's own controls over a site's video (docs/PLAYERS.md), on a
// made-up player that says how it was asked (test/fixtures/ownbar.html).
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** A page with its log of what the player was asked, and the keys. */
async function open(app) {
  const page = await app.page(site.origin);
  const { evaluate } = page;
  await until(
    () => evaluate('document.getElementById("v").readyState > 0'),
    (x) => x,
  );
  // The engine drops what is pressed before the page is drawn.
  await sleep(1000);
  return {
    ...page,
    /** What the player was asked since this was last read. */
    asked: () => evaluate('__log.splice(0)'),
    paused: () => evaluate('document.getElementById("v").paused'),
    full: () => evaluate('document.fullscreenElement?.id ?? null'),
    tap: (key, wait = 350) => page.press(key, wait),
  };
}
const ALL = ['Back 10 seconds', 'Pause', 'Forward 10 seconds', 'Next video', 'Subtitles', "Site's controls"];

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario('our controls over a video', { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { asked, paused, tap, bar, focused } = await open(app);
    check('nothing is over the video to begin with', await bar(), null);
    await tap('Enter', 500);
    check(
      'OK pauses, by what the player said it can do, and shows nothing',
      [await asked(), await paused(), await bar()],
      [['media:pause'], true, null],
    );
    await tap('Enter', 900);
    check('OK again plays, asked once', [await asked(), await paused()], [['media:play'], false]);
    await tap('ArrowRight', 1000);
    check('right skips on', await asked(), ['media-forward:10']);
    await tap('ArrowUp');
    const up = await bar();
    check(
      'Up shows the bar with the highlight on Pause, and the video plays on',
      [up?.title, up?.buttons, up?.on, await paused(), await focused()],
      ['A made-up film', ALL, 'Pause', false, null],
    );
    await tap('ArrowLeft');
    await tap('Enter', 1000);
    check('OK on "Back 10 seconds" skips back', [(await bar())?.on, await asked()], [ALL[0], ['media-back:-10']]);
    await tap('ArrowUp');
    check('Up from the buttons is the line', (await bar())?.on, 'line');
    await tap('ArrowRight', 1000);
    check('where right skips on', await asked(), ['media-forward:10']);
    await tap('ArrowDown');
    await tap('Enter', 800);
    check(
      'OK on Pause pauses, and the button says Play',
      [await asked(), (await bar())?.on],
      [['media:pause'], 'Play'],
    );
    await sleep(5500);
    check('paused, the bar stays', (await bar())?.on, 'Play');
    await tap('Enter', 800);
    await asked();
    await sleep(5500);
    check('playing, it goes by itself', await bar(), null);
    await tap('ArrowDown');
    check('Down shows it too', (await bar())?.on, 'Pause');
    await tap('BrowserBack');
    check('Back puts it away and does nothing else', [await bar(), await paused(), await asked()], [null, false, []]);
  });

  // The first OK on a video's page, on four kinds of page where it went elsewhere on real sites (2027-01-01).
  for (const [name, query, asked] of [
    ['a player beside other things, on a page no longer than the window', 'small', []],
    ['a live player that starts without sound', 'small&live&muted', []],
    ['a player in a pop-up', 'popup', []],
    ['a player that waits to be started', 'small&waiting', ['media:play']],
    ['a silent player that waits under a Play button', 'small&waiting&muted&poster', ['media:play']],
  ])
    await scenario(`the first OK: ${name}`, { url: `${site.origin}/ownbar.html?media&${query}` }, async (app) => {
      const page = await open(app);
      // (A pop-up is looked for every two seconds.)
      if (query === 'popup') await sleep(3500);
      await page.tap('Enter', 2500);
      check(
        'fills the screen with the video, which plays',
        [await page.full(), await page.paused(), await page.asked()],
        [query === 'popup' ? 'popup' : 'player', false, asked],
      );
      await page.tap('ArrowUp');
      check('and has our controls', (await page.bar())?.on, 'Pause');
      if (query !== 'popup') return;
      await page.tap('Enter', 3000);
      check('paused, they stay ours', [(await page.bar())?.on, await page.focused()], ['Play', null]);
    });

  await scenario('our controls in full screen', { url: `${site.origin}/ownbar.html?media&long` }, async (app) => {
    const { tap, bar, full, paused, evaluate } = await open(app);
    await tap('Enter', 1500);
    check(
      'the first OK on the page fills the screen, and does not pause',
      [await full(), await paused()],
      ['player', false],
    );
    await tap('ArrowUp');
    check('the bar is there', (await bar())?.on, 'Pause');
    await tap('BrowserBack', 700);
    check('Back puts it away, and the screen stays full', [await bar(), await full()], [null, 'player']);
    await tap('BrowserBack', 1000);
    check(
      'the next one ends the full screen',
      [await full(), await evaluate('location.search')],
      [null, '?media&long'],
    );
  });

  await scenario('our controls and the keys of the site', { url: `${site.origin}/ownbar.html?keys` }, async (app) => {
    const { asked, tap } = await open(app);
    await tap('Enter', 900);
    await tap('ArrowRight', 1000);
    check('a player that says nothing is asked by its keys', await asked(), ['key:pause', 'key:10']);
  });

  await scenario("the site's subtitles and next video", { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { asked, tap, bar, focused, evaluate } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 2; i++) await tap('ArrowRight');
    check('Next video is there', (await bar())?.on, 'Next video');
    await tap('Enter');
    check("it presses the site's button", await asked(), ['next']);
    await tap('ArrowRight');
    await tap('Enter', 1400);
    check(
      "Subtitles opens the site's own list with the highlight in it",
      [
        await bar(),
        await evaluate('document.getElementById("list").className'),
        ['off', 'english'].includes(await focused()),
      ],
      [null, 'open', true],
    );
    await tap('Enter', 900);
    check('and OK chooses there', (await asked()).length, 1);
  });

  await scenario('a next video that does not come', { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, toastText } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 2; i++) await tap('ArrowRight');
    await tap('Enter', 1000);
    check('is not said to have failed at once', await toastText(), null);
    await sleep(3600);
    check('but is once it had time to come', /next video did not come/.test(await toastText()), true);
  });

  await scenario(
    'a player that skips as an arrow is let go',
    { url: `${site.origin}/ownbar.html?media&release` },
    async (app) => {
      const { asked, tap } = await open(app);
      for (const key of ['ArrowUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'BrowserBack']) await tap(key);
      check('hears nothing of the keys that were for our controls', await asked(), []);
    },
  );

  await scenario(
    'subtitles that take a while to show',
    { url: `${site.origin}/ownbar.html?media&late` },
    async (app) => {
      const { tap, bar, evaluate } = await open(app);
      await tap('ArrowUp', 1300);
      for (let i = 0; i < 3; i++) await tap('ArrowRight');
      await sleep(1800);
      await tap('Enter', 200);
      await tap('ArrowUp', 2200);
      check(
        'do not open once something else is wanted',
        [(await bar())?.on, await evaluate('document.getElementById("list").className')],
        ['Pause', ''],
      );
    },
  );

  await scenario(
    'an advertisement the site lets be skipped',
    { url: `${site.origin}/ownbar.html?media&ad` },
    async (app) => {
      const { asked, tap, bar, evaluate, toastText } = await open(app);
      await tap('ArrowRight', 2500);
      check(
        'a skip is refused, and that is said',
        [await evaluate('document.getElementById("v").currentTime < 18'), /did not move/.test(await toastText())],
        [true, true],
      );
      await asked();
      await tap('ArrowUp');
      check("the bar has the site's own button, in its words", (await bar())?.buttons[3], 'Skip ad');
      for (let i = 0; i < 2; i++) await tap('ArrowRight');
      await tap('Enter', 1300);
      check(
        'OK on it presses it, and it goes',
        [await asked(), (await bar())?.buttons, (await bar())?.on],
        [['skip'], ALL, 'Pause'],
      );
    },
  );

  await scenario('a live stream', { url: `${site.origin}/ownbar.html?media&live` }, async (app) => {
    const { tap, bar } = await open(app);
    await tap('ArrowUp');
    const { line, buttons } = (await bar()) ?? {};
    check(
      'has no skips and no length',
      [line, buttons],
      ['Live', ['Pause', 'Next video', 'Subtitles', "Site's controls"]],
    );
    await tap('ArrowUp');
    check('and Up stays where it is', (await bar())?.on, 'Pause');
  });

  await scenario("the way back to the site's controls", { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, focused } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 4; i++) await tap('ArrowRight');
    await tap('Enter');
    check('the question', (await bar())?.on, 'Just for this video');
    await tap('BrowserBack');
    check('Back goes back to the bar', (await bar())?.on, "Site's controls");
    await tap('Enter');
    await tap('Enter', 1500);
    check("this video has the site's own, with the highlight on them", [await bar(), await focused()], [null, 'pp']);
    await tap('BrowserBack', 2200);
    await tap('ArrowUp', 1500);
    check('and keeps them', [await bar(), await focused()], [null, 'pp']);
    await tap('BrowserBack', 600);
    const chrome = await app.chrome();
    const row = async () => {
      await tap('ContextMenu', 700);
      for (let i = 0; i < 24 && (await chrome.focused()) !== 'menu-player-bar'; i++) await chrome.press('ArrowDown');
      const said = await chrome.evaluate('document.querySelector("#menu-player-bar")?.textContent');
      await chrome.press('Enter', 500);
      await chrome.press('Escape', 900);
      return said;
    };
    check('the menu says so, and OK there', /Off: this site's own controls/.test(await row()), true);
    await tap('ArrowUp');
    check('brings ours back', (await bar())?.on, 'Pause');
    await tap('BrowserBack');
    check('the same row', /brings back the ones this site has/.test(await row()), true);
    await tap('ArrowUp', 1500);
    check('takes them away again, on this site', [await bar(), await focused()], [null, 'pp']);
  });

  await scenario('controls brought back from Settings', { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 4; i++) await tap('ArrowRight');
    await tap('Enter');
    for (let i = 0; i < 2; i++) await tap('ArrowDown');
    await tap('Enter', 1500);
    await tap('BrowserBack', 600);
    const chrome = await app.chrome();
    const go = async (id) => {
      for (let i = 0; i < 60 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown', 60);
      await chrome.press('Enter', 700);
    };
    await tap('ContextMenu', 700);
    for (const id of ['menu-settings', 'settings-display', 'set-player-bar']) await go(id);
    for (let i = 0; i < 4 && (await chrome.evaluate('!!document.querySelector("#panel")')); i++)
      await chrome.press('Escape', 500);
    await tap('ArrowUp');
    check('are there', (await bar())?.on, 'Pause');
    await tap('BrowserBack');
    await tap('ContextMenu', 700);
    check(
      'and the menu says so',
      /brings back the ones/.test(await chrome.evaluate('document.querySelector("#menu-player-bar")?.textContent')),
      true,
    );
  });

  await scenario('a player that answers only its own button', { url: `${site.origin}/ownbar.html` }, async (app) => {
    const { asked, tap, paused } = await open(app);
    await tap('Enter', 2200);
    check('has it pressed for OK', [await asked(), await paused()], [['button:pause'], true]);
  });

  await scenario(
    'a video in a frame, in French',
    { url: `${site.origin}/embed.html`, config: { language: 'fr' } },
    async (app) => {
      const page = await app.page(`${site.origin}/embed.html`);
      await sleep(1500);
      for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp']) await page.press(key, 900);
      const frame = await app.frame('http://localhost:');
      check('has our controls, in French', (await frame.bar())?.buttons, ['Pause', 'Commandes du site']);
    },
  );

  await scenario('a player that answers nothing', { url: `${site.origin}/ownbar.html?deaf` }, async (app) => {
    const { tap, bar, toastText, focused, paused } = await open(app);
    await tap('ArrowUp');
    await tap('Enter', 2200);
    check('one press it does not answer changes nothing', [(await bar())?.on, await paused()], ['Pause', false]);
    await tap('Enter', 2600);
    check(
      "after the second the bar makes way for the site's own controls, and says so",
      [await bar(), /does not answer/.test(await toastText()), await focused()],
      [null, true, 'pp'],
    );
  });
}
