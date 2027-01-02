// Typing from a phone: a small web server on the home network, running only
// while the person has turned it on, or a sign-in that another program asked for
// offers it (browser/text-entry.ts, offerPhone). It serves one page and its script, and
// takes sealed messages (shared/phone.ts). Nothing else is answered. What
// arrives is handed on only after it has been opened with this run's key.
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { createSocket } from 'node:dgram';
import {
  hasAddress,
  homeAddress,
  MAX_SEALED,
  newPhoneKey,
  openPhoneMessage,
  phonePage,
  PhoneNumbers,
  phoneUrl,
  sealPhoneAnswer,
  type PhoneAnswer,
  type PhoneMessage,
} from '../shared/phone';

/** Sent with every answer: nothing is cached, and the page may load and reach only this server. */
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/**
 * The address this machine reaches the internet from, or null when it is not
 * known in a moment. Nothing is sent: connecting such a socket only has the
 * system choose the way there (192.0.2.1 is an address kept for examples).
 */
function outwardAddress(): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    let over = false;
    const done = (address: string | null): void => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      socket.close();
      resolve(address);
    };
    const timer = setTimeout(() => done(null), 500);
    socket.once('error', () => done(null));
    socket.connect(9, '192.0.2.1', () => done(socket.address().address));
  });
}

/** The server a phone talks to. Several phones may use it in turn, all with the one key; `start` makes a new one. */
export class PhoneTyping {
  private server: Server | null = null;
  private key = '';
  private numbers = new PhoneNumbers();
  private starting: Promise<boolean> | null = null;
  private address = '';
  private port = 0;
  private heard = false;

  /**
   * `script` is the file with the phone page's script. `take` is given each
   * message that was sealed with this run's key, and says what the phone is answered. `here` is called when a
   * phone's page has opened, and with true the first time one gets through.
   */
  constructor(
    private readonly script: string,
    private readonly take: (message: PhoneMessage) => Promise<PhoneAnswer>,
    private readonly here: (first: boolean) => void,
  ) {}

  get on(): boolean {
    return this.server !== null;
  }
  /** True once a phone has sent something that opened. */
  get connected(): boolean {
    return this.heard;
  }
  /** The address for the phone, key and all; shown on the TV as a code to scan and never logged. */
  get url(): string | null {
    return this.server ? phoneUrl(this.address, this.port, this.key) : null;
  }

  /**
   * Starts listening on this machine's home-network address. False when
   * there is no network. Already listening, it stays so, unless the machine
   * no longer has that address (another network, a cable in place of Wi-Fi):
   * then it starts again, with a new code to scan. `only` and `key` are for a scripted run, which
   * names the address to listen on and brings its own key.
   */
  start(only?: string, key?: string): Promise<boolean> {
    // Asked for twice at once, it is one start.
    return (this.starting ??= this.begin(only, key).finally(() => (this.starting = null)));
  }

  private async begin(only?: string, key?: string): Promise<boolean> {
    if (this.server) {
      if (hasAddress(networkInterfaces(), this.address)) return true;
      this.stop();
    }
    const address = only ?? homeAddress(networkInterfaces(), await outwardAddress());
    if (!address) return false;
    let scriptBytes: Buffer;
    try {
      scriptBytes = readFileSync(this.script);
    } catch {
      return false;
    }
    const server = createServer((req, res) => this.answer(req, res, scriptBytes));
    server.on('clientError', (_err, socket) => socket.destroy());
    const ok = await new Promise<boolean>((resolve) => {
      server.once('error', () => resolve(false));
      // On the one address, on a port the system picks.
      server.listen(0, address, () => resolve(true));
    });
    if (!ok) return false;
    const at = server.address();
    this.server = server;
    this.address = address;
    this.port = typeof at === 'object' && at ? at.port : 0;
    this.key = key ?? newPhoneKey();
    this.numbers = new PhoneNumbers();
    this.heard = false;
    return true;
  }

  /** Stops listening and forgets the key, so the address that was scanned stops working. */
  stop(): void {
    this.server?.closeAllConnections();
    this.server?.close();
    this.server = null;
    this.key = '';
    this.heard = false;
  }

  /** The three things answered: the page, its script, and a sealed message. Everything else is a 404. */
  private answer(req: IncomingMessage, res: ServerResponse, script: Buffer): void {
    const path = (req.url ?? '').split('?')[0];
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { ...SECURITY, 'content-type': 'text/html; charset=utf-8' }).end(phonePage());
    } else if (req.method === 'GET' && path === '/app.js') {
      res.writeHead(200, { ...SECURITY, 'content-type': 'text/javascript; charset=utf-8' }).end(script);
    } else if (req.method === 'POST' && path === '/send') {
      let body = '';
      let over = false;
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        body += chunk;
        if (body.length > MAX_SEALED) {
          over = true;
          req.destroy();
        }
      });
      req.on('end', () => {
        if (over) return;
        // The phone numbers its messages from its clock (src/phone/index.ts): a number past
        // tomorrow is refused, so one message cannot shut the phone out for good.
        const opened = this.key
          ? openPhoneMessage(this.key, body, (phone) => this.numbers.after(phone), (Date.now() + 86_400_000) * 1000)
          : null;
        if (!opened) {
          res.writeHead(403, SECURITY).end();
          return;
        }
        this.numbers.take(opened.phone, opened.n);
        const key = this.key;
        const first = !this.heard;
        this.heard = true;
        if (first || opened.message.t === 'hello') this.here(first);
        void this.take(opened.message)
          .catch((): PhoneAnswer => ({ ok: false, view: null }))
          .then((answer) => {
            // Turned off meanwhile: that key is no longer anyone's.
            const sealed = this.key === key ? sealPhoneAnswer(key, opened.n, opened.phone, answer) : null;
            if (!sealed) res.writeHead(403, SECURITY).end();
            else res.writeHead(200, { ...SECURITY, 'content-type': 'text/plain' }).end(sealed);
          });
      });
    } else res.writeHead(404, SECURITY).end();
  }
}
