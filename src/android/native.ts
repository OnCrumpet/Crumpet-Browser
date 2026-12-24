// What passes between the Android app (android/, Kotlin) and the two kinds
// of script it runs in the engine: the layer on every website (content.ts)
// and Crumpet Browser's own screens (screens/). Both talk to the app over a
// native-messaging port that only a built-in extension can open; a website's
// own scripts can neither see the port nor send on it (Hard rule 13).
// Types, and the one function that checks what comes in.
import type { Action, BridgeMessage } from '../shared/actions';

/** The name both scripts open their port to; the app answers only this one. */
export const NATIVE_APP = 'crumpet';

/** The page in front, as the app sees it. */
export interface PageInfo {
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
  /** The address could not be opened: what is on the screen for it is the app's own page saying why. */
  failed: boolean;
}

/** From the app to the layer on a website. */
export type ToPage =
  | { do: 'action'; action: Action }
  /** Back, pressed on the remote: Android never hands that key to a page. */
  | { do: 'back' }
  | { do: 'notice'; text: string }
  | { do: 'loading'; on: boolean }
  /** Whether the page is the one in front, or Crumpet Browser's own screens are. */
  | { do: 'front'; on: boolean }
  /** Crumpet Browser is no longer what is on the screen. */
  | { do: 'away' };

/** From the app to Crumpet Browser's own screens. */
export type ToScreens =
  | { do: 'page'; page: PageInfo | null }
  /** A key of the remote's that is the app's: Back, or Menu. */
  | { do: 'key'; what: 'back' | 'menu' }
  /** Something the layer on the website asked for that the screens decide: going back, the menu, quitting. */
  | { do: 'layer'; msg: BridgeMessage }
  /** A link opened from another app. */
  | { do: 'open'; url: string };

/** How much of the screen Crumpet Browser's own screens take. */
export type Showing = 'home' | 'page' | 'strip';

/** From Crumpet Browser's own screens to the app. */
export type FromScreens =
  | { do: 'open'; url: string }
  | { do: 'show'; showing: Showing }
  | { do: 'back' | 'forward' | 'reload' | 'stop' | 'leave' | 'quit' }
  | { do: 'notice'; text: string }
  /** A message of the layer on the screens themselves that the app carries out (a key pressed for it, text typed). */
  | { do: 'layer'; msg: BridgeMessage };

/** What a native port looks like from a script. */
export interface NativePort {
  postMessage: (msg: unknown) => void;
  onMessage: { addListener: (listener: (msg: unknown) => void) => void };
  onDisconnect: { addListener: (listener: () => void) => void };
  disconnect: () => void;
}

/** The extension interface the engine gives the two scripts; only the part used. */
export function connectNative(): NativePort | null {
  const runtime = (globalThis as { browser?: { runtime?: { connectNative?: (app: string) => NativePort } } }).browser
    ?.runtime;
  try {
    return runtime?.connectNative?.(NATIVE_APP) ?? null;
  } catch {
    return null;
  }
}

/** A message from the app to a website's layer, checked: anything else is dropped. */
export function toPage(raw: unknown): ToPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  switch (m.do) {
    case 'back':
    case 'away':
      return { do: m.do };
    case 'notice':
      return typeof m.text === 'string' ? { do: 'notice', text: m.text.slice(0, 200) } : null;
    case 'loading':
    case 'front':
      return typeof m.on === 'boolean' ? { do: m.do, on: m.on } : null;
    case 'action': {
      const a = m.action as Record<string, unknown> | null;
      if (!a || typeof a !== 'object') return null;
      if (a.type === 'playPause') return { do: 'action', action: { type: 'playPause' } };
      if (a.type === 'search') return { do: 'action', action: { type: 'search' } };
      if (a.type === 'seek' && typeof a.seconds === 'number' && Number.isFinite(a.seconds))
        return { do: 'action', action: { type: 'seek', seconds: Math.max(-600, Math.min(600, a.seconds)) } };
      return null;
    }
    default:
      return null;
  }
}

/** A message from the app to the screens, checked. */
export function toScreens(raw: unknown): ToScreens | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  switch (m.do) {
    case 'key':
      return m.what === 'back' || m.what === 'menu' ? { do: 'key', what: m.what } : null;
    case 'open':
      return typeof m.url === 'string' && /^https?:\/\//i.test(m.url) ? { do: 'open', url: m.url } : null;
    case 'layer': {
      const msg = m.msg as Record<string, unknown> | null;
      // Only the three the screens decide; the app carries out everything else itself.
      if (msg && (msg.kind === 'back' || msg.kind === 'menu' || msg.kind === 'exit'))
        return { do: 'layer', msg: { kind: msg.kind } };
      return null;
    }
    case 'page': {
      if (m.page === null) return { do: 'page', page: null };
      const p = m.page as Record<string, unknown> | null;
      if (!p || typeof p !== 'object' || typeof p.url !== 'string') return null;
      return {
        do: 'page',
        page: {
          url: p.url,
          title: typeof p.title === 'string' ? p.title.slice(0, 300) : '',
          canGoBack: p.canGoBack === true,
          canGoForward: p.canGoForward === true,
          loading: p.loading === true,
          failed: p.failed === true,
        },
      };
    }
    default:
      return null;
  }
}
