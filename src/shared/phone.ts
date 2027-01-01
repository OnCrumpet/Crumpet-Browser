// Typing from a phone: what a phone may send, how it is sealed, and which
// of this machine's addresses the phone is given. Pure (the sealing uses
// tweetnacl, which is pure too), so it is unit-tested; the little web
// server is main/phone.ts and the page the phone shows is src/phone.
//
// The phone and the TV are on the same home network and talk over plain
// http, because a TV has no certificate a phone would trust. So everything
// the phone sends is sealed with a key that never crosses the network: it is
// in the part of the address after "#", which a browser keeps to itself, and
// reaches the phone through the camera, from the code on the TV's screen.
import nacl from 'tweetnacl';
import { direction, l, msg, uiLanguage } from './i18n';

/** The buttons on the phone's page. */
export type PhoneKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'menu' | 'delete' | 'enter' | 'playPause';
export const PHONE_KEYS: readonly PhoneKey[] = [
  'up',
  'down',
  'left',
  'right',
  'ok',
  'back',
  'menu',
  'delete',
  'enter',
  'playPause',
];

/** The few things a phone may say: that it is there, text to type, or one button. */
export type PhoneMessage = { t: 'hello' } | { t: 'text'; v: string } | { t: 'key'; v: PhoneKey };

export const MAX_PHONE_TEXT = 2000;
/** The most a sealed message can be, as sent: enough for the longest text, and no more. */
export const MAX_SEALED = 12_000;

const b64 = {
  to: (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, ''),
  from: (text: string): Uint8Array | null => {
    if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
    try {
      return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  },
};

/** A new key for one run of phone typing, as it is written after the "#". */
export const newPhoneKey = (): string => b64.to(nacl.randomBytes(nacl.secretbox.keyLength));

const keyBytes = (key: string): Uint8Array | null => {
  const bytes = b64.from(key);
  return bytes && bytes.length === nacl.secretbox.keyLength ? bytes : null;
};

/** A name for one opening of the phone's page, so that two phones are told apart. It says nothing about the phone. */
export const newPhoneId = (): string => b64.to(nacl.randomBytes(12));

/**
 * Seals a message. `n` is a number that only ever goes up, so a message
 * heard on the network cannot be sent again; `phone` says whose number it is.
 */
export function sealPhoneMessage(key: string, n: number, message: PhoneMessage, phone = ''): string | null {
  const k = keyBytes(key);
  if (!k) return null;
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const box = nacl.secretbox(
    new TextEncoder().encode(JSON.stringify({ n, ...(phone ? { p: phone } : {}), ...message })),
    nonce,
    k,
  );
  const all = new Uint8Array(nonce.length + box.length);
  all.set(nonce);
  all.set(box, nonce.length);
  return b64.to(all);
}

/** The most phones whose numbers are remembered in one run. A page loaded again counts as another. */
export const MAX_PHONES = 32;

/**
 * The last number taken from each phone. Each counts for itself, so two can
 * be used in turn. A phone is only remembered once a message of its has been
 * opened with the key. When there are too many, the one with the lowest
 * number is forgotten, and from then on nothing at or below its number is
 * taken from a phone not known: its old messages stay used up.
 */
export class PhoneNumbers {
  private readonly last = new Map<string, number>();
  private least = 0;

  /** The number the next message from this phone has to be above. */
  after(phone: string): number {
    return this.last.get(phone) ?? this.least;
  }

  take(phone: string, n: number): void {
    this.last.set(phone, n);
    if (this.last.size <= MAX_PHONES) return;
    const [oldest] = [...this.last].sort((a, b) => a[1] - b[1]);
    if (!oldest) return;
    this.last.delete(oldest[0]);
    this.least = Math.max(this.least, oldest[1]);
  }
}

/**
 * Runs jobs one after another, in the order they were asked for: two quick
 * presses sent at once may arrive the wrong way round, and the later number
 * would make the earlier press an old one. A job answers false when it
 * failed; those already waiting behind it are then dropped, so a phone that
 * lost the TV does not press everything at once when it is back.
 */
export class InTurn {
  private last: Promise<unknown> = Promise.resolve();
  private failures = 0;

  run(job: () => Promise<boolean>): Promise<boolean> {
    const failuresBefore = this.failures;
    const mine = this.last.then(async () => {
      if (this.failures !== failuresBefore) return false;
      const ok = await job().catch(() => false);
      if (!ok) this.failures += 1;
      return ok;
    });
    this.last = mine;
    return mine;
  }
}

/**
 * Opens what a phone sent. Null unless it was sealed with this run's key,
 * its number is higher than the last one taken from that phone (`after`),
 * and it is one of the few things a phone may say.
 */
export function openPhoneMessage(
  key: string,
  sealed: string,
  after: (phone: string) => number,
  mostN = Number.MAX_SAFE_INTEGER,
): { n: number; phone: string; message: PhoneMessage } | null {
  const k = keyBytes(key);
  if (!k || typeof sealed !== 'string' || sealed.length > MAX_SEALED) return null;
  const all = b64.from(sealed);
  if (!all || all.length <= nacl.secretbox.nonceLength) return null;
  const plain = nacl.secretbox.open(
    all.subarray(nacl.secretbox.nonceLength),
    all.subarray(0, nacl.secretbox.nonceLength),
    k,
  );
  if (!plain) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const n = r['n'];
  const phone = r['p'] ?? '';
  if (typeof phone !== 'string' || phone.length > 32) return null;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= after(phone) || n > mostN) return null;
  if (r['t'] === 'hello') return { n, phone, message: { t: 'hello' } };
  if (r['t'] === 'key' && (PHONE_KEYS as readonly unknown[]).includes(r['v']))
    return { n, phone, message: { t: 'key', v: r['v'] as PhoneKey } };
  if (r['t'] === 'text' && typeof r['v'] === 'string' && r['v'].length >= 1 && r['v'].length <= MAX_PHONE_TEXT)
    return { n, phone, message: { t: 'text', v: r['v'] } };
  return null;
}

