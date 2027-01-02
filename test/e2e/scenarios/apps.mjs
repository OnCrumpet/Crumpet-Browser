// Sites added as apps.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appCommand, check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** Whether a window of this name is on the screen, by xdotool; null where there is no xdotool to ask. */
const windowNamed = (name) => {
  try {
    execFileSync('xdotool', ['version'], { stdio: 'ignore' });
  } catch {
    return null;
  }
  try {
    return execFileSync('xdotool', ['search', '--name', `^${name}$`], { encoding: 'utf8' }).trim().length > 0;
  } catch {
    return false;
  }
};

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario('a site added as an app', { url: `${site.origin}/home.html` }, async (app) => {
    const page = await app.page(site.origin);
    const chrome = await app.chrome();
    const panelText = () =>
      chrome.evaluate(
        '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent) ?? ""',
      );
    const reach = async (id, key = 'ArrowDown') => {
      for (let i = 0; i < 16 && (await chrome.focused()) !== id; i++) await chrome.press(key);
      return chrome.focused();
    };
    await sleep(1000);
    await page.evaluate('document.cookie = "who=shared; path=/"; 0');
    await page.press('ContextMenu', 500);
    check('the menu offers, on its first page, to add the site as an app', await reach('menu-add-app'), 'menu-add-app');
    await chrome.press('Enter', 500);
    check(
      "which asks for a name, starting from the page's own",
      [
        await chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
        await chrome.evaluate('document.getElementById("app-name").value'),
      ],
      ['Add as an app', 'Crumpet Browser fixture: generic streaming home'],
    );
    check(
      'with the highlight on the first choice, sign-ins shared',
      [
        await chrome.focused(),
        await chrome.evaluate(
          '(document.getElementById("app-session")?.ariaLabel ?? document.getElementById("app-session")?.textContent)',
        ),
      ],
      ['app-session', 'Sign-ins: shared with the rest of Crumpet Browser'],
    );
    await chrome.press('Enter', 300);
    check(
      'OK changes it to its own sign-ins and stays there',
      [
        await chrome.focused(),
        await chrome.evaluate(
          '(document.getElementById("app-session")?.ariaLabel ?? document.getElementById("app-session")?.textContent)',
        ),
      ],
      ['app-session', 'Sign-ins: its own, apart from the rest'],
    );
    await chrome.press('ArrowDown');
    check(
      "the TV's app list is offered, and wanted unless said otherwise",
      await chrome.evaluate(
        '(document.getElementById("app-launcher")?.ariaLabel ?? document.getElementById("app-launcher")?.textContent)',
      ),
      "Also in the TV's app list: yes",
    );
    await reach('app-add');
    await chrome.press('Enter', 1200);
    check(
      'Add says what it did',
      await page.toastText(),
      'Added "Crumpet Browser fixture: generic streaming home" to Home and to the TV\'s app list. Open it from Home to use its own sign-ins',
    );
    const savedFile = JSON.parse(readFileSync(join(app.userData, 'apps.json'), 'utf8'));
    // It says its format, and where the picture and the entry are, for Crumpet Market to read.
    check('the app is saved', savedFile, {
      format: 1,
      apps: [
        {
          id: '127-0-0-1',
          url: `${site.origin}/home.html`,
          name: 'Crumpet Browser fixture: generic streaming home',
          ownSession: true,
          launcher: true,
          icon: join(app.userData, 'icons', '127-0-0-1.png'),
          launcherFile: 'io.github.oncrumpet.browser.app-127-0-0-1.desktop',
        },
      ],
    });
    const entryFile = join(app.userData, 'xdg/applications/io.github.oncrumpet.browser.app-127-0-0-1.desktop');
    const entry = existsSync(entryFile) ? readFileSync(entryFile, 'utf8') : '';
    check(
      'an entry for the app list is written, starting Crumpet Browser with the app',
      [
        /^Name=Crumpet Browser fixture: generic streaming home$/m.test(entry),
        /^Exec=.+ --app=127-0-0-1$/m.test(entry),
        /^Type=Application$/m.test(entry),
      ],
      [true, true, true],
    );
    const iconFile = join(app.userData, 'icons/127-0-0-1.png');
    check(
      "the site's own icon was fetched from the site and is what the entry shows",
      [existsSync(iconFile), entry.includes(`Icon=${iconFile}`)],
      [true, true],
    );
    const named = windowNamed('Crumpet Browser fixture: generic streaming home');
    if (named === null) console.log("(no xdotool here: the window's name is not checked)");
    else check("while the app's site is in front, the window is called by the app's name", named, true);

    await page.press('ContextMenu', 500);
    check(
      'the menu now offers to remove it instead',
      [(await panelText()).includes('Remove the app'), (await panelText()).includes('Add this site as an app')],
      [true, false],
    );
    await reach('menu-home', 'ArrowUp');
    await chrome.press('Enter', 600);
    check(
      "Home has an Apps section with the tile first, showing the site's icon",
      [
        await chrome.evaluate('document.querySelector("#home h2")?.textContent'),
        await chrome.focused(),
        await chrome.evaluate('document.querySelector("#apps img.icon")?.src.startsWith("data:image/png;base64,")'),
        await chrome.evaluate('document.querySelector("#apps .mark")?.textContent'),
      ],
      ['Apps', 'app-0', true, 'Own sign-ins'],
    );
    check(
      "the tile's label sits clear of the site's icon",
      await chrome.evaluate(
        '(() => { const m = document.querySelector("#apps .mark").getBoundingClientRect(), i = document.querySelector("#apps .mono").getBoundingClientRect(); return m.width > 0 && m.left >= i.right; })()',
      ),
      true,
    );
    await chrome.press('Enter', 600);
    const own = await app.frontPage(site.origin);
    check('the tile opens the site', !!own, true);
    if (!own) return;
    await sleep(600);
    check(
      'in a session of its own: what the shared session stored is not there',
      await own.evaluate('document.cookie'),
      '',
    );
    await own.evaluate('document.cookie = "who=app; path=/"; 0');
    await own.press('ArrowDown');
    check('and the arrows drive it like any page', await own.focused(), 'nav-home');

    // Removing it.
    await own.press('ContextMenu', 500);
    await reach('menu-remove-app');
    await chrome.press('Enter', 500);
    check(
      'removing an app asks for a second press first',
      [
        await chrome.evaluate(
          '(document.getElementById("menu-remove-app")?.textContent ?? "").startsWith("Press again to remove")',
        ),
        JSON.parse(readFileSync(join(app.userData, 'apps.json'), 'utf8')).apps.length,
      ],
      [true, 1],
    );
    await chrome.press('Enter', 900);
    check(
      'removing the app takes away the tile, the entry and the icon',
      [
        JSON.parse(readFileSync(join(app.userData, 'apps.json'), 'utf8')).apps,
        existsSync(entryFile),
        existsSync(iconFile),
      ],
      [[], false, false],
    );
    check(
      'and goes Home, since the app that was in front is gone',
      [
        await chrome.evaluate('document.visibilityState'),
        await chrome.evaluate('!!document.getElementById("home")'),
        await chrome.evaluate('document.getElementById("panel")'),
      ],
      ['visible', true, null],
    );
    if (named !== null) check("and the window is Crumpet Browser's again", windowNamed('Crumpet Browser'), true);
    const shared = await app.page(site.origin);
    check('the shared session still has what it stored', await shared?.evaluate('document.cookie'), 'who=shared');
  });

  await scenario(
    "started from the TV's app list",
    {
      args: ['--app=fixture-app'],
      seed: (data) =>
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({
            apps: [
              {
                id: 'fixture-app',
                url: `${site.origin}/article.html`,
                name: 'Fixture',
                ownSession: false,
                launcher: true,
              },
            ],
          }),
        ),
    },
    async (app) => {
      const page = await app.page(`${site.origin}/article.html`);
      check('--app opens that app straight away', !!page, true);
      if (!page) return;
      await sleep(600);
      await page.press('Escape', 600);
      const chrome = await app.chrome();
      check(
        'and Back from its first page goes to Home, where its tile is',
        [
          await chrome.evaluate('document.visibilityState'),
          await chrome.evaluate('document.querySelector("#apps .site")?.textContent'),
        ],
        ['visible', 'Fixture'],
      );
    },
  );

  // An app started from the app list while tabs of it are kept from earlier
  // starts: before, each start put one more of it among the tabs.
  await scenario(
    'an app started again has one tab, not one more each time',
    {
      args: ['--app=fixture-app'],
      seed: (data) => {
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({
            apps: [
              {
                id: 'fixture-app',
                url: `${site.origin}/article.html`,
                name: 'Fixture',
                ownSession: false,
                launcher: true,
              },
            ],
          }),
        );
        writeFileSync(
          join(data, 'tabs.json'),
          JSON.stringify({
            tabs: [
              { url: `${site.origin}/article.html`, title: 'The app, last time' },
              { url: `${site.origin}/results.html`, title: 'The app, the time before' },
              { url: `http://localhost:${new URL(site.origin).port}/home.html`, title: 'Another site' },
            ],
          }),
        );
      },
    },
    async (app) => {
      const page = await app.page(`${site.origin}/article.html`);
      check('the app opens', !!page, true);
      if (!page) return;
      const kept = () =>
        JSON.parse(readFileSync(join(app.userData, 'tabs.json'), 'utf8')).tabs.map(
          (t) => new URL(t.url).host + new URL(t.url).pathname,
        );
      const port = new URL(site.origin).port;
      check(
        "its tabs kept from earlier starts are gone, and another site's tab is still there",
        await until(kept, (tabs) => tabs.length === 2, 60),
        [`127.0.0.1:${port}/article.html`, `localhost:${port}/home.html`],
      );
      await page.evaluate('window.__same = true');
      await page.press('Escape', 600);
      const chrome = await app.chrome();
      await until(
        () => chrome.focused(),
        (id) => id === 'app-0',
        20,
      );
      await chrome.press('Enter', 800);
      check(
        'its tile on Home goes back to the tab it is in, as it was left',
        [await page.evaluate('window.__same === true'), await page.evaluate('document.visibilityState')],
        [true, 'visible'],
      );
      check('and there are still two tabs', await kept(), [
        `127.0.0.1:${port}/article.html`,
        `localhost:${port}/home.html`,
      ]);
    },
  );

  // Run as a Flatpak, Crumpet Browser has a data folder of its own that no desktop
  // reads. An app's entry goes to the desktop's folder all the same, started
  // the way a Flatpak is started; and one added by a version that got this
  // wrong is written there at the next start.
  await scenario(
    'an app in the app list when Crumpet Browser is a Flatpak',
    {
      url: `${site.origin}/home.html`,
      env: (data) => ({ FLATPAK_ID: 'io.example.Boxed', HOST_XDG_DATA_HOME: join(data, 'host-share') }),
      seed: (data) =>
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({
            apps: [
              { id: 'made-up', url: `${site.origin}/home.html`, name: 'Made up', ownSession: false, launcher: true },
            ],
          }),
        ),
    },
    async (app) => {
      await app.page(`${site.origin}/home.html`);
      const file = join(app.userData, 'host-share/applications/io.github.oncrumpet.browser.app-made-up.desktop');
      await until(
        () => existsSync(file),
        (there) => there,
        30,
      );
      const entry = existsSync(file) ? readFileSync(file, 'utf8') : '';
      const icon = /^Icon=(.*)$/m.exec(entry)?.[1] ?? '';
      check(
        "at start the entry is written where the desktop looks, not in the box's own folder",
        [
          existsSync(file),
          existsSync(join(app.userData, 'xdg/applications/io.github.oncrumpet.browser.app-made-up.desktop')),
        ],
        [true, false],
      );
      check(
        'it starts Crumpet Browser the way a Flatpak is started',
        /^Exec=flatpak run io\.example\.Boxed --app=made-up$/m.test(entry),
        true,
      );
      check(
        'and its picture is a file kept in the data folder, not one inside the package',
        [icon.startsWith(app.userData), existsSync(icon)],
        [true, true],
      );
    },
  );

  // Crumpet Market adds and removes web apps by starting Crumpet Browser with
  // a request (shared/apps.ts, DECISIONS 2026-12-13): with no copy running it
  // is done with no window and the copy quits; with one running, that copy
  // does it and Home shows it.
  // Started as the harness starts the app (harness.mjs, `launch`): without the
  // engine's sandbox, which needs what the CI machines do not allow
  // (DECISIONS, 2026-12-01: unprivileged user namespaces, or its helper
  // set-uid root). Without --no-sandbox the engine stopped itself there
  // before doing anything (CI, 2026-12-16: SIGTRAP, "The SUID sandbox helper
  // binary was found, but is not configured correctly"; the same here with
  // user namespaces taken away by bwrap --disable-userns).
  const ask = (data, args) => {
    const [program, ...first] = appCommand;
    execFileSync(
      program,
      [
        ...first,
        '--ozone-platform=x11',
        '--automation',
        `--user-data-dir=${data}`,
        '--password-store=basic',
        '--disable-gpu',
        '--no-sandbox',
        ...args,
      ],
      {
        stdio: 'ignore',
        timeout: 60000,
        env: {
          ...process.env,
          XDG_DATA_HOME: join(data, 'xdg'),
          XDG_SESSION_TYPE: 'x11',
          WAYLAND_DISPLAY: '',
          ...(process.platform === 'win32' ? { APPDATA: join(data, 'appdata') } : {}),
        },
      },
    );
  };
  {
    const data = mkdtempSync(join(tmpdir(), 'longboard-e2e-'));
    const answer = join(data, 'answer.json');
    const started = Date.now();
    ask(data, [`--add-app=${site.origin}/home.html`, '--app-name=Asked for', `--app-answer-to=${answer}`]);
    const said = existsSync(answer) ? JSON.parse(readFileSync(answer, 'utf8')) : null;
    check(
      'asked to add an app with no copy running, it is added, with its entry, and the copy goes again',
      [
        said?.ok,
        said?.app?.id,
        JSON.parse(readFileSync(join(data, 'apps.json'), 'utf8')).apps.map((a) => a.name),
        existsSync(join(data, 'xdg/applications/io.github.oncrumpet.browser.app-127-0-0-1.desktop')),
        Date.now() - started < 30000,
      ],
      [true, '127-0-0-1', ['Asked for'], true, true],
    );
    check(
      'and the question about Widevine is kept for the first real start, so that nothing is fetched unasked',
      existsSync(join(data, 'config.json')) &&
        JSON.parse(readFileSync(join(data, 'config.json'), 'utf8')).protectedVideo,
      'ask',
    );
    rmSync(data, { recursive: true, force: true });
  }
  // An app with a sign-in of its own has a session of its own, which is made to
  // be emptied when the app goes: also in this kind of start the engine is not
  // to fetch a spell-checking dictionary for it (docs/decisions, 2027-01-02).
  {
    const data = mkdtempSync(join(tmpdir(), 'longboard-e2e-'));
    const netLog = join(data, 'net.json');
    writeFileSync(
      join(data, 'apps.json'),
      JSON.stringify({
        apps: [{ id: 'own', url: `${site.origin}/home.html`, name: 'Own', ownSession: true, launcher: false }],
      }),
    );
    ask(data, ['--remove-app=own', `--log-net-log=${netLog}`]);
    const record = readFileSync(netLog, 'utf8');
    check(
      'asked to remove an app with no copy running, it is gone, and no dictionary is asked for',
      [
        JSON.parse(readFileSync(join(data, 'apps.json'), 'utf8')).apps,
        // Its session was made: without one there would be nothing to fetch for.
        existsSync(join(data, 'Partitions')) ? readdirSync(join(data, 'Partitions')) : [],
        record.includes('.bdic'),
      ],
      [[], ['app-own'], false],
    );
    rmSync(data, { recursive: true, force: true });
  }
  await scenario(
    'an app asked for by another program while Crumpet Browser runs',
    {
      seed: (data) =>
        writeFileSync(
          join(data, 'apps.json'),
          JSON.stringify({
            apps: [{ id: 'kept', url: `${site.origin}/article.html`, name: 'Kept', ownSession: false, launcher: true }],
          }),
        ),
    },
    async (app) => {
      // Started with nothing asked for: Home is in front.
      const chrome = await app.chrome();
      const tiles = () =>
        chrome.evaluate('[...document.querySelectorAll("#apps .site")].map((t) => t.textContent.trim())');
      await until(tiles, (t) => Array.isArray(t) && t.length === 1, 60);
      const answer = join(app.userData, 'answer.json');
      ask(app.userData, [
        `--add-app=http://localhost:${new URL(site.origin).port}/`,
        '--app-name=Other',
        `--app-answer-to=${answer}`,
      ]);
      check(
        'it is added, and Home shows it',
        await until(tiles, (t) => Array.isArray(t) && t.some((x) => x.includes('Other')), 60),
        ['Kept', 'Other'],
      );
      rmSync(answer, { force: true });
      ask(app.userData, [`--add-app=${site.origin}/results.html`, '--app-name=Renamed', `--app-answer-to=${answer}`]);
      await until(
        () => existsSync(answer),
        (there) => there,
        60,
      );
      const again = JSON.parse(readFileSync(answer, 'utf8'));
      check(
        'a site that is already an app gives that app, as the person named it',
        [again.ok, again.app?.name],
        [true, 'Kept'],
      );
      ask(app.userData, ['--remove-app=kept']);
      check(
        'removed, it is gone from Home and from the app list',
        [
          await until(tiles, (t) => Array.isArray(t) && !t.some((x) => x.includes('Kept')), 60),
          existsSync(join(app.userData, 'xdg/applications/io.github.oncrumpet.browser.app-kept.desktop')),
        ],
        [['Other'], false],
      );
    },
  );

  await scenario('an app that does not exist', { args: ['--app=no-such-app'] }, async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    check(
      '--app with an unknown name shows Home and says so in the terminal',
      [await chrome.focused(), /there is no app called "no-such-app"/.test(app.log)],
      ['go', true],
    );
  });
}
