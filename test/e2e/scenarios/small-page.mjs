// A page that goes on small over another one, on a TV with Crumpet OS (src/main/browser/small-page.ts). The home
// screen, which makes the window small and large, is not here: xdotool does that where there is one.
import { execFileSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { check, launch, root, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const tv = { XDG_SESSION_DESKTOP: 'crumpet-bigscreen', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/nowhere' };
const camera = `${site.origin}/hives.html`;
/** Another site, as far as the browser can tell: this machine under its other name. */
const other = `http://localhost:${new URL(site.origin).port}/article.html`;

/** How many pictures come in a while: none from a page that stands still. */
const runs = async (page) => {
  const seen = () => page.evaluate('Number(document.getElementById("picture").textContent)');
  const before = await seen();
  await sleep(700);
  return (await seen()) - before > 2;
};
const visible = (page) => page.evaluate('document.visibilityState');
const width = (page) => page.evaluate('Math.round(innerWidth * devicePixelRatio)');

const windowsOf = (app) =>
  execFileSync('xdotool', ['search', '--onlyvisible', '--pid', String(app.child.pid)], { encoding: 'utf8' })
    .trim()
    .split('\n');
/** Sizes the window; false where there is nothing to do it with. */
function resize(app, w, h) {
  try {
    for (const id of windowsOf(app))
      execFileSync('xdotool', ['windowsize', id, String(w), String(h)], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario(
    'a page in the small picture stays when another one opens',
    { url: camera, width: 576, height: 324, env: tv },
    async (app) => {
      const hives = await app.page(camera);
      const chrome = await app.chrome();
      await sleep(1000);
      const whole = await width(hives);
      await app.again([`--url=${other}`]);
      const page = await app.page(other);
      await until(
        () => width(hives),
        (w) => w < whole / 2,
      );
      check('it is small, over the other one', (await width(hives)) < whole / 2, true);
      // The window is covered until the other one's page has come.
      await until(
        () => visible(page),
        (v) => v === 'visible',
      );
      check('both are to be seen', [await visible(hives), await visible(page)], ['visible', 'visible']);
      check('the small one still runs', await runs(hives), true);
      check('the other one has all of the window', await width(page), whole);
      check(
        'and the keys',
        [await page.evaluate('document.hasFocus()'), await hives.evaluate('document.hasFocus()')],
        [true, false],
      );

      // A third one takes the place of the second, not of the small one.
      await app.again([`--url=${site.origin}/longlist.html`]);
      const third = await app.page(`${site.origin}/longlist.html`);
      check('one more opens beside it', [!!third, await runs(hives)], [true, true]);

      await third.press('ContextMenu', 500);
      const rows = () =>
        chrome.evaluate(
          '[...document.querySelectorAll("button")].map((b) => b.id).filter((id) => id.startsWith("menu-small")).join()',
        );
      check('the menu has a line for it', await until(rows, (r) => r === 'menu-small'), 'menu-small');
      await chrome.evaluate('document.getElementById("menu-small").click()');
      check(
        'which leads to what can be done with it',
        await until(rows, (r) => r.includes('close')),
        'menu-small-swap,menu-small-hear,menu-small-move,menu-small-close,menu-small-back',
      );
      const heard = () =>
        chrome.evaluate(
          'document.getElementById("menu-small-hear").getAttribute("aria-checked") ?? document.getElementById("menu-small-hear").getAttribute("aria-pressed")',
        );
      check('it is not heard', await heard(), 'false');
      await chrome.evaluate('document.getElementById("menu-small-hear").click()');
      check('until somebody wants it', await until(heard, (h) => h === 'true'), 'true');
      await chrome.evaluate('document.getElementById("menu-small-swap").click()');
      check(
        'they change places',
        await until(
          () => width(hives),
          (w) => w === whole,
        ),
        whole,
      );
      check(
        'the other one is small now, and seen',
        [(await width(third)) < whole / 2, await visible(third)],
        [true, 'visible'],
      );

      // The browser's own screens are over the page that was small, too: hidden behind it, they would have the keys unseen.
      const seen = () => chrome.evaluate('document.visibilityState');
      await until(seen, (v) => v === 'hidden');
      await hives.press('ContextMenu', 500);
      check(
        'the menu can be seen over the page that is large now',
        await until(seen, (v) => v === 'visible'),
        'visible',
      );
      await chrome.press('Escape', 500);

      // The quick menu of the TV leads there too.
      await app.again(['--small-picture']);
      check(
        'the home screen can open that part of the menu',
        (await until(rows, (r) => r.includes('close'))).startsWith('menu-small-swap'),
        true,
      );
      await chrome.evaluate('document.getElementById("menu-small-close").click()');
      check(
        'closed, it is gone',
        await until(
          () =>
            third.evaluate('1').then(
              () => false,
              () => true,
            ),
          Boolean,
        ),
        true,
      );
      check('and the large one goes on', await runs(hives), true);
    },
  );

  await scenario(
    'the same page opened again is no second one, and Home can be beside it',
    { url: camera, width: 576, height: 324, env: tv },
    async (app) => {
      const hives = await app.page(camera);
      const chrome = await app.chrome();
      await sleep(1000);
      const whole = await width(hives);
      await app.again([`--url=${camera}`]);
      await sleep(1000);
      check('it has all of the window', await width(await app.page(camera)), whole);
      await app.again();
      const page = await app.page(camera);
      check(
        'Home opens beside it',
        await until(
          () => chrome.evaluate('document.visibilityState'),
          (v) => v === 'visible',
        ),
        'visible',
      );
      check(
        'and it goes on',
        [
          (await until(
            () => width(page),
            (w) => w < whole / 2,
          )) <
            whole / 2,
          await runs(page),
        ],
        [true, true],
      );
      await app.again([`--url=${camera}`]);
      check(
        'asked for beside Home, it is that one that gets large, and no second one',
        await until(
          () => width(page),
          (w) => w === whole,
        ),
        whole,
      );
    },
  );

  await scenario(
    'the window gets small once more with a page small in it',
    { url: camera, width: 576, height: 324, env: tv },
    async (app) => {
      const hives = await app.page(camera);
      await sleep(1000);
      const whole = await width(hives);
      if (!resize(app, 576, 324)) {
        console.log('(no xdotool here: the window is not sized)');
        return;
      }
      await app.again([`--url=${other}`]);
      const page = await app.page(other);
      await until(
        () => width(hives),
        (w) => w < whole / 2,
      );
      resize(app, 1200, 700);
      check(
        'large, it shows both',
        await until(
          () => width(page),
          (w) => w === 1200,
        ),
        1200,
      );
      check('and the small one is as large as in the corner of a TV', await width(hives), 360);
      // Another program gets the keys, as the home screen does (out of the way: a page nobody can see stops), and then this window is made small.
      const home = await launch({ url: `${site.origin}/longlist.html`, width: 600, height: 400 });
      try {
        await home.page(`${site.origin}/longlist.html`);
        for (const id of windowsOf(home))
          execFileSync('xdotool', ['windowmove', id, '0', '0', 'windowfocus', id], { stdio: 'ignore' });
        check('without the keys, the small one runs on', await runs(hives), true);
        resize(app, 576, 324);
        check(
          'small again, it shows what was small',
          await until(
            () => width(hives),
            (w) => w === whole,
          ),
          whole,
        );
        check('alone, and running', [await visible(page), await runs(hives)], ['hidden', true]);
        resize(app, 1200, 700);
        for (const id of windowsOf(app)) execFileSync('xdotool', ['windowfocus', id], { stdio: 'ignore' });
        await until(
          () => width(hives),
          (w) => w === 1200,
        );
        await hives.press('ContextMenu', 500);
        const chrome = await app.chrome();
        check(
          'large again, the menu can be seen over it',
          await until(
            () => chrome.evaluate('document.visibilityState'),
            (v) => v === 'visible',
          ),
          'visible',
        );
      } finally {
        await home.close();
      }
    },
  );

  await scenario(
    'an app with its own sign-ins keeps them to itself, small or large',
    {
      args: ['--app=cam'],
      width: 576,
      height: 324,
      env: tv,
      seed: (data) =>
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({ apps: [{ id: 'cam', url: camera, name: 'Hives', ownSession: true, launcher: true }] }),
        ),
    },
    async (app) => {
      const hives = await app.page(camera);
      const chrome = await app.chrome();
      // (A page can be found by its address a moment before it is there to be asked.)
      const cookie = (page) =>
        until(
          () => page.evaluate('document.readyState === "complete" ? document.cookie : undefined'),
          (said) => said !== undefined,
        );
      await until(
        () => hives.evaluate('document.cookie = "who=mine"; document.cookie'),
        (said) => said === 'who=mine',
      );
      await sleep(1000);
      const whole = await width(hives);
      const article = `${site.origin}/article.html`;
      await app.again([`--url=${article}`]);
      check('the page beside it knows nothing of them', await cookie(await app.page(article)), '');
      await until(
        () => width(hives),
        (w) => w < whole / 2,
      );
      await app.again(['--small-picture']);
      await until(() => chrome.evaluate('!!document.getElementById("menu-small-swap")'), Boolean);
      await chrome.evaluate('document.getElementById("menu-small-swap").click()');
      await until(
        () => width(hives),
        (w) => w === whole,
      );
      const list = `${site.origin}/longlist.html`;
      await app.again([`--url=${list}`]);
      check('nor does what opens after they changed places', await cookie(await app.page(list)), '');

      // The app again, with that one large, and then another beside the app, and the app asked for once more.
      await app.again(['--app=cam']);
      const back = await app.page(camera);
      check('the app still has them', await until(() => cookie(back), Boolean), 'who=mine');
      check(
        'and is large',
        await until(
          () => width(back),
          (w) => w === whole,
        ),
        whole,
      );
      // The article is the small one still, and goes.
      await app.again(['--small-picture']);
      await until(() => chrome.evaluate('!!document.getElementById("menu-small-close")'), Boolean);
      await chrome.evaluate('document.getElementById("menu-small-close").click()');
      await sleep(500);
      await app.again([`--url=${article}`]);
      await until(
        () => width(back),
        (w) => w < whole / 2,
      );
      await app.again(['--app=cam']);
      check(
        'asked for while it is small, it is that one that gets large',
        [
          await until(
            () => width(back),
            (w) => w === whole,
          ),
          await cookie(back),
        ],
        [whole, 'who=mine'],
      );
    },
  );

  // A camera's page that loads itself again while the network is gone for a moment.
  let there = null;
  const answer = (_req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(readFileSync(join(root, 'test/fixtures/hives.html')));
  };
  const listen = (at) =>
    new Promise((done) => {
      there = createServer(answer).listen(at, '127.0.0.1', () => done(there.address().port));
    });
  const at = await listen(0);
  await scenario(
    'a small page that could not be loaded again is tried once more',
    { url: `http://127.0.0.1:${at}/`, width: 576, height: 324, env: tv },
    async (app) => {
      const hives = await app.page(`http://127.0.0.1:${at}/`);
      await sleep(1000);
      const whole = await width(hives);
      await app.again([`--url=${other}`]);
      await until(
        () => width(hives),
        (w) => w < whole / 2,
      );
      there.closeAllConnections();
      await new Promise((done) => there.close(done));
      await hives.evaluate('location.reload()').catch(() => {});
      const lost = await until(() => hives.evaluate('!document.getElementById("picture")').catch(() => false), Boolean);
      check('it is gone with the network', lost, true);
      await listen(at);
      check(
        'and comes back by itself, small',
        [
          await until(() => hives.evaluate('!!document.getElementById("picture")').catch(() => false), Boolean, 60),
          await runs(hives),
          (await width(hives)) < whole / 2,
        ],
        [true, true, true],
      );
    },
  );
  there.closeAllConnections();
  there.close();

  await scenario(
    'an ordinary page stays small beside the app of its site',
    {
      url: camera,
      width: 576,
      height: 324,
      env: tv,
      seed: (data) =>
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({ apps: [{ id: 'cam', url: camera, name: 'Hives', ownSession: true, launcher: true }] }),
        ),
    },
    async (app) => {
      const hives = await app.page(camera);
      await sleep(1000);
      const whole = await width(hives);
      await app.again(['--app=cam']);
      check(
        'the app has sign-ins of its own, so it is not that page made large',
        [
          (await until(
            () => width(hives),
            (w) => w < whole / 2,
          )) <
            whole / 2,
          await runs(hives),
        ],
        [true, true],
      );
      // Asked for again, it is the large one already.
      await app.again(['--app=cam']);
      await sleep(1000);
      check('and stays beside it', [(await width(hives)) < whole / 2, await visible(hives)], [true, 'visible']);
    },
  );

  await scenario(
    'two pages of one site: the one left gets its zoom back',
    { url: camera, width: 1920, height: 1080, env: tv },
    async (app) => {
      const chrome = await app.chrome();
      const hives = await app.page(camera);
      const ratio = (page) => page.evaluate('Math.round(devicePixelRatio * 10)');
      await sleep(1000);
      const usual = await ratio(hives);
      if (!resize(app, 576, 324)) return check('(no xdotool here: not tried)', true, true);
      await until(
        () => width(hives),
        (w) => w === 576,
      );
      await sleep(500);
      const article = `${site.origin}/article.html`;
      await app.again([`--url=${article}`]);
      const page = await app.page(article);
      resize(app, 1920, 1080);
      await until(
        () => width(page),
        (w) => w === 1920,
      );
      await hives.evaluate('window.close()').catch(() => {});
      await until(
        () => ratio(page),
        (r) => r === usual,
      );
      check('closed by itself', await ratio(page), usual);
      resize(app, 576, 324);
      await until(
        () => width(page),
        (w) => w === 576,
      );
      await sleep(500);
      await app.again([`--url=${camera}`]);
      const next = await app.page(camera);
      resize(app, 1920, 1080);
      await until(
        () => width(next),
        (w) => w === 1920,
      );
      await app.again(['--small-picture']);
      await until(() => chrome.evaluate('!!document.getElementById("menu-small-close")'), Boolean);
      await chrome.evaluate('document.getElementById("menu-small-close").click()');
      check(
        'closed from the menu',
        await until(
          () => ratio(next),
          (r) => r === usual,
        ),
        usual,
      );
    },
  );

  await scenario(
    'a small page is beside the keyboard while an address is typed on Home',
    { url: camera, width: 576, height: 324, env: tv },
    async (app) => {
      const hives = await app.page(camera);
      const chrome = await app.chrome();
      await sleep(1000);
      await app.again([]);
      if (!resize(app, 1920, 1080)) return check('skipped: nothing here can size a window', true, true);
      const home = () => chrome.evaluate('innerWidth');
      check('Home is large', await until(home, (w) => w === 1920), 1920);
      check(
        'and the page is small over it',
        await until(
          () => width(hives),
          (w) => w === 576,
        ),
        576,
      );
      await chrome.evaluate('document.getElementById("go").click(); 0');
      await until(() => chrome.keyboardShown(), Boolean);
      const beside = await until(
        () => width(hives),
        (w) => w < 576,
      );
      const box = await chrome.keyboardBox();
      const free = 1920 - box.right;
      check('it is as narrow as the room beside the keyboard', beside > 1920 * 0.12 && beside < free, true);
      check('and still to be seen', [await visible(hives), await runs(hives)], ['visible', true]);
      await chrome.press('Escape', 300);
      check(
        'without the keyboard it is as before',
        await until(
          () => width(hives),
          (w) => w === 576,
        ),
        576,
      );
    },
  );

  await scenario(
    'a page left with its keyboard up has none when it comes back beside a small one',
    { url: `${site.origin}/form.html`, width: 1920, height: 1080, env: tv },
    async (app) => {
      const form = await app.page(`${site.origin}/form.html`);
      const chrome = await app.chrome();
      await sleep(1000);
      const field = await form.evaluate(
        '(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.querySelector("input").getBoundingClientRect())',
      );
      await form.click(field);
      check('the keyboard is up', await until(() => form.keyboardShown(), Boolean), true);
      if (!resize(app, 576, 324)) return;
      await until(
        () => width(form),
        (w) => w === 576,
      );
      await sleep(500);
      await app.again([`--url=${camera}`]);
      const hives = await app.page(camera);
      resize(app, 1920, 1080);
      await until(
        () => width(hives),
        (w) => w === 1920,
      );
      await app.again(['--small-picture']);
      await until(() => chrome.evaluate('!!document.getElementById("menu-small-swap")'), Boolean);
      await chrome.evaluate('document.getElementById("menu-small-swap").click()');
      await until(
        () => width(form),
        (w) => w === 1920,
      );
      check(
        'it has gone',
        await until(
          () => form.keyboardShown(),
          (up) => !up,
        ),
        false,
      );
      check(
        'and the small page is as large as ever',
        await until(
          () => width(hives),
          (w) => w === 576,
        ),
        576,
      );
    },
  );

  // YouTube, made up, under the one of its names that needs no certificate (first-evening.mjs).
  const said = [];
  const tube = createServer((req, res) => {
    if (req.url === '/') said.push(req.headers['youtube-restrict'] ?? null);
    answer(req, res);
  });
  const door = await new Promise((done) => tube.listen(0, '127.0.0.1', () => done(tube.address().port)));
  const youtube = 'http://www.youtube-nocookie.com/';
  const salt = 'cd'.repeat(16);
  const hash = scryptSync('1234', Buffer.from(salt, 'hex'), 32).toString('hex');
  await scenario(
    'YouTube that is small is restricted too when the lock is put on again',
    {
      url: youtube,
      args: [`--host-resolver-rules=MAP www.youtube-nocookie.com:80 127.0.0.1:${door}`, '--no-proxy-server'],
      width: 576,
      height: 324,
      env: tv,
      seed: (data) => {
        writeFileSync(join(data, 'lock.json'), JSON.stringify({ salt, hash, homeOnly: true }));
        const saved = [youtube, other].map((url, at) => ({ url, title: String(at), at }));
        writeFileSync(join(data, 'home.json'), JSON.stringify({ saved, recents: [] }));
      },
    },
    async (app) => {
      const small = await app.page(youtube);
      const chrome = await app.chrome();
      const press = async (id) => {
        await until(() => chrome.evaluate(`!!document.getElementById("${id}")`), Boolean);
        await chrome.evaluate(`document.getElementById("${id}").click()`);
      };
      const asked = () =>
        until(
          () => [...said],
          (all) => all.length > 0,
        );
      await asked();
      await sleep(1000);
      said.length = 0;
      await small.press('ContextMenu', 500);
      await press('menu-lock');
      for (const digit of '1234') await press(`pin-${digit}`);
      check('unlocked, it is loaded without', await asked(), [null]);
      await sleep(1000);
      const whole = await width(small);
      await app.again([`--url=${other}`]);
      const page = await app.page(other);
      await until(
        () => width(small),
        (w) => w < whole / 2,
      );
      said.length = 0;
      await page.press('ContextMenu', 500);
      await press('menu-lock');
      check('locked, the small one is loaded again with', await asked(), ['Strict']);
      check('and stays small', (await width(small)) < whole / 2, true);
    },
  );
  tube.closeAllConnections();
  tube.close();
}
