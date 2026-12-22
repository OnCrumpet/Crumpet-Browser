// The desktop's media controls (MPRIS, on Linux): the player the desktop
// sends a remote's media keys to when it takes them for itself
// (shared/mpris.ts says why this is Crumpet Browser's own and not the
// engine's). Shown to the desktop from the first video played; each call
// becomes what the same key does in the window, in the page in front.
// Local only: the session's own bus, nothing leaves the machine.
import { app, type BaseWindow } from 'electron';
import { openBus, type Bus } from './dbus';
import {
  MPRIS_NAME,
  MPRIS_PATH,
  PLAYER_IFACE,
  appCommandAsk,
  mediaAnswer,
  mediaProperties,
  type MediaAsk,
} from '../shared/mpris';

/**
 * Before the engine starts: its own media controls are switched off. On
 * Linux so that the desktop has one player to send the keys to, and it is
 * this one. On Windows too, where the engine's entry in Windows' media
 * controls could never act: the moment another program (or the media
 * controls themselves) comes in front, the page is paused, muted and frozen
 * (browser/away.ts), and in front the keys reach the page as keys either
 * way (measured 2026-12-20 on Windows 11, DECISIONS). The entry also showed
 * the page's own title, where Linux shows only the site's name. Elsewhere
 * the engine's are left as they are.
 */
export function engineMediaKeysOff(): void {
  if (process.platform !== 'linux' && process.platform !== 'win32') return;
  const was = app.commandLine.getSwitchValue('disable-features');
  app.commandLine.appendSwitch('disable-features', [was, 'HardwareMediaKeyHandling'].filter(Boolean).join(','));
}

export interface MediaControls {
  /** The page in front is playing (or no longer is); `site` is its host, the title the desktop shows. */
  playing: (on: boolean, site: string) => void;
}

export function startMediaControls(ask: (what: MediaAsk) => void): MediaControls {
  if (process.platform !== 'linux') return { playing: () => {} };
  const state = { playing: false, title: 'Crumpet Browser' };
  let bus: Bus | null = null;
  let opening = false;

  const changed = (): void => {
    if (!bus) return;
    const all = mediaProperties(PLAYER_IFACE, state);
    bus.signal(MPRIS_PATH, 'org.freedesktop.DBus.Properties', 'PropertiesChanged', 'sa{sv}as', [
      PLAYER_IFACE,
      [
        ['PlaybackStatus', all['PlaybackStatus']!],
        ['Metadata', all['Metadata']!],
      ],
      [],
    ]);
  };

  const open = async (): Promise<void> => {
    opening = true;
    try {
      const b = await openBus();
      b.onCall((call) => {
        const answer = mediaAnswer(call, state);
        if (answer.error) b.error(call, answer.error.name, answer.error.text);
        else b.reply(call, answer.reply?.signature, answer.reply?.body);
        if (!answer.ask) return;
        // Said as it is asked, so the desktop's next Play or Pause is decided on what is now true.
        if (answer.ask === 'playPause') {
          state.playing = !state.playing;
          changed();
        }
        ask(answer.ask);
      });
      // 4: do not wait in line for a name another copy holds; take one of this copy's own instead.
      const take = async (name: string): Promise<boolean> =>
        (
          await b.call({
            destination: 'org.freedesktop.DBus',
            path: '/org/freedesktop/DBus',
            iface: 'org.freedesktop.DBus',
            member: 'RequestName',
            signature: 'su',
            body: [name, 4],
          })
        )[0] === 1;
      if (!(await take(MPRIS_NAME)) && !(await take(`${MPRIS_NAME}.instance${process.pid}`))) {
        b.close();
        console.error('[longboard] media controls: the desktop bus gave no name for them');
        return;
      }
      bus = b;
      changed();
    } catch (err) {
      // No session bus (a bare X server, a test): the keys still work in the window.
      console.error(`[longboard] media controls: not offered (${err instanceof Error ? err.message : String(err)})`);
    }
  };

  return {
    playing: (on, site) => {
      const title = site || 'Crumpet Browser';
      if (on === state.playing && title === state.title) return;
      state.playing = on;
      if (on) state.title = title;
      if (!bus && !opening && on) void open();
      changed();
    },
  };
}

/**
 * Windows: a remote's or keyboard's fast forward and rewind have no key of
 * their own there; Windows hands them to the window in front as "app
 * commands" (WM_APPCOMMAND), which never reach the page as keys. Each is
 * turned into what the same key does on Linux (shared/mpris.ts,
 * `appCommandAsk`). The keys that do arrive as keys (play/pause, next,
 * previous, stop) are left to the page's keys, so none acts twice
 * (measured 2026-12-20 on Windows 11 by sending the keys and the commands
 * to the window: each acted once).
 */
export function windowMediaCommands(win: BaseWindow, ask: (what: MediaAsk) => void): void {
  if (process.platform !== 'win32') return;
  win.on('app-command', (event, command) => {
    const what = appCommandAsk(command);
    if (!what) return;
    event.preventDefault();
    ask(what);
  });
}