export interface NetAddress {
  address: string;
  family: string | number;
  internal: boolean;
}

export type NetInterfaces = Readonly<Record<string, readonly NetAddress[] | undefined>>;

/** Names of adapters that lead into a tunnel (a VPN), whose other end is not the home network. */
/** An address of the kind a home's router gives. */
const HOME = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;
const TUNNEL = /^(tun|tap|wg|ppp|utun|zt|tailscale|nordlynx|proton|mullvad)|vpn|wireguard|openconnect/i;
/** Names of adapters that lead only to virtual machines and containers on this machine. */
const VIRTUAL = /^(docker|br-|veth|virbr|lxc|lxd|incus|podman|cni|vmnet|vboxnet|vEthernet)|virtual|vmware|hyper-v|wsl/i;

/** True when one of this machine's adapters has this address now. */
export const hasAddress = (interfaces: NetInterfaces, address: string): boolean =>
  Object.values(interfaces).some((list) => list?.some((a) => a.address === address));

/**
 * This machine's address on the home network, for the phone to reach: an
 * IPv4 address in the ranges home networks use, where there is one, and
 * among those the one this machine reaches the internet from (`outward`,
 * main/phone.ts), then any other of an adapter that is not known by its name
 * to lead only to virtual machines. A VPN's own address is the last resort:
 * with a VPN on, the internet is reached from there and no phone is. Null
 * when there is no network.
 */
export function homeAddress(interfaces: NetInterfaces, outward: string | null = null): string | null {
  const rank = (name: string, a: NetAddress): number => {
    const home = HOME.test(a.address) ? 0 : 10;
    if (TUNNEL.test(name)) return home + 3;
    if (a.address === outward) return home;
    return home + (VIRTUAL.test(name) ? 2 : 1);
  };
  const all = Object.entries(interfaces)
    .flatMap(([name, list]) => (list ?? []).map((a) => ({ a, rank: rank(name, a) })))
    .filter(({ a }) => !a.internal && (a.family === 'IPv4' || a.family === 4) && !a.address.startsWith('169.254.'))
    // As the system lists them among equals.
    .sort((x, y) => x.rank - y.rank);
  return all[0]?.a.address ?? null;
}

