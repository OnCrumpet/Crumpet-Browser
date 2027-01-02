// New versions of Crumpet Browser, and extensions.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { appCommand, check, root, serveFixtures, sleep, until } from '../harness.mjs';
import { scenario, site, newPackage, siteMenu } from './setup.mjs';

/** Runs this file's scenarios, one after another. */
export default async function run() {
  // An AppImage tells the program it starts where its file is, and in which folder that program is. Both have to
  // hold for a copy to take the file for its own (src/platform, ownAppImage), so the folder named is the real one.
  const oldPackage = (data) => ({
    APPDIR: dirname(appCommand[0]),
    APPIMAGE:
      (mkdirSync(join(data, 'pkg'), { recursive: true }),
      writeFileSync(join(data, 'pkg', 'Crumpet Browser.AppImage'), 'the old package'),
      join(data, 'pkg', 'Crumpet Browser.AppImage')),
  });
  await scenario(
    'a new version is fetched, checked and put in place',
    { args: [`--updates=${site.origin}/releases/latest`], env: oldPackage },
    async (app) => {
      const chrome = await app.chrome();
      const file = join(app.userData, 'pkg', 'Crumpet Browser.AppImage');
      const reach = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      const state = await until(
        () =>
          existsSync(join(app.userData, 'update.json'))
            ? JSON.parse(readFileSync(join(app.userData, 'update.json'), 'utf8'))
            : {},
        (s) => s.installed,
        60,
      );
      check('a newer release is noticed and installed at start', state.installed, '99.0.0');
      check(
        'the package this copy was started from is now the new one, and can be run',
        [
          readFileSync(file).equals(newPackage),
          (statSync(file).mode & 0o111) !== 0,
          // The one before is kept beside it, to go back to by hand if the new one will not start.
          readdirSync(join(app.userData, 'pkg')).sort(),
        ],
        [true, true, ['Crumpet Browser.AppImage', 'Crumpet Browser.AppImage.old']],
      );
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      await chrome.press('ContextMenu', 500);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      await reach('settings-updates');
      await chrome.press('Enter', 400);
      const said = await chrome.evaluate(
        '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
      );
      check(
        'Settings says so, and says what is asked of whom',
        [
          said.includes('Version 99.0.0 is in place: close and open Crumpet Browser to use it.'),
          said.includes('asks GitHub whether there is a newer release'),
          await chrome.evaluate(
            '(document.getElementById("set-updates")?.ariaLabel ?? document.getElementById("set-updates")?.textContent)',
          ),
        ],
        [true, true, 'New versions are: installed by themselves'],
      );
      await reach('set-updates');
      await chrome.press('Enter', 400);
      await chrome.press('Enter', 400);
      check(
        'and can turn looking off',
        [
          await chrome.evaluate(
            '(document.getElementById("set-updates")?.ariaLabel ?? document.getElementById("set-updates")?.textContent)',
          ),
          JSON.parse(readFileSync(join(app.userData, 'config.json'), 'utf8')).updates,
        ],
        ['New versions are: not looked for', 'off'],
      );
    },
  );
  await scenario(
    'a new version that is not what the release says is left alone',
    { args: [`--updates=${site.origin}/releases/tampered`], env: oldPackage },
    async (app) => {
      await app.chrome();
      const state = await until(
        () =>
          existsSync(join(app.userData, 'update.json'))
            ? JSON.parse(readFileSync(join(app.userData, 'update.json'), 'utf8'))
            : {},
        (s) => s.checkedAt,
        60,
      );
      await sleep(500);
      check(
        'a package whose checksum is not the one stated is not installed',
        [
          state.installed ?? null,
          state.available,
          readFileSync(join(app.userData, 'pkg', 'Crumpet Browser.AppImage'), 'utf8'),
          readdirSync(join(app.userData, 'pkg')),
        ],
        [null, '99.0.0', 'the old package', ['Crumpet Browser.AppImage']],
      );
      check('and the log says why', /could not be installed .*not the one the release describes/.test(app.log), true);
    },
  );
  await scenario(
    'started from another program that is an AppImage, its file is left alone',
    {
      args: [`--updates=${site.origin}/releases/latest`],
      env: (data) => ({ ...oldPackage(data), APPDIR: join(data, 'the other program') }),
    },
    async (app) => {
      await app.chrome();
      const state = await until(
        () =>
          existsSync(join(app.userData, 'update.json'))
            ? JSON.parse(readFileSync(join(app.userData, 'update.json'), 'utf8'))
            : {},
        (s) => s.checkedAt,
        60,
      );
      await sleep(500);
      check(
        "a new version is only told of, and the other program's file is as it was",
        [
          state.available,
          state.why,
          readFileSync(join(app.userData, 'pkg', 'Crumpet Browser.AppImage'), 'utf8'),
          readdirSync(join(app.userData, 'pkg')),
        ],
        ['99.0.0', 'cannot', 'the old package', ['Crumpet Browser.AppImage']],
      );
    },
  );
  await scenario(
    'a look for new versions that did not work',
    { args: [`--updates=${site.origin}/releases/nothing-here`] },
    async (app) => {
      const chrome = await app.chrome();
      const reach = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      await until(
        () => existsSync(join(app.userData, 'update.json')),
        (there) => there,
        60,
      );
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      await chrome.press('ContextMenu', 500);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      await reach('settings-updates');
      await chrome.press('Enter', 400);
      const said = await chrome.evaluate('document.getElementById("panel")?.textContent ?? ""');
      check(
        'is said in Settings as what it is, not as being up to date',
        [said.includes('The last look for a new version did not work'), said.includes('Up to date')],
        [true, false],
      );
    },
  );

  // A store extension is known by a key in its manifest, and its name in the store is made from that key.
  await scenario(
    'started from another program that is an AppImage, its file is left alone',
    {
      args: [`--updates=${site.origin}/releases/latest`],
      env: (data) => ({ ...oldPackage(data), APPDIR: join(data, 'the other program') }),
    },
    async (app) => {
      await app.chrome();
      const state = await until(
        () =>
          existsSync(join(app.userData, 'update.json'))
            ? JSON.parse(readFileSync(join(app.userData, 'update.json'), 'utf8'))
            : {},
        (s) => s.checkedAt,
        60,
      );
      await sleep(500);
      check(
        "a new version is only told of, and the other program's file is as it was",
        [
          state.available,
          state.why,
          readFileSync(join(app.userData, 'pkg', 'Crumpet Browser.AppImage'), 'utf8'),
          readdirSync(join(app.userData, 'pkg')),
        ],
        ['99.0.0', 'cannot', 'the old package', ['Crumpet Browser.AppImage']],
      );
    },
  );
  await scenario(
    'a look for new versions that did not work',
    { args: [`--updates=${site.origin}/releases/nothing-here`] },
    async (app) => {
      const chrome = await app.chrome();
      const reach = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      await until(
        () => existsSync(join(app.userData, 'update.json')),
        (there) => there,
        60,
      );
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      await chrome.press('ContextMenu', 500);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      await reach('settings-updates');
      await chrome.press('Enter', 400);
      const said = await chrome.evaluate('document.getElementById("panel")?.textContent ?? ""');
      check(
        'is said in Settings as what it is, not as being up to date',
        [said.includes('The last look for a new version did not work'), said.includes('Up to date')],
        [true, false],
      );
    },
  );
  // A key is made up here for the made-up extension.
  const fixtureKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({
    type: 'spki',
    format: 'der',
  });
  const fixtureExtensionId = [...createHash('sha256').update(fixtureKey).digest('hex').slice(0, 32)]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
    .join('');
  // A second made-up extension, which asked for access to sites: its rules may send a request elsewhere.
  const redirectKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({
    type: 'spki',
    format: 'der',
  });
  const redirectId = [...createHash('sha256').update(redirectKey).digest('hex').slice(0, 32)]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
    .join('');
  await scenario(
    'an extension whose rules send requests elsewhere',
    {
      url: `${site.origin}/home.html`,
      seed: (data) => {
        const to = join(data, 'Extensions', redirectId, '1.0.0_0');
        mkdirSync(to, { recursive: true });
        for (const f of ['rules.json', 'stand-in.txt', 'instead.html'])
          copyFileSync(join(root, 'test/fixtures/extension-redirect', f), join(to, f));
        writeFileSync(
          join(to, 'manifest.json'),
          JSON.stringify({
            ...JSON.parse(readFileSync(join(root, 'test/fixtures/extension-redirect/manifest.json'), 'utf8')),
            key: redirectKey.toString('base64'),
          }),
        );
      },
    },
    async (app) => {
      const page = await app.page(site.origin);
      await sleep(1500);
      check(
        'a request its rule sends to another path gets what is at that path',
        await until(
          () =>
            page.evaluate(
              `fetch('/sent-to-another-path').then((r) => r.status + ' ' + new URL(r.url).pathname, () => 'refused')`,
            ),
          (v) => v === '200 /home.html',
          30,
        ),
        '200 /home.html',
      );
      check(
        'a request its rule sends to a file of its own gets that file',
        await page.evaluate(`fetch('/sent-to-a-stand-in').then((r) => r.text(), () => 'refused')`),
        'a stand-in from the made-up extension\n',
      );
      check(
        'and a request no rule names is left alone',
        await page.evaluate(
          `fetch('/home.html').then((r) => r.status + ' ' + new URL(r.url).pathname, () => 'refused')`,
        ),
        '200 /home.html',
      );
      const own = `chrome-extension://${redirectId}/instead.html`;
      await page.evaluate(`void (location.href = '/sent-by-the-site?to=${encodeURIComponent(own)}')`);
      check(
        "a site cannot send its visitor to the extension's page",
        await app.view((u) => u.startsWith('chrome-extension://'), 20),
        null,
      );
      await page.evaluate("void (location.href = '/page-kept-from-the-person')");
      const instead = await app.view((u) => u.startsWith('chrome-extension://'), 30);
      check(
        'and a page its rule sends to one of its own opens that',
        instead && [await instead.evaluate('location.href'), await instead.evaluate('document.title')],
        [own, 'Instead of that page'],
      );
    },
  );

  // Three more, for what a site means to an extension: one that asked for mine.test alone, one that asked for
  // nothing, and one that asked for the tab its button is pressed for.
  const visitor = (name, extra) => {
    const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'der' });
    const id = [...createHash('sha256').update(key).digest('hex').slice(0, 32)]
      .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
      .join('');
    const manifest = {
      manifest_version: 3,
      name,
      version: '1.0.0',
      action: { default_popup: 'panel.html' },
      key: key.toString('base64'),
      ...extra,
    };
    return { id, name, manifest };
  };
  const oneSite = visitor('Fixture for one site', {
    permissions: ['declarativeNetRequest', 'cookies'],
    host_permissions: ['http://mine.test/*'],
    declarative_net_request: { rule_resources: [{ id: 'made-up', enabled: true, path: 'rules.json' }] },
  });
  const nothing = visitor('Fixture that asks for nothing', {});
  const pressed = visitor('Fixture for the tab in front', { permissions: ['activeTab'] });
  const sees = visitor('Fixture that sees every tab', { permissions: ['tabs'] });
  const places = await serveFixtures({
    ...Object.fromEntries(
      ['/', '/login', '/elsewhere'].map((path) => [
        path,
        (req, res) =>
          res
            .writeHead(200, {
              'content-type': 'text/html',
              'set-cookie': `made-up=of-${req.headers.host.split(':')[0]}; HttpOnly; Path=/`,
            })
            .end(
              `<!doctype html><title>Page of ${req.headers.host.split(':')[0]}</title><h1>words</h1><a href="/">a link</a>`,
            ),
      ]),
    ),
    // Says after a while that there is no page: until then the tab is on its way, and after it stays where it was.
    '/no-page': (_req, res) => setTimeout(() => res.writeHead(204).end(), 2500),
    ...Object.fromEntries(
      ['asked', 'swapped'].map((name) => [
        `/${name}.txt`,
        (_req, res) =>
          res
            .writeHead(200, {
              'content-type': 'text/plain',
              'access-control-allow-origin': '*',
              'cache-control': 'no-store',
            })
            .end(name),
      ]),
    ),
  });
  const at = (host) => places.origin.replace('127.0.0.1', host);
  await scenario(
    'an extension is kept to the sites it asked for',
    {
      url: `${at('other.test')}/`,
      args: ['--host-resolver-rules=MAP *.test 127.0.0.1'],
      seed: (data) => {
        for (const { id, manifest } of [oneSite, nothing, pressed, sees]) {
          const to = join(data, 'Extensions', id, '1.0.0_0');
          mkdirSync(to, { recursive: true });
          for (const f of ['rules.json', 'panel.html'])
            copyFileSync(join(root, 'test/fixtures/extension-one-site', f), join(to, f));
          writeFileSync(join(to, 'manifest.json'), JSON.stringify(manifest));
        }
      },
    },
    async (app) => {
      const page = await app.page(at('other.test'));
      const chrome = await app.chrome();
      const go = async (url, end = url) => {
        await page.evaluate(`void (location.href = ${JSON.stringify(url)})`);
        return until(
          () => page.evaluate('document.readyState === "complete" ? location.href : ""'),
          (v) => v === end,
          40,
        );
      };
      const openPanel = async ({ id, name }) => {
        await page.press('ContextMenu', 600);
        const row = `[...document.querySelectorAll('[id^=menu-extension-]')].find((b) => b.textContent.includes(${JSON.stringify(name)}))?.id`;
        const button = await chrome.evaluate(row);
        for (let i = 0; i < 40 && (await chrome.focused()) !== button; i++) await chrome.press('ArrowDown', 80);
        await chrome.press('Enter', 600);
        return app.view((u) => u === `chrome-extension://${id}/panel.html`, 40);
      };
      const shut = (panel) => Promise.race([panel.press('Escape', 600).catch(() => undefined), sleep(1500)]);
      const got = (host, name = 'asked') =>
        page.evaluate(`fetch(${JSON.stringify(`${at(host)}/${name}.txt`)}).then((r) => r.text(), () => 'failed')`);

      // Its rules send /asked.txt to /swapped.txt and /login to /elsewhere, on whatever site.
      check(
        'its rules do not send a request of another site elsewhere, nor one that another site makes to its own',
        [await got('other.test'), await got('mine.test')],
        ['asked', 'asked'],
      );
      check('nor another site’s page', await go(`${at('other.test')}/login`), `${at('other.test')}/login`);
      await go(`${at('mine.test')}/`);
      check(
        'they do on its own site, but not for what that site asks of another',
        [
          await until(
            () => got('mine.test'),
            (v) => v === 'swapped',
            30,
          ),
          await got('other.test'),
        ],
        ['swapped', 'asked'],
      );
      check(
        'and its own site’s page is sent elsewhere',
        await go(`${at('mine.test')}/login`, `${at('mine.test')}/elsewhere`),
        `${at('mine.test')}/elsewhere`,
      );

      const ask = (panel, code) => panel.evaluate(`(async () => { ${code} })()`);
      // With a panel open the page under it goes nowhere by itself; the extension may still send the tab on.
      const send = async (panel, url) => {
        await ask(
          panel,
          `const [tab] = await chrome.tabs.query({ active: true }); void chrome.tabs.update(tab.id, { url: ${JSON.stringify(url)} });`,
        );
        return until(
          () => page.evaluate('document.readyState === "complete" ? location.href : ""'),
          (v) => v === url,
          40,
        );
      };
      const TABS = 'return (await chrome.tabs.query({})).map((t) => [t.url ?? null, t.title ?? null]);';
      const paint = (panel) =>
        ask(
          panel,
          `const [tab] = await chrome.tabs.query({ active: true });
           await chrome.tabs.insertCSS(tab.id, { code: 'h1 { color: rgb(1, 2, 3) !important }' });`,
        ).then(() =>
          until(
            () => page.evaluate('getComputedStyle(document.querySelector("h1")).color'),
            (v) => v === 'rgb(1, 2, 3)',
            8,
          ),
        );
      const PAINTED = 'rgb(1, 2, 3)';

      let panel = await openPanel(oneSite);
      check('on its own site it is told the page', await ask(panel, TABS), [
        [`${at('mine.test')}/elsewhere`, 'Page of mine.test'],
      ]);
      check(
        'and finds it by address and by title',
        await ask(
          panel,
          `const count = async (q) => (await chrome.tabs.query(q)).length;
           return [await count({ url: 'http://mine.test/*' }), await count({ url: ['http://mine.test/login'] }), await count({ title: 'Page of m*' })];`,
        ),
        // The address in a pattern without a port is any port.
        [1, 0, 1],
      );
      check('and may style it', await paint(panel), PAINTED);
      check(
        'it reads the cookies of its own site and of no other',
        await ask(
          panel,
          `const other = await chrome.cookies.get({ url: ${JSON.stringify(at('other.test'))}, name: 'made-up' });
           const mine = await chrome.cookies.get({ url: ${JSON.stringify(at('mine.test'))}, name: 'made-up' });
           return [(await chrome.cookies.getAll({})).map((c) => c.value), other?.value ?? 'refused', mine?.value ?? 'refused'];`,
        ),
        [['of-mine.test'], 'refused', 'of-mine.test'],
      );
      check(
        'and can set or remove none of another',
        await ask(
          panel,
          `const url = ${JSON.stringify(at('other.test'))};
           const set = await chrome.cookies.set({ url, name: 'planted', value: '1' });
           const removed = await chrome.cookies.remove({ url, name: 'made-up' });
           return [set ? 'set' : 'refused', removed ? 'removed' : 'refused'];`,
        ),
        ['refused', 'refused'],
      );
      // What it hears while the tab goes to the other site and changes its title there.
      await ask(
        panel,
        `globalThis.heard = [];
         chrome.tabs.onUpdated.addListener((_id, change, tab) => heard.push(JSON.stringify([change, tab])));
         chrome.cookies.onChanged.addListener((c) => heard.push(JSON.stringify(c)));`,
      );
      await page.evaluate('fetch("/")');
      check('it may send the tab to another site', await send(panel, `${at('other.test')}/`), `${at('other.test')}/`);
      await page.evaluate('void (document.title = "A new title on other.test")');
      await page.evaluate('fetch("/")');
      await sleep(800);
      check(
        'it hears of the cookies of its own site, that the tab changed, and nothing of where it went',
        await ask(
          panel,
          `return [heard.some((h) => h.includes('of-mine.test')), heard.some((h) => h.includes('"status":"complete"')), heard.filter((h) => h.includes('other.test'))];`,
        ),
        [true, true, []],
      );
      check('on another site it is told no address or title', await ask(panel, TABS), [[null, null]]);
      check(
        'a tab still on its way to its own site is not taken for that site',
        await ask(
          panel,
          `const [tab] = await chrome.tabs.query({ active: true });
           void chrome.tabs.update(tab.id, { url: ${JSON.stringify(`${at('mine.test')}/no-page`)} });
           await new Promise((done) => setTimeout(done, 700));
           await chrome.tabs.insertCSS(tab.id, { code: 'h1 { color: rgb(1, 2, 3) !important }' });
           const [now] = await chrome.tabs.query({ active: true });
           return [now.url ?? null, now.title ?? null];`,
        ),
        [null, null],
      );
      await sleep(2500);
      check(
        'and may not style another site',
        await page.evaluate(
          '[document.title, getComputedStyle(document.querySelector("h1")).color === "rgb(1, 2, 3)"]',
        ),
        ['A new title on other.test', false],
      );
      await shut(panel);

      panel = await openPanel(nothing);
      check(
        'an extension that asked for nothing is told nothing, and cannot guess at it',
        [
          await ask(panel, TABS),
          await ask(
            panel,
            `const count = async (q) => (await chrome.tabs.query(q)).length;
             return [await count({ url: 'http://other.test/*' }), await count({ title: 'A new title*' })];`,
          ),
        ],
        [[[null, null]], [0, 0]],
      );
      // The library's own way in takes the id of whoever it is said to be for.
      check(
        'nor can it ask or listen in the name of another',
        await ask(
          panel,
          `const heard = [];
           const as = (id, name, ...args) => electron.invokeExtension(id, name, {}, ...args).then((v) => (v === undefined ? 'refused' : 'answered'));
           electron.addExtensionListener(${JSON.stringify(oneSite.id)}, 'tabs.onUpdated', () => heard.push('other'));
           const [tab] = await chrome.tabs.query({ active: true });
           await chrome.tabs.update(tab.id, { muted: true });
           await chrome.tabs.update(tab.id, { muted: false });
           await new Promise((done) => setTimeout(done, 300));
           return [await as(chrome.runtime.id, 'permissions.getAll'), await as(${JSON.stringify(oneSite.id)}, 'permissions.getAll'), await as(${JSON.stringify(oneSite.id)}, 'commands.getAll'), heard];`,
        ),
        ['answered', 'refused', 'refused', []],
      );
      check('nor can it style the page', (await paint(panel)) === PAINTED, false);
      await shut(panel);

      panel = await openPanel(pressed);
      check(
        'one that asked for the tab in front is told that page when its button is pressed',
        await ask(panel, TABS),
        [[`${at('other.test')}/`, 'A new title on other.test']],
      );
      check('and may style it', await paint(panel), PAINTED);
      await send(panel, `${at('mine.test')}/`);
      check(
        'until the tab goes to another page',
        [await ask(panel, TABS), (await paint(panel)) === PAINTED],
        [[[null, null]], false],
      );
      await shut(panel);

      // Two extensions, one after the other in the same tab: the first asked to hear of every tab.
      const tabPage = async ({ id }, query) => {
        const url = `chrome-extension://${id}/panel.html?${query}`;
        await ask(
          panel,
          `const [tab] = await chrome.tabs.query({ active: true }); void chrome.tabs.update(tab.id, { url: 'panel.html?${query}' });`,
        );
        const view = await app.view((u) => u === url, 40);
        // DevTools names a page by where it is going, a moment before the browser is there and can find it by address.
        await until(
          () => ask(panel, 'return (await chrome.tabs.query({ active: true })).map((t) => t.status);'),
          (told) => told?.[0] === 'complete',
        );
        return view;
      };
      panel = await openPanel(sees);
      const first = await tabPage(sees, 'first');
      check('an address inside its own folder opens as its own page', !!first, true);
      await ask(first, 'chrome.tabs.onUpdated.addListener(() => undefined);');
      check(
        'an extension cannot open a page of another, nor an address wrapped so that it is not looked at',
        await ask(
          panel,
          `const [tab] = await chrome.tabs.query({ active: true });
           const to = async (url) => ((await chrome.tabs.update(tab.id, { url })) ? 'opened' : 'refused');
           return [await to('chrome-extension://${nothing.id}/panel.html'), await to([['data:text/html,made-up']]), await to([['http://other.test/']])];`,
        ),
        ['refused', 'refused', 'refused'],
      );
      await shut(panel);
      panel = await openPanel(nothing);
      const second = await tabPage(nothing, 'second');
      check(
        'an extension finds its own page by address, though it asked for nothing, and no other extension does',
        [
          await ask(
            panel,
            // (The page is there a moment before the tab is known to be on it.)
            `const at = async (path) => (await chrome.tabs.query({ url: chrome.runtime.getURL(path) })).map((t) => t.url);
             for (let n = 0; n < 40 && !(await at('panel.html?second')).length; n++) await new Promise((done) => setTimeout(done, 50));
             return [await at('panel.html?second'), await at('*'), await at('panel.html'), (await chrome.tabs.query({ url: 'chrome-extension://${sees.id}/*' })).length];`,
          ),
          await ask(second, 'return (await chrome.tabs.query({ url: "http://other.test/*" })).length;'),
        ],
        [
          [
            [`chrome-extension://${nothing.id}/panel.html?second`],
            [`chrome-extension://${nothing.id}/panel.html?second`],
            [],
            0,
          ],
          0,
        ],
      );
      check(
        'a page hears nothing of what the extension before it in the tab asked to hear',
        await ask(
          second,
          `const heard = [];
           chrome.tabs.onUpdated.addListener((_id, change, tab) => heard.push(JSON.stringify([change, tab])));
           await new Promise((done) => setTimeout(done, 300));
           document.title = 'A title of its own';
           await new Promise((done) => setTimeout(done, 500));
           return [heard.length > 0, heard.filter((h) => h.includes('A title of its own')).length];`,
        ),
        [true, 0],
      );
      check(
        'and no page is told of every extension’s button, or presses one, by naming no extension',
        await ask(
          panel,
          `const as = (name, ...args) => electron.invokeExtension('', name, {}, ...args).then((v) => (v === undefined ? 'refused' : 'answered'));
           return [await as('browserAction.getState'), await as('browserAction.activate', { eventType: 'click', extensionId: '${sees.id}', tabId: -1 })];`,
        ),
        ['refused', 'refused'],
      );
      await shut(panel);
    },
  );
  // An extension that shuts windows and tabs, opens its own panel, and talks to a program on the machine.
  const busy = visitor('Fixture that opens and shuts', {
    permissions: ['nativeMessaging'],
    options_page: 'panel.html?settings',
  });
  await scenario(
    'an extension that opens and shuts things',
    {
      url: `${places.origin}/`,
      seed: (data) => {
        const to = join(data, 'Extensions', busy.id, '1.0.0_0');
        mkdirSync(to, { recursive: true });
        copyFileSync(join(root, 'test/fixtures/extension-one-site/panel.html'), join(to, 'panel.html'));
        writeFileSync(join(to, 'manifest.json'), JSON.stringify(busy.manifest));
        // The program: says back what it was told, and how many bytes that was, with 300,000 letters after it.
        const program = join(data, 'made-up-program');
        writeFileSync(
          program,
          `#!${process.execPath}
process.stdin.once('data', (d) => {
  const said = JSON.parse(d.subarray(4, 4 + d.readUInt32LE(0)).toString());
  const answer = Buffer.from(JSON.stringify({ said, pad: 'é'.repeat(300000) }));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(answer.length);
  process.stdout.write(Buffer.concat([length, answer]));
});
`,
          { mode: 0o755 },
        );
        mkdirSync(join(data, 'NativeMessagingHosts'), { recursive: true });
        writeFileSync(
          join(data, 'NativeMessagingHosts/made.up.json'),
          JSON.stringify({
            name: 'made.up',
            description: 'made up',
            path: program,
            type: 'stdio',
            allowed_origins: [`chrome-extension://${busy.id}/`],
          }),
        );
      },
    },
    async (app) => {
      const started = Date.now();
      const page = await app.page(places.origin);
      const chrome = await app.chrome();
      const own = `chrome-extension://${busy.id}/panel.html`;
      const ask = (view, code) => view.evaluate(`(async () => { ${code} })()`);
      const openPanel = async (from) => {
        await from.press('ContextMenu', 600);
        for (let i = 0; i < 40 && !(await chrome.focused())?.startsWith('menu-extension-'); i++)
          await chrome.press('ArrowDown', 80);
        await chrome.press('Enter', 600);
        return app.view((u) => u === own, 40);
      };
      const panelThere = () => app.view((u) => u === own, 1).then(Boolean);
      const gone = () => until(panelThere, (v) => !v, 20);

      let panel = await openPanel(page);
      if (process.platform !== 'win32')
        check(
          'a long answer from a program on this machine arrives whole, and so do accented letters both ways',
          await ask(
            panel,
            `const answer = await chrome.runtime.sendNativeMessage('made.up', { word: 'pässwörd€' });
             return [answer?.said?.word, answer?.pad?.length, answer?.pad?.replaceAll('é', '')];`,
          ),
          ['pässwörd€', 300000, ''],
        );
      check(
        'an extension that shuts its window shuts its panel, and the browser goes on',
        [
          await Promise.race([
            ask(panel, 'const w = await chrome.windows.getCurrent(); void chrome.windows.remove(w.id);').then(
              () => 'asked',
              () => 'asked',
            ),
            sleep(1500).then(() => 'asked'),
          ]),
          await gone(),
          await page.evaluate('document.visibilityState'),
        ],
        ['asked', false, 'visible'],
      );
      panel = await openPanel(page);
      const first = await ask(panel, 'const [tab] = await chrome.tabs.query({ active: true }); return tab.id;');
      await ask(panel, `void chrome.tabs.update(${first}, { url: 'panel.html?in-a-tab' });`);
      const inTab = await app.view((u) => u === `${own}?in-a-tab`, 40);
      await Promise.race([panel.press('Escape', 600).catch(() => undefined), sleep(1500)]);
      check('Back shuts the panel', await gone(), false);
      const starting = Date.now() - started < 15000;
      if (starting) {
        await ask(inTab, 'void chrome.runtime.openOptionsPage(); void chrome.action.openPopup();');
        await sleep(1000);
        check(
          'just after the start an extension opens neither its settings nor its panel by itself',
          [await inTab.evaluate('location.search'), await panelThere()],
          ['?in-a-tab', false],
        );
      }
      await sleep(Math.max(0, 24000 - (Date.now() - started)));
      await ask(
        inTab,
        `await chrome.action.setPopup({ popup: ${JSON.stringify(`${places.origin}/login`)} });
         await chrome.action.openPopup();`,
      );
      panel = await app.view((u) => u === own, 40);
      check(
        'later it may open its panel, which is always a page of its own, beside the page like any other',
        [!!panel, await app.view((u) => u.endsWith('/login'), 1).then(Boolean)],
        [true, false],
      );
      await panel.press('ArrowDown', 400);
      check('the remote works it', await panel.focused(), 'only');
      await Promise.race([panel.press('Escape', 600).catch(() => undefined), sleep(1500)]);
      check('and Back shuts it', await gone(), false);

      // Two tabs: it closes the one behind, then asks to close the only one left.
      const ctrl = async (view, letter) => {
        const key = letter.toUpperCase().charCodeAt(0);
        await view.keyDown(letter, {
          code: `Key${letter.toUpperCase()}`,
          windowsVirtualKeyCode: key,
          nativeVirtualKeyCode: key,
          modifiers: 2,
        });
        await view.keyUp(letter);
        await sleep(800);
      };
      await ctrl(inTab, 't');
      await ctrl(chrome, 'l');
      await chrome.press('Escape', 200);
      await chrome.type(places.origin.replace('http://', ''));
      await chrome.press('Enter', 500);
      const second = await app.page(places.origin);
      await until(
        () => second.evaluate('document.visibilityState'),
        (v) => v === 'visible',
      );
      await sleep(600);
      panel = await openPanel(second);
      const count = 'return (await chrome.tabs.query({})).length;';
      const before = await ask(panel, count);
      await ask(panel, `void chrome.tabs.remove(${first});`);
      check(
        'a tab it closes is closed, and the one in front stays',
        [
          before,
          await until(
            () => ask(panel, count),
            (v) => v === 1,
            20,
          ),
          await until(
            () => app.view((u) => u.includes('in-a-tab'), 1).then(Boolean),
            (v) => !v,
            20,
          ),
          await second.evaluate('document.visibilityState'),
        ],
        [2, 1, false, 'visible'],
      );
      // The panel goes with it, so the page that asked may never answer.
      await Promise.race([
        ask(panel, 'const [tab] = await chrome.tabs.query({}); void chrome.tabs.remove(tab.id);').catch(
          () => undefined,
        ),
        sleep(1500),
      ]);
      check(
        'the only tab stays, behind Home',
        [
          await until(
            () => chrome.evaluate('!!document.getElementById("home")'),
            (v) => v,
            20,
          ),
          await chrome.evaluate('!!document.getElementById("resume")'),
        ],
        [true, true],
      );
    },
  );
  places.close();

  await scenario(
    'an extension',
    {
      url: `${site.origin}/home.html`,
      seed: (data) => {
        const to = join(data, 'Extensions', fixtureExtensionId, '1.0.0_0');
        mkdirSync(to, { recursive: true });
        for (const f of ['mark.js', 'options.html', 'panel.html', 'panel.js', 'rules.json', 'rules-off.json'])
          copyFileSync(join(root, 'test/fixtures/extension', f), join(to, f));
        writeFileSync(
          join(to, 'manifest.json'),
          JSON.stringify({
            ...JSON.parse(readFileSync(join(root, 'test/fixtures/extension/manifest.json'), 'utf8')),
            key: fixtureKey.toString('base64'),
          }),
        );
      },
    },
    async (app) => {
      const page = await app.page(site.origin);
      const chrome = await app.chrome();
      const reach = async (id) => {
        for (let i = 0; i < 30 && (await chrome.focused()) !== id; i++) await chrome.press('ArrowDown');
        return chrome.focused();
      };
      await sleep(1200);
      check(
        'an installed extension runs on the pages that are opened',
        await until(
          () => page.evaluate('document.documentElement.getAttribute("data-fixture-extension")'),
          (v) => v === 'ran',
          30,
        ),
        'ran',
      );
      // Its rules: the engine keeps them and does nothing with them, so Crumpet Browser refuses what they say to block.
      const fetched = (path) =>
        page.evaluate(`fetch(${JSON.stringify(path)}).then((r) => 'answered ' + r.status, () => 'refused')`);
      check(
        'a shipped rule that blocks is acted on; one that redirects is not, for an extension with no access to sites',
        [
          await until(
            () => fetched('/refused-by-shipped-rule'),
            (v) => v === 'refused',
            30,
          ),
          await fetched('/home.html'),
          await fetched('/would-be-redirected'),
          await fetched('/refused-only-when-switched-on'),
        ],
        ['refused', 'answered 200', 'answered 404', 'answered 404'],
      );
      // Its own pages are for it and for the person, however a website tries to get there.
      const settingsPage = `chrome-extension://${fixtureExtensionId}/options.html?from=a-website`;
      await page.evaluate(`void window.open(${JSON.stringify(settingsPage)})`);
      await sleep(800);
      await page.evaluate(`void (location.href = ${JSON.stringify(settingsPage)})`);
      // Longer than a page that could not be reached is left before it is tried again.
      await sleep(7000);
      check(
        'a website cannot open a page of an extension',
        [
          await app.view((u) => u.includes('from=a-website') && u.startsWith('chrome-extension:'), 1).then(Boolean),
          await page.evaluate('location.pathname'),
        ],
        [false, '/home.html'],
      );
      // Its toolbar button is a row of the menu; its panel opens beside the page, which stays the tab in front.
      await page.press('ContextMenu', 500);
      await reach('menu-extension-0');
      check(
        'the menu lists the extension’s toolbar button',
        await chrome.evaluate('document.getElementById("menu-extension-0")?.textContent ?? null'),
        'Crumpet Browser fixture extensionExtension',
      );
      await chrome.press('Enter', 600);
      const panelView = () => app.view((u) => u.startsWith('chrome-extension://') && u.endsWith('/panel.html'), 40);
      let panel = await panelView();
      check(
        'choosing it opens the extension’s panel, and the page is still shown beside it',
        [!!panel, await page.evaluate('document.visibilityState')],
        [true, 'visible'],
      );
      check(
        'the panel is told the page’s tab is the one in front, not itself',
        await until(
          () => panel.evaluate('document.getElementById("tab").textContent'),
          (v) => /^front tab \d+$/.test(v),
          30,
        ).then((v) => String(v).replace(/ \d+$/, '')),
        'front tab',
      );
      await panel.press('ArrowDown', 400);
      check('the arrows move on the panel', await panel.focused(), 'mark');
      await panel.press('Enter', 600);
      check(
        'and what the panel does, it does to the page',
        await until(
          () => page.evaluate('document.documentElement.getAttribute("data-fixture-panel")'),
          (v) => v === 'marked',
          30,
        ),
        'marked',
      );
      // The panel's view goes as the key is dealt with, so the press may never be answered.
      await Promise.race([panel.press('Escape', 600).catch(() => undefined), sleep(1500)]);
      await page.press('ArrowDown', 400);
      check(
        'Back shuts the panel, and the keys are the page’s again',
        [await app.view((u) => u.endsWith('/panel.html'), 3).catch(() => null), (await page.focused()) !== null],
        [null, true],
      );
      await page.press('ContextMenu', 500);
      await reach('menu-extension-0');
      await chrome.press('Enter', 600);
      panel = await panelView();
      await panel.press('ArrowDown', 300);
      await panel.press('ArrowDown', 300);
      check('the panel opens again', await panel.focused(), 'shut');
      await Promise.race([panel.press('Enter', 800).catch(() => undefined), sleep(1500)]);
      await page.press('ArrowDown', 400);
      check(
        'a panel that shuts itself leaves the page in front',
        [
          await app.view((u) => u.endsWith('/panel.html'), 3).catch(() => null),
          await page.evaluate('document.visibilityState'),
        ],
        [null, 'visible'],
      );
      check(
        "a page that is not an extension's page in the store is not offered one",
        (await page.press('ContextMenu', 500),
        await siteMenu(chrome),
        await chrome.evaluate('document.getElementById("menu-add-extension")')),
        null,
      );
      await chrome.press('Escape', 300);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      check(
        'Settings counts the extensions',
        await chrome.evaluate(
          '(document.getElementById("settings-extensions")?.ariaLabel ?? document.getElementById("settings-extensions")?.textContent)',
        ),
        'Extensions (1)',
      );
      await reach('settings-extensions');
      await chrome.press('Enter', 400);
      const listed = await chrome.evaluate(
        '[...document.querySelectorAll("#panel button")].map((b) => b.ariaLabel ?? b.textContent)',
      );
      check('and lists each with a way to open it and to remove it', listed.slice(0, 3), [
        'Open the Chrome Web Store',
        'Open "Crumpet Browser fixture extension"',
        'Remove "Crumpet Browser fixture extension"',
      ]);
      await reach('ext-open-0');
      await chrome.press('Enter', 1200);
      const own = await app.view((u) => u.startsWith('chrome-extension://') && u.endsWith('/options.html'), 40);
      check(
        '"Open" shows the extension\'s own page in the tab',
        own && (await own.evaluate('document.title')),
        'Fixture extension settings',
      );
      if (!own) return;
      await sleep(600);
      // Extensions written for `browser` rather than `chrome` must find the same interfaces under both names.
      check(
        'its page finds under "browser" what it finds under "chrome"',
        await own.evaluate(
          'typeof browser === "object" && typeof chrome.windows === "object" ? browser.windows === chrome.windows && browser.tabs === chrome.tabs : "one of the two is missing"',
        ),
        true,
      );
      // A rule added while running, and a shipped list switched on: the extension's own page reports them (its
      // worker would too, but in a scripted run without the engine's sandbox a worker has no way to).
      await own.evaluate(
        `chrome.declarativeNetRequest.updateDynamicRules({ addRules: [{ id: 7, priority: 1, action: { type: 'block' }, condition: { urlFilter: '/refused-by-added-rule', resourceTypes: ['xmlhttprequest'] } }] }).then(() => chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: ['off'] }))`,
      );
      const fromOwn = (path) =>
        own.evaluate(
          `fetch(${JSON.stringify(site.origin)} + ${JSON.stringify(path)}, { mode: 'no-cors' }).then(() => 'answered', () => 'refused')`,
        );
      check(
        'a rule the extension adds while running is acted on, and so is a shipped list it switches on',
        [
          await until(
            () => fromOwn('/refused-by-added-rule'),
            (v) => v === 'refused',
            30,
          ),
          await until(
            () => fromOwn('/refused-only-when-switched-on'),
            (v) => v === 'refused',
            30,
          ),
          await fromOwn('/home.html'),
        ],
        ['refused', 'refused', 'answered'],
      );
      // What it adds to the right-click menu of a page is a row of the menu's page about the site; a notice it
      // puts up is said in Crumpet Browser's own notice.
      await own.evaluate(
        `(chrome.contextMenus.onClicked.addListener((info) => { document.title = 'entry chosen: ' + info.menuItemId; }), chrome.contextMenus.create({ id: 'made-up', title: 'Made-up entry', contexts: ['page'] }), chrome.contextMenus.create({ id: 'for-links', title: 'Only for links', contexts: ['link'] }), 1)`,
      );
      await sleep(500);
      await own.press('ContextMenu', 500);
      await siteMenu(chrome);
      check(
        'the extension’s entry for a page is in the menu; its entry for links is not',
        await chrome.evaluate(
          '[...document.querySelectorAll("[id^=menu-extension-entry-]")].map((b) => b.textContent)',
        ),
        ['Made-up entryCrumpet Browser fixture extension'],
      );
      await reach('menu-extension-entry-0');
      await chrome.press('Enter', 600);
      check(
        'choosing it tells the extension',
        await until(
          () => own.evaluate('document.title'),
          (v) => v.startsWith('entry chosen'),
          20,
        ),
        'entry chosen: made-up',
      );
      await own.evaluate(
        `chrome.notifications.create('made-up', { type: 'basic', iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', title: 'Made-up notice', message: 'Something happened' })`,
      );
      check(
        'a notice the extension puts up is shown as Crumpet Browser’s own',
        await until(
          () => own.toastText(),
          (v) => !!v,
          20,
        ),
        'Crumpet Browser fixture extension: Made-up notice: Something happened',
      );
      // The fixture extension asks for nothing to do with pages or cookies: it gets no cookies, and is not told which pages are open.
      check(
        'an extension that did not ask for cookies cannot read them',
        // The library turns a refusal into an empty answer.
        await own.evaluate('chrome.cookies.getAll({}).then((c) => (Array.isArray(c) ? "read" : "refused"))'),
        'refused',
      );
      check(
        'nor is it told the addresses or titles of the pages open',
        await own.evaluate(
          'chrome.tabs.query({}).then((t) => [t.length > 0, t.some((x) => "url" in x || "title" in x)], () => "refused")',
        ),
        [true, false],
      );
      check(
        'nor can it send a tab to an address the person could not open',
        [
          await own.evaluate(
            'chrome.tabs.update({ url: "data:text/html,hello" }).then((t) => (t ? "opened" : "refused"))',
          ),
          // The tab still shows the extension's own page.
          await own.evaluate('location.protocol').catch(() => 'gone'),
        ],
        ['refused', 'chrome-extension:'],
      );
      await own.press('ArrowRight', 300);
      await own.press('ArrowRight', 300);
      check(
        'and the arrows move on it as on any page',
        await own.evaluate('document.querySelector("[data-longboard-focus]")?.id ?? null'),
        'two',
      );
      await own.press('ContextMenu', 500);
      await reach('menu-settings');
      await chrome.press('Enter', 400);
      await reach('settings-extensions');
      await chrome.press('Enter', 400);
      await reach('ext-remove-0');
      await chrome.press('Enter', 300);
      check(
        'removing asks for a second press',
        await chrome.evaluate(
          '(document.getElementById("ext-remove-0")?.ariaLabel ?? document.getElementById("ext-remove-0")?.textContent)',
        ),
        'Press again to remove "Crumpet Browser fixture extension"',
      );
      await chrome.press('Enter', 900);
      check(
        'and then it is gone, from Settings and from disk',
        [
          await until(
            () => chrome.evaluate('document.querySelector("#panel")?.textContent.includes("None are installed.")'),
            (v) => v === true,
            30,
          ),
          existsSync(join(app.userData, 'Extensions', fixtureExtensionId)),
        ],
        [true, false],
      );
    },
  );
}
