import { describe, expect, it } from 'vitest';

import {
  callMessage,
  readMessage,
  replyMessage,
  signalMessage,
  errorMessage,
  type BusMessage,
} from '../src/shared/dbus-wire';
import { MPRIS_PATH, PLAYER_IFACE, ROOT_IFACE, appCommandAsk, mediaAnswer, mediaProperties } from '../src/shared/mpris';

const playing = { playing: true, title: 'video.example' };
const paused = { playing: false, title: 'video.example' };
const call = (iface: string, member: string, body: unknown[] = []) => ({
  path: MPRIS_PATH,
  iface,
  member,
  body: body as never[],
});

describe("the desktop's media controls", () => {
  it('next and previous skip, as the track keys do in the window', () => {
    expect(mediaAnswer(call(PLAYER_IFACE, 'Next'), playing).ask).toBe('skipForward');
    expect(mediaAnswer(call(PLAYER_IFACE, 'Previous'), playing).ask).toBe('skipBack');
  });

  it('a seek skips the way it goes, whatever the distance', () => {
    expect(mediaAnswer(call(PLAYER_IFACE, 'Seek', [5_000_000n]), playing).ask).toBe('skipForward');
    expect(mediaAnswer(call(PLAYER_IFACE, 'Seek', [-30_000_000n]), playing).ask).toBe('skipBack');
    expect(mediaAnswer(call(PLAYER_IFACE, 'Seek', [0n]), playing).ask).toBeUndefined();
  });

  it('play and pause act only when they change something; play-pause always does', () => {
    expect(mediaAnswer(call(PLAYER_IFACE, 'Play'), playing).ask).toBeUndefined();
    expect(mediaAnswer(call(PLAYER_IFACE, 'Play'), paused).ask).toBe('playPause');
    expect(mediaAnswer(call(PLAYER_IFACE, 'Pause'), playing).ask).toBe('playPause');
    expect(mediaAnswer(call(PLAYER_IFACE, 'Pause'), paused).ask).toBeUndefined();
    expect(mediaAnswer(call(PLAYER_IFACE, 'Stop'), playing).ask).toBe('playPause');
    expect(mediaAnswer(call(PLAYER_IFACE, 'PlayPause'), paused).ask).toBe('playPause');
  });

  it('every call is answered, and an unknown one with an error', () => {
    expect(mediaAnswer(call(PLAYER_IFACE, 'SetPosition', ['/x', 1n]), playing)).toEqual({
      reply: { signature: '', body: [] },
    });
    expect(mediaAnswer(call(PLAYER_IFACE, 'Shuffle'), playing).error?.name).toBe(
      'org.freedesktop.DBus.Error.UnknownMethod',
    );
    expect(mediaAnswer({ ...call(PLAYER_IFACE, 'Next'), path: '/elsewhere' }, playing).error).toBeDefined();
    const xml = mediaAnswer(call('org.freedesktop.DBus.Introspectable', 'Introspect'), playing).reply!.body[0];
    expect(xml as string).toContain('<interface name="org.mpris.MediaPlayer2.Player">');
  });

  it('says what it is and what it is doing, and shows the site only by its name', () => {
    expect(mediaProperties(ROOT_IFACE, playing)['Identity']).toEqual({ sig: 's', value: 'Crumpet Browser' });
    const player = mediaProperties(PLAYER_IFACE, paused);
    expect(player['PlaybackStatus']).toEqual({ sig: 's', value: 'Paused' });
    expect(player['CanSeek']).toEqual({ sig: 'b', value: true });
    const get = mediaAnswer(call('org.freedesktop.DBus.Properties', 'Get', [PLAYER_IFACE, 'PlaybackStatus']), playing);
    expect(get.reply).toEqual({ signature: 'v', body: [{ sig: 's', value: 'Playing' }] });
    const all = mediaAnswer(call('org.freedesktop.DBus.Properties', 'GetAll', [PLAYER_IFACE]), playing);
    expect(all.reply!.signature).toBe('a{sv}');
  });

  it('a call off the wire, and its answer back onto it', () => {
    const asked = callMessage(
      {
        destination: 'org.mpris.MediaPlayer2.x',
        path: MPRIS_PATH,
        iface: PLAYER_IFACE,
        member: 'Seek',
        signature: 'x',
        body: [-5_000_000n],
      },
      42,
    );
    const got = readMessage(asked)!.message;
    expect([got.type, got.serial, got.path, got.iface, got.member, got.body]).toEqual([
      1,
      42,
      MPRIS_PATH,
      PLAYER_IFACE,
      'Seek',
      [-5_000_000n],
    ]);
    const from: BusMessage = { ...got, sender: ':1.7' };
    const answer = mediaAnswer(call('org.freedesktop.DBus.Properties', 'GetAll', [PLAYER_IFACE]), playing).reply!;
    const back = readMessage(replyMessage(from, 3, answer.signature, answer.body))!.message;
    expect([back.type, back.replyTo]).toEqual([2, 42]);
    expect(back.body).toEqual(answer.body);
    const err = readMessage(errorMessage(from, 4, 'a.b.C', 'no'))!.message;
    expect([err.type, err.replyTo, err.errorName, err.body]).toEqual([3, 42, 'a.b.C', ['no']]);
    const sig = readMessage(
      signalMessage(MPRIS_PATH, 'org.freedesktop.DBus.Properties', 'PropertiesChanged', 5, 'sa{sv}as', [
        PLAYER_IFACE,
        [['PlaybackStatus', { sig: 's', value: 'Paused' }]],
        [],
      ]),
    )!.message;
    expect([sig.type, sig.member, sig.body[0]]).toEqual([4, 'PropertiesChanged', PLAYER_IFACE]);
  });
});

describe("Windows' app commands", () => {
  it('turn fast forward and rewind into skips, as the keys are on Linux', () => {
    expect(appCommandAsk('media-fast-forward')).toBe('skipForward');
    expect(appCommandAsk('media-rewind')).toBe('skipBack');
  });
  it('leave alone the ones that arrive as keys as well, so none is acted on twice', () => {
    for (const both of ['media-play-pause', 'media-nexttrack', 'media-previoustrack', 'media-stop', 'browser-backward'])
      expect(appCommandAsk(both)).toBeNull();
    expect(appCommandAsk('')).toBeNull();
  });
});
