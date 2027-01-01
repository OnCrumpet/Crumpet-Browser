// What the home screen of a TV with Crumpet OS is told about the small second
// picture, over the session's own bus: nothing leaves the machine. It makes
// the whole window small; that this browser can go on showing that page while
// another one opens in the same window, nobody but the browser knows
// (docs/decisions, 2026-12-26). A home screen that does not know the call
// answers with an error, which nobody waits for.
import { cornerIn, type Corner } from '../shared/small-picture';
import { openBus, type Bus } from './dbus';

/**
 * - `can`: this window is the small picture, and its page can stay beside another one.
 * - `keeps`: it shows a page small over another one, so it is to be small itself when something else comes in front.
 * - `none`: it does not any more.
 */
export type Keeping = 'can' | 'keeps' | 'none';

export interface TvHome {
  tell: (what: Keeping) => void;
  /** The corner the home screen has its small picture in, or null when it does not say. */
  corner: () => Promise<Corner | null>;
}

const HOME = {
  destination: 'io.github.oncrumpet.home',
  path: '/io/github/oncrumpet/home/corner',
  iface: 'io.github.oncrumpet.home.corner',
} as const;

export function createTvHome(there: boolean, open: () => Promise<Bus> = openBus): TvHome {
  let bus: Promise<Bus> | null = null;
  // One after another over one connection, so that they arrive in this order.
  const connected = (): Promise<Bus> => (bus ??= open());
  const failed = (err: unknown): void => {
    // The next one tries anew: the home screen, or the bus, may have been started again.
    void bus?.then((b) => b.close()).catch(() => undefined);
    bus = null;
    console.error(`[longboard] the home screen was not reached (${err instanceof Error ? err.message : String(err)})`);
  };
  return {
    tell: (what) => {
      if (!there) return;
      void connected()
        .then((b) => b.call({ ...HOME, member: 'Keeps', signature: 's', body: [what], noReply: true }))
        .catch(failed);
    },
    corner: async () => {
      if (!there) return null;
      try {
        const b = await connected();
        return cornerIn((await b.call({ ...HOME, member: 'Place' }, 1000))[0]);
      } catch (err) {
        failed(err);
        return null;
      }
    },
  };
}
