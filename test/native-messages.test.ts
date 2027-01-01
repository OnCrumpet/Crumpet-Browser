import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { BadMessage, MAX_MESSAGE_BYTES, MessageReader, writeMessage } from '../src/shared/native-messages';
import { takeOverNativeMessages } from '../src/main/native-messages';

describe('messages between an extension and a program', () => {
  it('count bytes, so accented letters arrive whole', () => {
    const sent = writeMessage({ p: 'pässwörd€' });
    expect(sent.readUInt32LE(0)).toBe(sent.length - 4);
    expect(new MessageReader().read(sent)).toEqual([{ p: 'pässwörd€' }]);
  });
  it('are read whole however they are cut up, and several at once', () => {
    const long = { pad: 'é'.repeat(200_000) };
    const sent = Buffer.concat([writeMessage(long), writeMessage(2), writeMessage('three')]);
    for (const size of [1000, 65_536, sent.length]) {
      const reader = new MessageReader();
      const got: unknown[] = [];
      for (let at = 0; at < sent.length; at += size) got.push(...reader.read(sent.subarray(at, at + size)));
      expect(got).toEqual([long, 2, 'three']);
    }
    const byByte = new MessageReader();
    expect([...writeMessage([1])].flatMap((b) => byByte.read(Buffer.from([b])))).toEqual([[1]]);
  });
  it('are refused when too long or not JSON', () => {
    const tooLong = Buffer.alloc(4);
    tooLong.writeUInt32LE(MAX_MESSAGE_BYTES + 1);
    expect(() => new MessageReader().read(tooLong)).toThrow(BadMessage);
    expect(() => new MessageReader().read(Buffer.from([2, 0, 0, 0, 123, 123]))).toThrow(BadMessage);
  });
});

interface Host {
  connected: boolean;
  written: Buffer[];
  gone: boolean;
  process: unknown;
  receive: (piece: Buffer) => void;
  destroy: () => void;
}

describe('a program an extension talks to', () => {
  /** The library's part, stood in for: it keeps what it "starts" in `hosts` and says when it is gone. */
  const library = () => {
    const hosts: Record<string, Host> = {};
    const made: Host[] = [];
    const handlers = new Map<string, { callback: (...args: never[]) => unknown }>([
      [
        'runtime.connectNative',
        {
          callback: async (event: { sender: { send: (channel: string) => void } }, id: string) => {
            const host: Host = {
              connected: true,
              written: [],
              receive: () => undefined,
              gone: false,
              process: {
                stdin: { on: () => undefined, end: () => undefined, write: (b: Buffer) => void host.written.push(b) },
              },
              destroy: () => {
                if (!host.gone) event.sender.send(`crx-native-msg-${id}-disconnect`);
                host.gone = true;
              },
            };
            made.push(host);
            hosts[id] = host;
          },
        },
      ],
      ['runtime.disconnectNative', { callback: () => undefined }],
      ['runtime.sendNativeMessage', { callback: () => undefined }],
    ]);
    expect(takeOverNativeMessages(handlers, hosts, () => undefined)).toBe(true);
    return {
      made,
      call: (name: string, ...args: unknown[]) => handlers.get(`runtime.${name}`)!.callback(...(args as never[])),
    };
  };
  const page = () => {
    const heard: unknown[][] = [];
    const speaker = Object.assign(new EventEmitter(), {
      ipc: new EventEmitter(),
      gone: false,
      isDestroyed: () => speaker.gone,
      send: (...args: unknown[]) => {
        if (speaker.gone) throw new Error('Object has been destroyed');
        heard.push(args);
      },
    });
    return { heard, speaker };
  };
  const extension = { id: 'a'.repeat(32) };

  it('gives one answer to one question, in however many pieces', async () => {
    const { made, call } = library();
    const answer = call('sendNativeMessage', { extension }, 'made.up', { ask: 'ä' }) as Promise<unknown>;
    const host = made[0]!;
    expect(new MessageReader().read(host.written[0]!)).toEqual([{ ask: 'ä' }]);
    const reply = writeMessage({ pad: 'x'.repeat(300_000) });
    host.receive(reply.subarray(0, 65_536));
    host.receive(reply.subarray(65_536));
    expect(await answer).toEqual({ pad: 'x'.repeat(300_000) });
  });
  it('is let go when what it says cannot be read, and the one who asked is told', async () => {
    const { made, call } = library();
    const answer = call('sendNativeMessage', { extension }, 'made.up', 1) as Promise<unknown>;
    made[0]!.receive(Buffer.from([2, 0, 0, 0, 123, 123]));
    await expect(answer).rejects.toThrow('without an answer');
  });
  it('is on a line of the extension that opened it, until its page is gone', () => {
    const { made, call } = library();
    const { heard, speaker } = page();
    call('connectNative', { extension, sender: speaker }, 'line', 'made.up');
    speaker.ipc.emit('crx-native-msg-line', {}, 'hello');
    expect(new MessageReader().read(made[0]!.written[0]!)).toEqual(['hello']);
    made[0]!.receive(writeMessage(['one']));
    expect(heard).toEqual([['crx-native-msg-line', ['one']]]);
    call('disconnectNative', { extension: { id: 'b'.repeat(32) } }, 'line');
    expect(made[0]!.gone).toBe(false);
    speaker.gone = true;
    speaker.emit('destroyed');
    expect(made[0]!.gone).toBe(true);
    made[0]!.receive(writeMessage(['two']));
    expect(heard).toHaveLength(1);
  });
});
