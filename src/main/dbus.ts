// A connection to the desktop session's message bus, for the few calls the
// keyring work makes (main/keyring-unlock.ts) and the desktop's media
// controls' calls to Crumpet Browser (main/media-controls.ts). The wire format is in
// shared/dbus-wire.ts; this file is the socket: connect, say who is calling
// the way the bus asks (the kernel vouches for the user; no secret is sent),
// then calls and their answers.
import { connect, type Socket } from 'node:net';

import {
  busSocket,
  callMessage,
  errorMessage,
  readMessage,
  replyMessage,
  signalMessage,
  type BusCall,
  type BusMessage,
  type BusValue,
} from '../shared/dbus-wire';

/** An answer that was an error: `name` is the bus's own name for it. */
export class BusError extends Error {
  constructor(name: string, detail: string) {
    super(`${name}: ${detail}`);
    this.name = name;
  }
}

export interface Bus {
  /** Makes a call and waits for its answer. Rejects with a BusError for an error answer, or an Error after `timeoutMs`. */
  call(call: BusCall, timeoutMs?: number): Promise<BusValue[]>;
  /** Calls `hear` with every call made to this connection. */
  onCall(hear: (message: BusMessage) => void): void;
  /** Answers a call that came in. */
  reply(to: BusMessage, signature?: string, body?: BusValue[]): void;
  /** Answers a call that came in with an error. */
  error(to: BusMessage, name: string, text: string): void;
  /** Tells whoever listens that something changed. */
  signal(path: string, iface: string, member: string, signature?: string, body?: BusValue[]): void;
  close(): void;
}

const CALL_TIMEOUT_MS = 5000;

/** Connects to the session's bus. Rejects when there is none, or it does not let this user in. */
export function openBus(env: NodeJS.ProcessEnv = process.env, uid = process.getuid?.() ?? 0): Promise<Bus> {
  return new Promise((resolve, reject) => {
    const path = busSocket(env);
    if (!path) return reject(new Error('no session bus in the environment'));
    let socket: Socket;
    try {
      socket = connect({ path });
    } catch (err) {
      return reject(err instanceof Error ? err : new Error(String(err)));
    }
    let serial = 0;
    let buffered = Buffer.alloc(0);
    let authed = false;
    const waiting = new Map<number, { resolve: (body: BusValue[]) => void; reject: (err: Error) => void }>();
    const hearers: ((message: BusMessage) => void)[] = [];
    const fail = (err: Error): void => {
      for (const w of waiting.values()) w.reject(err);
      waiting.clear();
      socket.destroy();
      reject(err);
    };
    const bus: Bus = {
      call: (call, timeoutMs = CALL_TIMEOUT_MS) =>
        new Promise((done, failed) => {
          const n = ++serial;
          if (call.noReply) {
            socket.write(callMessage(call, n), (err) => (err ? failed(err) : done([])));
            return;
          }
          const timer = setTimeout(() => {
            waiting.delete(n);
            failed(new Error(`no answer to ${call.member} after ${timeoutMs} ms`));
          }, timeoutMs);
          waiting.set(n, {
            resolve: (body) => {
              clearTimeout(timer);
              done(body);
            },
            reject: (err) => {
              clearTimeout(timer);
              failed(err);
            },
          });
          socket.write(callMessage(call, n));
        }),
      onCall: (hear) => void hearers.push(hear),
      reply: (to, signature, body) => {
        if (!to.noReply) socket.write(replyMessage(to, ++serial, signature, body));
      },
      error: (to, name, text) => {
        if (!to.noReply) socket.write(errorMessage(to, ++serial, name, text));
      },
      signal: (path, iface, member, signature, body) =>
        void socket.write(signalMessage(path, iface, member, ++serial, signature, body)),
      close: () => socket.destroy(),
    };
    const startTimer = setTimeout(() => fail(new Error('the session bus did not answer')), CALL_TIMEOUT_MS);
    socket.on('connect', () => {
      // "EXTERNAL": the bus reads who is calling from the socket itself; the number sent is only this user's id, in hex.
      socket.write(`\0AUTH EXTERNAL ${Buffer.from(String(uid)).toString('hex')}\r\n`);
    });
    socket.on('data', (chunk: Buffer) => {
      buffered = Buffer.concat([buffered, chunk]);
      if (!authed) {
        const end = buffered.indexOf('\r\n');
        if (end < 0) return;
        const line = buffered.subarray(0, end).toString('latin1');
        buffered = buffered.subarray(end + 2);
        if (!line.startsWith('OK')) return fail(new Error('the session bus refused the connection'));
        authed = true;
        socket.write('BEGIN\r\n');
        // The first call on any connection: the bus gives it a name.
        bus
          .call({
            destination: 'org.freedesktop.DBus',
            path: '/org/freedesktop/DBus',
            iface: 'org.freedesktop.DBus',
            member: 'Hello',
          })
          .then(() => {
            clearTimeout(startTimer);
            resolve(bus);
          }, fail);
      }
      try {
        for (;;) {
          const next = readMessage(buffered);
          if (!next) break;
          buffered = buffered.subarray(next.used);
          const { message } = next;
          if (message.type === 1) {
            for (const hear of hearers) hear(message);
            continue;
          }
          if (message.replyTo === null) continue;
          const w = waiting.get(message.replyTo);
          if (!w) continue;
          waiting.delete(message.replyTo);
          if (message.type === 3)
            w.reject(
              new BusError(message.errorName ?? 'error', typeof message.body[0] === 'string' ? message.body[0] : ''),
            );
          else w.resolve(message.body);
        }
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)));
      }
    });
    socket.on('error', (err) => {
      clearTimeout(startTimer);
      fail(err);
    });
    socket.on('close', () => {
      clearTimeout(startTimer);
      const err = new Error('the session bus closed the connection');
      for (const w of waiting.values()) w.reject(err);
      waiting.clear();
    });
  });
}
