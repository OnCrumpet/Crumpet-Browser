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
import { cleanCredentials } from './passwords';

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

/**
 * The few things a phone may say: that it is there, what is selected on the
 * TV now, text to type, a sign-in to fill in, where to go, or one button.
 * `field` and `place` are the phone's word for where it was told it is typing
 * (PhoneView): with anything else selected by then, nothing is typed.
 */
export type PhoneMessage =
  | { t: 'hello' }
  | { t: 'look' }
  | { t: 'text'; v: string; field?: number }
  | { t: 'login'; user: string; password: string; field: number; place: string }
  | { t: 'open'; v: string }
  | { t: 'key'; v: PhoneKey };

/** The text field with the cursor, as the page's own layer tells of it (layer/phone-field.ts). Never what is in it. */
export interface PhoneField {
  id: number;
  label: string;
  password: boolean;
  /** A one-time code, or another short secret that is read off something. */
  code: boolean;
  /** An email address or a user name: what a password app on the phone may offer. */
  user: boolean;
  /** The field itself asks for digits, so the phone may bring up its number keys. */
  digits: boolean;
  /** The sign-in form the field belongs to, and whether it asks for a name as well as a password. */
  login: { id: number; user: boolean } | null;
}

/** What the phone is told is selected on the TV. `site` is the name of the site the field belongs to, empty for the browser's own. */
export type PhoneView =
  | { kind: 'none' }
  | { kind: 'text' | 'password' | 'code' | 'user'; field: number; label: string; site: string; digits: boolean }
  | { kind: 'login'; field: number; place: string; site: string; user: boolean };

/** The TV's answer to one message: whether it was done, and what is selected now (null: not known this time). */
export interface PhoneAnswer {
  ok: boolean;
  view: PhoneView | null;
}

/** Checks the shape of what a page's layer said of its field. Null for no field, and for anything else. */
export function readPhoneField(raw: unknown): PhoneField | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const login = r['login'] as Record<string, unknown> | null | undefined;
  if (!Number.isSafeInteger(r['id']) || typeof r['label'] !== 'string') return null;
  return {
    id: r['id'] as number,
    // No control characters, and none that turn the reading direction round: the words are the page's.
    label: r['label'].replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').slice(0, 60),
    password: r['password'] === true,
    code: r['code'] === true,
    user: r['user'] === true,
    digits: r['digits'] === true,
    login:
      login && typeof login === 'object' && Number.isSafeInteger(login['id'])
        ? { id: login['id'] as number, user: login['user'] === true }
        : null,
  };
}

/**
 * What the phone is told, from the field and from what the shell itself
 * knows of the frame it is in: `site`, its host, and `place`, where a sign-in
 * may go (shared/passwords.ts), null for a page that is not sent privately.
 * The page has no say in those two.
 */
export function phoneView(field: PhoneField | null, site: string, place: string | null): PhoneView {
  if (!field) return { kind: 'none' };
  if (field.login && place) return { kind: 'login', field: field.login.id, place, site, user: field.login.user };
  const kind = field.password ? 'password' : field.code ? 'code' : field.user ? 'user' : 'text';
  return { kind, field: field.id, label: field.label, site, digits: field.digits };
}

/**
 * The name of the site a frame is from, out of its origin and then the
 * addresses of the frame and of those it is in, nearest first. A page may be
 * served so that it has no origin to name ("null"), and a frame whose words
 * the page around it wrote ("about:srcdoc") has no address of its own. Any
 * other frame without a host may have gone there by itself, and must not pass
 * for the page around it. Empty when no site can be named.
 */
export function siteName(origin: string, addresses: readonly string[]): string {
  for (const address of [origin, ...addresses]) {
    try {
      const { host } = new URL(address);
      // "www." says nothing of whose site it is.
      if (host) return host.replace(/^www\./, '');
    } catch {
      // An origin of "null": the addresses may say.
    }
    if (address !== origin && address !== 'about:srcdoc') return '';
  }
  return '';
}

/**
 * Whether an address from a phone may be opened with this panel in front:
 * not past a question or a PIN that is waiting, as for speech, nor over the
 * profile editor's unsaved marks.
 */
export const phoneMayOpen = (panel: string | null, editing: boolean): boolean =>
  panel !== 'prompt' && panel !== 'pin' && !editing;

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
export const sealPhoneMessage = (key: string, n: number, message: PhoneMessage, phone = ''): string | null =>
  seal(key, { n, ...(phone ? { p: phone } : {}), ...message });

/**
 * Seals the TV's answer to message `n` of `phone`. It names both, so an
 * answer heard earlier, or another phone's, cannot be passed off as this one.
 */
export const sealPhoneAnswer = (key: string, n: number, phone: string, answer: PhoneAnswer): string | null =>
  seal(key, { re: n, to: phone, ...answer });

function seal(key: string, what: object): string | null {
  const k = keyBytes(key);
  if (!k) return null;
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const box = nacl.secretbox(new TextEncoder().encode(JSON.stringify(what)), nonce, k);
  const all = new Uint8Array(nonce.length + box.length);
  all.set(nonce);
  all.set(box, nonce.length);
  return b64.to(all);
}