/** Is there a home network to be reached on: an address of the kind a home's router gives, not a tunnel's or a virtual machine's? */
export function onHomeNetwork(interfaces: NetInterfaces): boolean {
  return Object.entries(interfaces).some(
    ([name, list]) =>
      !TUNNEL.test(name) &&
      !VIRTUAL.test(name) &&
      (list ?? []).some((a) => !a.internal && (a.family === 'IPv4' || a.family === 4) && HOME.test(a.address)),
  );
}

/** The address the phone opens, with the key after the "#". */
export const phoneUrl = (address: string, port: number, key: string): string => `http://${address}:${port}/#${key}`;

/** What the page's own script says (src/phone/index.ts), put into the page in the person's language. */
export const PHONE_TEXTS = [
  msg('This address has no key. Scan the code on the TV again.'),
  msg('Connected to the TV'),
  msg('The TV did not accept that. Scan the code on the TV again.'),
  msg('The TV did not answer.'),
  msg('Cannot reach the TV. Is typing from a phone still on, and is this phone on the same network?'),
] as const;

const html = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * The page the phone is given, in the TV's language. It has no secrets in it:
 * the key is in the phone's own address bar. The words its script says come
 * along as data, which a browser never runs.
 */
export const phonePage = (): string => `<!doctype html>
<html lang="${uiLanguage()}" dir="${direction(uiLanguage())}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>${html(l('{app} remote'))}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; padding: 16px; background: #0b0e13; color: #f1f3f6; font: 17px/1.4 system-ui, sans-serif; }
  main { max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
  h1 { margin: 4px 0 0; font-size: 20px; }
  #state { margin: 0; color: #b7bfcb; font-size: 15px; min-height: 21px; }
  #state.bad { color: #f2bd6b; }
  textarea { width: 100%; min-height: 92px; padding: 12px; border: 2px solid #8d97a6; border-radius: 12px; background: #141920; color: inherit; font: inherit; resize: vertical; }
  textarea::placeholder { color: #b7bfcb; opacity: 1; }
  textarea:focus { outline: none; border-color: #5fd0d8; }
  button { min-height: 54px; border: 0; border-radius: 12px; background: #1d242e; color: inherit; font: 600 17px system-ui, sans-serif; touch-action: manipulation; }
  button:active { background: #f1f3f6; color: #0b0e13; }
  button.main { background: #5fd0d8; color: #054e54; }
  .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .pad button { min-height: 64px; font-size: 22px; }
  .pad .gap { visibility: hidden; }
  small { color: #8d97a6; }
</style>
</head>
<body>
<main>
  <h1>${html(l('{app} remote'))}</h1>
  <p id="state" role="status">${html(l('Connecting to the TV'))}</p>
  <textarea id="text" aria-label="${html(l('Text for the TV'))}" placeholder="${html(l('Type or dictate here, then Send'))}" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
  <div class="row"><button id="send" class="main">${html(l('Send'))}</button><button data-key="delete">${html(l('Delete'))}</button><button data-key="enter">${html(l('Enter'))}</button></div>
  <div class="pad" dir="ltr">
    <button data-key="back">${html(l('Back'))}</button><button data-key="up" aria-label="${html(l('Up'))}">&#9650;</button><button data-key="menu">${html(l('Menu'))}</button>
    <button data-key="left" aria-label="${html(l('Left'))}">&#9664;</button><button data-key="ok" class="main">OK</button><button data-key="right" aria-label="${html(l('Right'))}">&#9654;</button>
    <button class="gap" tabindex="-1" aria-hidden="true"></button><button data-key="down" aria-label="${html(l('Down'))}">&#9660;</button><button data-key="playPause" aria-label="${html(l('Play or pause'))}">&#9654;&#10074;&#10074;</button>
  </div>
  <small>${html(l('What you send goes into the text field that is selected on the TV. It is sealed with a key from the code you scanned, so someone only listening on your network cannot read it. Someone able to change what travels on your network could: this page itself comes to your phone unsealed.'))}</small>
</main>
<script id="words" type="application/json">${JSON.stringify(PHONE_TEXTS.map((text) => l(text))).replace(/</g, '\\u003c')}</script>
<script src="/app.js"></script>
</body>
</html>
`;
