// Back with the on-screen keyboard up puts the keyboard away and does
// nothing else (Andrew, 2026-12-14: "Back should always make the keyboard
// disappear when pressed when the keyboard is up"), however Back is
// pressed. Only a second Back does what Back does.
import { check, sleep } from '../harness.mjs';
import { scenario, site } from './setup.mjs';

/** Runs this file's scenarios, one after another. */
export default async function run() {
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
}
