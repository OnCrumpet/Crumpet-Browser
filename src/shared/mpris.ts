// What Crumpet Browser answers the desktop's media controls (the MPRIS
// interface, "Media Player Remote Interfacing Specification", version 2.2,
// specifications.freedesktop.org/mpris-spec). A desktop that takes a
// remote's media keys for itself sends them here as calls: KDE Plasma 6.8
// takes play, next, previous, fast forward and rewind, and the window
// never sees those keys (measured 2026-12-19 on Plasma Bigscreen). The
// engine's own answer to these calls did not work: its "seek" did
// nothing, and "next" reached a page only when the page asked for it
// (measured 2026-12-19, Electron 45). So Crumpet Browser answers them
// itself and turns each into what the same key does in the window. Pure:
// a call in, an answer and what to do out (main/media-controls.ts sends them).
import type { BusValue } from './dbus-wire';

export const MPRIS_PATH = '/org/mpris/MediaPlayer2';
export const ROOT_IFACE = 'org.mpris.MediaPlayer2';
export const PLAYER_IFACE = 'org.mpris.MediaPlayer2.Player';
const PROPERTIES = 'org.freedesktop.DBus.Properties';
/** The name the desktop finds the player by. A second copy running at the same time adds its own number. */
export const MPRIS_NAME = 'org.mpris.MediaPlayer2.io.github.oncrumpet.browser';

/** What the window is doing, as far as the media controls are told. */
export interface MediaState {
  playing: boolean;
  /** What the desktop shows as the title: the site's name, never the page's own words. */
  title: string;
}

/** What a call asks the page to do: the same as one of the remote's keys. */
export type MediaAsk = 'playPause' | 'skipForward' | 'skipBack';

export interface MediaAnswer {
  /** What the call returns, when it succeeds. */
  reply?: { signature: string; body: BusValue[] };
  error?: { name: string; text: string };
  ask?: MediaAsk;
}

const v = (sig: string, value: BusValue): { sig: string; value: BusValue } => ({ sig, value });

/** The properties of one of the two interfaces, as the desktop reads them. */
export function mediaProperties(iface: string, state: MediaState): Record<string, { sig: string; value: BusValue }> {
  if (iface === ROOT_IFACE)
    return {
      CanQuit: v('b', false),
      CanRaise: v('b', false),
      HasTrackList: v('b', false),
      Identity: v('s', 'Crumpet Browser'),
      DesktopEntry: v('s', 'io.github.oncrumpet.browser'),
      SupportedUriSchemes: v('as', []),
      SupportedMimeTypes: v('as', []),
    };
  if (iface === PLAYER_IFACE)
    return {
      PlaybackStatus: v('s', state.playing ? 'Playing' : 'Paused'),
      Rate: v('d', 1),
      MinimumRate: v('d', 1),
      MaximumRate: v('d', 1),
      Volume: v('d', 1),
      // Where the video is is not followed here: the page's own player shows it.
      Position: v('x', 0n),
      Metadata: v('a{sv}', [
        ['mpris:trackid', v('o', '/io/github/oncrumpet/browser/video')],
        ['xesam:title', v('s', state.title)],
      ]),
      CanGoNext: v('b', true),
      CanGoPrevious: v('b', true),
      CanPlay: v('b', true),
      CanPause: v('b', true),
      CanSeek: v('b', true),
      CanControl: v('b', true),
    };
  return {};
}

const asDict = (props: Record<string, { sig: string; value: BusValue }>): BusValue =>
  Object.entries(props).map(([name, value]) => [name, value]);

const INTROSPECTION = `<!DOCTYPE node PUBLIC "-//freedesktop//DTD D-BUS Object Introspection 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/introspect.dtd">
<node>
 <interface name="org.freedesktop.DBus.Introspectable"><method name="Introspect"><arg name="xml" type="s" direction="out"/></method></interface>
 <interface name="org.freedesktop.DBus.Properties">
  <method name="Get"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
  <method name="GetAll"><arg type="s" direction="in"/><arg type="a{sv}" direction="out"/></method>
  <method name="Set"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="in"/></method>
  <signal name="PropertiesChanged"><arg type="s"/><arg type="a{sv}"/><arg type="as"/></signal>
 </interface>
 <interface name="org.mpris.MediaPlayer2">
  <method name="Raise"/><method name="Quit"/>
  <property name="CanQuit" type="b" access="read"/><property name="CanRaise" type="b" access="read"/>
  <property name="HasTrackList" type="b" access="read"/><property name="Identity" type="s" access="read"/>
  <property name="DesktopEntry" type="s" access="read"/>
  <property name="SupportedUriSchemes" type="as" access="read"/><property name="SupportedMimeTypes" type="as" access="read"/>
 </interface>
 <interface name="org.mpris.MediaPlayer2.Player">
  <method name="Next"/><method name="Previous"/><method name="Pause"/><method name="PlayPause"/>
  <method name="Stop"/><method name="Play"/>
  <method name="Seek"><arg name="Offset" type="x" direction="in"/></method>
  <method name="SetPosition"><arg name="TrackId" type="o" direction="in"/><arg name="Position" type="x" direction="in"/></method>
  <method name="OpenUri"><arg name="Uri" type="s" direction="in"/></method>
  <signal name="Seeked"><arg name="Position" type="x"/></signal>
  <property name="PlaybackStatus" type="s" access="read"/><property name="Rate" type="d" access="readwrite"/>
  <property name="Metadata" type="a{sv}" access="read"/><property name="Volume" type="d" access="readwrite"/>
  <property name="Position" type="x" access="read"/><property name="MinimumRate" type="d" access="read"/>
  <property name="MaximumRate" type="d" access="read"/><property name="CanGoNext" type="b" access="read"/>
  <property name="CanGoPrevious" type="b" access="read"/><property name="CanPlay" type="b" access="read"/>
  <property name="CanPause" type="b" access="read"/><property name="CanSeek" type="b" access="read"/>
  <property name="CanControl" type="b" access="read"/>
 </interface>
</node>`;

