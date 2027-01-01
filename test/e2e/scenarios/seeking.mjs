// Seeking through a video with the remote: a press, a hold, the media keys,
// and a player that refuses; and the page keys on a long page.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, root, sleep, until } from '../harness.mjs';
import { mapHost, port, scenario, site } from './setup.mjs';

/** Calls the desktop's media controls the way a desktop does, with the bus's own tool. Null when it cannot. */
function mediaCall(member, ...args) {
  try {
    return execFileSync(
      'gdbus',
      [
        'call',
        '--session',
        '--dest',
        'org.mpris.MediaPlayer2.io.github.oncrumpet.browser',
        '--object-path',
        '/org/mpris/MediaPlayer2',
        '--method',
        member,
        ...args,
      ],
      { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
  } catch {
    return null;
  }
}
function hasGdbus() {
  try {
    execFileSync('gdbus', ['help'], { stdio: 'ignore' });
    return !!process.env.DBUS_SESSION_BUS_ADDRESS;
  } catch {
    return false;
  }
}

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
    // This player has no bar to click, so its keys go one after another, each once the last has landed.
    await sleep(2500);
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

  if (!hasGdbus()) console.log("\n# the desktop's media controls: skipped, no session bus or no gdbus here");
  else
    await scenario("the desktop's media controls", { url: `${site.origin}/seek.html` }, async (app) => {
      const page = await app.page(`${site.origin}/seek.html`);
      await until(
        () => page.evaluate('document.querySelector("video").currentTime'),
        (t) => t > 0.5,
        50,
      );
      // The player is offered once a video plays; the layer says so every two seconds.
      const status = await until(
        () => mediaCall('org.freedesktop.DBus.Properties.Get', 'org.mpris.MediaPlayer2.Player', 'PlaybackStatus'),
        (s) => s?.includes('Playing'),
        50,
      );
      check('a playing video is offered to the desktop as Crumpet Browser playing', status?.includes('Playing'), true);
      check(
        'by its name',
        mediaCall('org.freedesktop.DBus.Properties.Get', 'org.mpris.MediaPlayer2', 'Identity')?.includes(
          'Crumpet Browser',
        ),
        true,
      );
      const before = await state(page);
      mediaCall('org.mpris.MediaPlayer2.Player.Next');
      await sleep(1000);
      const after = await state(page);
      check("the desktop's next skips ten seconds through the site's own keys", after.keys - before.keys, 2);
      mediaCall('org.mpris.MediaPlayer2.Player.Seek', '--', '-5000000');
      await sleep(1000);
      check("the desktop's seek back skips back the same way", (await state(page)).keys - after.keys, 2);
      mediaCall('org.mpris.MediaPlayer2.Player.PlayPause');
      await sleep(400);
      check('play-pause pauses the video', await page.evaluate('document.querySelector("video").paused'), true);
      mediaCall('org.mpris.MediaPlayer2.Player.Pause');
      await sleep(400);
      check(
        'and pause, when it is paused already, leaves it paused',
        await page.evaluate('document.querySelector("video").paused'),
        true,
      );
      mediaCall('org.mpris.MediaPlayer2.Player.Play');
      await sleep(400);
      check('play plays it again', await page.evaluate('document.querySelector("video").paused'), false);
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

  // A player that hears its keys only with the page's cursor in it, and loses those sent while it is still moving.
  await scenario('a player choosy about its keys', { url: `${site.origin}/slowseek.html` }, async (app) => {
    const page = await app.page(`${site.origin}/slowseek.html`);
    const playing = (t) => t > 0.5;
    await until(() => page.evaluate('document.querySelector("video").currentTime'), playing, 50);
    check('nothing has the cursor to begin with', await page.evaluate('document.activeElement.tagName'), 'BODY');
    let before = await state(page);
    await page.press('MediaTrackNext', 1000);
    let after = await state(page);
    check('a press reaches the player all the same', [after.keys - before.keys, after.seeks - before.seeks], [1, 1]);
    before = await state(page);
    for (let i = 0; i < 6; i++) await page.press('ArrowRight', 90);
    await sleep(3500);
    after = await state(page);
    const by = after.t - before.t;
    check('six quick presses land a minute on, none of them lost', by > 55 && by < 72 ? 'a minute' : by, 'a minute');
    // Presses just far enough apart that one is still being answered when the next comes.
    await sleep(3000);
    const said = new Set();
    for (let i = 0; i < 4; i++) {
      await page.press('ArrowRight', 0);
      for (const end = Date.now() + 700; Date.now() < end; await sleep(30)) said.add(await page.toastText());
    }
    said.delete(null);
    check('steady presses that all land are never said to have failed', [...said], []);
  });

  await scenario(
    'a player with a bar to click',
    { url: `${site.origin}/slowseek.html?bar`, config: { playerBar: false } },
    async (app) => {
      const page = await app.page(`${site.origin}/slowseek.html?bar`);
      await until(
        () => page.evaluate('document.querySelector("video").currentTime'),
        (t) => t > 0.5,
        50,
      );
      let before = await state(page);
      await page.hold('ArrowRight', 1700);
      await sleep(1500);
      let after = await state(page);
      check('a hold lands more than a minute and a half on', after.t - before.t > 90, true);
      check(
        'with one press and one click on the bar',
        [after.keys - before.keys, after.clicks - before.clicks, after.seeks - before.seeks],
        [1, 1, 2],
      );
      await sleep(1500);
      // On the knob itself the arrows only slide it.
      for (let i = 0; i < 4 && (await page.focused()) !== 'knob'; i++) await page.press('ArrowDown', 600);
      check('the highlight reaches the knob', await page.focused(), 'knob');
      before = await state(page);
      await page.press('ArrowLeft', 1500);
      after = await state(page);
      check('a press on the knob moves the video too', Math.round((after.t - before.t - 1.5) / 5) * 5, -10);
      await sleep(1500);
      before = await state(page);
      await page.hold('ArrowLeft', 1000);
      await sleep(250);
      // Again while the first is still on its way: it goes on from there.
      await page.press('ArrowRight', 2500);
      after = await state(page);
      check('a press while it is on its way does not send it elsewhere', after.t < before.t - 20, true);
    },
  );

  await scenario(
    'a player whose bar refuses, as during an advertisement',
    { url: `${site.origin}/slowseek.html?bar&refuse` },
    async (app) => {
      const page = await app.page(`${site.origin}/slowseek.html?bar&refuse`);
      await until(
        () => page.evaluate('document.querySelector("video").currentTime'),
        (t) => t > 0.5,
        50,
      );
      const before = await state(page);
      await page.hold('ArrowRight', 1200);
      await sleep(4500);
      const after = await state(page);
      check('the video stays where the site keeps it', after.seeks - before.seeks, 0);
      check(
        'and it is not asked over and over',
        after.keys - before.keys < 5 && after.clicks - before.clicks < 3,
        true,
      );
    },
  );

  /** True when the ring is drawn round the video: the highlight is on the picture. */
  const onPicture = async (page) => {
    const ring = await page.ringBox();
    const v = await page.evaluate(
      '(() => { const r = document.querySelector("video").getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()',
    );
    return (
      !!ring &&
      Math.abs(ring.left - v.left) < 40 &&
      Math.abs(ring.top - v.top) < 40 &&
      Math.abs(ring.width - v.width) < 80
    );
  };
  /** Opens the player in a page and puts the highlight on its picture. */
  const inPage = async (app, url) => {
    const page = await app.page(url);
    await until(
      () => page.evaluate('document.querySelector("video").currentTime'),
      (t) => t > 0.5,
      50,
    );
    await sleep(600);
    for (let i = 0; i < 4 && !(await onPicture(page)); i++) await page.press('ArrowDown', 300);
    return page;
  };

  await scenario('seeking a player in a page', { url: `${site.origin}/seek.html?inpage` }, async (app) => {
    const page = await inPage(app, `${site.origin}/seek.html?inpage`);
    check(
      "the page's cursor is not on the player to begin with",
      await page.evaluate('document.activeElement?.id'),
      'logo',
    );
    const before = await state(page);
    await page.keyDown('ArrowRight');
    await page.keyUp('ArrowRight');
    await sleep(1200);
    const after = await state(page);
    check("a press reaches the player's own keys, not the link that had the cursor", after.keys - before.keys, 2);
    check('and the video is ten seconds on', Math.round(after.t - before.t - 1.2), 10);
    check('the highlight stays on the picture', await onPicture(page), true);
  });

  await scenario(
    'a player in a page that does not move',
    { url: `${site.origin}/seek.html?inpage&refuse` },
    async (app) => {
      const page = await inPage(app, `${site.origin}/seek.html?inpage&refuse`);
      await page.keyDown('ArrowRight');
      await page.keyUp('ArrowRight');
      await sleep(150);
      check('the indicator shows at once', (await page.seekText())?.startsWith('+10 s') ? 'shown' : null, 'shown');
      await sleep(1100);
      check(
        'and once the player has not moved, it no longer says it is going anywhere, and says why',
        [await page.seekText(), await page.toastText()],
        [null, 'The video did not move: its player did not answer the remote here'],
      );
    },
  );

  await scenario(
    'a player that seeks through a preview of its own (profile player.seek: "preview")',
    {
      url: `http://profile.test:${port}/seek.html?preview`,
      args: [mapHost],
      seed: (data) => {
        mkdirSync(join(data, 'catalogue/profiles/preview'), { recursive: true });
        copyFileSync(
          join(root, 'test/fixtures/profiles/previewplayer.json'),
          join(data, 'catalogue/profiles/preview/profile.json'),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      await until(
        () => page.evaluate('document.querySelector("video").currentTime'),
        (t) => t > 0.5,
        50,
      );
      let before = await state(page);
      await page.keyDown('ArrowRight');
      await page.keyUp('ArrowRight');
      await sleep(400);
      check(
        'a press opens the preview and moves it once: two of its keys, and the video waits',
        [(await state(page)).keys - before.keys, await page.evaluate('document.querySelector("video").paused')],
        [2, true],
      );
      await sleep(1500);
      let after = await state(page);
      check(
        'once the presses stop, its play key takes the video there and it plays',
        [Math.round(after.at.at(-1) - before.t), await page.evaluate('document.querySelector("video").paused')],
        [10, false],
      );
      check("and no indicator of ours is drawn over the site's own preview", await page.seekText(), null);
      await sleep(800);
      before = await state(page);
      // A held key that waits before it repeats, as the desktop's media keys do: the first press is not played on its own.
      await page.keyDown('ArrowRight');
      await page.keyUp('ArrowRight');
      await sleep(640);
      await page.hold('ArrowRight', 1000);
      await sleep(2000);
      after = await state(page);
      check(
        'a hold lands a minute or more on, and is left playing, never paused',
        [after.t - before.t > 50, await page.evaluate('document.querySelector("video").paused')],
        [true, false],
      );
    },
  );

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
