// The layer on a website, in the Android app. This is the Android shell's
// counterpart of src/preload/index.ts: a content script of Crumpet Browser's
// built-in extension, so it runs in a world of its own beside the page's
// (Hard rule 13), and talks to the app over a native port a page cannot
// open. It starts the same layer the desktop starts, in generic mode, in the
// top frame.
//
// [Not yet on Android: profiles, frames' own layers, pointer mode, saved
// sign-ins, the reader view and the picture-size answers of
// shared/video-truth.ts, which need the page's own world.]
import { startLayer, type Layer } from '../layer/index';
import { rulesFromUntrusted } from '../layer/profile/rules';
import type { BridgeMessage } from '../shared/actions';
import { openLine } from './line';
import { connectNative, toPage } from './native';
import { typeInto } from './typing';
import { androidWords } from './words';

/**
 * The app moves the page's pointer in screen pixels, and the layer names
 * points in the page's CSS pixels: what is seen of the page may be zoomed
 * and moved (a page laid out wider than the screen), and each CSS pixel is
 * several of the screen's.
 */
function onScreen(x: number, y: number): { x: number; y: number } {
  const vv = window.visualViewport;
  const scale = (vv?.scale ?? 1) * window.devicePixelRatio;
  return { x: Math.round((x - (vv?.offsetLeft ?? 0)) * scale), y: Math.round((y - (vv?.offsetTop ?? 0)) * scale) };
}

/** A layer message as the app takes it: points turned into the screen's pixels. */
function forApp(msg: BridgeMessage): BridgeMessage {
  if (msg.kind === 'hover') return { kind: 'hover', ...onScreen(msg.x, msg.y) };
  if (msg.kind === 'revealControls') return msg.at ? { kind: 'revealControls', at: onScreen(msg.at.x, msg.at.y) } : msg;
  if (msg.kind === 'pictureClick')
    return msg.x !== undefined && msg.y !== undefined ? { kind: 'pictureClick', ...onScreen(msg.x, msg.y) } : msg;
  return msg;
}

const start = (): void => {
  let layer: Layer | null = null;
  const words = androidWords();
  const line = openLine(window, connectNative, (raw) => {
    const m = toPage(raw);
    if (!m || !layer) return;
    if (m.do === 'action') layer.dispatch(m.action);
    else if (m.do === 'back') layer.back();
    else if (m.do === 'notice') layer.notice(m.text);
    else if (m.do === 'loading') layer.loading(m.on);
    else if (m.do === 'front') layer.front(m.on);
    else layer.away();
  });
  if (!line) return;
  layer = startLayer({
    doc: document,
    options: { ...(words ? { words } : {}), dev: false, automation: false, surface: 'page', keys: {}, escapeByTime: true, fingerKeyboard: true, noPhone: true, noPointer: true },
    rules: rulesFromUntrusted(null, document),
    send: (msg) => {
      if (msg.kind === 'typeText') typeInto(document, msg.text);
      else line.send(forApp(msg));
    },
  });
  if (document.readyState !== 'complete') {
    layer.loading(true);
    window.addEventListener('load', () => layer?.loading(false), { once: true });
  }
};

if (window.top === window) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
