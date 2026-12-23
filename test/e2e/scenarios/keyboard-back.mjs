// Back with the on-screen keyboard up puts the keyboard away and does
// nothing else (Andrew, 2026-12-14: "Back should always make the keyboard
// disappear when pressed when the keyboard is up"), however Back is pressed:
// held, so that the key repeats, or as a desk keyboard's Alt+Left; on a
// page, on Home, and for a field inside a frame, reached with the highlight
// or clicked with the pointer. Only a second Back does what Back does.
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** Runs this file's scenarios, one after another. */
export default async function run() {
  await scenario(
    'Back held with the keyboard up, on a page',
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press, focused } = page;
      await sleep(800);
      // A place to go back to that is this same page, so going back can be seen.
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('ArrowDown', 300);
      await press('Enter', 400);
      check('OK on the field brings the keyboard up', [await focused(), await page.keyboardShown()], ['name', true]);
      await page.hold('Escape', 1300);
      await sleep(500);
      check(
        'Back held puts the keyboard away and does nothing else: the page stays, and so does the cursor in the field',
        [await page.keyboardShown(), await evaluate('location.hash'), await evaluate('document.activeElement?.id')],
        [false, '#further', 'name'],
      );
      await press('Enter', 400);
      check('OK on the field brings the keyboard back', await page.keyboardShown(), true);
      await press('Escape', 400);
      check(
        'Back puts it away again',
        [await page.keyboardShown(), await evaluate('document.activeElement?.id')],
        [false, 'name'],
      );
      await press('Escape', 400);
      check(
        'a second Back leaves the field, as Back always has',
        await evaluate('document.activeElement === document.body'),
        true,
      );
      await press('Escape', 800);
      check('and the next goes back', await evaluate('location.hash'), '');
    },
  );

  await scenario(
    'a text field clicked with the pointer again after Back',
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press } = page;
      await sleep(800);
      const box = await evaluate(
        '(() => { const r = document.getElementById("name").getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })()',
      );
      await press('F2', 500);
      check('the pointer can be walked onto the field', await page.pointTo(box.x, box.y), true);
      await press('Enter', 700);
      check(
        'clicking it brings the keyboard up and puts the pointer away',
        [await page.keyboardShown(), await page.pointerAt()],
        [true, null],
      );
      await press('Escape', 500);
      check(
        'Back puts the keyboard away; the cursor stays in the field',
        [await page.keyboardShown(), await evaluate('document.activeElement?.id')],
        [false, 'name'],
      );
      await press('F2', 500);
      check('the pointer comes back to the field', await page.pointTo(box.x, box.y), true);
      await press('Enter', 700);
      check(
        'clicking the field again, which still has the cursor, brings the keyboard back',
        [await page.keyboardShown(), await page.pointerAt()],
        [true, null],
      );
    },
  );

  await scenario(
    'the hide key, and the keyboard clicked with a mouse',
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press, click } = page;
      const state = async () => [await page.keyboardShown(), await evaluate('document.activeElement?.id')];
      const value = () => evaluate('document.getElementById("name").value');
      await sleep(800);
      await evaluate(`window.__heard = [];
        for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick'])
          window.addEventListener(t, () => __heard.push(t), true); 0`);
      await press('ArrowDown', 300);
      await press('Enter', 400);
      for (let i = 0; i < 4; i++) await press('ArrowDown', 80);
      for (let i = 0; i < 9; i++) await press('ArrowRight', 80);
      await page.hold('Enter', 1300);
      await sleep(400);
      check('OK on hide, even held, puts the keyboard away; the cursor stays', await state(), [false, 'name']);
      await press('Enter', 400);
      check('OK on the field brings it back', await state(), [true, 'name']);
      for (const word of ['c', 'a', 'shift', 'B', 'space', 'del', '!#?', '&'])
        await click(await page.keyboardKey(word));
      check('clicked keys type, change face and delete', await value(), 'caB&');
      check('and the keyboard and the cursor stay', await state(), [true, 'name']);
      const box = await page.keyboardBox();
      const key = await page.keyboardKey('1');
      await click({ x: box.left + 4, y: key.y });
      check(
        'a click beside the keys, on the keyboard, does nothing',
        [await value(), ...(await state())],
        ['caB&', true, 'name'],
      );
      await evaluate(`document.querySelector('longboard-overlay').dispatchEvent(
        new MouseEvent('click', { bubbles: true, clientX: ${key.x}, clientY: ${key.y} })); 0`);
      await sleep(300);
      check('a click the page made up types nothing', await value(), 'caB&');
      await evaluate('__heard.length = 0; 0');
      await click(await page.keyboardKey('hide'), 500);
      check('hide clicked puts the keyboard away; the cursor stays', await state(), [false, 'name']);
      check('the page heard none of it', await evaluate('__heard'), []);
      await click({ x: key.x, y: key.y });
      check("with the keyboard gone, a click there is the page's", (await evaluate('__heard')).includes('click'), true);
    },
  );

  await scenario(
    'a finger on a text field, and on the keyboard',
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, tap } = page;
      await sleep(800);
      const field = await evaluate(`(() => {
        const r = document.getElementById('name').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      await tap(field, 500);
      check(
        'a finger on a field brings the keyboard up, as a click does',
        [await page.keyboardShown(), await evaluate('document.activeElement?.id')],
        [true, 'name'],
      );
      const key = await page.keyboardKey('c');
      if (key) await tap(key);
      check('and a finger on its keys types', await evaluate('document.getElementById("name").value'), 'c');
    },
  );

  await scenario('the keyboard clicked with a mouse, on Home', {}, async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    await chrome.press('Enter', 500);
    for (const word of ['a', 'b']) await chrome.click(await chrome.keyboardKey(word));
    check(
      'clicked keys type in the address field',
      [await chrome.evaluate('document.getElementById("address")?.value'), await chrome.keyboardShown()],
      ['ab', true],
    );
    await chrome.click(await chrome.keyboardKey('hide'), 500);
    check(
      'hide clicked puts the keyboard away and leaves the field',
      [await chrome.keyboardShown(), await chrome.evaluate('document.activeElement?.id')],
      [false, 'address'],
    );
  });

  await scenario(
    "the keyboard for a frame's field: clicked, and hide held",
    { url: `${site.origin}/frames.html` },
    async (app) => {
      const page = await app.page(`${site.origin}/frames.html`);
      const { evaluate, press, click } = page;
      const typed = async () => (await evaluate('__frame.messages')).filter((m) => m.startsWith('typed ')).at(-1);
      await sleep(1000);
      await press('ArrowDown');
      await press('ArrowDown');
      await press('Enter', 900);
      await press('ArrowLeft', 500);
      await press('Enter', 900);
      check('the keyboard is up for the field in the frame', await page.keyboardShown(), true);
      for (const word of ['a', 'b']) await click(await page.keyboardKey(word), 600);
      check(
        'clicked keys type into it, and the keyboard stays',
        [await typed(), await page.keyboardShown()],
        ['typed ab', true],
      );
      await click(await page.keyboardKey('hide'), 700);
      check(
        "hide clicked puts it away, and the keys are the frame's",
        [await page.keyboardShown(), await evaluate('document.activeElement?.id')],
        [false, 'frame'],
      );
      await press('Enter', 900);
      check('OK on the field brings it back', await page.keyboardShown(), true);
      for (let i = 0; i < 4; i++) await press('ArrowDown', 120);
      for (let i = 0; i < 9; i++) await press('ArrowRight', 120);
      await page.hold('Enter', 1300);
      await sleep(600);
      check('OK held on hide puts it away, once', await page.keyboardShown(), false);
    },
  );

  await scenario(
    "a desk keyboard's Alt+Left with the keyboard up",
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press } = page;
      await sleep(800);
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('ArrowDown', 300);
      await press('Enter', 400);
      check('the keyboard is up', await page.keyboardShown(), true);
      const altLeft = { modifiers: 1 };
      await page.keyDown('ArrowLeft', altLeft);
      await page.keyUp('ArrowLeft');
      await sleep(800);
      check(
        'Alt+Left, Back on a desk keyboard, only puts the keyboard away',
        [await page.keyboardShown(), await evaluate('location.hash'), await evaluate('document.activeElement?.id')],
        [false, '#further', 'name'],
      );
      await page.keyDown('ArrowLeft', altLeft);
      await page.keyUp('ArrowLeft');
      await sleep(800);
      check('with the keyboard gone it goes back', await evaluate('location.hash'), '');
    },
  );

  await scenario(
    'the menu key with the keyboard up',
    { url: `${site.origin}/form.html`, args: ['--zoom=1'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press } = page;
      const chrome = await app.chrome();
      await sleep(800);
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('ArrowDown', 300);
      await press('Enter', 400);
      check('the keyboard is up', await page.keyboardShown(), true);
      await press('ContextMenu', 800);
      check(
        'the menu opens and the keyboard goes: it is not left showing beside the menu',
        [await chrome.evaluate('document.querySelector("#panel h1")?.textContent'), await page.keyboardShown()],
        ['Menu', false],
      );
      await chrome.press('Escape', 700);
      check(
        'Back closes the menu, and the page is where it was',
        [
          await chrome.evaluate('!!document.querySelector("#panel h1")'),
          await page.keyboardShown(),
          await evaluate('location.hash'),
        ],
        [false, false, '#further'],
      );
    },
  );

  // Back in an empty search box also has the shell press Escape for the site. With the shell slow
  // to press it, the person's next Back comes first. Each press must act once: the next Back is
  // Back, and the shell's Escape, when it comes, is the site's and nothing more.
  await scenario(
    'a slow shell: Back again before its own Escape for an empty search box has come',
    { url: `${site.origin}/home.html`, args: ['--late-own-keys=2500'] },
    async (app) => {
      const page = await app.page(site.origin);
      const { evaluate, press } = page;
      await sleep(800);
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('/', 700);
      check(
        'the search key puts the cursor in the search box, with the keyboard',
        [await evaluate('document.activeElement?.id'), await page.keyboardShown()],
        ['search', true],
      );
      await press('Escape', 1300);
      check(
        'Back puts the keyboard away',
        [await page.keyboardShown(), await evaluate('document.activeElement?.id')],
        [false, 'search'],
      );
      await press('Escape', 300);
      check(
        'Back again, before the late Escape, leaves the box and nothing more',
        [await evaluate('document.activeElement === document.body'), await evaluate('location.hash')],
        [true, '#further'],
      );
      await sleep(2500);
      check(
        "the shell's Escape, when it comes, is not a Back of its own: the page has not gone back",
        await evaluate('location.hash'),
        '#further',
      );
      await press('Escape', 900);
      check('the next Back goes back', await evaluate('location.hash'), '');
    },
  );

  // The shell may send Home a new state at any moment, and Home is drawn again. (Seen in a test,
  // 2026-12-14: one that came as the field opened left Home showing a field that Back could not
  // put away.) A remote's Home button on Home is such a moment, at will.
  await scenario('Home drawn again while its field is typed in', {}, async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    await chrome.press('Enter', 500);
    await chrome.press('Enter', 300); // "a" on the on-screen keyboard
    check(
      'the field is up with the keyboard, and "a" typed',
      [
        await chrome.evaluate('document.activeElement?.id'),
        await chrome.keyboardShown(),
        await chrome.evaluate('document.getElementById("address")?.value'),
      ],
      ['address', true, 'a'],
    );
    await chrome.press('BrowserHome', 600);
    check(
      'drawn again, the field keeps what is typed, the cursor and the keyboard',
      [
        await chrome.evaluate('document.activeElement?.id'),
        await chrome.keyboardShown(),
        await chrome.evaluate('document.getElementById("address")?.value'),
      ],
      ['address', true, 'a'],
    );
    await chrome.press('Escape', 400);
    check(
      'Back puts the keyboard away and leaves the field',
      [await chrome.keyboardShown(), await chrome.evaluate('document.activeElement?.id')],
      [false, 'address'],
    );
    await chrome.press('Escape', 500);
    check('a second Back puts the button back', await chrome.focused(), 'go');
  });

  await scenario('Back held with the keyboard up, on Home', {}, async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    await chrome.press('Enter', 500);
    check(
      'OK on "go to address" brings the field up with the keyboard',
      [await chrome.evaluate('document.activeElement?.id'), await chrome.keyboardShown()],
      ['address', true],
    );
    await chrome.hold('Escape', 1300);
    await sleep(500);
    check(
      'Back held puts the keyboard away and leaves the field as it was',
      [await chrome.keyboardShown(), await chrome.evaluate('document.activeElement?.id')],
      [false, 'address'],
    );
    await chrome.keyDown('ArrowLeft', { modifiers: 1 });
    await chrome.keyUp('ArrowLeft');
    await sleep(400);
    check(
      'Alt+Left with the keyboard gone is no Back here: nothing to go back to, and the field stays',
      [await chrome.keyboardShown(), await chrome.evaluate('document.activeElement?.id')],
      [false, 'address'],
    );
    await chrome.press('Enter', 400);
    check('OK brings the keyboard up again', await chrome.keyboardShown(), true);
    await chrome.keyDown('ArrowLeft', { modifiers: 1 });
    await chrome.keyUp('ArrowLeft');
    await sleep(500);
    check(
      'and Alt+Left only puts it away',
      [await chrome.keyboardShown(), await chrome.evaluate('document.activeElement?.id')],
      [false, 'address'],
    );
    await chrome.press('Escape', 500);
    // (This failed in 4 runs of some 60 on 2026-12-14: Home had been drawn again as its field
    // opened, and was left showing a field that Back could not put away. The scenario above draws
    // it again on purpose. Read once, after half a second.)
    check('a second Back puts the button back', await chrome.focused(), 'go');
  });

  await scenario(
    'Back held with the keyboard up for a field in a frame',
    { url: `${site.origin}/frames.html` },
    async (app) => {
      const page = await app.page(`${site.origin}/frames.html`);
      const { evaluate, press, focused } = page;
      const at = async () => (await evaluate('__frame.messages')).filter((m) => m.startsWith('at ')).at(-1);
      await sleep(1000);
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('ArrowDown');
      await press('ArrowDown');
      check('the highlight lands on the frame', await focused(), 'frame');
      await press('Enter', 900);
      await press('ArrowLeft', 500);
      await press('Enter', 900);
      check(
        'OK on the text field in the frame brings the keyboard up',
        [await at(), await page.keyboardShown()],
        ['at name', true],
      );
      await page.hold('Escape', 1300);
      await sleep(600);
      check(
        'Back held puts the keyboard away and nothing else: the frame keeps the keys, and the page stays',
        [
          await page.keyboardShown(),
          await evaluate('document.activeElement?.id'),
          await evaluate('location.hash'),
          await page.pointerAt(),
          (await evaluate('__frame.messages')).filter((m) => m === 'key Escape'),
        ],
        [false, 'frame', '#further', null, []],
      );
      await press('Enter', 900);
      check('OK on the field brings the keyboard back', [await at(), await page.keyboardShown()], ['at name', true]);
      await press('Enter', 500);
      check(
        'and it types into the field again',
        (await evaluate('__frame.messages')).filter((m) => m.startsWith('typed ')).length,
        1,
      );
    },
  );

  await scenario(
    'Back with the keyboard up for a field in a frame clicked with the pointer',
    { url: `${site.origin}/frames.html` },
    async (app) => {
      const page = await app.page(`${site.origin}/frames.html`);
      const { evaluate, press } = page;
      await sleep(1000);
      await evaluate('history.pushState({}, "", "#further"); 0');
      await press('F2', 500);
      // The text field in the frame (test/fixtures/inner.html): 20 pixels in from the frame's border, 115 down, 160 by 30.
      const box = await evaluate(
        '(() => { const r = document.getElementById("frame").getBoundingClientRect(); return { l: r.left, t: r.top }; })()',
      );
      const field = { x: box.l + 2 + 20 + 80, y: box.t + 2 + 115 + 15 };
      check('the pointer can be walked onto the field in the frame', await page.pointTo(field.x, field.y), true);
      await press('Enter', 900);
      check(
        'clicking it brings the keyboard up and puts the pointer away',
        [await page.keyboardShown(), await page.pointerAt()],
        [true, null],
      );
      await press('Escape', 900);
      check(
        'Back puts the keyboard away and the pointer comes back, without going back',
        [await page.keyboardShown(), (await page.pointerAt()) !== null, await evaluate('location.hash')],
        [false, true, '#further'],
      );
      await press('Enter', 900);
      check(
        'clicking the field again, which still has the cursor, brings the keyboard back',
        [await page.keyboardShown(), await page.pointerAt()],
        [true, null],
      );
      await page.hold('Escape', 1300);
      await sleep(600);
      check(
        'Back held does the same: the pointer comes back, is not put away by the hold, and the page stays',
        [await page.keyboardShown(), (await page.pointerAt()) !== null, await evaluate('location.hash')],
        [false, true, '#further'],
      );
      await press('Escape', 900);
      check('a second Back goes back, with the pointer out', await evaluate('location.hash'), '');
    },
  );
}
