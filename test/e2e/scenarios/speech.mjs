// Speaking.
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, serveFixtures, sleep, until } from '../harness.mjs';
import { scenario, sayYes, site } from './setup.mjs';

/** Runs this file's scenarios, one after another. */
export default async function run() {
  // Recognising speech needs the model and a microphone, neither of which a
  // test machine has; what is checked here is that nothing is fetched unasked.
  await scenario('speaking: the model is asked about, and not fetched unless agreed to', {}, async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    await chrome.press('ContextMenu', 500);
    for (let i = 0; i < 12 && (await chrome.focused()) !== 'menu-voice'; i++) await chrome.press('ArrowDown');
    check('the menu has "Speak"', await chrome.focused(), 'menu-voice');
    await chrome.press('Enter', 700);
    check(
      'the first time, it asks before fetching the speech model, and says how big it is and where from',
      [
        await chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
        /51 MB.*download\.moonshine\.ai/.test(
          await chrome.evaluate('document.querySelector("#panel p.lead")?.textContent ?? ""'),
        ),
        await chrome.focused(),
      ],
      ['Fetch the speech model?', true, 'prompt-deny'],
    );
    await chrome.press('Enter', 500);
    check(
      '"Not now" fetches nothing',
      [await chrome.evaluate('document.getElementById("panel")'), existsSync(join(app.userData, 'voice-model'))],
      [null, false],
    );
  });

  // The site cannot be reached at first. The view must say so, keep trying,
  // and load the page once it is there.
  {
    const probe = createServer();
    await new Promise((r) => probe.listen(0, '127.0.0.1', r));
    const sitePort = probe.address().port;
    await new Promise((r) => probe.close(r));
    let late;
    await scenario('a site that cannot be reached', { url: `http://127.0.0.1:${sitePort}/` }, async (app) => {
      const notice = await app.view((u) => u.startsWith('data:'));
      check('an unreachable start page is replaced by a notice', !!notice, true);
      if (notice) {
        const text = await until(
          () => notice.evaluate('document.body?.innerText ?? ""'),
          (t) => t && !t.startsWith('Starting'),
          // "Starting" stays until the protected-playback component is ready, which the app waits up to 45 s for.
          500,
        );
        check(
          'the notice says the site cannot be reached and that it will retry',
          [text.includes('Cannot reach'), /Trying again in \d+ seconds/.test(text)],
          [true, true],
        );
      }
      late = createServer((_req, res) =>
        res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>back</title><p id="up">up</p>'),
      );
      await new Promise((r) => late.listen(sitePort, '127.0.0.1', r));
      check(
        'the page loads by itself once the site is reachable',
        !!(await app.page(`http://127.0.0.1:${sitePort}`)),
        true,
      );
    });
    late?.close();
  }

  // Another program asks for the list of games the person owns at a store they
  // are signed in to (main/handback.ts). The store here is invented: a sign-in
  // page that signs in by itself, a front page that says who is signed in the
  // way the real one does, and the list.
  {
    const config = (signedIn) =>
      JSON.stringify(signedIn ? { logged_in: true, steamid: '76561198000000001' } : { logged_in: false }).replace(
        /"/g,
        '&quot;',
      );
    const signedIn = (req) => /(^|;\s*)who=me/.test(req.headers.cookie ?? '');
    const html = (res, body) =>
      res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><title>Pretend store</title>${body}`);
    const asked = [];
    // More like the third store below, each with a done address that answers in its own
    // way. The page itself is the first to ask there, and Crumpet Browser the next: the
    // times counted are Crumpet Browser's.
    const timesAsked = {};
    const timesShown = {};
    const answering = (name, says) => ({
      [`/${name}/login/`]: (_req, res) =>
        html(
          res,
          `<h1>Sign in</h1><script>setTimeout(() => { location.href = "/${name}/on_login_success"; }, 1500);</script>`,
        ),
      [`/${name}/on_login_success`]: (req, res) => {
        const byThePage = req.headers['sec-fetch-dest'] === 'document';
        const time = byThePage ? 0 : (timesAsked[name] = (timesAsked[name] ?? 0) + 1);
        if (byThePage) timesShown[name] = (timesShown[name] ?? 0) + 1;
        const said = byThePage ? null : says(time, '0123456789abcdef0123456789abcdef');
        if (said === 'hangs') return;
        const answer = () =>
          res
            .writeHead(said === 'fails' ? 503 : said === 'refuses' ? 403 : 200, { 'content-type': 'application/json' })
            .end(JSON.stringify({ authorizationCode: said }));
        // (Time for the person to go to Home while the page is on its way.)
        if (name === 'early' && byThePage) setTimeout(answer, 1500);
        else answer();
      },
      [`/${name}/`]: (_req, res) => html(res, '<h1 id="front">Front page</h1>'),
    });
    const store = await serveFixtures({
      '/pretend/login/': (_req, res) =>
        html(
          res,
          '<h1>Sign in</h1><script>setTimeout(() => { document.cookie = "who=me; path=/"; location.href = "/pretend/"; }, 2500);</script>',
        ),
      '/pretend/': (req, res) =>
        html(
          res,
          `<div id="application_config" data-config="{}" data-userinfo="${config(signedIn(req))}"></div><h1 id="front">Front page</h1>`,
        ),
      '/pretend/dynamicstore/userdata/': (req, res) => {
        asked.push(signedIn(req));
        res
          .writeHead(200, { 'content-type': 'application/json' })
          .end(
            JSON.stringify({ rgOwnedApps: signedIn(req) ? [570, 440] : [], rgWishlist: [10], secret: 'not passed on' }),
          );
      },
      // A second invented store, which signs a launcher in: its sign-in page ends, as
      // such pages do, at an address of the store's own that carries a one-time code.
      '/codes/login/': (_req, res) =>
        html(
          res,
          '<h1>Sign in</h1><script>setTimeout(() => { location.href = "/codes/on_login_success?origin=client&code=Pretend_code-123"; }, 2500);</script>',
        ),
      '/codes/on_login_success': (_req, res) => html(res, '<h1 id="done">Signed in</h1>'),
      '/codes/': (_req, res) => html(res, '<h1 id="front">Front page of the second store</h1>'),
      // A third, whose done address answers with the code instead of carrying it, and
      // only to a browser that is signed in.
      '/answers/login/': (_req, res) =>
        html(
          res,
          '<h1>Sign in</h1><script>setTimeout(() => { document.cookie = "epic=me; path=/"; location.href = "/answers/on_login_success?responseType=code"; }, 2500);</script>',
        ),
      '/answers/on_login_success': (req, res) =>
        res.writeHead(200, { 'content-type': 'application/json' }).end(
          JSON.stringify({
            redirectUrl: 'https://localhost/launcher',
            authorizationCode: /epic=me/.test(req.headers.cookie ?? '') ? '0123456789abcdef0123456789abcdef' : null,
          }),
        ),
      // A fourth, which calls the code by a longer name and wants what was made up for it.
      '/proofs/login/': (_req, res) =>
        html(
          res,
          '<h1>Sign in</h1><script>setTimeout(() => { location.href = "/proofs/on_login_success?openid.mode=id_res&openid.oa2.authorization_code=ANpretend123"; }, 2500);</script>',
        ),
      '/proofs/on_login_success': (_req, res) => html(res, '<h1 id="done">Signed in</h1>'),
      '/proofs/': (_req, res) => html(res, '<h1 id="front">Front page of the fourth store</h1>'),
      '/answers/': (_req, res) => html(res, '<h1 id="front">Front page of the third store</h1>'),
      ...answering('late', (time, code) => (time < 2 ? null : code)),
      ...answering('nobody', () => null),
      ...answering('odd', () => undefined),
      ...answering('resting', (time, code) => (time === 1 ? 'hangs' : time === 2 ? 'fails' : code)),
      ...answering('down', () => 'fails'),
      ...answering('shut', () => 'refuses'),
      ...answering('early', (_time, code) => code),
      ...answering('away', (time, code) => (time === 1 ? 'fails' : code)),
    });
    // The same store after it has changed how its front page says who is signed in.
    const changed = await serveFixtures({
      '/changed/login/': (_req, res) =>
        html(
          res,
          '<h1>Sign in</h1><script>setTimeout(() => { document.cookie = "who=me; path=/"; location.href = "/changed/"; }, 2500);</script>',
        ),
      '/changed/': (req, res) =>
        html(
          res,
          signedIn(req)
            ? '<div id="app" data-user="me"></div><h1 id="front">Front page, done another way</h1>'
            : `<div id="application_config" data-userinfo="${config(false)}"></div>`,
        ),
      '/changed/dynamicstore/userdata/': (req, res) => {
        asked.push(signedIn(req));
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"rgOwnedApps":[570]}');
      },
    });
    const handBack = (file, at = `${store.origin}/pretend`) => [
      '--hand-back=steam-library',
      `--hand-back-to=${file}`,
      `--hand-back-site=${at}`,
    ];
    const question = (chrome) =>
      until(
        () => chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
        (t) => t === 'Share this?',
        80,
      );
    const folder = mkdtempSync(join(tmpdir(), 'longboard-hand-back-'));
    const yesFile = join(folder, 'yes.json');
    const noFile = join(folder, 'no.json');

    await scenario('handing back the list of games owned', { args: handBack(yesFile) }, async (app) => {
      const file = yesFile;
      const chrome = await app.chrome();
      check('the sign-in page of the store is opened', !!(await app.page(`${store.origin}/pretend/login/`)), true);
      check(
        'nothing is asked or fetched while nobody is signed in',
        [
          await chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null'),
          asked.length,
          existsSync(file),
        ],
        [null, 0, false],
      );
      check('once signed in, the person is asked', await question(chrome), 'Share this?');
      const words = await chrome.evaluate(
        '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
      );
      check(
        'in plain words: what is asked for, and what is not shared',
        [
          words.includes('the list of games and tools you own on Steam'),
          words.includes('Your password and your sign-in to Steam are not'),
        ],
        [true, true],
      );
      check('with the highlight on the answer that changes nothing', await chrome.focused(), 'prompt-deny');
      check('and nothing fetched or written before the answer', [asked.length, existsSync(file)], [0, false]);
      await sayYes(chrome, 300);
      await until(
        () => existsSync(file),
        (there) => there,
        60,
      );
      check(
        'a yes writes the account number and the ids owned, and nothing else the store said',
        existsSync(file) ? readFileSync(file, 'utf8') : null,
        '{"steamid":"76561198000000001","owned":[570,440]}',
      );
      check('fetched as the signed-in browser, once', asked, [true]);
      check('for this user only', (statSync(file).mode & 0o077) === 0, true);
      // Started for this alone: it closes, so the program that asked is in front again.
      check(
        'and Crumpet Browser, started only to ask, closes by itself once the answer is written',
        await until(
          () => app.child.exitCode !== null || app.child.signalCode !== null,
          (gone) => gone,
          60,
        ),
        true,
      );
    });

    asked.length = 0;
    await scenario('declining to hand back the list of games owned', { args: handBack(noFile) }, async (app) => {
      const file = noFile;
      const chrome = await app.chrome();
      check('the person is asked', await question(chrome), 'Share this?');
      await sleep(750);
      await chrome.press('Enter', 400);
      await until(
        () => existsSync(file),
        (there) => there,
        40,
      );
      check(
        'a no is written as a no, and the list is never fetched',
        [existsSync(file) ? readFileSync(file, 'utf8') : null, asked.length],
        ['{"declined":true}', 0],
      );
      check(
        'and after a no too, Crumpet Browser closes by itself',
        await until(
          () => app.child.exitCode !== null || app.child.signalCode !== null,
          (gone) => gone,
          60,
        ),
        true,
      );
    });

    // The request arriving while Crumpet Browser is already running: the second copy passes it on and leaves.
    asked.length = 0;
    const lateFile = join(folder, 'late.json');
    await scenario(
      'handing back, asked of a Crumpet Browser that is already running',
      { url: `${site.origin}/home.html` },
      async (app) => {
        const file = lateFile;
        const chrome = await app.chrome();
        check("Crumpet Browser is on a page of the person's own", !!(await app.page(`${site.origin}/home.html`)), true);
        await app.again(handBack(file));
        check(
          "the copy that was started hands the request over, and the store's sign-in page opens in the one already running",
          !!(await app.page(`${store.origin}/pretend/`)),
          true,
        );
        check('once signed in, the person is asked', await question(chrome), 'Share this?');
        const words = await chrome.evaluate(
          '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
        );
        check(
          'and told where the list would be written, which is all that is known of who asks',
          words.includes(`written to this file: ${file}`),
          true,
        );
        check('nothing fetched or written before the answer', [asked.length, existsSync(file)], [0, false]);
        await sayYes(chrome, 300);
        await until(
          () => existsSync(file),
          (there) => there,
          60,
        );
        check(
          'a yes writes the list',
          existsSync(file) ? readFileSync(file, 'utf8') : null,
          '{"steamid":"76561198000000001","owned":[570,440]}',
        );
        // A second request while the first is not yet answered is told no, and the first keeps its turn.
        const first = join(folder, 'first.json');
        const second = join(folder, 'second.json');
        await app.again(handBack(first));
        await sleep(600);
        await app.again(handBack(second));
        await until(
          () => existsSync(second),
          (there) => there,
          40,
        );
        check(
          'a new request is told no while another is not yet answered, and that one is left waiting',
          [existsSync(second) ? readFileSync(second, 'utf8') : null, existsSync(first)],
          ['{"declined":true}', false],
        );
      },
    );

    // The store has changed its pages: nothing is shared, and the person and the program are both told.
    asked.length = 0;
    const changedFile = join(folder, 'changed.json');
    await scenario(
      'handing back from a store whose pages have changed',
      { args: handBack(changedFile, `${changed.origin}/changed`) },
      async (app) => {
        const page = await app.page(`${changed.origin}/changed/`);
        await until(
          () => existsSync(changedFile),
          (there) => there,
          80,
        );
        check(
          'the program waiting is told no, and the list is never fetched',
          [existsSync(changedFile) ? readFileSync(changedFile, 'utf8') : null, asked.length],
          ['{"declined":true}', 0],
        );
        // The file is written first, and the page hears of it a moment later.
        const told = await until(
          async () => (await page.toastText()) ?? '',
          (t) => t.includes('nothing was shared'),
        );
        check(
          'and the person is told why nothing was shared',
          /pages have changed and Crumpet Browser can no longer tell who is signed in, so nothing was shared/.test(
            told,
          ),
          true,
        );
        const chrome = await app.chrome();
        check(
          'with no question asked',
          await chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null'),
          null,
        );
      },
    );

    // A sign-in asked for: more than a list, and the question says so.
    const signIn = (file) => [
      '--hand-back=gog-sign-in',
      `--hand-back-to=${file}`,
      `--hand-back-site=${store.origin}/codes`,
    ];
    const asksToSignIn = (chrome) =>
      until(
        () => chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
        (t) => t === 'Sign that program in?',
        80,
      );
    // The front page itself, by its whole address: the page with the code begins the same.
    const leftFor = async (app, address) => !!(await app.view((u) => u === address, 40));
    const signedFile = join(folder, 'signed.json');
    await scenario('signing another program in to a store', { args: signIn(signedFile) }, async (app) => {
      const chrome = await app.chrome();
      check('the sign-in page of the store is opened', !!(await app.page(`${store.origin}/codes/login/`)), true);
      check(
        'and the program asking is told at once that this Crumpet Browser knows what was asked for',
        await until(
          () => existsSync(`${signedFile}.asked`),
          (there) => there,
          40,
        ),
        true,
      );
      check(
        'once the store has signed the person in, they are asked',
        await asksToSignIn(chrome),
        'Sign that program in?',
      );
      const words = await chrome.evaluate(
        '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
      );
      check(
        'in plain words: that the program could act as them there, and where the sign-in would go',
        [
          words.includes('to be signed in to your GOG account'),
          words.includes('It would be able to act as you on GOG'),
          words.includes('Your password is not shared'),
          words.includes(`written to this file: ${signedFile}`),
        ],
        [true, true, true, true],
      );
      check('with the highlight on the answer that changes nothing', await chrome.focused(), 'prompt-deny');
      check('and nothing written before the answer', existsSync(signedFile), false);
      check(
        'the page whose address carried the code is not the one left on screen',
        await leftFor(app, `${store.origin}/codes/`),
        true,
      );
      await sayYes(chrome, 300);
      await until(
        () => existsSync(signedFile),
        (there) => there,
        60,
      );
      check(
        "a yes writes the store's one-time code, and nothing else",
        existsSync(signedFile) ? readFileSync(signedFile, 'utf8') : null,
        '{"code":"Pretend_code-123"}',
      );
      check('for this user only', (statSync(signedFile).mode & 0o077) === 0, true);
      check('the mark is gone once the answer is there', existsSync(`${signedFile}.asked`), false);
      check(
        'and Crumpet Browser, started only to ask, closes by itself',
        await until(
          () => app.child.exitCode !== null || app.child.signalCode !== null,
          (gone) => gone,
          60,
        ),
        true,
      );
    });

    const answeredFile = join(folder, 'answered.json');
    await scenario(
      'signing another program in to a store that answers with the code',
      {
        args: [
          '--hand-back=epic-sign-in',
          `--hand-back-to=${answeredFile}`,
          `--hand-back-site=${store.origin}/answers`,
        ],
      },
      async (app) => {
        const chrome = await app.chrome();
        check(
          'once the store has signed the person in, they are asked',
          await asksToSignIn(chrome),
          'Sign that program in?',
        );
        const words = await chrome.evaluate(
          '(document.getElementById("panel")?.ariaLabel ?? document.getElementById("panel")?.textContent)',
        );
        check('about that store', words.includes('to be signed in to your Epic Games account'), true);
        check(
          'the page with the code in it is not the one left on screen',
          await leftFor(app, `${store.origin}/answers/`),
          true,
        );
        check('and nothing written before the answer', existsSync(answeredFile), false);
        await sayYes(chrome, 300);
        await until(
          () => existsSync(answeredFile),
          (there) => there,
          60,
        );
        check(
          'a yes writes the code, and nothing else',
          existsSync(answeredFile) ? readFileSync(answeredFile, 'utf8') : null,
          '{"code":"0123456789abcdef0123456789abcdef"}',
        );
      },
    );

    const provenFile = join(folder, 'proven.json');
    await scenario(
      'signing another program in to a store that wants proof of who asked',
      {
        args: ['--hand-back=amazon-sign-in', `--hand-back-to=${provenFile}`, `--hand-back-site=${store.origin}/proofs`],
      },
      async (app) => {
        const chrome = await app.chrome();
        check(
          'once the store has signed the person in, they are asked',
          await asksToSignIn(chrome),
          'Sign that program in?',
        );
        const question = await chrome.evaluate(`document.body.innerText`);
        check(
          'and told that the whole account could be used',
          question.includes('use your whole Amazon account as you do, not only your games'),
          true,
        );
        check('and nothing written before the answer', existsSync(provenFile), false);
        await sayYes(chrome, 300);
        await until(
          () => existsSync(provenFile),
          (there) => there,
          60,
        );
        const said = existsSync(provenFile) ? JSON.parse(readFileSync(provenFile, 'utf8')) : {};
        check(
          'a yes writes the code with what was made up for it',
          [
            said.code,
            /^[0-9A-F]{32}$/.test(said.serial),
            /^[0-9a-f]{64}$/.test(said.verifier),
            Object.keys(said).length,
          ],
          ['ANpretend123', true, true, 3],
        );
      },
    );

    const epicAt = (name, file) => [
      '--hand-back=epic-sign-in',
      `--hand-back-to=${file}`,
      `--hand-back-site=${store.origin}/${name}`,
    ];
    for (const [name, why, times] of [
      ['late', 'says at first that nobody is signed in', 2],
      ['resting', 'does not answer at first', 3],
    ]) {
      await scenario(
        `signing in to a store that ${why}`,
        { args: epicAt(name, join(folder, `${name}.json`)) },
        async (app) => {
          const chrome = await app.chrome();
          const question = await until(
            () => chrome.evaluate('document.querySelector("#panel h1")?.textContent'),
            (t) => t === 'Sign that program in?',
            200,
          );
          check('the person is asked once the code is there', question, 'Sign that program in?');
          check('and the store was not asked more than it took', timesAsked[name], times);
        },
      );
    }
    for (const [name, why, said, times] of [
      ['nobody', 'goes on saying that nobody is signed in', 'says that nobody is signed in', 2],
      ['odd', 'answers in a way not known here', 'pages have changed', 1],
      ['down', 'does not answer', 'did not answer, so nothing was shared', 3],
      ['shut', 'refuses to answer', 'refused to say who is signed in', 1],
    ]) {
      const file = join(folder, `${name}.json`);
      await scenario(`signing in to a store that ${why}`, { args: epicAt(name, file) }, async (app) => {
        const page = await app.view((u) => u === `${store.origin}/${name}/`);
        const toast = await until(
          async () => (await page.toastText()) ?? '',
          (t) => t.includes(said),
          100,
        );
        check('the person is told why nothing is shared', toast.includes(said), true);
        check('the program is told no', existsSync(file) ? readFileSync(file, 'utf8') : null, '{"declined":true}');
        check('the page with the code is left', await leftFor(app, `${store.origin}/${name}/`), true);
        check('and the store was asked only so often', timesAsked[name], times);
        const shown = timesShown[name];
        await page.press('BrowserBack', 700);
        // (Longer than the sign-in page takes to go on to a new code.)
        await sleep(2500);
        check('Back brings up neither the page with the code nor one that leads to it', timesShown[name], shown);
        if (name !== 'shut') return;
        await app.again([`${store.origin}/${name}/login/`]);
        await until(
          () => timesShown[name],
          (times) => times === shown + 1,
          80,
        );
        check('signing in there again, asked by nobody, leads to a page with a code', timesShown[name], shown + 1);
        check('which is left too', await leftFor(app, `${store.origin}/${name}/`), true);
        await sleep(600);
        check('for good', !!(await app.view((u) => u.endsWith('/on_login_success'), 1)), false);
        const { visits } = JSON.parse(readFileSync(join(app.userData, 'history.json'), 'utf8'));
        const kept = visits.map((visit) => new URL(visit.url).pathname);
        check('History has the store', kept.includes(`/${name}/`), true);
        check('and not the page with the code', kept.includes(`/${name}/on_login_success`), false);
      });
    }
    await scenario(
      'going Home while the page with the code is on its way',
      { args: epicAt('early', join(folder, 'early.json')) },
      async (app) => {
        const chrome = await app.chrome();
        const page = await app.view((u) => u === `${store.origin}/early/login/`);
        await until(
          () => timesShown['early'],
          (times) => times === 1,
          80,
        );
        await page.press('BrowserHome', 100);
        check('they are on Home before it is there', !!(await app.view((u) => u.endsWith('/early/login/'), 1)), true);
        check('it is left all the same', await leftFor(app, `${store.origin}/early/`), true);
        await sleep(600);
        const title = await chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
        check('nothing is asked on Home', title, null);
        check('nor is a code asked for, which would grow old', timesAsked['early'] ?? 0, 0);
        await chrome.press('Escape', 300);
        check('the question comes once they are back', await asksToSignIn(chrome), 'Sign that program in?');
      },
    );
    await scenario(
      'going Home while a store is asked for the code',
      { args: epicAt('away', join(folder, 'away.json')) },
      async (app) => {
        const chrome = await app.chrome();
        const title = () => chrome.evaluate('document.querySelector("#panel h1")?.textContent ?? null');
        const page = await app.view((u) => u === `${store.origin}/away/`);
        await page.press('BrowserHome', 300);
        await until(
          () => timesAsked['away'],
          (times) => times === 2,
          40,
        );
        await sleep(600);
        check('nothing is asked on Home', await title(), null);
        await chrome.press('Escape', 300);
        check('and it is once the person is back', await asksToSignIn(chrome), 'Sign that program in?');
      },
    );

    const unsignedFile = join(folder, 'unsigned.json');
    await scenario('declining to sign another program in', { args: signIn(unsignedFile) }, async (app) => {
      const chrome = await app.chrome();
      check('the person is asked', await asksToSignIn(chrome), 'Sign that program in?');
      await sleep(750);
      await chrome.press('Enter', 400);
      await until(
        () => existsSync(unsignedFile),
        (there) => there,
        40,
      );
      check(
        'a no is written as a no: the code goes nowhere',
        existsSync(unsignedFile) ? readFileSync(unsignedFile, 'utf8') : null,
        '{"declined":true}',
      );
    });

    // Closed before any answer: the program waiting is told no.
    const closedFile = join(folder, 'closed.json');
    await scenario(
      'closing Crumpet Browser with a hand-back unanswered',
      { args: handBack(closedFile) },
      async (app) => {
        const chrome = await app.chrome();
        check('the person is asked', await question(chrome), 'Share this?');
        app.child.kill('SIGTERM');
        await until(
          () => existsSync(closedFile),
          (there) => there,
          60,
        );
        check('closing is a no', existsSync(closedFile) ? readFileSync(closedFile, 'utf8') : null, '{"declined":true}');
      },
    );
    store.close();
    changed.close();
    rmSync(folder, { recursive: true, force: true });
  }
}
