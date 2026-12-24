// Crumpet Browser in another language, typing in another alphabet with a
// remote's arrows and OK, the TV's own text size, and the sites to try.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, sleep, until } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

const value = 'document.getElementById("address").value';

/** Goes to the key with this word on it with the arrows alone, and presses OK. False when it cannot be reached. */
async function pick(view, word) {
  const target = await until(
    () => view.keyboardKey(word),
    (k) => k !== null,
  );
  if (!target) return false;
  for (let i = 0; i < 25; i++) {
    const at = await view.keyboardKey();
    if (!at) return false;
    const [dx, dy] = [target.x - at.x, target.y - at.y];
    if (Math.abs(dy) > 5) await view.press(dy > 0 ? 'ArrowDown' : 'ArrowUp', 60);
    else if (Math.abs(dx) > 5) await view.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft', 60);
    else {
      await view.press('Enter', 200);
      return true;
    }
  }
  return false;
}
const typeWith = async (view, words) => {
  const missed = [];
  for (const word of words) if (!(await pick(view, word))) missed.push(word);
  return missed;
};

/** Runs this file's scenarios, one after another. */
export default async function run() {
  const inLanguage = (LANGUAGE, more = {}) => ({ width: 1280, height: 720, env: { LANGUAGE, ...more } });

  await scenario('Chinese: Home, the menu and typing with pinyin', inLanguage('zh_CN'), async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    check('the page says which language it is in', await chrome.evaluate('document.documentElement.lang'), 'zh');
    check(
      'the menu button is in Chinese',
      await chrome.evaluate('document.getElementById("home-menu").textContent'),
      '菜单',
    );
    await chrome.press('Enter', 500);
    check('every key was reached with the arrows', await typeWith(chrome, [...'beijing']), []);
    check('nothing is typed before a word is picked', await chrome.evaluate(value), '');
    check('the word can be picked', await pick(chrome, '北京'), true);
    check('it is typed whole', await chrome.evaluate(value), '北京');
    check('the Latin letters are a key away', await typeWith(chrome, ['abc', 'a']), []);
    check('and are typed as they are', await chrome.evaluate(value), '北京a');
  });

  await scenario('Korean: letters become syllables', inLanguage('ko_KR'), async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    await chrome.press('Enter', 500);
    check('every letter was reached with the arrows', await typeWith(chrome, [...'ㅎㅏㄴㄱㅡㄹ']), []);
    // Only the last syllable can still change: the one before it stands in the field already.
    check('the last syllable can be picked', await pick(chrome, '글'), true);
    check('and both are typed', await chrome.evaluate(value), '한글');
  });

  await scenario('Arabic: read from the right', inLanguage('ar'), async (app) => {
    const chrome = await app.chrome();
    await until(
      () => chrome.focused(),
      (id) => id === 'go',
    );
    check('the page is read from the right', await chrome.evaluate('document.documentElement.dir'), 'rtl');
    await chrome.press('Enter', 500);
    check('every letter was reached with the arrows', await typeWith(chrome, [...'مصر']), []);
    check('they are typed in the order they were pressed', await chrome.evaluate(value), 'مصر');
  });

  await scenario(
    "the TV's own text size, unless one is set here",
    inLanguage('en', { CRUMPET_SIZE: '1.5' }),
    async (app) => {
      const chrome = await app.chrome();
      const zoom = 'Number(getComputedStyle(document.documentElement).getPropertyValue("--size"))';
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      check("Home follows the TV's size", await chrome.evaluate(zoom), 1.5);
    },
  );
  await scenario(
    'a text size set here wins',
    { ...inLanguage('en', { CRUMPET_SIZE: '1.5' }), config: { pageSize: 1.1 } },
    async (app) => {
      const chrome = await app.chrome();
      await until(
        () => chrome.focused(),
        (id) => id === 'go',
      );
      check(
        "the size from Settings, not the TV's",
        await chrome.evaluate('Number(getComputedStyle(document.documentElement).getPropertyValue("--size"))'),
        1.1,
      );
    },
  );

  await scenario('sites to try, and taking one off', { config: { siteSuggestions: undefined } }, async (app) => {
    const chrome = await app.chrome();
    const names = () =>
      chrome.evaluate('[...document.querySelectorAll("#starters .tile .site")].map((b) => b.textContent)');
    const first = await until(names, (n) => n?.length > 0);
    check('Home offers sites, YouTube first', [first.length > 5, first[0]], [true, 'YouTube']);
    check('the highlight starts on the first', await chrome.focused(), 'starter-0');
    check(
      'no site is asked for an icon before it is opened',
      await chrome.evaluate('document.querySelectorAll("#starters img").length'),
      0,
    );
    await chrome.press('ContextMenu', 500);
    for (let i = 0; i < 12 && (await chrome.focused()) !== 'menu-remove-tile'; i++) await chrome.press('ArrowDown', 80);
    check('the menu can take it off', await chrome.focused(), 'menu-remove-tile');
    await chrome.press('Enter', 300);
    await chrome.press('Enter', 600);
    check('it is gone', (await names()).includes('YouTube'), false);
    await sleep(500);
    check('and stays gone', JSON.parse(readFileSync(join(app.userData, 'home.json'), 'utf8')).notOffered, [
      'youtube.com',
    ]);
  });

  await scenario(
    'pinyin on a website, in the page and with its language',
    { ...inLanguage('zh_CN'), url: `${site.origin}/form.html` },
    async (app) => {
      const page = await app.page(site.origin);
      await until(
        () => page.evaluate('document.visibilityState'),
        (v) => v === 'visible',
      );
      await page.press('ArrowDown', 400);
      await page.press('Enter', 700);
      check('the keyboard comes up', await page.keyboardShown(), true);
      check('every key was reached with the arrows', await typeWith(page, [...'nihao', '你好']), []);
      check('the word is in the field', await page.evaluate('document.activeElement.value'), '你好');
    },
  );
}
