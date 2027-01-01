// Profiles: using one, the interfaces sites make for TVs, the catalogue, and the editor.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, root, sleep, until } from '../harness.mjs';
import {
  site,
  scenario,
  siteMenu,
  fixtureProfile,
  keptProfile,
  sayYes,
  mapHost,
  port,
  versionedAsks,
} from './setup.mjs';

/** A made-up controller, in the layer's own world only: the page and the engine know nothing of it. */
const MADE_UP_PAD = `(() => {
  globalThis.madePad = { index: 0, id: 'Made-up pad (STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
  navigator.getGamepads = () => [globalThis.madePad];
  return 1;
})()`;

/** Runs this file's scenarios, one after another. */
export default async function run() {
  const profiled = `http://profile.test:${port}/profiled.html`;

  await scenario('a site with no profile, then with one', { url: profiled, args: [mapHost] }, async (app) => {
    const page = await app.page('http://profile.test');
    const { press, focused } = page;
    await sleep(800);
    await press('ArrowDown');
    check(
      'with no profile the first press takes the banner link, and the tiles cannot be reached',
      await focused(),
      'banner-link',
    );
    await press('ArrowDown');
    check(
      'down goes past the tiles to the first real control',
      ['stray', 'footer-link', 'panel-close'].includes(await focused()),
      true,
    );
    const chrome = await app.chrome();
    await press('ContextMenu', 500);
    check(
      'the menu warns that a page sent over plain http is not secure',
      (
        await chrome.evaluate(
          '(document.getElementById("not-secure")?.ariaLabel ?? document.getElementById("not-secure")?.textContent) ?? ""',
        )
      ).startsWith('Not secure:'),
      true,
    );
    await siteMenu(chrome);
    check(
      'the menu says there is no profile',
      (
        await chrome.evaluate(
          '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
        )
      ).includes('No profile for this site: the highlight finds its own way'),
      true,
    );
    check('and offers nothing to export', await chrome.evaluate('!!document.getElementById("menu-export")'), false);
  });

  // Rule 3 as amended on 2026-11-21: a profile may say its site has an interface
  // for TVs. Crumpet Browser then adds, for that site only, that it is running as a
  // TV; and the site answers the remote itself.
  // (Its made-up controller is in the page alone: this folder stands for a system that has one, reaching.mjs.)
  const controllers = mkdtempSync(join(tmpdir(), 'longboard-pads-'));
  writeFileSync(join(controllers, 'js0'), '');
  await scenario(
    'Back in an app made for TVs',
    {
      url: `http://profile.test:${port}/`,
      args: [mapHost, `--controllers=${controllers}`],
      seed: (data) => {
        // As a reviewed profile from the catalogue: only those may choose the identity (Hard rule 3).
        mkdirSync(join(data, 'catalogue/profiles/tvapp'), { recursive: true });
        copyFileSync(
          join(root, 'test/fixtures/profiles/tvapp.json'),
          join(data, 'catalogue/profiles/tvapp/profile.json'),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const chrome = await app.chrome();
      await sleep(800);
      await page.press('ArrowRight');
      await page.press('ArrowRight');
      // A remote's Back key, which is not a key the app knows. (Only pressed down: the
      // DevTools channel never answers for this key's release, and the press is what counts.)
      const backKey = async (wait = 500) => {
        await page.keyDown('BrowserBack');
        await sleep(wait);
      };
      await backKey();
      check(
        "a remote's Back key reaches the app as its own Back, and the page's history is not gone back through",
        await page.evaluate('[where(), seen.at(-1), location.hash, history.length > 3]'),
        [0, 'Escape', '#top', true],
      );
      await page.press('ArrowRight');
      await page.press('ContextMenu', 500);
      for (let i = 0; i < 30 && (await chrome.focused()) !== 'menu-back'; i++) await chrome.press('ArrowDown');
      await chrome.press('Enter', 600);
      check("the menu's Back does the same", await page.evaluate('[where(), seen.at(-1), location.hash]'), [
        0,
        'Escape',
        '#top',
      ]);
      // A game controller: its arrows and OK are the app's, as a remote's are.
      await page.inLayer(MADE_UP_PAD);
      const button = async (number) => {
        await page.inLayer(`madePad.buttons[${number}] = { pressed: true }; 1`);
        await sleep(150);
        await page.inLayer(`madePad.buttons[${number}] = { pressed: false }; 1`);
        await sleep(350);
      };
      // (Long enough for the layer to notice that there is a controller.)
      await sleep(1300);
      await page.evaluate('seen.length = 0; 0');
      await button(15);
      await button(0);
      await button(13);
      check(
        "a controller's Right, A and Down reach the app as the keys they stand for, once each",
        await page.evaluate(
          '[where(), seen.join(), document.activeElement.id, !!document.querySelector("[data-longboard-focus]")]',
        ),
        [1, 'ArrowRight,Enter,ArrowDown', 'join', false],
      );
      await button(0);
      check('and in a scripted run A never presses a sign-up button', await page.evaluate('[pressed, seen.join()]'), [
        0,
        'ArrowRight,Enter,ArrowDown',
      ]);
      await button(1);
      check("a controller's B is the app's own Back", await page.evaluate('[where(), seen.at(-1)]'), [0, 'Escape']);
      // Where the app has nowhere further up, as from a remote.
      await page.evaluate('document.activeElement.blur(); 0');
      await button(12);
      check(
        "a controller's Up with nowhere to go says how to reach the menu",
        await until(
          () => page.toastText(),
          (t) => !!t,
          20,
        ),
        'Press Up again for the menu',
      );
      await button(12);
      check(
        'and Up again opens it',
        await until(
          () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null'),
          (t) => !!t,
          20,
        ),
        'Menu',
      );
      await chrome.press('Escape', 500);
      // A text field of the app's own.
      await page.evaluate(`document.body.insertAdjacentHTML('beforeend', '<input id="words">'); words.focus(); 0`);
      await button(0);
      check("A on a text field of the app's brings up the keyboard", await page.keyboardShown(), true);
      for (let i = 0; i < 8 && (await page.keyboardShown()); i++) await button(12);
      check(
        'Up past its top row puts it away, and the field keeps the cursor',
        await page.evaluate('document.activeElement.id'),
        'words',
      );
      await button(0);
      check('so that A brings it up again', await page.keyboardShown(), true);
      await button(1);
      await button(14);
      check(
        'an arrow after it is the app’s, and no ring stays behind on the field',
        await page.evaluate('[seen.at(-1), !!document.querySelector("[data-longboard-focus]")]'),
        ['ArrowLeft', false],
      );
      await button(0);
      await page.evaluate('words.remove(); seen.length = 0; 0');
      await button(15);
      check(
        'and when the field goes the keyboard does too, and the arrows are the app’s again',
        [
          await page.keyboardShown(),
          await page.evaluate('seen.join()'),
          await page.evaluate('!!document.querySelector("[data-longboard-focus]")'),
        ],
        [false, 'ArrowRight', false],
      );
      // A video fills the app: its buttons are the app's too, and nothing is paused behind its back.
      await page.evaluate(`(async () => {
        const canvas = document.createElement('canvas');
        const draw = canvas.getContext('2d');
        setInterval(() => draw.fillRect(Math.random() * 99, 0, 9, 99), 40);
        const video = document.createElement('video');
        video.id = 'film';
        video.muted = true;
        video.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
        video.srcObject = canvas.captureStream();
        document.body.append(video);
        await video.play();
        // (With its sound off it would be taken for a decoration.)
        video.muted = false;
        seen.length = 0;
      })()`);
      await sleep(600);
      await button(0);
      await button(15);
      check(
        'while a video plays, A and Right are the keys they stand for as well',
        await page.evaluate('[seen.join(), film.paused]'),
        ['Enter,ArrowRight', false],
      );
      await page.evaluate('film.remove(); at = 0; 0');
      // Back at the app's top level: the app closes itself, which is how such an app is left.
      await backKey(300).catch(() => undefined);
      check(
        'Back at the top of the app, where the app closes itself, shows Home',
        [
          await until(
            () => chrome.evaluate('document.querySelector("#home h1") ? document.visibilityState : null'),
            (v) => v === 'visible',
            50,
          ),
          /the page closed itself/.test(app.log),
        ],
        ['visible', true],
      );
      for (let i = 0; i < 5 && (await chrome.focused()) !== 'address'; i++) await chrome.press('ArrowLeft');
      await chrome.press('Enter', 400);
      await chrome.press('Escape', 200);
      await chrome.type(`127.0.0.1:${port}/article.html`);
      await chrome.press('Enter', 1500);
      const again = await app.page(`${site.origin}/article.html`);
      check(
        'and a site opens again afterwards',
        !!again && (await again.evaluate('location.pathname')),
        '/article.html',
      );
    },
  );
  rmSync(controllers, { recursive: true });

  await scenario(
    'a site with an interface for TVs',
    {
      // The site's front page is asked for; the profile says its TV interface starts elsewhere.
      url: `http://profile.test:${port}/`,
      args: [mapHost],
      seed: (data) => {
        // As a reviewed profile from the catalogue: only those may choose the identity (Hard rule 3).
        mkdirSync(join(data, 'catalogue/profiles/tvapp'), { recursive: true });
        copyFileSync(
          join(root, 'test/fixtures/profiles/tvapp.json'),
          join(data, 'catalogue/profiles/tvapp/profile.json'),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const { evaluate, press } = page;
      await sleep(800);
      check(
        "asking for the site's front page opens its interface for TVs",
        await evaluate('location.pathname'),
        '/tvapp.html',
      );
      const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
      const said = await evaluate('navigator.userAgent');
      const cut = said.lastIndexOf(', CrumpetBrowser_TV');
      const [honest, added] = cut < 0 ? [said, ''] : [said.slice(0, cut), said.slice(cut + 2)];
      check(
        'the page is told what a TV says: the TV engine, then Crumpet Browser as the device, by its own name',
        [
          /^Mozilla\/5\.0 \(X11; Linux [^)]+\) Cobalt\/\S+ \(unlike Gecko\) v8\/[\d.]+-jit gles Starboard\/\d+$/.test(
            honest,
          ),
          added,
        ],
        [
          true,
          `CrumpetBrowser_TV_${process.arch === 'x64' ? 'x8664' : process.arch}_${new Date().getUTCFullYear()}/${version} (CrumpetBrowser, Linux)`,
        ],
      );
      check(
        "no other maker's device or system is named",
        /Tizen|Web0S|SMART|PlayStation|Xbox|Android|Windows|Macintosh/i.test(said),
        false,
      );
      const usual = (ua) =>
        /^Mozilla\/5\.0 \(X11; Linux [^)]+\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Chrome\/[\d.]+ Safari\/[\d.]+ CrumpetBrowser\/[\d.]+$/.test(
          ua,
        );
      check('what it fetches says the same', await evaluate('fetch("/agent").then((r) => r.json())'), said);
      await press('ArrowRight');
      await press('ArrowRight');
      check(
        "the arrows are the app's own: it moves its mark, and Crumpet Browser highlights nothing",
        [
          await evaluate('where()'),
          await evaluate('seen.join()'),
          await evaluate('!!document.querySelector("[data-longboard-focus]")'),
        ],
        [2, 'ArrowRight,ArrowRight', false],
      );
      // A video over the whole screen: its controls are the app's, made for a remote (docs/PLAYERS.md, rule 9).
      await evaluate(`(() => {
        const v = document.createElement('video');
        const c = document.createElement('canvas');
        c.getContext('2d').fillRect(0, 0, 300, 150);
        v.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;background:#000';
        v.srcObject = c.captureStream(10);
        document.body.append(v);
        return v.play().then(() => 1);
      })()`);
      await sleep(800);
      await press('ArrowDown', 300);
      await press('ArrowUp', 500);
      check(
        'with a video on the screen they stay so, and our player controls stay away',
        [await page.bar(), await evaluate('seen.at(-1)')],
        [null, 'ArrowUp'],
      );
      await evaluate('document.querySelector("video").remove()');
      // Up where the app has nowhere further up: pressed again, it opens the menu, as on any site.
      await press('ArrowUp', 500);
      check(
        'Up with nowhere to go in the app says how to reach the menu',
        await page.toastText(),
        'Press Up again for the menu',
      );
      await press('ArrowUp', 700);
      const menuChrome = await app.chrome();
      check(
        'and Up again opens it',
        await menuChrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null'),
        'Menu',
      );
      await menuChrome.press('Escape', 500);
      // Long enough for the words from before to have gone.
      await until(
        () => page.toastText(),
        (t) => !t,
        60,
      );
      await press('ArrowDown');
      await press('ArrowUp', 500);
      check(
        "an Up the app did something with is the app's alone",
        [await evaluate('document.activeElement.id'), await page.toastText()],
        ['', null],
      );
      await sleep(4200);
      await press('ArrowDown');
      await press('Enter', 400);
      check(
        'in a scripted run OK still never presses a sign-up button',
        [
          await evaluate('document.activeElement.id'),
          await evaluate('pressed'),
          /never activates purchase or sign-up/.test((await page.toastText()) ?? ''),
        ],
        ['join', 0, true],
      );
      // Any other address of the site goes to the interface for TVs too, keeping only what the profile says that interface understands.
      await evaluate('location.href = "/home.html?v=abc123&other=1"');
      await sleep(1500);
      check(
        'any other page of the site opens the interface for TVs, with the video it named',
        await evaluate('location.pathname + location.search'),
        '/tvapp.html?v=abc123',
      );
      // The way out: the site menu's switch.
      const chrome = await app.chrome();
      const reachRow = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      await press('ContextMenu', 500);
      await siteMenu(chrome);
      check(
        "the site menu has a switch for the site's profile, on",
        [
          await reachRow('menu-site-profile'),
          await chrome.evaluate(
            '(document.getElementById("menu-site-profile")?.ariaLabel ?? document.getElementById("menu-site-profile")?.textContent)',
          ),
        ],
        ['menu-site-profile', "Use this site's profile: on"],
      );
      await chrome.press('Enter', 1500);
      check(
        "switched off, the site's front page is opened as any browser gets it",
        [
          await evaluate('location.pathname'),
          usual(await evaluate('navigator.userAgent')),
          JSON.parse(readFileSync(join(app.userData, 'sites.json'), 'utf8'))['profile.test'],
        ],
        ['/', true, { profile: false }],
      );
      await evaluate('location.href = "/home.html"');
      await sleep(1200);
      check(
        'and its pages open as asked, told only the usual, as is what they fetch',
        [
          await evaluate('location.pathname'),
          usual(await evaluate('navigator.userAgent')),
          usual(await evaluate('fetch("/agent").then((r) => r.json())')),
        ],
        ['/home.html', true, true],
      );
      await press('ContextMenu', 500);
      await siteMenu(chrome);
      check(
        'the switch is still there, off',
        [
          await reachRow('menu-site-profile'),
          await chrome.evaluate(
            '(document.getElementById("menu-site-profile")?.ariaLabel ?? document.getElementById("menu-site-profile")?.textContent)',
          ),
        ],
        ['menu-site-profile', "Use this site's profile: off"],
      );
      await chrome.press('Enter', 1500);
      check(
        'switched on again, the page it was on gives way to the interface for TVs',
        [await evaluate('location.pathname'), /CrumpetBrowser_TV/.test(await evaluate('navigator.userAgent'))],
        ['/tvapp.html', true],
      );
    },
  );

  // The second thing a profile can ask Crumpet Browser to say: that it is a browser
  // on a TV, added to what it always says. The page stays Crumpet Browser's to drive.
  await scenario(
    'a site with a layout for browsers on TVs',
    {
      url: `http://profile.test:${port}/article.html`,
      args: [mapHost],
      seed: (data) => {
        // As a reviewed profile from the catalogue: only those may choose the identity (Hard rule 3).
        mkdirSync(join(data, 'catalogue/profiles/tvbrowser'), { recursive: true });
        copyFileSync(
          join(root, 'test/fixtures/profiles/tvbrowser.json'),
          join(data, 'catalogue/profiles/tvbrowser/profile.json'),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const { evaluate, press } = page;
      await sleep(800);
      const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
      const said = await evaluate('navigator.userAgent');
      check(
        'the page is told what every page is told, and at the end that this is a TV',
        [
          /^Mozilla\/5\.0 \(X11; Linux [^)]+\) AppleWebKit\/\S+ \(KHTML, like Gecko\) Chrome\/\S+ Safari\/\S+ CrumpetBrowser\/\S+ Smart-TV$/.test(
            said,
          ),
          said.endsWith(` CrumpetBrowser/${version} Smart-TV`),
        ],
        [true, true],
      );
      check(
        "no maker's device or other engine is named",
        /Tizen|Web0S|PlayStation|Xbox|Android|Windows|Macintosh|Cobalt/i.test(said),
        false,
      );
      await press('ArrowDown', 300);
      check(
        "the highlight is still Crumpet Browser's to move",
        await evaluate('!!document.querySelector("[data-longboard-focus]")'),
        true,
      );
      await evaluate(`location.href = 'http://profile.test:${port}/home.html'; 0`);
      await until(
        () => evaluate('location.pathname'),
        (at) => at === '/home.html',
        40,
      );
      await sleep(500);
      check(
        'a page the profile does not name is told the usual',
        (await evaluate('navigator.userAgent')).endsWith(` CrumpetBrowser/${version}`),
        true,
      );
    },
  );

  await scenario(
    'a profile of your own',
    {
      url: profiled,
      args: [mapHost, '--size=1280x720', '--zoom='],
      seed: (data) => {
        mkdirSync(join(data, 'profiles'), { recursive: true });
        copyFileSync(join(root, 'test/fixtures/profiles/profile-test.json'), join(data, 'profiles/fixture.json'));
        // A file that is not a valid profile must be reported and ignored, not stop anything.
        writeFileSync(
          join(data, 'profiles/scripted.json'),
          JSON.stringify({ longboard: 1, id: 'scripted', scripts: ['evil.js'] }),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const { evaluate, press, focused } = page;
      await sleep(800);
      check(
        'a file with scripts in it is refused and said so',
        /scripted\.json is not a usable profile: profiles cannot contain scripts/.test(app.log),
        true,
      );
      check('the page is drawn at the size the profile asks for', await evaluate('innerWidth'), 640);
      check(
        'and the edge of the screen the profile asks for is kept clear',
        await evaluate('[Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)]'),
        [1152, 648],
      );
      check(
        'the highlight starts where the profile says, with no key pressed',
        await until(focused, (id) => id === 'a3'),
        'a3',
      );
      await press('Enter');
      check('a tile only the profile knows about can be pressed', await evaluate('__t.clicks'), ['a3']);
      await press('ArrowRight');
      check('right at the end of a row stays in the row', await focused(), 'a3');
      await press('ArrowDown');
      await press('ArrowLeft');
      check('down goes to the next row', await focused(), 'b1');
      await press('ArrowUp');
      check('and up comes back to where the highlight was in the first row', await focused(), 'a3');
      await press('ArrowUp');
      check('the excluded banner is never highlighted', await focused(), 'a3');
      // The site changes its address without loading a page, off the paths the profile is for and back.
      await evaluate('history.pushState({}, "", "/elsewhere"); 0');
      check(
        'when the address leaves what the profile is for, the page is driven without it',
        (await until(
          () => evaluate('innerWidth'),
          (w) => w > 900,
        )) > 900,
        true,
      );
      await evaluate('history.pushState({}, "", "/profiled.html"); 0');
      check(
        'and with it again when the address comes back',
        [
          await until(
            () => evaluate('innerWidth'),
            (w) => w === 640,
          ),
          await focused(),
        ],
        [640, 'a3'],
      );
      await press('ArrowDown');
      await press('ArrowUp');
      check('its rows work as before', await focused(), 'a3');

      // Pointer mode in a view that does not start at the corner of the screen.
      await press('F2', 400);
      const a1 = await evaluate(
        '(() => { const r = document.getElementById("a1").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()',
      );
      check(
        'with the edges kept clear the pointer can still be walked to a tile',
        await page.pointTo(a1.x, a1.y),
        true,
      );
      await press('Enter', 600);
      check('and OK clicks the tile under it', (await evaluate('__t.clicks')).at(-1), 'a1');
      await press('F2', 400);

      await press('Escape', 400);
      check(
        'Back first closes what the profile says it closes',
        [await evaluate('!!document.getElementById("panel")'), await evaluate('location.pathname')],
        [false, '/profiled.html'],
      );

      const chrome = await app.chrome();
      await press('ContextMenu', 500);
      await siteMenu(chrome);
      check(
        'the menu names the profile and where it came from',
        (
          await chrome.evaluate(
            '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
          )
        ).includes('Profile: Fixture Site (your own)'),
        true,
      );
      for (let i = 0; i < 12 && (await chrome.focused()) !== 'menu-export'; i++) await chrome.press('ArrowDown');
      await chrome.press('Enter', 600);
      const exported = join(app.userData, 'exports/fixture-site.crumpet-profile.json');
      check(
        'the profile can be exported as one file',
        [existsSync(exported), existsSync(exported) && JSON.parse(readFileSync(exported, 'utf8')).id],
        [true, 'fixture-site'],
      );
      check('and the screen says where it went', (await page.toastText())?.startsWith('Profile saved as '), true);
    },
  );

  await scenario(
    'the reviewed catalogue, and a profile someone gave you',
    {
      url: profiled,
      args: [mapHost, `--catalogue=${site.origin}/catalogue/index-v2.json`],
      seed: (data) => {
        // What a USB stick or the import folder would hold: the same profile under another name and version.
        mkdirSync(join(data, 'import'), { recursive: true });
        const given = {
          ...JSON.parse(fixtureProfile.toString()),
          id: 'given-profile',
          name: 'Given Profile',
          version: '2.0.0',
        };
        writeFileSync(join(data, 'import/given.crumpet-profile.json'), JSON.stringify(given));
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const chrome = await app.chrome();
      await until(
        () => app.log,
        (log) => /catalogue: \d+ profile/.test(log),
        100,
      );
      check(
        'the catalogue is fetched in the background, checked, and what fails its checksum is left out',
        [
          /catalogue: 1 profile\(s\), 1 verified site\(s\)/.test(app.log),
          /tampered\.test\/profile\.json does not match its checksum/.test(app.log),
        ],
        [true, true],
      );
      check(
        'it is kept in the data folder',
        existsSync(join(app.userData, 'catalogue/profiles/profile.test/profile.json')),
        true,
      );
      // The page was opened before the download finished: it picks the profile up when it is next loaded.
      await page.press('ContextMenu', 500);
      for (let i = 0; i < 6 && (await chrome.focused()) !== 'menu-reload'; i++) await chrome.press('ArrowDown');
      await chrome.press('Enter', 1200);
      check('a reviewed profile is used without asking', await until(page.focused, (id) => id === 'a3'), 'a3');
      await page.press('ContextMenu', 500);
      await siteMenu(chrome);
      check(
        'and the menu says it is reviewed',
        (
          await chrome.evaluate(
            '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
          )
        ).includes('Profile: Fixture Site (reviewed)'),
        true,
      );

      // Importing.
      await chrome.press('Escape', 400);
      for (const id of ['menu-settings', 'settings-profiles', 'set-import']) {
        for (let i = 0; i < 24 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        await chrome.press('Enter', id === 'set-import' ? 700 : 400);
      }
      check(
        'profiles are imported from the import folder',
        [
          (await page.toastText())?.startsWith('Imported: Given Profile'),
          existsSync(join(app.userData, 'imported/given-profile.json')),
        ],
        [true, true],
      );
      await page.evaluate('location.reload(); 0');
      const asked = await until(
        () => chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
        (t) => t === 'Use this profile?',
        60,
      );
      check('an imported profile is not used silently: the next visit asks', asked, 'Use this profile?');
      check(
        'the question says what it is and which sites it applies to',
        (
          await chrome.evaluate(
            '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
          )
        ).includes('"Given Profile" (version 2.0.0)') &&
          (
            await chrome.evaluate(
              '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
            )
          ).includes('profile.test'),
        true,
      );
      check('with the highlight on the answer that changes nothing', await chrome.focused(), 'prompt-deny');
      await sayYes(chrome, 1500);
      await page.press('ContextMenu', 600);
      await siteMenu(chrome);
      check(
        'after "Use it" the site is driven by the imported profile, and the menu says nobody reviewed it',
        (
          await chrome.evaluate(
            '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
          )
        ).includes('Profile: Given Profile (imported, not reviewed)'),
        true,
      );
      check(
        'and the answer is remembered, for that file and no other',
        Object.entries(JSON.parse(readFileSync(join(app.userData, 'imported-answers.json'), 'utf8'))).map(([k, v]) => [
          /^given-profile@2\.0\.0#[0-9a-f]{32}$/.test(k),
          v,
        ]),
        [[true, 'yes']],
      );

      // Home shows what Crumpet Browser has for a site.
      await chrome.press('Escape', 400);
      for (let i = 0; i < 6 && (await chrome.focused()) !== 'menu-home'; i++) await chrome.press('ArrowUp');
      await chrome.press('Enter', 600);
    },
  );

  // docs/VERSIONING.md: a profile this version cannot read is skipped alone,
  // the copy from before is kept, and Settings says which sites a later
  // version supports better.
  await scenario(
    'the versioned catalogue skips what it cannot read and keeps the copy from before',
    {
      url: profiled,
      args: [mapHost, `--catalogue=${site.origin}/versioned/index-v2.json`],
      seed: (data) => {
        mkdirSync(join(data, 'catalogue/profiles/kept.test'), { recursive: true });
        writeFileSync(join(data, 'catalogue/profiles/kept.test/profile.json'), keptProfile);
      },
    },
    async (app) => {
      const page = await app.page('http://profile.test');
      const chrome = await app.chrome();
      const log = await until(
        () => app.log,
        (text) => /catalogue: \d+ profile\(s\)/.test(text),
        100,
      );
      check(
        'the good profile is fetched and the one in a later format keeps the copy from before',
        /catalogue: 2 profile\(s\) \(1 kept from before\), 0 verified site\(s\)/.test(log ?? ''),
        true,
      );
      check(
        'each refusal is said alone',
        [
          /kept\.test\/profile\.json is not a usable profile \(the profile is in format 2.*keeping the copy from before/.test(
            app.log,
          ),
          /broken\.test\/profile\.json is not a usable profile .*; left out/.test(app.log),
        ],
        [true, true],
      );
      check(
        'an entry for later versions only is not even fetched',
        versionedAsks.includes('/versioned/profiles/later.test/profile.json'),
        false,
      );
      check(
        'what is on disk',
        [
          existsSync(join(app.userData, 'catalogue/profiles/profile.test/profile.json')),
          JSON.parse(readFileSync(join(app.userData, 'catalogue/profiles/kept.test/profile.json'), 'utf8')).version,
          existsSync(join(app.userData, 'catalogue/profiles/broken.test')),
        ],
        [true, '1.0.0', false],
      );
      // The profiles were read again after the fetch; Settings says what a later version does better.
      await page.press('ContextMenu', 500);
      for (const id of ['menu-settings', 'settings-profiles']) {
        for (let i = 0; i < 24 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        await chrome.press('Enter', 500);
      }
      check(
        'Settings says a newer version supports those sites better',
        await chrome.evaluate('document.getElementById("set-better-in-newer")?.textContent ?? ""'),
        'A newer version of Crumpet Browser supports these sites better: Kept Site, Later Site.',
      );
    },
  );

  // A film site goes from its list to a film without loading a page. The
  // highlight used to carry on from the old card's place on the new page.
  const films = `http://films.test:${port}/filmsite.html`;
  const filmsHost = '--host-resolver-rules=MAP films.test 127.0.0.1';
  const openSecond = async (page) => {
    await page.press('ArrowDown');
    await page.press('ArrowRight');
    check('the second film is chosen in the list', await page.focused(), 'f2');
    await page.press('Enter', 500);
  };
  await scenario(
    "a film's page starts on its play button",
    {
      url: films,
      args: [filmsHost],
      seed: (data) => {
        mkdirSync(join(data, 'profiles'), { recursive: true });
        writeFileSync(
          join(data, 'profiles/films.json'),
          JSON.stringify({
            longboard: 1,
            id: 'made-up-films',
            name: 'Made-up films',
            version: '1.0.0',
            authors: ['crumpet-tests'],
            licence: 'CC0-1.0',
            match: { hosts: ['films.test'] },
            focus: { initial: '#play' },
            evidence: { outline: 'outline.txt' },
          }),
        );
      },
    },
    async (app) => {
      const page = await app.page('http://films.test');
      await sleep(800);
      await openSecond(page);
      check('with no key pressed, Resume gets the highlight', await until(page.focused, (id) => id === 'play'), 'play');
      check('and the ring is drawn', (await page.ringBox()) !== null, true);
      await page.press('Escape', 1500);
      check('back in the list nothing moves by itself', await page.focused(), null);
      await page.press('ArrowRight');
      check('and the next key carries on from the film that was opened', await page.focused(), 'f3');
    },
  );
  await scenario("a film's page on a site with no profile", { url: films, args: [filmsHost] }, async (app) => {
    const page = await app.page('http://films.test');
    await sleep(800);
    await openSecond(page);
    await sleep(1500);
    await page.press('ArrowDown');
    check('the first key goes to the top of the page, not to the card lower down', await page.focused(), 'logo');
    await page.press('ArrowDown');
    check('and the next to Resume', await page.focused(), 'play');
  });

  await scenario('the profile editor', { url: profiled, args: [mapHost] }, async (app) => {
    const page = await app.page('http://profile.test');
    const chrome = await app.chrome();
    const { evaluate, press } = page;
    const reach = async (id, key = 'ArrowDown') => {
      for (let i = 0; i < 20 && (await chrome.focused()) !== id; i++) await chrome.press(key);
      return chrome.focused();
    };
    /** How many of the editor's boxes of one kind are drawn on the page. */
    const boxes = async (kind) => {
      let n = 0;
      await page.overlay(({ cls }) => {
        if (new RegExp(`^mark ${kind}$`).test(cls)) n += 1;
        return undefined;
      });
      return n;
    };
    const text = (id) =>
      chrome.evaluate(
        `(document.getElementById("${id}")?.ariaLabel ?? document.getElementById("${id}")?.textContent) ?? null`,
      );
    await sleep(800);
    await press('ContextMenu', 500);
    await siteMenu(chrome);
    check('with no profile the menu offers to make one', await text('menu-edit'), 'Make a profile for this site');
    await reach('menu-edit');
    await chrome.press('Enter', 700);
    check(
      'which brings up the pointer and says what to do',
      [(await page.pointerAt()) !== null, (await page.toastText())?.startsWith('Profile editor:')],
      [true, true],
    );

    const tile = await evaluate(
      '(() => { const r = document.getElementById("a1").getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })()',
    );
    check('the pointer can be put on a tile', await page.pointTo(tile.x, tile.y), true);
    await press('Enter', 700);
    check(
      'OK does not press it: it is picked, by its kind, and every one like it is counted',
      [await evaluate('__t.clicks'), await chrome.evaluate('document.querySelector("#panel .where")?.textContent')],
      [[], 'div.tile: 5 on this page, shown with a dashed box'],
    );
    check('and all of them are boxed on the page', await boxes('picked'), 5);
    check(
      'the highlight is on the first choice',
      [await chrome.focused(), await text('edit-include')],
      ['edit-include', 'Can be selected: no'],
    );
    check(
      'nothing can be saved before anything is marked',
      await chrome.evaluate('document.getElementById("edit-save").disabled'),
      true,
    );
    await chrome.press('Enter', 500);
    check(
      'choosing it marks every tile as something that can be selected',
      [await text('edit-include'), await boxes('include')],
      ['Can be selected: yes', 5],
    );

    await reach('edit-wider');
    await chrome.press('Enter', 500);
    check(
      'Wider moves out to what holds the tiles',
      await chrome.evaluate('document.querySelector("#panel .where")?.textContent'),
      'div.strip: 2 on this page, shown with a dashed box',
    );
    check(
      'with nothing wider left, the button says so and keeps the highlight',
      [await chrome.evaluate('document.getElementById("edit-wider").ariaLabel'), await chrome.focused()],
      ['Wider: nothing larger here', 'edit-wider'],
    );
    await reach('edit-row');
    await chrome.press('Enter', 500);
    check('which can be marked as a row', [await text('edit-row'), await boxes('row')], ['This is a row: yes', 2]);

    // Back goes back to pointing; the banner is marked as never selected.
    await chrome.press('Escape', 500);
    check(
      'Back returns to pointing, with the marks still shown',
      [await chrome.evaluate('document.visibilityState'), (await page.pointerAt()) !== null, await boxes('include')],
      ['hidden', true, 5],
    );
    const banner = await evaluate(
      '(() => { const r = document.querySelector(".banner").getBoundingClientRect(); return { x: r.left + 20, y: (r.top + r.bottom) / 2 }; })()',
    );
    await page.pointTo(banner.x, banner.y);
    await press('Enter', 700);
    await reach('edit-exclude');
    await chrome.press('Enter', 500);
    check(
      'something else can be marked as never selected',
      [
        await chrome.evaluate('document.querySelector("#panel .where")?.textContent'),
        await text('edit-exclude'),
        await boxes('exclude'),
      ],
      ['div.banner: 1 on this page, shown with a dashed box', 'Never select: yes', 1],
    );

    await reach('edit-save');
    await chrome.press('Enter', 1200);
    const file = join(app.userData, 'profiles/profile-test.json');
    const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    check(
      'Save writes an ordinary profile to your own profiles',
      [saved.id, saved.match, saved.focus],
      [
        'profile-test',
        { hosts: ['profile.test', '*.profile.test'] },
        {
          include: ['div.tile'],
          exclude: ['div.banner'],
          groups: [{ name: 'row-1', selector: 'div.strip', axis: 'horizontal', remember: true }],
        },
      ],
    );
    const outlineFile = join(app.userData, 'profiles', saved.evidence?.outline ?? 'missing');
    const outline = existsSync(outlineFile) ? readFileSync(outlineFile, 'utf8') : '';
    check(
      'with an outline of the page as its evidence, holding structure and no text',
      [
        /^\s*div#a1\.tile$/m.test(outline),
        /made-up cookies|Read more|Stray/.test(outline),
        outline
          .split('\n')
          .filter((l) => l && !l.startsWith('#'))
          .some((l) => l.trim().includes(' ')),
      ],
      [true, false, false],
    );
    check(
      'the editor is put away and says where the file went',
      [await page.pointerAt(), await boxes('include'), (await page.toastText())?.startsWith('Profile saved as ')],
      [null, 0, true],
    );

    // The page is driven by it at once, and it is still there on the next visit.
    await press('ArrowDown');
    check('the tiles can be reached now, and the banner cannot', /^[ab][123]$/.test(await page.focused()), true);
    await press('Enter');
    check('and pressed', (await evaluate('__t.clicks')).length, 1);
    await evaluate('location.reload(); 0');
    await sleep(1200);
    await press('ArrowDown');
    check('the same after loading the page again', /^[ab][123]$/.test(await page.focused()), true);
    await press('ContextMenu', 500);
    await siteMenu(chrome);
    check(
      'the menu names it as your own, and offers to edit it',
      [
        (
          await chrome.evaluate(
            '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
          )
        ).includes('Profile: profile.test (your own)'),
        await text('menu-edit'),
      ],
      [true, 'Edit the profile for this site'],
    );
  });

  await scenario('the profile editor, changing your mind', { url: profiled, args: [mapHost] }, async (app) => {
    const page = await app.page('http://profile.test');
    const chrome = await app.chrome();
    const reach = async (id, key = 'ArrowDown') => {
      for (let i = 0; i < 20 && (await chrome.focused()) !== id; i++) await chrome.press(key);
    };
    await sleep(800);
    await page.press('ContextMenu', 500);
    await siteMenu(chrome);
    await reach('menu-edit');
    await chrome.press('Enter', 700);
    const tile = await page.evaluate(
      '(() => { const r = document.getElementById("b1").getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })()',
    );
    await page.pointTo(tile.x, tile.y);
    await page.press('Enter', 700);
    await chrome.press('Enter', 500); // can be selected
    await page.press('ArrowDown', 100).catch(() => undefined);
    await reach('edit-discard');
    await chrome.press('Enter', 400);
    await chrome.press('Enter', 700);
    check(
      '"Finish without saving" writes nothing',
      existsSync(join(app.userData, 'profiles/profile-test.json')),
      false,
    );
    await page.press('ArrowDown');
    await page.press('ArrowDown');
    check(
      'and the page is driven as it was before: the tiles cannot be reached',
      /^[ab][123]$/.test((await page.focused()) ?? ''),
      false,
    );
  });
}
