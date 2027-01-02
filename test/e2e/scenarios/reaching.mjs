// Pages, lists and buttons that must stay within reach: scrolling lists both
// ways, menus that shut, pages that redraw themselves, and a controller's
// one press doing one thing.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, serveFixtures, sleep, takesKeys, until } from '../harness.mjs';
import { scenario, site as fixtures } from './setup.mjs';

const page = (body, headers = {}) => [
  (_req, res) =>
    res
      .writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...headers })
      .end(`<!doctype html><title>Invented page</title>${body}`),
];
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('');
const longTitle = 'An invented page with a title that goes on for much longer than any button is wide, and then some';

// The buttons have a width of their own: as wide as their words, the next one was cut off by a hair or not at all,
// by the machine's font, and a row leaves alone what is cut off by 4 pixels or less.
const ROW = `<style>body{margin:0}ul{display:flex;gap:20px;overflow-x:scroll;margin:0;padding:40px;list-style:none}
  li{flex:0 0 45vw;height:200px;background:#ccc}button{width:120px}</style>
  <ul id="row">${many(6, (i) => `<li><button id="p${i}">Plan ${i}</button></li>`)}</ul><div style="height:3000px">Words</div>`;

const pages = {
  '/list': page(
    `<style>html,body{margin:0;height:100%;overflow:hidden}#pane{height:85vh;margin-top:15vh;overflow-y:auto}
     .r{display:block;height:110px;margin:16px;background:#ccc}</style>
     <div id="pane">${many(20, (i) => `<a class="r" href="#" id="r${i}">Row ${i}</a>`)}</div>`,
  ),
  '/grid': page(
    `<style>*{box-sizing:border-box}body{margin:0;overflow:hidden}header{height:64px}
     #pane{height:calc(100vh - 64px);overflow-y:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:20px;padding:20px}
     #pane a{height:180px;background:#bbb}</style>
     <header><a href="#" id="top">Top</a></header>
     <div id="pane">${many(32, (i) => `<a href="#" id="c${i}">Card ${i}</a>`)}</div>`,
  ),
  // A row that scrolls sideways at the top of the page, in a page that scrolls and in a pane that does, as Apple TV's.
  '/row': page(ROW),
  '/row-pane': page(
    `<style>html,body{height:100%;overflow:hidden}#pane{height:100vh;overflow:hidden auto}
     #row{scroll-snap-type:x mandatory;scroll-padding:40px;scroll-behavior:smooth}#row li{scroll-snap-align:start}</style><div id="pane">${ROW}</div>`,
  ),
  // A guide of programmes under a bar, in a pane that slides both ways.
  '/guide': page(
    `<style>html,body{margin:0;height:100%;overflow:hidden}#bar{height:20vh}#pane{height:60vh;overflow:auto;scroll-behavior:smooth;position:relative}
     #pane a{position:absolute;height:25vh;background:#ccc}</style><div id="bar"></div><div id="pane">
     ${many(6, (i) => `<a href="#" id="g${i}" style="top:${i * 30}vh;left:${i % 2 ? 80 : 20}vw;width:${i % 2 ? 60 : 40}vw">Programme ${i}</a>`)}</div>`,
  ),
  '/pad': page(
    `<a href="#" id="one">One</a><br><br><a href="#" id="two">Two</a>
     <script>window.clicks=0;one.onclick=two.onclick=(e)=>{e.preventDefault();clicks++}</script>`,
  ),
  '/first': page('<a href="/pad">Go</a>'),
  '/no-pads': page('<a href="#" id="one">One</a><br><br><a href="#" id="two">Two</a>', {
    'permissions-policy': 'accelerometer=(), camera=(), gamepad=(), microphone=()',
  }),
  // The button is inside the component; its words are written outside it.
  '/component': page(
    `<made-button id="buy">Buy now</made-button><br><br><made-button id="hello">Say hello</made-button>
     <script>window.hits=[];customElements.define('made-button',class extends HTMLElement{constructor(){super();
     this.attachShadow({mode:'open'}).innerHTML='<button><slot></slot></button>';
     this.shadowRoot.querySelector('button').onclick=()=>hits.push(this.id)}})</script>`,
  ),
  // The bar stays when the page is changed in place; its menu shuts itself.
  '/menu': page(
    `<style>body{margin:0}li{list-style:none}#m{display:none}#li:hover #m{display:block}
     a,button{display:block;height:40px;width:200px}</style>
     <ul style="margin:0;padding:0"><li id="li"><button id="t" aria-expanded="false">Menu</button>
     <div id="m"><a id="e1" href="#x">One</a><a id="e2" href="#y">Two</a></div></li></ul>
     <main id="main"><a id="c0" href="#">Old</a></main>
     <script>e1.onclick=()=>{m.style.display='none';main.innerHTML='<a id="c1" href="#p">New 1</a><a id="c2" href="#q">New 2</a>'};
     li.onmouseenter=()=>t.setAttribute('aria-expanded','true');li.onmouseleave=()=>t.setAttribute('aria-expanded','false')</script>`,
  ),
  // Cards taken out of the page and put back, the same elements.
  '/keep': page(
    `<style>.c{cursor:pointer;height:80px;width:300px;margin:10px;background:#ddd}</style>
     <div id="root"><div id="view"><div class="c" id="a1">A 1</div><div class="c" id="a2">A 2</div></div></div>
     <script>const v=view;a1.addEventListener('click',()=>{v.remove();
     root.innerHTML='<a href="#" id="back">Back to the cards</a>';
     back.onclick=(e)=>{e.preventDefault();root.innerHTML='';root.append(v)}})</script>`,
  ),
  // The whole document is thrown away and drawn again, root and all.
  '/redraw': page(
    `<a href="#" id="old">Before</a><script>window.redraw=()=>{const h=document.createElement('html');
     h.innerHTML='<head><title>Drawn again</title></head><body><a href="#" id="n1">One</a><br><br><input id="field"></body>';
     document.documentElement.replaceWith(h)}</script>`,
  ),
  '/one': page('<title>One</title><button id="b">One</button>'),
  '/two': page('<title>Two</title><button id="b">Two</button>'),
  '/slow': [
    (_req, res) =>
      setTimeout(
        () =>
          res
            .writeHead(200, { 'content-type': 'text/html' })
            .end('<!doctype html><title>Arrived</title><button>Here</button>'),
        5000,
      ),
  ],
  '/long-title': page(`<script>document.title=${JSON.stringify(longTitle)}</script><button>Here</button>`),
  '/asks': page('<script>setTimeout(()=>navigator.geolocation.getCurrentPosition(()=>{},()=>{}),1500)</script>'),
};

