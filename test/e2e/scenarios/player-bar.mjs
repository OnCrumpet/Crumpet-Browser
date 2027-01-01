// Crumpet Browser's own controls over a site's video (docs/PLAYERS.md), on a
// made-up player that says how it was asked (test/fixtures/ownbar.html).
import { scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
    const choice = await focused();
    await tap('Enter', 900);
    check('and OK chooses there', await asked(), [choice]);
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
    check(
      'one press it does not answer changes nothing, and that is said',
      [(await bar())?.on, await paused(), await toastText()],
      ['Pause', false, 'This player did not answer the remote'],
    );
    await tap('Enter', 2600);
    check(
      "after the second the bar makes way for the site's own controls, and says so",
      [await bar(), /does not answer/.test(await toastText()), await focused()],
      [null, true, 'pp'],
    );
  });

  await scenario(
    'a player that answers nothing, pressed in haste',
    { url: `${site.origin}/ownbar.html?deaf` },
    async (app) => {
      const { tap, bar, toastText } = await open(app);
      await tap('ArrowUp');
      // Two rounds of asking take under four seconds; each press before the last was answered changes nothing in that.
      for (let i = 0; i < 20 && (await bar()); i++) await tap('Enter', 200);
      check(
        'is found out all the same',
        [await bar(), /does not answer/.test((await toastText()) ?? '')],
        [null, true],
      );
    },
  );

  await scenario(
    'a player that says it can be asked and then does nothing',
    { url: `${site.origin}/ownbar.html?media&stuck&keys` },
    async (app) => {
      const { tap, asked, paused } = await open(app);
      await tap('Enter', 1700);
      check('is paused by its key', [await asked(), await paused()], [['stuck', 'key:pause'], true]);
      await tap('Enter', 900);
      check('and not asked that again for what it did not do', await asked(), ['stuck']);
      await sleep(900);
      check('but played by its key too', [await asked(), await paused()], [['key:play'], false]);
      await tap('Enter', 400);
      check('the next Pause is by the key at once', [await asked(), await paused()], [['key:pause'], true]);
      await tap('ArrowRight', 1700);
      check('a skip too', await asked(), ['stuck', 'key:10']);
      await tap('ArrowRight', 400);
      check('and the next at once', await asked(), ['key:10']);
    },
  );

  await scenario(
    "a player that puts the page's cursor on its own button",
    { url: `${site.origin}/ownbar.html?media&grabs` },
    async (app) => {
      const { tap, asked, evaluate } = await open(app);
      const cursor = () => evaluate('document.activeElement.id');
      await tap('Enter', 700);
      check('has it there while paused', [await asked(), await cursor()], [['media:pause'], 'pp']);
      await tap('Enter', 2500);
      check('and not once it plays on', [await asked(), await cursor()], [['media:play'], '']);
    },
  );

  for (const wait of [100, 250, 550])
    await scenario(
      `two skips ${wait} ms apart at a player that says it can be asked`,
      { url: `${site.origin}/ownbar.html?media&stuck&keys` },
      async (app) => {
        const { press, asked } = await open(app);
        await press('ArrowRight', wait);
        await press('ArrowRight', 2500);
        check(
          'are both done, by its key',
          (await asked()).filter((x) => x !== 'stuck'),
          ['key:10', 'key:10'],
        );
      },
    );

  await scenario('two skips at a slow player', { url: `${site.origin}/ownbar.html?media&slow` }, async (app) => {
    const { press, asked } = await open(app);
    await press('ArrowRight', 250);
    await press('ArrowRight', 2500);
    check('are both done, one after the other', await asked(), ['media-forward:10', 'media-forward:10']);
  });

  await scenario(
    'three quick skips at a player that goes where it is asked',
    { url: `${site.origin}/ownbar.html?media&line` },
    async (app) => {
      const { press, asked } = await open(app);
      for (const wait of [120, 120, 4000]) await press('ArrowRight', wait);
      const log = await asked();
      check(
        'are not asked for again at its progress bar',
        [log.length, log[0], /^media-to:/.test(log[1])],
        [2, 'media-forward:10', true],
      );
    },
  );

  await scenario(
    'a player that skips only by its progress bar',
    { url: `${site.origin}/ownbar.html?media&stuck&line` },
    async (app) => {
      const { press, asked, evaluate, toastText } = await open(app);
      const from = await evaluate('video.currentTime');
      await press('ArrowRight', 4500);
      const by = (await evaluate('video.currentTime')) - from;
      check(
        'has it clicked for the first press',
        [await asked(), by > 9 && by < 20, await toastText()],
        [['stuck', 'stuck', 'line'], true, null],
      );
    },
  );

  await scenario(
    'two skips at a player that skips only by its progress bar',
    { url: `${site.origin}/ownbar.html?media&stuck&line` },
    async (app) => {
      const { press, evaluate } = await open(app);
      const from = await evaluate('video.currentTime');
      await press('ArrowRight', 550);
      await press('ArrowRight', 4500);
      const by = (await evaluate('video.currentTime')) - from;
      check('go twenty seconds on', by > 18 && by < 29, true);
    },
  );

  await scenario(
    'an advertisement that answers nothing, and the film after it',
    { url: `${site.origin}/ownbar.html?deaf` },
    async (app) => {
      const { tap, asked, evaluate } = await open(app);
      await tap('Enter', 100);
      await evaluate('swap()');
      await sleep(2200);
      check(
        'does not have the press meant for the other',
        [await asked(), await evaluate('document.getElementById("film").paused')],
        [[], false],
      );
    },
  );

  await scenario('a player slow to skip', { url: `${site.origin}/ownbar.html?media&slow&keys` }, async (app) => {
    const { tap, asked } = await open(app);
    await tap('ArrowRight', 2200);
    check('skips once for one press', await asked(), ['media-forward:10']);
  });

  await scenario('OK held on our controls', { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, asked, hold, focused, evaluate } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 3; i++) await tap('ArrowRight');
    check('Subtitles has the highlight', (await bar())?.on, 'Subtitles');
    await hold('Enter', 2000);
    check(
      "opens the site's list and chooses nothing in it",
      [await asked(), await evaluate('document.getElementById("list").className')],
      [[], 'open'],
    );
    await tap('BrowserBack', 700);
    await evaluate('document.getElementById("list").classList.remove("open")');
    await tap('BrowserBack', 2200);
    await tap('ArrowUp');
    for (let i = 0; i < 4; i++) await tap('ArrowRight');
    await tap('Enter');
    check('the question is there', (await bar())?.on, 'Just for this video');
    await hold('Enter', 2000);
    check("held on an answer it does not press the site's Pause", [await focused(), await asked()], ['pp', []]);
    await tap('Enter', 700);
    check('let go and pressed again, it does', await asked(), ['button:pause']);
  });

  await scenario('a Skip button that has gone', { url: `${site.origin}/ownbar.html?media&ad` }, async (app) => {
    const { tap, bar, asked, evaluate } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 2; i++) await tap('ArrowRight');
    check('has the highlight', (await bar())?.on, 'Skip ad');
    // Taken away by the site, and OK before our controls are drawn again.
    await evaluate(`document.body.classList.remove('ad')`);
    await tap('Enter', 600);
    check('is not pressed', (await asked()).includes('skip'), false);
  });

  await scenario(
    "Back while the site's subtitles are on their way",
    { url: `${site.origin}/ownbar.html?media&long&late` },
    async (app) => {
      const { tap, full, evaluate, bar } = await open(app);
      await tap('Enter', 1500);
      await tap('ArrowUp', 1300);
      for (let i = 0; i < 3; i++) await tap('ArrowRight');
      await sleep(1800);
      check('Subtitles has the highlight', (await bar())?.on, 'Subtitles');
      await tap('Enter', 200);
      await tap('BrowserBack', 1800);
      check(
        'takes that back and nothing else',
        [await full(), await evaluate('document.getElementById("list").className'), await bar()],
        ['player', '', null],
      );
    },
  );

  await scenario('a new video under our controls', { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, evaluate } = await open(app);
    await tap('ArrowUp');
    await tap('ArrowRight');
    check('the highlight is on Forward', (await bar())?.on, 'Forward 10 seconds');
    await evaluate('video.src = silence(), video.play().then(() => 1)');
    await sleep(700);
    check('and is still there once it has come', (await bar())?.on, 'Forward 10 seconds');
  });

  await scenario("the site's controls, for this video", { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, evaluate } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 4; i++) await tap('ArrowRight');
    await tap('Enter');
    await tap('Enter', 1500);
    await tap('BrowserBack', 2200);
    // As a site does that goes on to another video without a new page.
    await evaluate('history.pushState(null, "", "?media&another")');
    await tap('ArrowUp');
    check('are not for the next one', (await bar())?.on, 'Pause');
  });

  await scenario("the site's controls, always here", { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, evaluate } = await open(app);
    await tap('ArrowUp');
    for (let i = 0; i < 4; i++) await tap('ArrowRight');
    await tap('Enter');
    await tap('ArrowDown');
    check('the second answer', (await bar())?.on, 'Always on this site');
    await tap('Enter', 1000);
    const sites = () => {
      const file = join(app.userData, 'sites.json');
      return existsSync(file) ? Object.values(JSON.parse(readFileSync(file, 'utf8'))).map((x) => x.playerBar) : [];
    };
    check('is kept for the site', await until(sites, (x) => x.length > 0), [false]);
    await evaluate('location.search = "?media&again"');
    await sleep(2500);
    const again = await open(app);
    await again.tap('ArrowUp', 1000);
    check('and holds on its next page', await again.bar(), null);
    await again.tap('BrowserBack', 600);
    const chrome = await app.chrome();
    await again.tap('ContextMenu', 700);
    const go = async (id) => {
      for (let i = 0; i < 80 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown', 60);
      const on = await chrome.focused();
      await chrome.press('Enter', 700);
      return on;
    };
    await go('menu-settings');
    await go('settings-display');
    const row = await chrome.evaluate(
      '[...document.querySelectorAll("#panel button")].map((b) => b.id).find((id) => /bar-site|forget-bar|player-bar-/.test(id)) ?? null',
    );
    check('Settings lists it, and OK there twice', await go(row), row);
    await chrome.press('Enter', 700);
    check('forgets it', await until(sites, (x) => x.every((y) => y === undefined)), []);
    for (let i = 0; i < 4 && (await chrome.evaluate('!!document.querySelector("#panel")')); i++)
      await chrome.press('Escape', 500);
    await again.tap('ArrowUp');
    check('so that ours are back', (await again.bar())?.on, 'Pause');
  });

  const salt = 'ab'.repeat(16);
  await scenario(
    "the site's controls everywhere, with a parental lock",
    {
      url: `${site.origin}/ownbar.html?media`,
      seed: (data) =>
        writeFileSync(
          join(data, 'lock.json'),
          JSON.stringify({ salt, hash: scryptSync('1234', Buffer.from(salt, 'hex'), 32).toString('hex') }),
        ),
    },
    async (app) => {
      const { tap, bar } = await open(app);
      const kept = () => {
        const file = join(app.userData, 'config.json');
        return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).playerBar ?? null) : null;
      };
      await tap('ArrowUp');
      for (let i = 0; i < 4; i++) await tap('ArrowRight');
      await tap('Enter');
      for (let i = 0; i < 2; i++) await tap('ArrowDown');
      check('the third answer', /^On every site/.test((await bar())?.on), true);
      await tap('Enter', 1000);
      const chrome = await app.chrome();
      const title = () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
      check('ask for the PIN first', [await title(), kept()], ['PIN', null]);
      for (const digit of '1234') {
        // Along the row of the pad, and else down.
        const id = `pin-${digit}`;
        for (const key of ['ArrowRight', 'ArrowDown'])
          for (let i = 0; i < 6 && (await chrome.focused()) !== id; i++) await chrome.press(key, 80);
        await chrome.press('Enter', 200);
      }
      check('and are kept after it', await until(kept, (x) => x === false), false);
      check('with the PIN put away', await title(), null);
    },
  );

  await scenario("a site's own question over the video", { url: `${site.origin}/ownbar.html?media` }, async (app) => {
    const { tap, bar, evaluate, focused, asked } = await open(app);
    await tap('ArrowUp');
    check('our controls are there', (await bar())?.on, 'Pause');
    await evaluate(`document.body.insertAdjacentHTML('beforeend',
      '<div role="dialog" aria-modal="true" style="position:fixed;inset:30%;background:#333"><button id="still" onclick="__log.push(this.id);this.parentNode.remove()">Still watching?</button></div>')`);
    await tap('ArrowDown', 600);
    check('make way for it', [await bar(), await focused()], [null, 'still']);
    await tap('Enter', 600);
    check('OK answers it, and pauses nothing', await asked(), ['still']);
    await tap('ArrowUp');
    check('and ours come back after it', (await bar())?.on, 'Pause');
  });

  for (const [name, query, cover] of [
    ['more than half below the window', 'small&low', false],
    ['under a notice of the site', 'small', true],
  ])
    await scenario(
      `the first OK: a video ${name}`,
      { url: `${site.origin}/ownbar.html?media&${query}` },
      async (app) => {
        const { tap, full, paused, evaluate } = await open(app);
        if (cover)
          await evaluate(
            `document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#333">A notice</div>')`,
          );
        await tap('Enter', 1500);
        check('does not fill the screen, and is not paused', [await full(), await paused()], [null, false]);
      },
    );

  await scenario("the site's controls in a frame", { url: `${site.origin}/embed.html` }, async (app) => {
    const page = await app.page(`${site.origin}/embed.html`);
    await sleep(1500);
    for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp']) await page.press(key, 900);
    const frame = await app.frame('http://localhost:');
    check('ours are in it', (await frame.bar())?.buttons, ['Pause', "Site's controls"]);
    for (const key of ['ArrowRight', 'Enter', 'ArrowDown']) await page.press(key, 500);
    check('the second answer', (await frame.bar())?.on, 'Always on this site');
    await page.press('Enter', 1000);
    const file = join(app.userData, 'sites.json');
    check(
      'is kept for the site the frame is on',
      await until(
        () => (existsSync(file) ? Object.values(JSON.parse(readFileSync(file, 'utf8'))).map((x) => x.playerBar) : []),
        (x) => x.length > 0,
      ),
      [false],
    );
    await page.press('ArrowUp', 1200);
    check('and the frame has its own', await frame.bar(), null);
  });
}
