// Extensions talking to a program on the desktop ("native messaging"), as a
// password manager does. The extension library finds the program and starts
// it; the reading and writing are done here, because the library takes each
// piece the program's answer arrives in for a whole message (a long answer
// stopped the browser with an error box) and counts letters, not bytes, in
// what it sends (a password with an accent in it arrived cut short).
import { randomUUID } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import { MessageReader, writeMessage } from '../shared/native-messages';

/** The library's object for one started program, as far as it is used here (electron-chrome-extensions 4.10). */
interface LibraryHost {
  connected: boolean;
  process?: ChildProcess;
  pending?: unknown[];
  ready?: Promise<unknown>;
  receive: (piece: Buffer) => void;
  send: (message: unknown) => void;
  destroy: () => void;
}
type Event = { extension?: { id: string }; sender?: unknown };
type Handler = { callback: (event: never, ...args: never[]) => unknown };
/** The page or worker an extension speaks from. */
interface Speaker {
  ipc: NodeJS.EventEmitter;
  send: (channel: string, ...args: unknown[]) => void;
  isDestroyed?: () => boolean;
  on?: (event: string, then: () => void) => void;
  off?: (event: string, then: () => void) => void;
}
/** A program that has answered is given this long to end by itself. */
const ENDING_MS = 2000;
/** What a view says when the page in it is no more. */
const ENDS = ['destroyed', 'did-navigate'];

/**
 * Puts these in place of the library's three ways to reach a program.
 * `hosts` is where the library keeps those it has started. When they are not
 * where they were, all three are taken away: false then.
 */
export function takeOverNativeMessages(
  handlers: Map<string, Handler>,
  hosts: unknown,
  note: (line: string) => void,
): boolean {
  const names = ['runtime.connectNative', 'runtime.disconnectNative', 'runtime.sendNativeMessage'] as const;
  const [connect, disconnect, sendOne] = names.map((name) => handlers.get(name));
  if (!connect || !disconnect || !sendOne || !hosts || typeof hosts !== 'object') {
    for (const name of names) handlers.delete(name);
    return false;
  }
  const started = hosts as Record<string, LibraryHost | undefined>;
  const launch = connect.callback as unknown as (event: Event, id: string, program: unknown) => Promise<void>;

  /** Starts a program. `gone` is called once, when it has ended or could not be started. */
  const open = (event: Event, program: unknown, heard: (message: unknown) => void, gone: () => void): LibraryHost => {
    const id = randomUUID();
    let over = false;
    // In place of the extension's page, which the library would write to by itself. It says two things: a message,
    // which `receive` below has taken over, and that the program is gone.
    const stand = {
      ipc: { on: () => undefined, off: () => undefined },
      send: (channel: string) => {
        if (over || !channel.endsWith('-disconnect')) return;
        over = true;
        delete started[id];
        gone();
      },
    };
    launch({ ...event, sender: stand }, id, program).catch(() => undefined);
    const host = started[id];
    if (!host) throw new Error('programs on this machine cannot be reached with this version of the library');
    const reader = new MessageReader();
    host.receive = (piece) => {
      if (over) return;
      try {
        for (const message of reader.read(piece)) heard(message);
      } catch (err) {
        note(`extensions: a program's answer could not be read, so it was let go (${String(err).slice(0, 80)})`);
        host.destroy();
      }
    };
    let listening = false;
    host.send = (message) => {
      if (over) return;
      if (!host.connected) {
        (host.pending ??= []).push(message);
        return;
      }
      const input = host.process?.stdin;
      if (!input) return;
      // A program that has just ended cannot be written to. That it is gone is said on its own.
      if (!listening) input.on('error', () => undefined);
      listening = true;
      input.write(writeMessage(message));
    };
    host.ready?.catch(() => host.destroy());
    return host;
  };

  /** The programs extensions keep a line open to, by extension and the line's name. */
  const lines = new Map<string, LibraryHost>();
  const lineOf = (event: Event, name: unknown): string => `${event.extension?.id ?? ''}/${String(name)}`;
  connect.callback = (event: Event, name: string, program: unknown): void => {
    const speaker = event.sender as Speaker;
    const line = lineOf(event, name);
    lines.get(line)?.destroy();
    const channel = `crx-native-msg-${name}`;
    const tell = (where: string, ...args: unknown[]): void => {
      if (!speaker.isDestroyed?.()) speaker.send(where, ...args);
    };
    const said = (_event: unknown, message: unknown): void => host.send(message);
    // The page that opened the line is gone, or its view shows another: the line goes too, as in Chrome.
    const left = (): void => host.destroy();
    const host = open(
      event,
      program,
      (message) => tell(channel, message),
      () => {
        if (lines.get(line) === host) lines.delete(line);
        if (!speaker.isDestroyed?.()) {
          speaker.ipc.off(channel, said);
          for (const end of ENDS) speaker.off?.(end, left);
        }
        tell(`${channel}-disconnect`);
      },
    );
    lines.set(line, host);
    speaker.ipc.on(channel, said);
    for (const end of ENDS) speaker.on?.(end, left);
  };
  disconnect.callback = (event: Event, name: unknown): void => lines.get(lineOf(event, name))?.destroy();
  sendOne.callback = (event: Event, program: unknown, message: unknown): Promise<unknown> =>
    new Promise((answered, failed) => {
      const host = open(
        event,
        program,
        (answer) => {
          answered(answer);
          // One question, one answer. Closing its input tells the program so; one that stays is ended.
          host.process?.stdin?.end();
          setTimeout(() => host.destroy(), ENDING_MS).unref();
        },
        () => failed(new Error('the program is not there, or ended without an answer')),
      );
      host.send(message);
    });
  return true;
}
