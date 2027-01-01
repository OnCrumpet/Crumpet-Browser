// The layer's line to the app, kept whole across the engine's memory of recent
// pages. Going back, the engine can bring a page back as it was left, without
// running this script again. The app would go on talking to the page just
// left, which hears nothing, and Back would do nothing on the one in front.
import type { BridgeMessage } from '../shared/actions';
import type { NativePort } from './native';

/** What the page's window says as it is left and as it comes back. */
type PageEvents = Pick<Window, 'addEventListener'>;

/**
 * Opens the line, and opens it again when the page comes back from the
 * engine's memory. Null when the app has none to give, as in a page the app
 * does not listen to.
 */
export function openLine(
  view: PageEvents,
  connect: () => NativePort | null,
  hear: (raw: unknown) => void,
): { send: (msg: BridgeMessage) => void } | null {
  let port: NativePort | null = null;
  /** The last word on whether a video plays: the app forgets it with the line, and the layer says it only when it changes. */
  let playing = false;
  const open = (): boolean => {
    port = connect();
    port?.onMessage.addListener(hear);
    return port !== null;
  };
  if (!open()) return null;
  view.addEventListener('pagehide', () => {
    port?.disconnect();
    port = null;
  });
  view.addEventListener('pageshow', (e) => {
    // The first showing of a page is not a return: its line is open.
    if (!e.persisted) return;
    port?.disconnect();
    if (open() && playing) port?.postMessage({ kind: 'playback', playing });
  });
  return {
    send: (msg) => {
      if (msg.kind === 'playback') playing = msg.playing;
      // With no line, the page is not the one in front, and has nothing to ask for.
      port?.postMessage(msg);
    },
  };
}
