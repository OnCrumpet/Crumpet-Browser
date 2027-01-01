// Typing from a phone into a website's fields, those in frames among them,
// and the on-screen keyboard's "phone" key. What the phone's page is given,
// and what is refused, is in keys-suggestions.mjs.
import nacl from 'tweetnacl';
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const url64 = (bytes) => Buffer.from(bytes).toString('base64url');

/** A made-up phone: the key a scripted run is given, and what sends a sealed message as the phone's page does. */
function phone() {
  const key = nacl.randomBytes(32);
  let n = 0;
  let at = null;
  return {
    args: ['--phone-at=127.0.0.1', `--phone-key=${url64(key)}`],
    /** Reads the address off the panel that shows the code. False when it is not showing. */
    scan: async (chrome) => {
      const words = await until(
        () => chrome.evaluate('document.getElementById("panel")?.textContent ?? ""'),
        (t) => /http:\/\/127\.0\.0\.1:\d+/.test(t),
      );
      at = /http:\/\/127\.0\.0\.1:\d+/.exec(words)?.[0] ?? null;
      return at !== null;
    },
    address: () => at,
    send: async (message) => {
      const nonce = nacl.randomBytes(24);
      const box = nacl.secretbox(new TextEncoder().encode(JSON.stringify({ n: ++n, ...message })), nonce, key);
      const answer = await fetch(`${at}/send`, { method: 'POST', body: url64(Buffer.concat([nonce, box])) });
      if (answer.status !== 200) return null;
      const all = Buffer.from(await answer.text(), 'base64url');
      const plain = nacl.secretbox.open(all.subarray(24), all.subarray(0, 24), key);
      return plain && JSON.parse(new TextDecoder().decode(plain));
    },
  };
}

/** Moves the keyboard's highlight from its first key to "phone". */
async function toPhoneKey(page) {
  for (let i = 0; i < 4; i++) await page.press('ArrowDown', 100);
  for (let i = 0; i < 5; i++) await page.press('ArrowRight', 100);
}
const panelGone = (chrome) =>
  until(
    () => chrome.evaluate('document.getElementById("panel") === null'),
    (gone) => gone === true,
  );

