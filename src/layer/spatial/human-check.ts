// The box that asks whether a person is there ("Verify you are human"), which many sign-in
// pages have and keep their button switched off until it is ticked. One maker draws it in a
// frame inside a closed shadow root, where nothing of the layer's reaches, so the arrows went
// past it. Its place on the page is known all the same by the field the maker documents for
// its answer, which the page sends along
// (https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/).
//
// Only the way to it is given here. The person ticks it, with the pointer and a press of
// their own: nothing here answers it, reads the answer or looks inside.
import { deepQueryAll } from './deep';

const ANSWER = 'input[name="cf-turnstile-response"]';
/** How far up from that field the box may be. */
const MOST_UP = 3;
const SMALLEST = { width: 120, height: 50 };
/** One that is higher than this is the form around it, or the page, and not the box. */
const HIGHEST = 200;
/** So is one that holds anything else to press or fill in. */
const OTHERS = 'a, button, select, textarea, input:not([type="hidden"])';
/** How wide the maker draws it, and where its tick box is from its left edge. */
const DRAWN = 300;
const TICK_FROM_LEFT = 30;

/** The box a field for an answer belongs to; null while it asks nothing and takes no room. */
function boxFor(answer: Element): Element | null {
  let el = answer.parentElement;
  for (let up = 0; el && up < MOST_UP; up += 1, el = el.parentElement) {
    const { width, height } = el.getBoundingClientRect();
    if (height > HIGHEST || el.querySelector(OTHERS)) return null;
    if (width >= SMALLEST.width && height >= SMALLEST.height) return el;
  }
  return null;
}

/** The boxes under `root` that ask whether a person is there and can be seen. */
export function humanChecks(root: ParentNode): Element[] {
  const found = deepQueryAll(root, ANSWER).map(boxFor);
  return [...new Set(found.filter((el): el is Element => el !== null))];
}

export function isHumanCheck(el: Element): boolean {
  return [...el.querySelectorAll(ANSWER)].some((answer) => boxFor(answer) === el);
}

/**
 * `el` has the cursor and is, or is inside, such a box: its frame has the keys then. (A frame in
 * a closed shadow root is not what the page is told has the cursor: the element around it is.)
 */
export function humanCheckHas(el: Element): boolean {
  return humanChecks(el.ownerDocument).some((box) => box.contains(el));
}

/** Where the pointer starts on it: on its tick box, for the person to press. What holds the box may be a whole column wide. */
export function tickPlace(el: Element): { x: number; y: number } {
  const { left, top, width, height } = el.getBoundingClientRect();
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  const free = Math.max(0, width - DRAWN);
  const before =
    style?.textAlign === 'center' || style?.justifyContent === 'center'
      ? free / 2
      : style?.direction === 'rtl'
        ? free
        : 0;
  return { x: left + before + Math.min(TICK_FROM_LEFT, width / 2), y: top + height / 2 };
}
