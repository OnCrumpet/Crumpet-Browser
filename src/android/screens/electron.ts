// Stands in for Electron's `ipcRenderer` when Crumpet Browser's own screens
// (src/chrome/) are built for Android: the build points their
// `import ... from 'electron'` here (scripts/build-android.mjs), so the
// screens are the desktop's, unchanged. What they send goes to the Android
// shell beside them in the same page (shell.ts); what that shell says is
// handed to the listeners the screens set up.
import type { BootData } from '../../shared/actions';
import { androidWords } from '../words';

type Listener = (event: null, ...args: unknown[]) => void;

const listeners = new Map<string, Listener[]>();
let handler: (channel: string, msg: unknown) => void = () => undefined;

const words = androidWords();

/** What the screens are told as they start. The first state follows once the shell has it. */
const boot: BootData = {
  options: { ...(words ? { words } : {}), dev: false, automation: false, surface: 'chrome', keys: {}, escapeByTime: true, fingerKeyboard: true, noPhone: true },
  profile: null,
};

export const ipcRenderer = {
  on(channel: string, listener: Listener): void {
    listeners.set(channel, [...(listeners.get(channel) ?? []), listener]);
  },
  send(channel: string, msg: unknown): void {
    handler(channel, msg);
  },
  sendSync(channel: string): unknown {
    return channel === 'longboard:boot' ? boot : null;
  },
};

/** The Android shell takes what the screens send. */
export function takeSends(next: (channel: string, msg: unknown) => void): void {
  handler = next;
}

/** The Android shell says something to the screens, as Electron's shell would on this channel. */
export function tellScreens(channel: string, ...args: unknown[]): void {
  for (const listener of listeners.get(channel) ?? []) listener(null, ...args);
}