/** Runs this file's scenarios, one after another. */
export default async function run() {
  {
    const p = phone();
    await scenario(
      'what a phone is told is selected on the TV',
      { url: `${site.origin}/signin.html`, args: ['--zoom=1', ...p.args] },
      async (app) => {
        const page = await app.page(site.origin);
        const chrome = await app.chrome();
        const host = new URL(site.origin).host;
        const values = () =>
          page.evaluate('["find", "email", "secret"].map((id) => document.getElementById(id).value)');
        const told = async (kind) =>
          (
            await until(
              () => p.send({ t: 'look' }),
              (a) => a?.view?.kind === kind,
            )
          )?.view;
        await sleep(800);
        await page.press('ArrowDown', 300);
        await page.press('Enter', 400);
        await page.click(await page.keyboardKey('phone'), 600);
        await p.scan(chrome);
        await p.send({ t: 'hello' });
        await panelGone(chrome);
        const find = await told('text');
        check('a text field, by its label and its site', [find?.label, find?.site], ['Find a film', host]);
        const typed = await p.send({ t: 'text', v: 'harbour', field: find?.field });
        check(
          'text for it is typed, and the phone is told so',
          [typed?.ok, await values()],
          [true, ['harbour', '', '']],
        );
        await page.press('ArrowDown', 400);
        const login = await told('login');
        check(
          'in a sign-in form, the site it is for and that it wants a name too',
          [login?.place, login?.site, login?.user],
          [site.origin, host, true],
        );
        const late = await p.send({ t: 'text', v: 'late', field: find?.field });
        check('text for the field before is refused', [late?.ok, await values()], [false, ['harbour', '', '']]);
        const filled = await p.send({
          t: 'login',
          user: 'someone@example.test',
          password: 'made up',
          field: login?.field,
          place: login?.place,
        });
        check('a scripted run fills in no sign-in', [filled?.ok, await values()], [false, ['harbour', '', '']]);
        await page.press('ArrowDown', 300);
        await page.press('ArrowDown', 400);
        check('on a button, nothing is selected', (await told('none'))?.kind, 'none');
        const opened = await p.send({ t: 'open', v: `${site.origin}/article.html` });
        check(
          'and an address from the phone is opened',
          [opened?.ok, !!(await app.view((u) => u.endsWith('/article.html'), 40))],
          [true, true],
        );
        const next = await app.page(`${site.origin}/article.html`);
        await next.evaluate('navigator.geolocation.getCurrentPosition(() => {}, () => {}); 0');
        const question = () => chrome.evaluate('document.getElementById("panel")?.textContent ?? ""');
        const asks = (t) => /wants to/.test(t);
        check('a question is put', asks(await until(question, asks)), true);
        const past = await p.send({ t: 'open', v: `${site.origin}/home.html` });
        await sleep(400);
        check(
          'and an address from the phone does not get past it',
          [past?.ok, asks(await question()), await next.evaluate('location.pathname')],
          [false, true, '/article.html'],
        );
      },
    );
  }

  // As Netflix has it: the name first, with the password field there already but folded away.
  {
    const p = phone();
    await scenario(
      'what a phone is told of a sign-in in two steps',
      { url: `${site.origin}/signin-steps.html`, args: ['--zoom=1', ...p.args] },
      async (app) => {
        const page = await app.page(site.origin);
        const chrome = await app.chrome();
        const told = async (kind) =>
          (
            await until(
              () => p.send({ t: 'look' }),
              (a) => a?.view?.kind === kind,
            )
          )?.view;
        await sleep(800);
        await page.press('ArrowDown', 300);
        await page.press('Enter', 400);
        await page.click(await page.keyboardKey('phone'), 600);
        await p.scan(chrome);
        await p.send({ t: 'hello' });
        await panelGone(chrome);
        await sleep(400);
        await page.press('ArrowDown', 400);
        check('first the name alone, by its label', (await told('user'))?.label, 'Email');
        await page.evaluate('document.getElementById("next").style.height = "auto"; 0');
        check('and the password once the page shows it', (await told('login'))?.user, true);
        await page.evaluate('document.getElementById("next").style.height = "0"; 0');
        // A cookie question takes the cursor, and the highlight stays on the box.
        await page.evaluate(
          '{ const d = document.createElement("div"); d.tabIndex = 0; document.body.append(d); d.focus(); } 0',
        );
        const still = await told('user');
        const typed = await p.send({ t: 'text', v: 'someone@example.test', field: still?.field });
        check(
          'the box the highlight is on is still told of, and typed into, when the page moved the cursor',
          [still?.label, typed?.ok, await page.evaluate('document.getElementById("email").value')],
          ['Email', true, 'someone@example.test'],
        );
        // Other ways a page puts a step out of sight. Each is shown whole first, so that the answer has to change.
        const wrap = (css) =>
          page.evaluate(`document.getElementById("next").style.cssText = ${JSON.stringify(css)}; 0`);
        const whole = async () => {
          await wrap('');
          return (await told('login'))?.kind;
        };
        await page.evaluate('document.getElementById("email").focus(); 0');
        for (const [how, css] of [
          ['folded to a pixel', 'width:1px;height:1px;overflow:hidden'],
          ['folded in a box that scrolls', 'height:0;overflow:auto'],
          ['parked beside the window', 'position:absolute;left:-9999px'],
        ]) {
          const before = await whole();
          await wrap(css);
          check(`a password field ${how} is not asked for`, [before, (await told('user'))?.kind], ['login', 'user']);
        }
        await whole();
        await page.evaluate(
          '{ let d = document.getElementById("next"); const all = [...d.childNodes]; d.style.opacity = "0"; for (let i = 0; i < 14; i++) { const x = document.createElement("div"); d.append(x); d = x; } d.append(...all); } 0',
        );
        check('nor one deep inside something transparent', (await told('user'))?.kind, 'user');
        // A sign-in dropped down from a bar that clips is in full view.
        await whole();
        await page.evaluate(
          '{ const f = document.querySelector("form"); const bar = document.createElement("div"); bar.id = "bar"; bar.style.cssText = "height:40px;overflow:hidden"; f.before(bar); bar.append(f); f.style.cssText = "position:absolute;top:200px"; document.getElementById("email").focus(); } 0',
        );
        await sleep(500);
        check('a sign-in that hangs below a bar that clips is asked for', (await told('login'))?.user, true);
        await page.evaluate(
          '{ const f = document.querySelector("form"); document.getElementById("bar").replaceWith(f); f.style.cssText = ""; document.getElementById("email").focus(); } 0',
        );
        // A card that cuts off the step that is not its turn.
        await wrap('transform:translateX(420px)');
        await page.evaluate(
          'document.querySelector("form").style.cssText = "width:400px;margin-left:500px;overflow:hidden"; 0',
        );
        await sleep(500);
        check('nor one on the next slide of a card', (await told('user'))?.kind, 'user');
        await wrap('transform:none');
        check('until the card has turned to it', (await told('login'))?.user, true);
        const first = 'document.querySelector("form > label").style';
        // The name slides out of the card, with the highlight left behind on it, and the cursor elsewhere.
        await page.evaluate(
          `document.getElementById("email").setAttribute("data-longboard-focus", ""); document.querySelector("body > div").focus(); ${first}.cssText = "display:block;transform:translateX(-420px)"; 0`,
        );
        check('a name that slid out of its card is not typed into', (await told('none'))?.kind, 'none');
        await page.evaluate('document.getElementById("secret").focus(); 0');
        check('nor asked for beside the password', (await told('login'))?.user, false);
        await page.evaluate(
          `${first}.cssText = ""; document.querySelector("form").style.cssText = ""; document.getElementById("email").focus(); 0`,
        );
        // All of the page pinned to the window, in a body that clips and so has no height of its own.
        await page.evaluate(
          'document.body.style.cssText = "margin:0;overflow:hidden"; document.querySelector("form").style.cssText = "position:fixed;top:300px;left:60px"; for (const x of document.querySelectorAll("body > label")) x.remove(); document.getElementById("next").style.height = "auto"; 0',
        );
        check('a sign-in pinned to the window is seen too', (await told('login'))?.user, true);
        // The first step slides away, and the page puts the cursor on something else.
        await page.evaluate(
          'document.querySelector("form").style.transform = "translateX(-3000px)"; document.querySelector("body > div").focus(); 0',
        );
        const gone = await told('none');
        const stray = await p.send({ t: 'text', v: ' stray' });
        check(
          'a box that slid off the screen is not typed into',
          [gone?.kind, stray?.ok, await page.evaluate('document.getElementById("email").value')],
          ['none', false, 'someone@example.test'],
        );
      },
    );
  }

  // The phone's own page, laid out by the same engine at a phone's size.
  {
    const p = phone();
    await scenario(
      "the remote's place on the phone's page",
      { url: `${site.origin}/form.html`, args: p.args },
      async (app) => {
        const first = await app.page(site.origin);
        const chrome = await app.chrome();
        await sleep(800);
        await first.press('ArrowDown', 300);
        await first.press('Enter', 400);
        await first.click(await first.keyboardKey('phone'), 600);
        await p.scan(chrome);
        const at = p.address();
        await first.evaluate(`location.href = "${at}/"; 0`);
        await app.view((u) => u.startsWith(at), 40);
        const page = await app.page(at);
        await until(
          () => page.evaluate('!!document.getElementById("remote")'),
          (there) => there,
        );
        const tops = await page.evaluate(`(async () => {
        const frame = document.createElement('div');
        frame.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:664px;overflow:hidden;transform:translate(0)';
        const main = document.querySelector('main');
        main.style.height = '664px';
        document.body.append(frame);
        frame.append(main);
        const at = (id) => document.getElementById(id);
        const top = () => Math.round(at('remote').getBoundingClientRect().top);
        const all = [];
        for (const [login, lines] of [[false, false], [false, true], [true, false], [true, true]]) {
          at('typing').hidden = login;
          at('login').hidden = !login;
          for (const id of ['warn', 'login-warn', 'edit', 'send']) at(id).hidden = !lines;
          for (const id of ['warn', 'login-warn']) at(id).textContent = 'A line that is long enough to need more than one row. '.repeat(3);
          all.push(top());
        }
        return all;
      })()`);
        check(
          'is the same with a box, a sign-in and a warning above it',
          [tops.length, new Set(tops).size, tops[0] > 300 && tops[0] < 500],
          [4, 1, true],
        );
      },
    );
  }

  {
    const p = phone();
    await scenario(
      'the phone key, for a field of the page itself',
      { url: `${site.origin}/form.html`, args: ['--zoom=1', ...p.args] },
      async (app) => {
        const page = await app.page(site.origin);
        const chrome = await app.chrome();
        const value = () => page.evaluate('document.getElementById("name").value');
        await sleep(800);
        await page.press('ArrowDown', 300);
        await page.press('Enter', 400);
        await toPhoneKey(page);
        await page.hold('Enter', 1300);
        await sleep(300);
        check('OK on "phone", even held, shows the code to scan', await p.scan(chrome), true);
        check('and the keyboard is put away', await page.keyboardShown(), false);
        await p.send({ t: 'hello' });
        check('once the phone is there the code goes by itself', await panelGone(chrome), true);
        await sleep(400);
        await p.send({ t: 'text', v: 'from the phone' });
        check(
          'and what it sends is typed into the field',
          await until(value, (v) => v === 'from the phone'),
          'from the phone',
        );
        await p.send({ t: 'key', v: 'delete' });
        check(
          "the phone's Delete takes a letter off",
          await until(value, (v) => v === 'from the phon'),
          'from the phon',
        );
        // Text sent while the code is showing, as from a phone that was there already.
        await page.press('Escape', 400);
        await page.press('Enter', 400);
        await page.click(await page.keyboardKey('phone'), 600);
        check('"phone" clicked with a mouse shows it again', await p.scan(chrome), true);
        await p.send({ t: 'text', v: '!' });
        check('text sent with the code showing puts it away', await panelGone(chrome), true);
        check('and is typed all the same', (await until(value, (v) => v.includes('!'))).includes('!'), true);
      },
    );
  }

  {
    const p = phone();
    await scenario('the phone key, on Home', { args: p.args }, async (app) => {
      const chrome = await app.chrome();
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      await chrome.press('Enter', 500);
      await chrome.click(await chrome.keyboardKey('phone'), 600);
      check('it shows the code', await p.scan(chrome), true);
      await p.send({ t: 'hello' });
      check(
        'and then the address field is back, with the cursor in it',
        await until(
          () => chrome.evaluate('document.activeElement?.id'),
          (id) => id === 'address',
        ),
        'address',
      );
      await p.send({ t: 'text', v: 'films tonight' });
      const typed = () => chrome.evaluate('document.getElementById("address")?.value');
      check('what the phone sends goes there', await until(typed, (v) => v === 'films tonight'), 'films tonight');
    });
  }

  {
    const p = phone();
    await scenario(
      'typing from a phone into a frame from another site',
      { url: `${site.origin}/frames.html`, args: p.args },
      async (app) => {
        const page = await app.page(`${site.origin}/frames.html`);
        const chrome = await app.chrome();
        const messages = () => page.evaluate('__frame.messages');
        const last = async (word) => (await messages()).filter((m) => m.startsWith(word)).at(-1);
        await sleep(1000);
        for (const key of ['ArrowDown', 'ArrowDown']) await page.press(key);
        await page.press('Enter', 900);
        await page.press('ArrowLeft', 500);
        await page.press('Enter', 900);
        await toPhoneKey(page);
        await page.press('Enter', 600);
        check('the keyboard for a field in a frame has the phone key too', await p.scan(chrome), true);
        await p.send({ t: 'hello' });
        await panelGone(chrome);
        await sleep(400);
        await p.send({ t: 'text', v: 'someone@example.test' });
        check(
          'what the phone sends is typed into the field in the frame',
          await until(
            () => last('typed '),
            (m) => m === 'typed someone@example.test',
          ),
          'typed someone@example.test',
        );
        await p.send({ t: 'key', v: 'delete' });
        check(
          "and the phone's Delete reaches it",
          await until(
            () => last('typed '),
            (m) => m === 'typed someone@example.tes',
          ),
          'typed someone@example.tes',
        );
        await p.send({ t: 'key', v: 'enter' });
        check(
          'and its Enter',
          await until(
            () => last('key '),
            (m) => m === 'key Enter',
          ),
          'key Enter',
        );
        // With the on-screen keyboard up: the text goes in, and the keyboard goes.
        await page.press('Escape', 500);
        await page.press('Enter', 900);
        check('the keyboard is up again', await page.keyboardShown(), true);
        await p.send({ t: 'text', v: 't' });
        check(
          'text puts the keyboard away, as on the page itself',
          [
            await until(
              () => last('typed '),
              (m) => m === 'typed someone@example.test',
            ),
            await until(
              () => page.keyboardShown(),
              (up) => up === false,
            ),
          ],
          ['typed someone@example.test', false],
        );
        await page.press('Escape', 500);
        await p.send({ t: 'key', v: 'right' });
        check(
          "the phone's arrows move the highlight in the frame",
          await until(
            () => last('at '),
            (m) => m === 'at inside',
          ),
          'at inside',
        );
        await p.send({ t: 'text', v: 'nowhere' });
        check(
          'with no field selected in the frame, the TV says to choose one',
          await until(
            () => page.toastText(),
            (t) => /Choose a text field/.test(t ?? ''),
          ),
          'Choose a text field on the TV first, then send again',
        );
        await page.press('ArrowLeft', 400);
        await page.press('ArrowDown', 500);
        await page.press('Enter', 600);
        await p.send({ t: 'text', v: 'never typed' });
        await sleep(600);
        check(
          'a scripted run types nothing into a password field in a frame',
          [await last('at '), (await messages()).some((m) => m.includes('never'))],
          ['at secret', false],
        );
        const framed = (await p.send({ t: 'look' }))?.view;
        const inner = new URL(site.origin);
        inner.hostname = 'localhost';
        check(
          "a sign-in in a frame is for the frame's own site",
          [framed?.kind, framed?.site, framed?.place],
          ['login', inner.host, inner.origin],
        );
      },
    );
  }

  {
    const p = phone();
    await scenario(
      'typing from a phone into a form in a frame inside a frame',
      { url: `${site.origin}/frame-steps.html`, args: p.args },
      async (app) => {
        const page = await app.page(`${site.origin}/frame-steps.html`);
        const chrome = await app.chrome();
        const said = async () => (await page.evaluate('__frame.messages')).filter((m) => typeof m === 'string').at(-1);
        await sleep(1500);
        for (let i = 0; i < 4; i++) await page.press('ArrowDown', 900);
        await page.press('Enter', 1000);
        await toPhoneKey(page);
        await page.press('Enter', 600);
        check('the code is shown', await p.scan(chrome), true);
        await p.send({ t: 'hello' });
        await panelGone(chrome);
        await sleep(400);
        await p.send({ t: 'text', v: 'two deep' });
        check('the text arrives', await until(said, (m) => m === 'second: two deep'), 'second: two deep');
      },
    );
  }

  // Clicked, a field in a frame has the cursor with no highlight in the frame. The page took the keys back
  // from the frame as the code came up, and the text was refused (Apple TV's sign-in, 2026-12-22).
  {
    const p = phone();
    await scenario(
      'typing from a phone into a field in a frame clicked with the pointer',
      { url: `${site.origin}/frames.html`, args: p.args },
      async (app) => {
        const page = await app.page(`${site.origin}/frames.html`);
        const chrome = await app.chrome();
        const typed = async () =>
          (await page.evaluate('__frame.messages')).filter((m) => m.startsWith('typed ')).at(-1) ?? null;
        await sleep(1000);
        // The text field in the frame (test/fixtures/inner.html): 20 pixels in from the frame's border, 115 down, 160 by 30.
        const box = await page.evaluate(
          '(() => { const r = document.getElementById("frame").getBoundingClientRect(); return { l: r.left, t: r.top }; })()',
        );
        const field = { x: box.l + 2 + 20 + 80, y: box.t + 2 + 115 + 15 };
        await page.press('F2', 500);
        await page.pointTo(field.x, field.y);
        await page.press('Enter', 900);
        check('the keyboard comes up', await page.keyboardShown(), true);
        await toPhoneKey(page);
        await page.press('Enter', 600);
        check('its phone key shows the code', await p.scan(chrome), true);
        await p.send({ t: 'hello' });
        await panelGone(chrome);
        check(
          'once the phone is there the keyboard is back for the field, so the remote is not left without keys',
          await until(
            () => page.keyboardShown(),
            (up) => up === true,
          ),
          true,
        );
        await p.send({ t: 'text', v: 'clicked' });
        check('the text arrives', await until(typed, (m) => m === 'typed clicked'), 'typed clicked');
        check(
          'the keyboard goes, and the pointer is back',
          [
            await until(
              () => page.keyboardShown(),
              (up) => up === false,
            ),
            (await page.pointerAt()) !== null,
          ],
          [false, true],
        );
        await p.send({ t: 'text', v: ' twice' });
        check('more text arrives too', await until(typed, (m) => m === 'typed clicked twice'), 'typed clicked twice');
      },
    );
  }
}