/** A text argument of a call, or nothing when it is not one. */
const text = (value: BusValue | undefined): string => (typeof value === 'string' ? value : '');

const unknown = (what: string): MediaAnswer => ({
  error: { name: 'org.freedesktop.DBus.Error.UnknownMethod', text: `${what} is not something this player does` },
});

/**
 * The answer to one call. Next and previous skip, as the track keys do in
 * the window (a film has no next track); seeking skips the same way,
 * whatever the desktop's distance, so that a held key runs ahead as it
 * does in the window. Play and pause are each done only when they change
 * something; stop pauses.
 */
export function mediaAnswer(
  call: { path: string | null; iface: string | null; member: string | null; body: readonly BusValue[] },
  state: MediaState,
): MediaAnswer {
  const done: MediaAnswer = { reply: { signature: '', body: [] } };
  if (call.path !== MPRIS_PATH) return unknown(`${call.path ?? ''}`);
  switch (`${call.iface ?? ''}.${call.member ?? ''}`) {
    case 'org.freedesktop.DBus.Introspectable.Introspect':
      return { reply: { signature: 's', body: [INTROSPECTION] } };
    case 'org.freedesktop.DBus.Peer.Ping':
      return done;
    case `${PROPERTIES}.Get`: {
      const prop = mediaProperties(text(call.body[0]), state)[text(call.body[1])];
      return prop
        ? { reply: { signature: 'v', body: [prop] } }
        : { error: { name: 'org.freedesktop.DBus.Error.InvalidArgs', text: 'no such property' } };
    }
    case `${PROPERTIES}.GetAll`:
      return { reply: { signature: 'a{sv}', body: [asDict(mediaProperties(text(call.body[0]), state))] } };
    // Rate and volume stay as they are: the page's player has its own.
    case `${PROPERTIES}.Set`:
      return done;
    case `${ROOT_IFACE}.Raise`:
    case `${ROOT_IFACE}.Quit`:
      return done;
    case `${PLAYER_IFACE}.Next`:
      return { ...done, ask: 'skipForward' };
    case `${PLAYER_IFACE}.Previous`:
      return { ...done, ask: 'skipBack' };
    case `${PLAYER_IFACE}.Seek`: {
      const by = call.body[0];
      const n = typeof by === 'bigint' ? by : 0n;
      return n === 0n ? done : { ...done, ask: n > 0n ? 'skipForward' : 'skipBack' };
    }
    case `${PLAYER_IFACE}.PlayPause`:
      return { ...done, ask: 'playPause' };
    case `${PLAYER_IFACE}.Play`:
      return state.playing ? done : { ...done, ask: 'playPause' };
    case `${PLAYER_IFACE}.Pause`:
    case `${PLAYER_IFACE}.Stop`:
      return state.playing ? { ...done, ask: 'playPause' } : done;
    // Going to a place the desktop names is not done: the page's own bar is the way there.
    case `${PLAYER_IFACE}.SetPosition`:
      return done;
    default:
      return unknown(`${call.iface ?? ''}.${call.member ?? ''}`);
  }
}

/**
 * What one of Windows' app commands asks (Electron names them after
 * WM_APPCOMMAND's, lower case with hyphens: "media-fast-forward"), when it
 * is one that never arrives as a key: fast forward and rewind. Those that
 * Windows sends as keys too (play/pause, next and previous track) are not
 * here, so a press is not acted on twice. Measured 2026-12-20 on a Windows 11 Lab
 * VM: the keys and these two commands each skipped once. [Sent by script
 * (keybd_event, and WM_APPCOMMAND to the window), not from a real remote.]
 */
export function appCommandAsk(command: string): MediaAsk | null {
  switch (command) {
    case 'media-fast-forward':
      return 'skipForward';
    case 'media-rewind':
      return 'skipBack';
    default:
      return null;
  }
}
