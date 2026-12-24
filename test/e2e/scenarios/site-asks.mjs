// What a page asks for or does beside showing itself: a new window, a certificate, a name and password, to be kept
// open, to be answered; a page that stops working; and what is left behind of a private tab and after clearing.
// All sites here are made up, under names that lead to this machine.
import { execFileSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, launch, sleep, until } from '../harness.mjs';
import { scenario } from './setup.mjs';

const names = '--host-resolver-rules=MAP *.test 127.0.0.1';
const html = (res, body, headers = {}) =>
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...headers }).end(`<!doctype html>${body}`);

/** A made-up web server for every `.test` name. `asked` is what it was asked for, in order. */
async function serve(answer) {
  const asked = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('latin1');
    req.on('data', (more) => (body += more));
    req.on('end', () => {
      const one = {
        name: req.headers.host.split(':')[0],
        path: req.url,
        method: req.method,
        headers: req.headers,
        body,
      };
      asked.push(one);
      answer(one, res);
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return {
    asked,
    at: (name, path = '/') => `http://${name}.test:${port}${path}`,
    close: () => (server.closeAllConnections(), server.close()),
  };
}

const heading = (chrome) =>
  chrome.evaluate(
    'document.visibilityState === "visible" ? (document.querySelector("#panel h1")?.textContent ?? null) : null',
  );
const words = (chrome) => chrome.evaluate('document.getElementById("panel")?.textContent ?? ""');
/** Presses something on one of Crumpet Browser's own screens, as OK on it does. */
const choose = (chrome, id) => chrome.evaluate(`document.getElementById(${JSON.stringify(id)}).click(); 0`);
const json = (app, file) => {
  try {
    return JSON.parse(readFileSync(join(app.userData, file), 'utf8'));
  } catch {
    return null;
  }
};
/** Opens a page of Settings and presses one of its rows, twice when it asks to be pressed again. */
async function inSettings(app, page, id, twice = false) {
  const chrome = await app.chrome();
  await choose(chrome, 'menu-settings');
  await until(
    () => heading(chrome),
    (t) => t === 'Settings',
  );
  await choose(chrome, `settings-${page}`);
  await until(() => chrome.evaluate(`!!document.getElementById(${JSON.stringify(id)})`), Boolean);
  await choose(chrome, id);
  if (twice) await choose(chrome, id);
  await sleep(600);
}

/** The program itself, asked over its own inspector: for what cannot be seen on screen. Only from source. */
async function asker(app) {
  const at = /ws:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]+/.exec(
    await until(
      () => app.log,
      (log) => /Debugger listening on ws:/.test(log),
      80,
    ),
  )[0];
  const socket = new WebSocket(at);
  await new Promise((done, failed) => ((socket.onopen = done), (socket.onerror = failed)));
  let id = 0;
  return (expression) =>
    new Promise((done, failed) => {
      const mine = ++id;
      const hear = (m) => {
        const said = JSON.parse(m.data);
        if (said.id !== mine) return;
        socket.removeEventListener('message', hear);
        if (said.result.exceptionDetails) failed(new Error(said.result.exceptionDetails.exception?.description));
        else done(said.result.result.value);
      };
      socket.addEventListener('message', hear);
      const code = `((e) => ${expression})(process.mainModule.require('electron'))`;
      socket.send(
        JSON.stringify({
          id: mine,
          method: 'Runtime.evaluate',
          params: { expression: code, returnByValue: true, awaitPromise: true },
        }),
      );
    });
}

/** Runs this file's scenarios, one after another. */
export default async function run() {
  // ---- A page that stops working ----
  const plain = await serve(({ path }, res) =>
    html(
      res,
      `<title>${path}</title><h1>Page ${path}</h1><a href="#x" id="one">one</a><a href="/two" id="two">two</a>`,
    ),
  );
  await scenario('a page that stops working', { url: plain.at('site', '/first'), args: [names] }, async (app) => {
    const page = await app.page(plain.at('site'));
    const chrome = await app.chrome();
    await sleep(800);
    void page.cdp.send('Page.crash').catch(() => undefined);
    const notice = await app.page('data:', 40);
    check(
      'gives way to a notice that says so',
      await until(() => notice?.evaluate('document.querySelector("h1").textContent'), Boolean),
      'This page stopped working',
    );
    await sleep(600);
    await notice.press('ContextMenu', 600);
    check('and the menu opens as on any page', await chrome.evaluate('document.visibilityState'), 'visible');
    await chrome.press('Escape', 500);
    await app.again([`--url=${plain.at('other', '/asked')}`]);
    check('an address asked for from outside opens', Boolean(await app.page(plain.at('other', '/asked'), 40)), true);
    const later = await app.page(plain.at('other', '/asked'));
    await sleep(500);
    void later.cdp.send('Page.crash').catch(() => undefined);
    const again = await app.page('data:', 40);
    await sleep(600);
    const before = plain.asked.length;
    await again.press('ArrowDown');
    await again.press('Enter', 800);
    check(
      '"Try again" loads the page again',
      [Boolean(await app.page(plain.at('other', '/asked'), 40)), plain.asked.length - before >= 1],
      [true, true],
    );

    // One that goes while another tab is in front.
    const behind = await app.page(plain.at('other', '/asked'));
    await sleep(500);
    await behind.press('ContextMenu', 500);
    await choose(chrome, 'menu-tabs');
    await sleep(400);
    await choose(chrome, 'tab-new');
    await sleep(500);
    void behind.cdp.send('Page.crash').catch(() => undefined);
    await sleep(800);
    await chrome.press('ContextMenu', 500);
    await choose(chrome, 'menu-tabs');
    await sleep(400);
    await chrome.evaluate(
      '[...document.querySelectorAll("#panel button")].find((b) => b.textContent.includes("other.test")).click(); 0',
    );
    const back = await app.frontPage(plain.at('other', '/asked'));
    check(
      'a page that stopped working behind another is loaded again when it is chosen',
      await until(() => back?.evaluate('document.title'), Boolean),
      '/asked',
    );
  });

  // ---- A page that asks to be kept ----
  const kept = await serve(({ path }, res) =>
    html(
      res,
      path === '/editor'
        ? '<title>Editor</title><h1>A made-up editor</h1><button id="b">Type</button><script>addEventListener("beforeunload", (e) => { e.preventDefault(); e.returnValue = "stay"; })</script>'
        : `<title>${path}</title><h1>Page</h1>`,
    ),
  );
  const salt = 'ab'.repeat(16);
  await scenario(
    'a page that asks to be kept is left all the same',
    {
      args: [names],
      seed: (data) => {
        const hash = scryptSync('1234', Buffer.from(salt, 'hex'), 32).toString('hex');
        writeFileSync(join(data, 'lock.json'), JSON.stringify({ salt, hash, homeOnly: true }));
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(800);
      const pin = async () => {
        await until(
          () => heading(chrome),
          (t) => t === 'PIN',
        );
        for (const digit of '1234') await choose(chrome, `pin-${digit}`);
        await sleep(300);
      };
      await app.again([`--url=${kept.at('site', '/editor')}`]);
      await pin();
      const page = await app.page(kept.at('site', '/editor'));
      await until(
        () => page.evaluate('document.title'),
        (t) => t === 'Editor',
      );
      await sleep(600);
      const press = async () => {
        await page.press('ArrowDown');
        await page.press('Enter', 400);
      };
      await press();
      const count = () => kept.asked.filter((a) => a.path === '/editor').length;
      const before = count();
      await page.press('ContextMenu', 500);
      await choose(chrome, 'menu-reload');
      check('Reload loads it again', await until(count, (n) => n > before, 40), before + 1);
      await sleep(900);
      await press();
      await app.again([`--url=${kept.at('elsewhere', '/there')}`]);
      check(
        'another address opens',
        await until(
          () => page.evaluate('document.title'),
          (t) => t === '/there',
        ),
        '/there',
      );
      await app.again([`--url=${kept.at('site', '/editor')}`]);
      await until(
        () => page.evaluate('document.title'),
        (t) => t === 'Editor',
      );
      await sleep(900);
      await press();
      await page.press('ContextMenu', 500);
      await choose(chrome, 'menu-lock');
      check(
        '"Lock again" does not leave it open',
        await until(
          () => page.evaluate('document.querySelector("h1").textContent'),
          (t) => /blocked/.test(t),
        ),
        'This page was blocked',
      );
    },
  );

  // ---- What a page opens in a new window ----
  const windows = await serve(({ name, path, method, headers, body }, res) => {
    if (path === '/set')
      return html(res, '<title>set</title>', { 'set-cookie': ['strict=1; SameSite=Strict', 'lax=1; SameSite=Lax'] });
    if (path === '/advert')
      return html(
        res,
        `<meta name="referrer" content="no-referrer">an advertisement<script>setTimeout(() => window.open('${windows.at('lookalike', '/fake')}'), 1500)</script>`,
      );
    if (path === '/with-advert')
      return html(
        res,
        `<title>Honest</title><h1>An honest page</h1><button id="b">Press</button><iframe sandbox="allow-scripts allow-popups" src="${windows.at('ads', '/advert')}"></iframe>`,
      );
    if (path === '/opens')
      return html(
        res,
        `<title>Opens</title><a id="link" target="_blank" href="${windows.at('shop', '/linked')}">a link</a>
<form method="post" target="_blank" action="/sent"><input name="name" value="Ann &amp; Lée"><p><input type="file" name="photo"></p><p><button id="send">Send</button></p></form>
<form method="post" target="_blank" action="${windows.at('shop', '/sent')}" enctype="multipart/form-data"><input name="na&quot;me" value="two\nlines é"><p><input type="file" name="photo"></p><p><button id="parts">Send in parts</button></p></form>`,
      );
    return html(res, `<title>${path}</title><h1>${name} ${method} ${headers.cookie ?? ''} ${body.length}</h1>`);
  });
  await scenario(
    'what a page opens in a new window',
    { url: windows.at('shop', '/set'), args: [names] },
    async (app) => {
      const page = await app.page(windows.at('shop'));
      const chrome = await app.chrome();
      const last = (path) => windows.asked.filter((a) => a.path === path).at(-1);
      const arrive = (path) =>
        until(
          () => page.evaluate('location.pathname'),
          (p) => p === path,
          60,
        );
      const start = async (path) => {
        await app.again([`--url=${windows.at('site', path)}`]);
        await arrive(path);
        await sleep(1000);
      };
      const press = async (id) => {
        await page.evaluate(`document.getElementById('${id}').focus(); 0`);
        for (let i = 0; i < 8 && (await page.focused()) !== id; i++) await page.press('ArrowDown');
        await page.press('Enter', 300);
      };
      await sleep(800);

      await start('/opens');
      await press('link');
      await arrive('/linked');
      check(
        'a link opens in place of the page, and the site is told where from and given the cookies a link brings',
        [last('/linked')?.headers.cookie, last('/linked')?.headers.referer],
        ['lax=1', windows.at('site')],
      );
      await page.press('Escape', 900);
      check('and Back comes back', await page.evaluate('location.pathname'), '/opens');

      await sleep(600);
      await press('send');
      await arrive('/sent');
      check(
        'a form arrives with everything in it',
        [last('/sent')?.method, last('/sent')?.headers['content-type'], last('/sent')?.body],
        ['POST', 'application/x-www-form-urlencoded', 'name=Ann+%26+L%C3%A9e&photo='],
      );
      check('and says which site it is from', last('/sent')?.headers.origin, windows.at('site').slice(0, -1));

      await start('/opens');
      await press('parts');
      await until(
        () => last('/sent')?.name,
        (n) => n === 'shop.test',
      );
      const parts = last('/sent');
      const mark = /boundary=(.+)/.exec(parts?.headers['content-type'] ?? '')?.[1];
      check(
        'one sent in parts too, to another site, which is not given its strictest cookies',
        [parts?.headers.cookie, parts?.body.split(`--${mark}`).map((p) => p.replace(/\r\n/g, '|'))],
        [
          undefined,
          [
            '',
            '|Content-Disposition: form-data; name="na%22me"||twolines \u00c3\u00a9|',
            '|Content-Disposition: form-data; name="photo"; filename=""|Content-Type: application/octet-stream|||',
            '--|',
          ],
        ],
      );

      // With no press.
      await start('/opens');
      await page.evaluate(`window.open('${windows.at('shop', '/unasked')}'); 0`);
      check(
        'another site opened with no press is asked about',
        await until(() => heading(chrome), Boolean),
        'Open this site?',
      );
      check('naming both', (await words(chrome)).includes('site.test wants to open shop.test.'), true);
      check('with the highlight on staying', await chrome.focused(), 'prompt-deny');
      await chrome.press('Enter', 500);
      check('and Stay here stays', [await page.evaluate('location.pathname'), last('/unasked')], ['/opens', undefined]);
      await page.evaluate(`window.open('${windows.at('shop', '/unasked')}'); 0`);
      await sleep(700);
      check('it is not asked again on that page', await heading(chrome), null);

      // An advertisement that hides who it is.
      await start('/with-advert');
      check(
        "an advertisement's frame does not open a page by itself",
        await until(() => heading(chrome), Boolean, 40),
        'Open this site?',
      );
      check('the site stays until the person says', await page.evaluate('location.pathname'), '/with-advert');
      await sleep(700);
      await choose(chrome, 'prompt-allow');
      await arrive('/fake');
      check('and opens on a yes', await page.evaluate('location.hostname'), 'lookalike.test');
    },
  );

  // ---- A frame sent on to a listed site ----
  const listed = await serve(({ path }, res) => {
    if (path === '/list.txt') return res.writeHead(200, { 'content-type': 'text/plain' }).end('||listed.test^\n');
    if (path === '/hop') return res.writeHead(302, { location: listed.at('listed', '/bad') }).end();
    if (path === '/page') return html(res, `<title>Page</title><iframe src="${listed.at('ads', '/hop')}"></iframe>`);
    return html(res, path);
  });
  await scenario(
    'a frame sent on to a listed site',
    { args: [names, `--harmful=${listed.at('lists', '/list.txt')}`] },
    async (app) => {
      await until(
        () => app.log,
        (log) => /harmful sites/.test(log),
        60,
      );
      await sleep(800);
      await app.again([`--url=${listed.at('site', '/page')}`]);
      await app.page(listed.at('site', '/page'));
      await until(() => listed.asked.some((a) => a.path === '/hop'), Boolean);
      await sleep(800);
      check(
        'is kept from it',
        [
          listed.asked.some((a) => a.path === '/bad'),
          app.log.includes('a frame was kept from a listed site: listed.test'),
        ],
        [false, true],
      );
    },
  );

  // ---- The web's plain sign-in ----
  const router = await serve(({ headers, path }, res) => {
    if (path === '/page')
      return html(res, `<title>Page</title><h1>x</h1><img src="${router.at('elsewhere', '/picture')}">`);
    if (headers.authorization === `Basic ${Buffer.from('ann:made up').toString('base64')}`)
      return html(res, '<title>Router</title><h1>Welcome</h1>');
    return res
      .writeHead(401, { 'www-authenticate': 'Basic realm="made up"', 'content-type': 'text/html' })
      .end('<title>No</title><h1>401</h1>');
  });
  await scenario('a site that asks for a name and password in the plain way', { args: [names] }, async (app) => {
    const chrome = await app.chrome();
    await sleep(800);
    const enter = async (name, password) => {
      await chrome.evaluate('document.getElementById("login-user").focus(); 0');
      await chrome.type(name);
      await chrome.press('Enter', 400);
      check(
        'Enter after the name goes to the password, which is not shown',
        await chrome.evaluate('[document.activeElement.id, document.activeElement.type]'),
        ['login-password', 'password'],
      );
      await chrome.type(password);
      await chrome.press('Enter', 700);
    };
    await app.again([`--url=${router.at('router')}`]);
    check('is asked for on a screen of its own', await until(() => heading(chrome), Boolean, 60), 'Sign in');
    const said = await words(chrome);
    check(
      'which says who asks, and that it is not private',
      [said.includes('asks for a name and password.'), said.includes('not sent privately')],
      [true, true],
    );
    await enter('ann', 'wrong');
    check(
      'a wrong one is asked for again, and says so',
      await until(
        () => words(chrome),
        (t) => t.includes('did not take'),
        40,
      ).then((t) => t.includes('did not take')),
      true,
    );
    check(
      'with nothing left in the fields',
      await chrome.evaluate(
        '[document.getElementById("login-user").value, document.getElementById("login-password").value]',
      ),
      ['', ''],
    );
    await enter('ann', 'made up');
    const page = await app.page(router.at('router'));
    check(
      'the right one opens the page',
      await until(
        () => page.evaluate('document.title'),
        (t) => t === 'Router',
      ),
      'Router',
    );
    check('nothing of it is in the log', /made up|wrong/.test(app.log), false);

    await app.again([`--url=${router.at('second')}`]);
    await until(() => heading(chrome), Boolean, 60);
    await chrome.press('Escape', 700);
    check('Back is a no, and shows what the site then says', await page.evaluate('document.title'), 'No');
    await app.again([`--url=${router.at('site', '/page')}`]);
    await until(() => router.asked.some((a) => a.path === '/picture'), Boolean);
    await sleep(600);
    check("another site's picture cannot ask", await heading(chrome), null);
  });

  // The same from a page that is open already, which asks again and again by itself.
  const insists = await serve(({ path }, res) => {
    if (path === '/again')
      return html(
        res,
        `<title>Again</title><h1>x</h1><a href="/secret" id="in">in</a>
         <script>setInterval(() => fetch('/part').catch(() => 0), 300)</script>`,
      );
    return res
      .writeHead(401, { 'www-authenticate': 'Basic realm="made up"', 'content-type': 'text/html' })
      .end(
        `<title>No</title><h1>401</h1>${path === '/reloads' ? '<script>setTimeout(() => location.reload(), 400)</script>' : ''}`,
      );
  });
  await scenario('a page that keeps asking for a name and password', { args: [names] }, async (app) => {
    const chrome = await app.chrome();
    await sleep(800);
    const partsUntilMore = async () => {
      const before = insists.asked.length;
      await until(
        () => insists.asked.length,
        (n) => n > before + 3,
        60,
      );
      await sleep(300);
    };
    await app.again([`--url=${insists.at('asker', '/again')}`]);
    check('what it fetches from its own site may ask', await until(() => heading(chrome), Boolean, 60), 'Sign in');
    await chrome.press('Escape', 300);
    await partsUntilMore();
    check('after a no it does not ask again by itself', await heading(chrome), null);
    const page = await app.page(insists.at('asker'));
    await page.press('ContextMenu', 600);
    await partsUntilMore();
    check('nor over the menu', await heading(chrome), 'Menu');
    await chrome.press('Escape', 500);
    await page.evaluate('document.getElementById("in").focus(); 0');
    for (let i = 0; i < 6 && (await page.focused()) !== 'in'; i++) await page.press('ArrowDown', 200);
    await page.press('Enter', 600);
    check('a page the person goes on to asks', await until(() => heading(chrome), Boolean, 60), 'Sign in');
    await chrome.press('Escape', 500);

    await app.again([`--url=${insists.at('loads', '/reloads')}`]);
    check('a page of a site that wants one first asks', await until(() => heading(chrome), Boolean, 60), 'Sign in');
    await chrome.press('Escape', 300);
    await partsUntilMore();
    check('and does not ask again by loading itself again', await heading(chrome), null);
    await app.again([`--url=${insists.at('loads', '/reloads')}`]);
    check('opened again by the person, it does', await until(() => heading(chrome), Boolean, 60), 'Sign in');
    await chrome.press('Escape', 300);
  });

  // ---- A certificate that says who the person is ----
  await scenario(
    'a site that asks for a certificate',
    {
      prepare: async () => {
        if (process.platform !== 'linux') return null;
        const home = mkdtempSync(join(tmpdir(), 'longboard-cert-'));
        const store = join(home, '.pki/nssdb');
        const run = (program, ...args) => execFileSync(program, args, { cwd: home, stdio: 'ignore' });
        try {
          mkdirSync(store, { recursive: true });
          const names = [
            ['ca', '/CN=Made Up Authority'],
            ['ann', '/CN=Made Up Person'],
            ['site', '/CN=work.test'],
          ];
          for (const [who, name] of names)
            run(
              'openssl',
              'req',
              '-newkey',
              'rsa:2048',
              '-nodes',
              '-keyout',
              `${who}.key`,
              '-out',
              `${who}.req`,
              '-subj',
              name,
            );
          writeFileSync(join(home, 'ca.ext'), 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n');
          writeFileSync(join(home, 'ann.ext'), 'extendedKeyUsage=clientAuth\n');
          writeFileSync(
            join(home, 'site.ext'),
            'extendedKeyUsage=serverAuth\nsubjectAltName=DNS:office.test,DNS:work.test\n',
          );
          run(
            'openssl',
            'x509',
            '-req',
            '-in',
            'ca.req',
            '-signkey',
            'ca.key',
            '-days',
            '2',
            '-extfile',
            'ca.ext',
            '-out',
            'ca.pem',
          );
          for (const who of ['ann', 'site'])
            run(
              'openssl',
              'x509',
              '-req',
              '-in',
              `${who}.req`,
              '-CA',
              'ca.pem',
              '-CAkey',
              'ca.key',
              '-CAcreateserial',
              '-days',
              '2',
              '-out',
              `${who}.pem`,
              '-extfile',
              `${who}.ext`,
            );
          run(
            'openssl',
            'pkcs12',
            '-export',
            '-inkey',
            'ann.key',
            '-in',
            'ann.pem',
            '-certfile',
            'ca.pem',
            '-name',
            'ann',
            '-passout',
            'pass:',
            '-out',
            'ann.p12',
          );
          run('certutil', '-N', '-d', `sql:${store}`, '--empty-password');
          // Trusted in this throwaway home only, so the app checks the site's
          // certificate as it does any other.
          run('certutil', '-A', '-d', `sql:${store}`, '-n', 'made-up', '-t', 'CT,,', '-i', 'ca.pem');
          run('pk12util', '-i', 'ann.p12', '-d', `sql:${store}`, '-W', '');
        } catch (err) {
          console.log(
            `skip: no made-up certificate could be made (openssl, certutil, pk12util): ${String(err).slice(0, 120)}`,
          );
          rmSync(home, { recursive: true, force: true });
          return null;
        }
        const seen = [];
        const file = (name) => readFileSync(join(home, name));
        const server = createSecureServer(
          {
            key: file('site.key'),
            cert: file('site.pem'),
            ca: file('ca.pem'),
            requestCert: true,
            rejectUnauthorized: false,
          },
          (req, res) => {
            seen.push(`${req.headers.host.split(':')[0]} ${req.socket.getPeerCertificate()?.subject?.CN ?? 'nobody'}`);
            html(res, '<title>Work</title><h1>Work</h1>');
          },
        );
        await new Promise((done) => server.listen(0, '127.0.0.1', done));
        work = {
          seen,
          port: server.address().port,
          close: () => (server.closeAllConnections(), server.close(), rmSync(home, { recursive: true, force: true })),
        };
        return { args: [names, '--no-proxy-server'], env: { HOME: home } };
      },
    },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(800);
      const ask = async (name) => {
        await app.again([`--url=https://${name}.test:${work.port}/`]);
        return until(() => heading(chrome), Boolean, 60);
      };
      try {
        check('the person is asked before anything is sent', [await ask('work'), work.seen], ['Say who you are?', []]);
        const said = await words(chrome);
        check(
          'by whom, and which one',
          [
            said.includes('work.test asks for a certificate'),
            said.includes('Send "Made Up Person"'),
            said.includes('Made Up Authority'),
          ],
          [true, true, true],
        );
        await sleep(700);
        await chrome.press('Enter', 900);
        check(
          'a no opens the page without one',
          [
            ...new Set(
              await until(
                () => work.seen,
                (s) => s.length > 0,
              ),
            ),
          ],
          ['work.test nobody'],
        );
        await ask('office');
        await sleep(700);
        await choose(chrome, 'prompt-choice-0');
        check(
          'a yes sends the one chosen',
          (
            await until(
              () => work.seen,
              (s) => s.some((one) => one.startsWith('office')),
            )
          ).find((s) => s.startsWith('office')),
          'office.test Made Up Person',
        );
      } finally {
        work.close();
      }
    },
  );

  // ---- A video left, and a page's own message box ----
  if (!process.env.LONGBOARD_APP) {
    const film = await serve(({ path }, res) =>
      html(
        res,
        path === '/film'
          ? '<title>Film</title><style>video { position: fixed; inset: 0; width: 100%; height: 100% }</style><video id="v"></video><script>const c = document.createElement("canvas"); c.width = 320; c.height = 180; const x = c.getContext("2d"); let n = 0; setInterval(() => { x.fillStyle = `hsl(${n++ % 360} 60% 30%)`; x.fillRect(0, 0, 320, 180); }, 100); v.srcObject = c.captureStream(10); v.play();</script>'
          : "<title>Still</title><h1>A still page</h1><button id=\"b\" onclick=\"this.textContent = confirm('Delete this file?') ? 'deleted' : 'kept'\">Delete</button>",
      ),
    );
    await scenario(
      'a video that is left by a link, and a page that asks to confirm',
      {
        url: film.at('films', '/film'),
        args: [names, '--inspect=0', '--fullscreen', '--autoplay-policy=no-user-gesture-required'],
        env: { PLASMA_PLATFORM: 'mediacenter' },
      },
      async (app) => {
        const ask = await asker(app);
        const page = await app.page(film.at('films', '/film'));
        const awake = () => ask('[...Array(50).keys()].some((i) => e.powerSaveBlocker.isStarted(i))');
        check('the display is kept awake while it plays', await until(awake, Boolean, 60), true);
        await page.evaluate('location.href = "/still"; 0');
        await until(
          () => page.evaluate('document.title'),
          (t) => t === 'Still',
        );
        await sleep(500);
        check('and may sleep on the still page after it', await awake(), false);

        // The box is a window of the desktop's own: it cannot be seen from here, only what becomes of the browser.
        const at = '(() => { const w = e.BaseWindow.getAllWindows()[0]; return [w.isVisible(), w.isMinimized()]; })()';
        await sleep(500);
        await ask(
          '(() => { globalThis.boxes = 0; const w = e.webContents.getAllWebContents().find((c) => c.getTitle() === "Still"); w.on("-run-dialog", () => (globalThis.boxes += 1)); e.dialog.showMessageBox = () => new Promise((done) => (globalThis.press = () => done({ response: 0, checkboxChecked: false }))); return 0; })()',
        );
        await page.press('ArrowDown');
        void page.press('Enter').catch(() => undefined);
        await until(
          () => ask('globalThis.boxes'),
          (n) => n === 1,
        );
        // What a TV's desktop does as the box comes up: it takes the focus from a window that fills the screen.
        await ask(
          '(() => { const w = e.BaseWindow.getAllWindows()[0]; w.isFocused = () => false; w.isFullScreen = () => true; w.emit("blur"); return 0; })()',
        );
        await sleep(1500);
        check(
          'a page asking to confirm does not send the browser off the screen',
          [await ask('globalThis.boxes'), await ask(at)],
          [1, [true, false]],
        );
        await ask('globalThis.press()');
        check(
          'and has its answer',
          await until(
            () => page.evaluate('document.getElementById("b").textContent'),
            (t) => t === 'deleted',
          ),
          'deleted',
        );
      },
    );
    film.close();
  }

  // ---- Tabs kept from the last run ----
  await scenario(
    'closing the tab in front with tabs kept from the last run',
    {
      args: [names],
      seed: (data) =>
        writeFileSync(
          join(data, 'tabs.json'),
          JSON.stringify({
            tabs: ['one', 'two'].map((name) => ({ url: plain.at('kept', `/${name}`), title: `Kept ${name}` })),
          }),
        ),
    },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(1000);
      await chrome.press('ContextMenu', 500);
      await choose(chrome, 'menu-tabs');
      await sleep(400);
      const first = await chrome.evaluate(
        '[...document.querySelectorAll("#panel button")].map((b) => b.id).find((id) => id.startsWith("tab-close")) ?? null',
      );
      await choose(chrome, first);
      const page = await app.page(plain.at('kept', '/one'), 50);
      check('the nearest of them opens, as when it is chosen', Boolean(page), true);
      await app.again([`--url=${plain.at('fresh', '/fresh')}`]);
      await until(
        () => page.evaluate('document.title'),
        (t) => t === '/fresh',
      );
      await sleep(2600);
      check(
        'what is then opened in it is what the tab is from now on',
        json(app, 'tabs.json')?.tabs?.map((t) => new URL(t.url).pathname),
        ['/fresh', '/two'],
      );
    },
  );

  // ---- A private tab, and clearing ----
  await scenario(
    'a private tab leaves no site names, and clearing leaves nothing to open again',
    { url: plain.at('open', '/start'), args: [names] },
    async (app) => {
      const chrome = await app.chrome();
      const first = await app.page(plain.at('open'));
      await sleep(900);
      await first.press('ContextMenu', 500);
      await choose(chrome, 'menu-tabs');
      await sleep(400);
      await choose(chrome, 'tab-private');
      await sleep(500);
      await app.again([`--url=${plain.at('secret', '/private')}`]);
      const page = await app.page(plain.at('secret'));
      await sleep(900);
      const wide = () => page.evaluate('innerWidth');
      const before = await wide();
      await page.press('ContextMenu', 500);
      await siteAction(chrome, 'menu-zoom-in');
      check(
        'the size of a site can be changed there',
        await until(wide, (w) => w < before).then((w) => w < before),
        true,
      );
      await siteAction(chrome, 'menu-desktop');
      await siteAction(chrome, 'menu-adblock');
      await sleep(800);
      check(
        'and nothing about the site is written down',
        ['sites.json', 'history.json', 'home.json', 'tabs.json'].filter((file) =>
          JSON.stringify(json(app, file) ?? '').includes('secret.test'),
        ),
        [],
      );

      // Another tab, opened and closed, then everything cleared.
      await chrome.press('Escape', 400);
      const listTabs = async () => {
        if ((await heading(chrome)) === 'Tabs') return;
        for (let i = 0; i < 5 && (await heading(chrome)); i++) await chrome.press('Escape', 400);
        await (await app.frontPage('http://')).press('ContextMenu', 500);
        await choose(chrome, 'menu-tabs');
        await until(
          () => heading(chrome),
          (t) => t === 'Tabs',
        );
      };
      await listTabs();
      await choose(chrome, 'tab-new');
      await sleep(500);
      await app.again([`--url=${plain.at('closed', '/closed')}`]);
      await app.page(plain.at('closed'));
      await sleep(900);
      await listTabs();
      // The one in front is closed, and the first, which is not private, comes in front.
      await chrome.evaluate(
        'document.querySelector(`#tab-close-${[...document.querySelectorAll("[id^=tab-]")].find((e) => /In front now/.test(e.textContent)).id.slice(4)}`).click(); 0',
      );
      await sleep(600);
      const canReopen = async () => {
        await listTabs();
        return [await heading(chrome), await chrome.evaluate('document.getElementById("tab-reopen") !== null')];
      };
      check('a closed tab can be opened again', await canReopen(), ['Tabs', true]);
      await choose(chrome, 'tab-0');
      await sleep(500);
      await app.again([`--url=${plain.at('front', '/front')}`]);
      await sleep(1200);
      const listed = () => (json(app, 'history.json')?.visits ?? []).map((v) => new URL(v.url).pathname);
      const front = await app.frontPage(plain.at('front'));
      check('what was opened is in the history', listed().includes('/front'), true);
      await front.press('ContextMenu', 500);
      await inSettings(app, 'privacy', 'clear-all', true);
      await sleep(1500);
      check('clearing everything leaves the history empty, with a page in front', listed(), []);
      check('and no closed tab to open again', await canReopen(), ['Tabs', false]);
    },
  );

  // ---- "Clear what sites stored when Crumpet Browser closes", when it never closed ----
  const cookies = await serve(({ headers }, res) =>
    html(res, `<title>${headers.cookie ?? 'none'}</title>`, { 'set-cookie': 'session=signed-in; Max-Age=86400' }),
  );
  await scenario('sites are cleared at the next start when it was ended outright', { args: [names] }, async (first) => {
    // (The scenario's own copy is not used: this one is ended and started again on the same folder.)
    await first.chrome();
    const keep = mkdtempSync(join(tmpdir(), 'longboard-clear-'));
    const visit = async (end) => {
      const app = await launch({ keep, url: cookies.at('site'), args: [names], config: { clearOnExit: true } });
      const page = await app.page(cookies.at('site'));
      const had = await until(() => page?.evaluate('document.title'), Boolean);
      // Cookies are written to disk within half a minute.
      if (end === 'SIGKILL') await sleep(35_000);
      app.child.kill(end);
      await app.exited;
      await app.close();
      return [had, existsSync(join(keep, 'clear-owed.json'))];
    };
    check('ended outright, a clearing is owed', await visit('SIGKILL'), ['none', true]);
    check('and done before the next page opens; closed as usual, none is owed', await visit('SIGTERM'), [
      'none',
      false,
    ]);
    rmSync(keep, { recursive: true, force: true });
  });

  // ---- A forgotten PIN ----
  await scenario(
    'a new PIN after a forgotten one',
    {
      seed: (data) =>
        writeFileSync(join(data, 'pin-wait.json'), JSON.stringify({ failures: 8, notBefore: Date.now() + 1_700_000 })),
    },
    async (app) => {
      const chrome = await app.chrome();
      await sleep(900);
      await chrome.press('ContextMenu', 500);
      await inSettings(app, 'lock', 'lock-set');
      for (let twice = 0; twice < 2; twice++) {
        for (const digit of '2468') await choose(chrome, `pin-${digit}`);
        await sleep(300);
      }
      check('leaves no wait behind', existsSync(join(app.userData, 'pin-wait.json')), false);
      await chrome.press('Escape', 300);
      for (let i = 0; i < 4 && (await heading(chrome)); i++) await chrome.press('Escape', 300);
      await chrome.press('ContextMenu', 500);
      await choose(chrome, 'menu-settings');
      await sleep(300);
      for (const digit of '2468') await choose(chrome, `pin-${digit}`);
      check(
        'and is taken at once',
        await until(
          () => heading(chrome),
          (t) => t === 'Settings',
        ),
        'Settings',
      );
    },
  );
  for (const server of [plain, kept, windows, listed, router, insists, cookies]) server.close();
}

/** The made-up work site of the certificate scenario, once there is one. */
let work;

/** An entry of the menu, on whichever of its two pages it is. */
async function siteAction(chrome, id) {
  const there = () => chrome.evaluate(`!!document.getElementById(${JSON.stringify(id)})`);
  if (!(await there())) {
    await choose(chrome, 'menu-site');
    await until(there, Boolean);
  }
  await choose(chrome, id);
  await sleep(300);
}
