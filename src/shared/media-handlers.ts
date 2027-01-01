// What a site's player says it can be asked to do. A site tells the browser
// so with `navigator.mediaSession.setActionHandler`: play, pause, skip, go to
// a place, the next video. Desktops, headphones and lock screens ask players
// through it, and the site's own player then decides what happens, as it does
// for a key. Crumpet Browser's controls ask the same way (docs/PLAYERS.md).
//
// The handlers live in the page's own world and the layer in a world beside
// it, so this small go-between is run in the page's world before the page's
// scripts, as the corrections of audio-truth.ts and video-truth.ts are. It
// notes the handlers the page sets, and calls one when an event asks for it.
// Nothing of Crumpet Browser's can be reached through it: all a page can do
// by sending the event itself is call its own handler, and all it can do by
// answering it is have a press of the remote go unanswered on itself (Hard
// rule 13; docs/decisions/2027-01-01-our-own-player-controls.md).
//
// The function must stand alone: it is handed to the page's world as text.

/** The event the layer asks with. Its `detail` is the action, a question mark before it to ask only whether there is one, and after it a number of seconds. */
export const MEDIA_EVENT = 'longboard:media';

/** What the layer asks for, by the web standard's names. */
export type MediaAction = 'play' | 'pause' | 'seekbackward' | 'seekforward' | 'seekto' | 'nexttrack';

/** Run in the page's own world, once, before the page's scripts. */
export function offerMediaHandlers(): void {
  if (typeof MediaSession !== 'function') return;
  const handlers = new Map<string, (details: Record<string, unknown>) => void>();
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the page's own `this`, below.
  const own = MediaSession.prototype.setActionHandler;
  MediaSession.prototype.setActionHandler = function setActionHandler(
    this: MediaSession,
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ): void {
    // First the engine, which refuses what is no action: the page hears that as it always would.
    own.call(this, action, handler);
    if (typeof handler === 'function') handlers.set(String(action), handler as never);
    else handlers.delete(String(action));
  };
  window.addEventListener(
    'longboard:media',
    (e) => {
      const [, asks, action = '', seconds] =
        /^(\??)([a-z]+)(?: ([\d.]+))?$/.exec(String((e as CustomEvent).detail)) ?? [];
      const handler = handlers.get(action);
      if (!handler) return;
      // How the layer hears that there is one.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (asks) return;
      const details: Record<string, unknown> = { action };
      if (action === 'seekto') Object.assign(details, { seekTime: Number(seconds), fastSeek: false });
      else if (seconds !== undefined) details['seekOffset'] = Number(seconds);
      try {
        handler(details);
      } catch {
        // The layer sees that nothing happened, and asks another way.
      }
    },
    true,
  );
}

/** Asks the page's player, from the layer's world. True when it has a handler for it; whether it then did it has to be looked at. */
export function askMedia(view: Window, action: MediaAction, seconds?: number): boolean {
  return send(view, seconds === undefined ? action : `${action} ${Math.max(0, seconds)}`);
}

/** Whether the page's player can be asked for this. */
export const hearsMedia = (view: Window, action: MediaAction): boolean => send(view, `?${action}`);

function send(view: Window, detail: string): boolean {
  const Made = (view as unknown as { CustomEvent: typeof CustomEvent }).CustomEvent;
  return !view.dispatchEvent(new Made(MEDIA_EVENT, { detail, cancelable: true }));
}