/** What was sealed with this key, or null. */
function unseal(key: string, sealed: string): Record<string, unknown> | null {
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
  try {
    const raw: unknown = JSON.parse(new TextDecoder().decode(plain));
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Opens the TV's answer. Null unless the TV sealed it, for this message of this phone. */
export function openPhoneAnswer(key: string, sealed: string, n: number, phone: string): PhoneAnswer | null {
  const r = unseal(key, sealed);
  if (!r || r['re'] !== n || r['to'] !== phone || typeof r['ok'] !== 'boolean') return null;
  return { ok: r['ok'], view: (r['view'] ?? null) as PhoneView | null };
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
  const r = unseal(key, sealed);
  if (!r) return null;
  const n = r['n'];
  const phone = r['p'] ?? '';
  if (typeof phone !== 'string' || phone.length > 32) return null;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= after(phone) || n > mostN) return null;
  if (r['t'] === 'hello' || r['t'] === 'look') return { n, phone, message: { t: r['t'] } };
  if (r['t'] === 'key' && (PHONE_KEYS as readonly unknown[]).includes(r['v']))
    return { n, phone, message: { t: 'key', v: r['v'] as PhoneKey } };
  const field = r['field'];
  if (r['t'] === 'login') {
    // The name may come alone; the shape of what is there is checked all the same.
    const alone = r['password'] === '' && r['user'] !== '';
    const clean = cleanCredentials(alone ? { ...r, password: '-' } : r);
    const login = clean && alone ? { ...clean, password: '' } : clean;
    if (!login || !Number.isSafeInteger(field) || typeof r['place'] !== 'string') return null;
    return { n, phone, message: { t: 'login', ...login, field: field as number, place: r['place'] } };
  }
  const v = r['v'];
  if (typeof v !== 'string' || v.length < 1 || v.length > MAX_PHONE_TEXT) return null;
  if (r['t'] === 'open') return { n, phone, message: { t: 'open', v } };
  if (r['t'] === 'text' && (field === undefined || Number.isSafeInteger(field)))
    return { n, phone, message: { t: 'text', v, ...(field === undefined ? {} : { field: field as number }) } };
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
  msg('Nothing is selected on the TV'),
  msg('Use the remote'),
  msg('You are typing into'),
  msg('Signing in to'),
  msg('A text box'),
  msg('A one-time code'),
  msg('Password'),
  msg('Email or username'),
  msg('Text'),
  msg('Code'),
  msg('Search or open a website'),
  msg('{label} on {site}'),
  msg('Sent to the TV'),
  msg('The TV did not take it. Nothing was typed, and it is still here. Select the box on the TV again, then send.'),
  msg('The box on the TV is no longer selected. Your text is still here. Select the box again, then send.'),
  msg('The TV did not open it. Close what is open on the TV, then send again.'),
  msg('Show'),
  msg('Hide'),
] as const;

const html = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * The page the phone is given, in the TV's language. It has no secrets in it:
 * the key is in the phone's own address bar. The words its script says come
 * along as data, which a browser never runs. The remote keeps its size and
 * its place whatever is above it (Andrew, 2027-01-01).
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
  [hidden] { display: none !important; }
  body { margin: 0; background: #0b0e13; color: #f1f3f6; font: 17px/1.35 system-ui, sans-serif; }
  main { max-width: 440px; height: 100vh; height: 100svh; margin: 0 auto; display: flex; flex-direction: column; }
  #above { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 16px 8px; display: flex; flex-direction: column; gap: 10px; }
  #above > * { flex: none; }
  #state { margin: 0; color: #7fe0a8; font-size: 15px; font-weight: 600; min-height: 20px; }
  #state.wait { color: #b7bfcb; }
  #state.bad { color: #f2bd6b; }
  #where { margin: 0; background: #12363a; border-radius: 14px; padding: 11px 14px; overflow-wrap: anywhere; }
  #where span { display: block; color: #b5dfe2; font-size: 14px; }
  #where strong { font-size: 19px; }
  form { margin: 0; display: flex; flex-direction: column; gap: 10px; }
  label { display: block; color: #c3cad4; font-size: 14px; font-weight: 600; }
  .in { position: relative; margin-top: 4px; }
  input { width: 100%; min-height: 50px; padding: 10px 12px; border: 2px solid #8d97a6; border-radius: 12px; background: #141920; color: #f1f3f6; font: 17px system-ui, sans-serif; }
  input:focus { outline: none; border-color: #5fd0d8; }
  #password { padding-inline-end: 92px; }
  button { min-height: 50px; border: 0; border-radius: 12px; background: #1d242e; color: #f1f3f6; font: 600 17px system-ui, sans-serif; touch-action: manipulation; }
  button:active { background: #f1f3f6; color: #0b0e13; }
  button:focus-visible { outline: 3px solid #f1f3f6; outline-offset: 2px; }
  .send { min-height: 54px; background: #5fd0d8; color: #054e54; }
  #show { position: absolute; inset-block: 2px; inset-inline-end: 2px; min-height: 0; min-width: 76px; background: #141920; color: #5fd0d8; font-size: 15px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .hint { margin: 0; text-align: center; color: #b7bfcb; font-size: 14px; }
  #warn, #login-warn { margin: 0; background: #3b2d12; color: #f8d79b; border-radius: 12px; padding: 11px 13px; font-size: 15px; }
  #login-warn:not([hidden]) ~ .hint { display: none; }
  #remote { padding: 8px 16px 16px; padding-bottom: max(16px, env(safe-area-inset-bottom)); }
  .pad { position: relative; width: 192px; height: 192px; margin: 0 auto 12px; border-radius: 50%; background: #1d242e; overflow: hidden; }
  .pad button { position: absolute; min-height: 0; background: none; font-size: 22px; border-radius: 0; }
  .pad button:active { background: #f1f3f6; color: #0b0e13; }
  .pad button:focus-visible { outline-offset: -5px; }
  .pad [data-key="up"], .pad [data-key="down"] { left: 46px; width: 100px; height: 54px; }
  .pad [data-key="left"], .pad [data-key="right"] { top: 46px; width: 54px; height: 100px; }
  .pad [data-key="up"] { top: 0; } .pad [data-key="down"] { bottom: 0; }
  .pad [data-key="left"] { left: 0; } .pad [data-key="right"] { right: 0; }
  .pad [data-key="ok"] { inset: 55px; border: 2px solid #5fd0d8; border-radius: 50%; background: #0b0e13; color: #5fd0d8; }
  .alone .pad [data-key="ok"] { background: #5fd0d8; color: #054e54; }
  .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  details { margin-top: auto; color: #aab3bf; font-size: 14px; }
  summary { min-height: 44px; padding-top: 12px; text-align: center; cursor: pointer; }
  /* Too low for both, a phone held sideways: the page scrolls as one. */
  @media (max-height: 540px) { main { height: auto; } #above { overflow: visible; } }
</style>
</head>
<body>
<main class="alone">
  <div id="above">
  <p id="state" class="wait" role="status">${html(l('Connecting to the TV'))}</p>
  <p id="where" hidden><span id="what"></span><strong id="box"></strong></p>
  <form id="typing" hidden autocomplete="off">
    <label><span id="text-label"></span><span class="in"><input id="text" autocapitalize="off" autocomplete="off" spellcheck="false"></span></label>
    <p id="warn" role="alert" hidden></p>
    <button id="send" class="send">${html(l('Send to TV'))}</button>
    <div class="two" id="edit"><button type="button" data-key="delete">${html(l('Erase on TV'))}</button><button type="button" data-key="enter">${html(l('Press Enter'))}</button></div>
  </form>
  <form id="login" hidden>
    <label id="user-row">${html(l('Email or username'))}<span class="in"><input id="user" name="username" autocapitalize="off" autocomplete="username" spellcheck="false"></span></label>
    <div><label for="password">${html(l('Password'))}</label><div class="in"><input id="password" name="password" type="password" autocapitalize="off" autocomplete="current-password" spellcheck="false"><button type="button" id="show" aria-controls="password">${html(l('Show'))}</button></div></div>
    <p id="login-warn" role="alert" hidden></p>
    <button id="login-send" class="send">${html(l('Send to TV'))}</button>
    <p class="hint">${html(l("Then press the site's own sign-in button on the TV."))}</p>
    <div class="two"><button type="button" data-key="delete">${html(l('Erase on TV'))}</button><button type="button" data-key="enter">${html(l('Press Enter'))}</button></div>
  </form>
    <details><summary>${html(l('How private is this?'))}</summary>${html(l('What you send is sealed with a key from the code you scanned, so someone only listening on your network cannot read it. Someone able to change what travels on your network could: this page itself comes to your phone unsealed. The TV keeps nothing you send, unless you ask it to keep a password.'))}</details>
  </div>
  <div id="remote">
    <div class="pad" dir="ltr">
      <button data-key="up" aria-label="${html(l('Up'))}">&#9650;</button><button data-key="left" aria-label="${html(l('Left'))}">&#9664;</button><button data-key="ok">OK</button><button data-key="right" aria-label="${html(l('Right'))}">&#9654;</button><button data-key="down" aria-label="${html(l('Down'))}">&#9660;</button>
    </div>
    <div class="row" dir="ltr"><button data-key="back">${html(l('Back'))}</button><button data-key="playPause" aria-label="${html(l('Play or pause'))}">&#9654;&#10074;&#10074;</button><button data-key="menu">${html(l('Menu'))}</button></div>
  </div>
</main>
<script id="words" type="application/json">${JSON.stringify(PHONE_TEXTS.map((text) => l(text))).replace(/</g, '\\u003c')}</script>
<script src="/app.js"></script>
</body>
</html>
`;