/** A made-up controller, in the layer's own world only: the page and the engine know nothing of it. */
const PAD = `(() => {
  globalThis.madePad = { index: 0, id: 'Made-up pad (STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
  navigator.getGamepads = () => [globalThis.madePad];
  return 1;
})()`;

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario(
    'a box that asks whether a person is there',
    { url: `${fixtures.origin}/human-check.html` },
    async (app) => {
      const page = await app.page(`${fixtures.origin}/human-check.html`);
      const { press, focused, evaluate } = page;
      await until(
        async () => (await press('ArrowDown', 250), await focused()),
        (on) => on === 'password',
        10,
      );
      await press('ArrowDown', 300);
      check('Down from the password stops at it', await focused(), 'widget');
      await press('Enter', 600);
      const box = await evaluate(
        '(() => { const r = document.getElementById("widget").getBoundingClientRect(); return { x: r.left, y: r.top }; })()',
      );
      const at = await page.pointerAt();
      check(
        'OK puts the pointer on its tick box',
        [Math.round(at.x - box.x), Math.abs(at.y - box.y - 32.5) < 2],
        [30, true],
      );
      check('and ticks nothing by itself', await evaluate('document.getElementById("go").disabled'), true);
      await press('Enter', 600);
      check("the person's own OK ticks it", await evaluate('document.getElementById("go").disabled'), false);
      await press('F2', 400);
      await sleep(400);
      await until(
        async () => (await press('ArrowDown', 250), await focused()),
        (on) => on === 'go',
        8,
      );
      check('then the button it switched on can be reached', await focused(), 'go');
      await press('ArrowDown', 300);
      const seen = [await focused()];
      await press('ArrowRight', 300);
      seen.push(await focused());
      check('and the links that are buttons, with a script and no address', seen, ['with-one', 'with-two']);
    },
  );
  const site = await serveFixtures(Object.fromEntries(Object.entries(pages).map(([path, [answer]]) => [path, answer])));
  const go = (view, path) => view.evaluate(`location.href = ${JSON.stringify(site.origin + path)}; 0`);
  const walk = async (view, key, times, wait = 250) => {
    const seen = [];
    for (let i = 0; i < times; i++) {
      await view.press(key, wait);
      seen.push(await view.focused());
    }
    return seen;
  };
  const arrowTo = async (chrome, id, key = 'ArrowDown') => {
    for (let i = 0; i < 60 && (await chrome.focused()) !== id; i++) await chrome.press(key, 100);
    return (await chrome.focused()) === id;
  };
  const showing = (chrome) => chrome.evaluate('document.visibilityState === "visible"');

  for (const path of ['/row', '/row-pane'])
    await scenario(`a row at the top that scrolls sideways (${path})`, { url: site.origin + path }, async (app) => {
      const view = await app.page(site.origin);
      await takesKeys(view);
      const shows = (id) =>
        view.evaluate(
          `(() => { const r = ${id}.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`,
        );
      await view.press('ArrowDown', 300);
      check('the highlight starts on the first', await view.focused(), 'p0');
      for (const [key, ids] of [
        ['ArrowRight', ['p1', 'p2', 'p3', 'p4', 'p5']],
        ['ArrowLeft', ['p4', 'p3', 'p2', 'p1', 'p0']],
      ])
        for (const id of ids) {
          await view.press(key, 100);
          check(`${key} goes to ${id}`, await view.focused(), id);
          check(
            `${id} comes to rest on the screen`,
            await until(
              () => shows(id),
              (seen) => seen,
            ),
            true,
          );
          await sleep(700);
          check(`${id} stays there`, await shows(id), true);
        }
      check('the page itself did not move', await view.evaluate('scrollX + scrollY'), 0);
      // Back again while the row still slides to the one that was past the edge.
      await view.press('ArrowRight', 700);
      await view.press('ArrowRight', 0);
      await view.press('ArrowLeft', 1500);
      check('turned round half way, the highlight is on the one before', await view.focused(), 'p1');
      check('and it can be seen', await shows('p1'), true);
    });

  await scenario('a guide that scrolls both ways', { url: `${site.origin}/guide` }, async (app) => {
    const view = await app.page(site.origin);
    await takesKeys(view);
    const seen = (id) =>
      view.evaluate(`(() => { const r = ${id}.getBoundingClientRect(), p = pane.getBoundingClientRect();
        return r.top >= p.top - 1 && r.bottom <= p.bottom + 1 && r.left < innerWidth * 0.9 && r.right > innerWidth * 0.1; })()`);
    await view.press('ArrowDown', 900);
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp']) {
      await view.press(key, 1200);
      const id = await view.focused();
      check(`${key}: ${id} can be seen`, await seen(id), true);
    }
  });

  await scenario('a list that scrolls by itself, down and up', { url: `${site.origin}/list` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1200);
    await walk(view, 'ArrowDown', 10);
    const at = Number((await view.focused()).slice(1));
    check('Down goes down the list', at >= 8, true);
    check(
      'Up goes back through every row of it',
      await walk(view, 'ArrowUp', 5, 500),
      Array.from({ length: 5 }, (_, i) => `r${at - 1 - i}`),
    );
    const down = await walk(view, 'ArrowDown', 5, 400);
    check(
      'and none of them is left out on the way down again',
      down,
      Array.from({ length: 5 }, (_, i) => `r${at - 4 + i}`),
    );
    await go(view, '/grid');
    await sleep(1500);
    await walk(view, 'ArrowDown', 7, 400);
    const card = Number((await view.focused()).slice(1));
    check(
      'a grid of cards goes up row by row too',
      await walk(view, 'ArrowUp', 4, 500),
      Array.from({ length: 4 }, (_, i) => `c${card - 4 * (i + 1)}`),
    );
  });

  await scenario(
    'every row of a long Settings page, up as well as down',
    { url: `${site.origin}/one` },
    async (app) => {
      const view = await app.page(site.origin);
      const chrome = await app.chrome();
      await sleep(1000);
      await view.press('ContextMenu', 600);
      await arrowTo(chrome, 'menu-settings');
      await chrome.press('Enter', 500);
      await arrowTo(chrome, 'settings-privacy');
      await chrome.press('Enter', 500);
      const rows = await chrome.evaluate(
        '[...document.querySelectorAll("#panel button:not(:disabled), #panel input")].map((b) => b.id)',
      );
      const down = [await chrome.focused(), ...(await walk(chrome, 'ArrowDown', rows.length * 2, 150))];
      const up = await walk(chrome, 'ArrowUp', rows.length * 2, 150);
      check('there are enough rows for the page to scroll', rows.length > 8, true);
      check(
        'Down reaches all',
        rows.filter((id) => !down.includes(id)),
        [],
      );
      check(
        'and so does Up',
        rows.filter((id) => !up.includes(id)),
        [],
      );
    },
  );

  // The made-up controller is made in the pages alone. Crumpet Browser reads none while the system says that there is
  // none, which a machine with a /dev/input says and one without cannot: so this one is in a folder standing for it.
  const controllers = mkdtempSync(join(tmpdir(), 'longboard-pads-'));
  writeFileSync(join(controllers, 'js0'), '');
  const withPad = { url: `${site.origin}/first`, args: [`--controllers=${controllers}`] };
  await scenario('one press of a controller does one thing', withPad, async (app) => {
    const view = await app.page(site.origin);
    const chrome = await app.chrome();
    // A controller is only heard in the window that has the keys, and one that lost them leaves the screen after a
    // second. No window manager gives them out here, so chance can take them: then the window is asked for again.
    const inFront = async () =>
      (await Promise.all([view, chrome].map((v) => v.evaluate('document.hasFocus()')))).some(Boolean);
    const settle = async (ms) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(200))
        if (!(await inFront())) await app.again([`--url=${site.origin}/first`]);
    };
    await settle(1000);
    const both = (expression) => Promise.all([view, chrome].map((v) => v.inLayer(expression)));
    const tap = async (button, ms) => {
      await both(`if (globalThis.madePad) madePad.buttons[${button}] = { pressed: true }; 1`);
      await sleep(ms);
      await both(`if (globalThis.madePad) madePad.buttons[${button}] = { pressed: false }; 1`);
      await sleep(900);
    };
    for (const ms of [40, 140, 300]) {
      await go(view, '/first');
      await settle(800);
      await view.evaluate('location.href = "/pad"; 0');
      await sleep(1200);
      await both(PAD);
      await sleep(1300);
      await tap(9, ms);
      check(`Start, held ${ms} ms, opens the menu and leaves it open`, await showing(chrome), true);
      await tap(1, ms);
      check(
        'B shuts it, and the page behind does not go back as well',
        [await showing(chrome), await view.evaluate('location.pathname')],
        [false, '/pad'],
      );
    }
    await tap(1, 90);
    check('the next B is the page’s own', await view.evaluate('location.pathname'), '/first');
  });
  rmSync(controllers, { recursive: true });

  await scenario('a site that lets nothing read a controller', { url: `${site.origin}/no-pads` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1000);
    check(
      'the highlight can read one there all the same',
      await view.inLayer(
        '(() => { try { return typeof navigator.getGamepads().length } catch (e) { return e.name } })()',
      ),
      'number',
    );
    check(
      'and the rest of what the site said still holds',
      await view.evaluate('["camera", "microphone"].map((name) => document.featurePolicy.allowsFeature(name))'),
      [false, false],
    );
  });

  await scenario('buttons made of a component', { url: `${site.origin}/component` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1000);
    for (let i = 0; i < 4; i++) {
      await view.press('ArrowDown', 300);
      await view.press('Enter', 400);
    }
    check('a purchase in one is refused, and another works', await view.evaluate('[...new Set(hits)]'), ['hello']);
  });

  await scenario('a menu that shuts when an entry is chosen', { url: `${site.origin}/menu` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1000);
    for (let i = 0; i < 3 && (await view.focused()) !== 't'; i++) await view.press('ArrowUp', 300);
    await view.press('Enter', 900);
    for (let i = 0; i < 3 && (await view.focused()) !== 'e1'; i++) await view.press('ArrowDown', 300);
    check('its entries are reached', await view.focused(), 'e1');
    await view.press('Enter', 1000);
    const seen = await walk(view, 'ArrowDown', 3, 300);
    check(
      'and then what the page shows instead',
      ['c1', 'c2'].filter((id) => !seen.includes(id)),
      [],
    );
  });

  await scenario('cards taken away and put back', { url: `${site.origin}/keep` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1000);
    for (let i = 0; i < 3 && (await view.focused()) !== 'a1'; i++) await view.press('ArrowDown', 300);
    check('a card has the highlight', await view.focused(), 'a1');
    await view.press('Enter', 800);
    for (let i = 0; i < 3 && (await view.focused()) !== 'back'; i++) await view.press('ArrowDown', 300);
    await view.press('Enter', 1200);
    const seen = [
      await view.focused(),
      ...(await walk(view, 'ArrowDown', 3, 500)),
      ...(await walk(view, 'ArrowUp', 2)),
    ];
    check(
      'they are reached again',
      ['a1', 'a2'].filter((id) => !seen.includes(id)),
      [],
    );
  });

  await scenario('a page that draws itself again, root and all', { url: `${site.origin}/redraw` }, async (app) => {
    const view = await app.page(site.origin);
    await sleep(1000);
    await view.press('ArrowDown', 300);
    await view.evaluate('redraw(); 0');
    await sleep(800);
    await view.press('ArrowDown', 400);
    check('the highlight is drawn on the new page', (await view.ringBox()) !== null, true);
    for (let i = 0; i < 3 && (await view.focused()) !== 'field'; i++) await view.press('ArrowDown', 300);
    await view.press('Enter', 600);
    check(
      'and the on-screen keyboard comes up in it',
      [await view.focused(), await view.keyboardShown()],
      ['field', true],
    );
  });

  await scenario(
    'the menu while a page arrives',
    { url: `${site.origin}/one`, width: 1920, height: 1080 },
    async (app) => {
      const view = await app.page(site.origin);
      const chrome = await app.chrome();
      await sleep(1000);
      await go(view, '/two');
      await sleep(1200);
      const visits = () => JSON.parse(readFileSync(join(app.userData, 'history.json'), 'utf8')).visits;
      await go(view, '/slow');
      await sleep(200);
      await view.press('ContextMenu', 500);
      const sizes = () =>
        chrome.evaluate(
          '[...document.querySelectorAll("#panel h1, #panel button .text")].slice(0, 6).map((n) => parseFloat(getComputedStyle(n).fontSize))',
        );
      const beside = await sizes();
      check('it is a strip beside the page', await chrome.evaluate('innerWidth < screen.width * 0.9'), true);
      await arrowTo(chrome, 'menu-address', 'ArrowUp');
      await chrome.press('Enter', 300);
      await chrome.type('typed so far');
      const arrived = () =>
        until(
          async () => (await visits()).some((v) => v.title === 'Arrived'),
          (there) => there,
          90,
        );
      await arrived();
      await sleep(500);
      check(
        'what is being typed in its address field is kept',
        await chrome.evaluate('document.getElementById("menu-address").value'),
        'typed so far',
      );
      for (let i = 0; i < 4 && (await showing(chrome)); i++) await chrome.press('Escape', 500);

      await go(view, '/one');
      await sleep(1200);
      await go(view, '/slow?again');
      await sleep(200);
      await view.press('ContextMenu', 500);
      await arrowTo(chrome, 'menu-tabs');
      if ((await chrome.focused()) !== 'menu-history') await chrome.press('ArrowRight', 150);
      await chrome.press('Enter', 500);
      await arrowTo(chrome, `visit-${site.origin}/two`);
      await chrome.press('ArrowRight', 200);
      const row = await chrome.focused();
      check('a page in the history has a cross beside it', row.startsWith('forget-visit-'), true);
      await until(visits, (v) => v[0]?.url.endsWith('/slow?again'), 90);
      await sleep(500);
      check('and the highlight stays with that page when another arrives above it', await chrome.focused(), row);
      await chrome.press('Enter', 500);
      const gone = row.slice('forget-visit-'.length);
      const left = (await visits()).map((v) => v.url);
      check(
        'so that one is forgotten, and not the new one',
        [left.includes(gone), left.some((u) => u.endsWith('/slow?again'))],
        [false, true],
      );

      for (let i = 0; i < 4 && (await showing(chrome)); i++) await chrome.press('Escape', 500);
      await go(view, '/long-title');
      await sleep(1200);
      await view.press('ContextMenu', 500);
      await arrowTo(chrome, 'menu-address', 'ArrowUp');
      await chrome.press('Enter', 300);
      await chrome.press('Escape', 200);
      for (let i = 0; i < 20; i++) await chrome.press('Backspace', 10);
      await chrome.type('invented');
      const site1 = `(() => { const s = document.querySelector('#suggest-0 .sub'); const b = s?.closest('button');
        return s && s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().bottom <= b.getBoundingClientRect().bottom ? s.textContent : null })()`;
      check(
        'a suggestion says which site it goes to, however long its title',
        await until(
          () => chrome.evaluate(site1),
          (t) => !!t,
          30,
        ),
        '127.0.0.1',
      );
      for (let i = 0; i < 4 && (await showing(chrome)); i++) await chrome.press('Escape', 500);
      await view.press('BrowserHome', 1000);
      await chrome.press('ContextMenu', 600);
      const alone = await sizes();
      check(
        'the menu over Home is as wide as the screen',
        await chrome.evaluate('innerWidth >= screen.width * 0.9'),
        true,
      );
      check('and its words are no larger than they are beside a page', beside.slice(0, 3), alone.slice(0, 3));
    },
  );

  await scenario(
    'what a site inside another was allowed',
    { url: `${site.origin}/one`, args: ['--host-resolver-rules=MAP framed.test 127.0.0.1'] },
    async (app) => {
      const view = await app.page(site.origin);
      const chrome = await app.chrome();
      await sleep(800);
      const kept = () => {
        try {
          return JSON.parse(readFileSync(join(app.userData, 'sites.json'), 'utf8'));
        } catch {
          return {};
        }
      };
      await view.evaluate(`(() => { const f = document.createElement('iframe'); f.allow = 'geolocation';
        f.src = ${JSON.stringify(`${site.origin.replace('127.0.0.1', 'localhost')}/asks`)}; document.body.append(f) })(); 0`);
      await until(
        () => chrome.focused(),
        (id) => id === 'prompt-deny',
        60,
      );
      await chrome.press('Enter', 600);
      check('the answer is kept under its own name', Object.keys(kept()), ['localhost']);
      await view.press('ContextMenu', 500);
      await arrowTo(chrome, 'menu-settings');
      await chrome.press('Enter', 500);
      await arrowTo(chrome, 'settings-access');
      await chrome.press('Enter', 500);
      check('Settings lists it', await arrowTo(chrome, 'answered-localhost'), true);
      await chrome.press('Enter', 400);
      check('one press only asks', Object.keys(kept()), ['localhost']);
      await chrome.press('Enter', 600);
      check(
        'and a second forgets it',
        [Object.keys(kept()), await chrome.evaluate('!!document.getElementById("answered-localhost")')],
        [[], false],
      );
    },
  );

  await scenario(
    'a button given another job, after everything is put back',
    { url: `${site.origin}/one`, config: { keys: { F6: 'back' } } },
    async (app) => {
      const view = await app.page(site.origin);
      const chrome = await app.chrome();
      await sleep(800);
      await go(view, '/two');
      await sleep(1000);
      await view.press('F6', 1000);
      check('the job works', await view.evaluate('location.pathname'), '/one');
      await go(view, '/two');
      await sleep(1000);
      await view.press('ContextMenu', 500);
      await arrowTo(chrome, 'menu-settings');
      await chrome.press('Enter', 500);
      await arrowTo(chrome, 'settings-reset');
      await chrome.press('Enter', 400);
      await chrome.press('Enter', 800);
      for (let i = 0; i < 4 && (await showing(chrome)); i++) await chrome.press('Escape', 500);
      await view.press('F6', 1000);
      check('and is gone at once when Settings are put back', await view.evaluate('location.pathname'), '/two');
    },
  );
  site.close();
}
