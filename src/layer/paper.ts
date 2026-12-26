// What a page is drawn on. A page that sets no colours counts on what every
// browser gives it: black words on white. The view behind a page is black, so
// that a dark site does not flash white as it arrives, and such a page was
// black on black. So the shell is told when a page has drawn something and
// has no background of its own, and puts white behind it. (A page that says it
// has a dark look of its own is given a dark ground by the engine then.)

/** True when nothing is painted behind the whole page: neither its root nor its body, whose background stands for the root's. */
export function isBare(doc: Document): boolean {
  const view = doc.defaultView;
  if (!view) return false;
  return [doc.documentElement, doc.body].every((el) => {
    if (!el) return true;
    const { backgroundColor, backgroundImage } = view.getComputedStyle(el);
    const clear = /^transparent$|^rgba\(.*,\s*0\)$/.test(backgroundColor) || !backgroundColor;
    return clear && (!backgroundImage || backgroundImage === 'none');
  });
}

/** Calls `bare` once, when the page has first drawn words or a picture, if there is nothing behind them. */
export function watchPaper(doc: Document, bare: () => void): void {
  const view = doc.defaultView;
  if (!view) return;
  const seen = new view.PerformanceObserver((list) => {
    if (!list.getEntriesByName('first-contentful-paint').length) return;
    seen.disconnect();
    if (isBare(doc)) bare();
  });
  seen.observe({ type: 'paint', buffered: true });
}
