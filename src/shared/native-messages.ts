// How a browser and a program on the desktop write to each other for an
// extension (Chrome's "native messaging"): a message is its length in bytes,
// as four bytes, then that many bytes of JSON.
// https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
// Pure, so it is unit-tested; main/native-messages.ts is the use of it.

/** The longest message taken from a program, as in Chrome. */
export const MAX_MESSAGE_BYTES = 1024 * 1024;

/** Thrown for what cannot be read: nothing after it can be told apart either, so the program is done with. */
export class BadMessage extends Error {}

/** One message as it is sent. The length counts bytes: a letter outside plain English is more than one. */
export function writeMessage(message: unknown): Buffer {
  const text = Buffer.from(JSON.stringify(message) ?? 'null', 'utf8');
  const length = Buffer.alloc(4);
  length.writeUInt32LE(text.length);
  return Buffer.concat([length, text]);
}

/** Puts a program's messages together again: they arrive in pieces that have nothing to do with where one ends. */
export class MessageReader {
  private pieces: Buffer[] = [];
  private held = 0;
  /** Bytes needed before there is anything to read: the length first, then the message too. */
  private wanted = 4;

  /** Takes what has arrived and gives the messages that are whole now. Throws BadMessage. */
  read(piece: Buffer): unknown[] {
    this.pieces.push(piece);
    this.held += piece.length;
    if (this.held < this.wanted) return [];
    let all = Buffer.concat(this.pieces);
    const messages: unknown[] = [];
    this.wanted = 4;
    while (all.length >= 4) {
      const length = all.readUInt32LE(0);
      if (length > MAX_MESSAGE_BYTES) throw new BadMessage('a message is too long');
      this.wanted = 4 + length;
      if (all.length < this.wanted) break;
      try {
        messages.push(JSON.parse(all.toString('utf8', 4, this.wanted)));
      } catch {
        throw new BadMessage('a message is not JSON');
      }
      all = all.subarray(this.wanted);
      this.wanted = 4;
    }
    this.pieces = [all];
    this.held = all.length;
    return messages;
  }
}
