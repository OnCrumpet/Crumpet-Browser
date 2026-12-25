// Handing something back to the program that started Crumpet Browser.
//
// Another program on this machine (Crumpet Market is the first) cannot
// show a website's sign-in page on a TV, and Crumpet Browser can. So such a program
// may start Crumpet Browser asking for one named thing and a file to put it in.
// Crumpet Browser opens the site's own sign-in page; when the person has signed
// in, it asks them whether to share that one thing, and only on a yes does
// it fetch it and write it to the file.
//
// What can be asked for is the short list here, by name. A program cannot
// name an address, a page or a cookie: only one of these, and what each one
// yields is decided in this file. Pure, so it is unit-tested; the shell does
// the asking, the fetching and the writing.
//
// Two kinds of thing are on the list (Andrew, 2026-12-05, amending the rule
// of 2026-11-21 that a hand-back is "a list, not a way to act as the
// account"). A "list" is that: something read from the site, and no more. A
// "signIn" is the site's own one-time sign-in code for the asking program,
// which that program swaps for a key to the account: a way to act as the
// account there, and the question says so in those words.

import { createHash, randomBytes } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { msg } from '../shared/i18n';

/** What may be asked for, and the words the question uses for it. */
export const HAND_BACKS = {
  'steam-library': { kind: 'list', site: 'Steam', wants: msg('the list of games and tools you own on Steam') },
  'gog-sign-in': { kind: 'signIn', site: 'GOG', wants: msg('to be signed in to your GOG account') },
  'epic-sign-in': { kind: 'signIn', site: 'Epic Games', wants: msg('to be signed in to your Epic Games account') },
  'amazon-sign-in': { kind: 'signIn', site: 'Amazon', wants: msg('to be signed in to your Amazon account') },
} as const;
export type HandBackName = keyof typeof HAND_BACKS;

/** Whether the code is good for the whole account there, and not only for its games: the question says so. */
export function wholeAccount(what: HandBackName): boolean {
  return what === 'epic-sign-in' || what === 'amazon-sign-in';
}

/** The three addresses a hand-back uses: where signing in starts, the page that says who is signed in, and the list. */
export interface Addresses {
  signIn: string;
  home: string;
  owned: string;
  /** For a sign-in: where the site sends the browser once the person has signed in, with the one-time code. */
  done?: string;
  /** Where at that address the code is: in the address itself, or in the answer the address gives. */
  codeIn?: 'address' | 'answer';
  /** What the code is called in the address, where that is not `code`. */
  codeName?: string;
}

/**
 * What is made up here for one sign-in at a site that wants proof afterwards that
 * the program with the code is the one that asked (Amazon): the number this
 * device goes by there, and a secret of which the sign-in page is told only the
 * SHA-256. The code is worth nothing without them, so they go with it.
 */
export interface MadeUp {
  serial: string;
  verifier: string;
}

export interface HandBack {
  what: HandBackName;
  /** The file the answer is written to. */
  to: string;
  /** The site's addresses: Steam's own, except in a scripted run pointed at a stand-in on this machine. */
  at: Addresses;
  /** What was made up for this one sign-in, where the site wants that. */
  made?: MadeUp;
  /** True when this copy of Crumpet Browser was started for this request and nothing else. */
  alone?: boolean;
  /** When the request was taken up, on this machine's clock. */
  askedAt?: number;
}

/**
 * How long a request waits for the person. Past it the program that asked is
 * told no, and the question is not put on screen: a request made on Monday
 * must not ask "share this?" on the first visit to the site on Thursday,
 * when nobody remembers what asked or why. Long enough to sign in with a
 * remote and a code from a phone.
 */
export const HAND_BACK_WAIT_MS = 10 * 60 * 1000;

/** Whether a request taken up at `askedAt` has waited too long. A clock that went backwards has not made it younger. */
export function handBackExpired(askedAt: number | undefined, now: number): boolean {
  return askedAt === undefined || now < askedAt || now - askedAt >= HAND_BACK_WAIT_MS;
}

/**
 * What becomes of a request that arrives while another may be waiting:
 *
 * - "take": nothing is waiting, or what was has waited too long (it is told no first).
 * - "same": the program that is waiting asked again, for the same thing into the same
 *   file. The one request stands, with the time it had left.
 * - "refuse": something else is waiting. The NEW request is told no. The other way
 *   round, the person would be asked "share this?" on behalf of whichever program
 *   asked last while still signing in for the first, and the answer would go to a
 *   file they were never shown.
 */
export function secondRequest(
  held: Pick<HandBack, 'what' | 'to' | 'askedAt'> | null,
  ask: Pick<HandBack, 'what' | 'to'>,
  now: number,
): 'take' | 'same' | 'refuse' {
  if (!held || handBackExpired(held.askedAt, now)) return 'take';
  return held.what === ask.what && held.to === ask.to ? 'same' : 'refuse';
}

/**
 * Whether the "asked" mark may be written in a folder with these permission
 * bits. It is written before the person has agreed to anything, at a path a
 * command line chose; in a folder other users can write to (the shared
 * temporary folder, say) that would be making files where another user can
 * have put links, on any program's say-so. The answer itself is written
 * there all the same, after a yes or a no, as a new file.
 */
export function markAllowedIn(folderMode: number): boolean {
  return (folderMode & 0o022) === 0;
}

/**
 * What Crumpet Browser does once the person has answered: it gets out of the way,
 * so that the program that asked is in front of them again without their
 * doing anything. A Crumpet Browser that was started only to ask closes; one that
 * was already running, with the person's own pages open, steps back and
 * keeps them.
 */
export function afterAnswer(ask: Pick<HandBack, 'alone'>): 'close' | 'stepBack' {
  return ask.alone === true ? 'close' : 'stepBack';
}

/**
 * The empty file that says "asked": written beside where the answer will go as
 * soon as a request is taken up, and removed when the answer is written. It is
 * how the asking program tells a Crumpet Browser that knows what was asked for from an
 * older one that does not, without waiting for an answer that never comes.
 */
export function askedMark(to: string): string {
  return `${to}.asked`;
}

/** How long the line saying what happened stays in front before Crumpet Browser gets out of the way. */
export const LEAVE_DELAY_MS = 1500;

/** Steam's own addresses: where signing in starts, the page that says who is signed in, and the list of what they own. */
export const STEAM: Addresses = {
  signIn: 'https://store.steampowered.com/login/?redir=&redir_ssl=1',
  home: 'https://store.steampowered.com/',
  owned: 'https://store.steampowered.com/dynamicstore/userdata/',
};

/**
 * GOG's own addresses for signing a launcher in: the page GOG gives other
 * launchers to sign in on (with the id of GOG's own launcher, which is what
 * GOG publishes for that), and where it sends the browser afterwards with the
 * one-time code. [The same two Crumpet Market (then Crumpet Store) uses in
 * its own sign-in window, with which a real account was signed in on
 * 2026-12-04. Not tried from Crumpet Browser against GOG itself.]
 */
export const GOG: Addresses = {
  signIn:
    'https://auth.gog.com/auth?client_id=46899977096215655&redirect_uri=https%3A%2F%2Fembed.gog.com%2Fon_login_success%3Forigin%3Dclient&response_type=code&layout=client2',
  home: 'https://www.gog.com/',
  owned: '',
  done: 'https://embed.gog.com/on_login_success',
};

/**
 * Epic's own addresses for signing a launcher in: its sign-in page, told to go
 * on to the address that gives Epic's own launcher (the id is its) a one-time
 * code. That address answers with one line of JSON, and the code is in it, not
 * in the address. [The same two Crumpet Market uses in its own sign-in window.
 * Epic's sign-in page was opened there on 2026-12-24. Nobody has signed in to a
 * real account, here or there.]
 */
export const EPIC: Addresses = {
  signIn:
    'https://www.epicgames.com/id/login?redirectUrl=https%3A//www.epicgames.com/id/api/redirect%3FclientId%3D34a02cf8f4414e29b15921876da36f9a%26responseType%3Dcode',
  home: 'https://store.epicgames.com/',
  owned: '',
  done: 'https://www.epicgames.com/id/api/redirect?clientId=34a02cf8f4414e29b15921876da36f9a&responseType=code',
  codeIn: 'answer',
};

/**
 * Amazon's own addresses for signing its Amazon Games app in, as Nile and Heroic
 * open them: the sign-in page (`amazonSignIn` below), which afterwards goes on to
 * Amazon's front page with a one-time code in the address. The number after `#`
 * is the kind of device that app is. [From Nile 1.2.0's source; the same as
 * Crumpet Market's own sign-in window. Not tried with a real account, here or there.]
 */
export const AMAZON: Addresses = {
  signIn: 'https://www.amazon.com/ap/signin',
  home: 'https://www.amazon.com/',
  owned: '',
  done: 'https://www.amazon.com/',
  codeName: 'openid.oa2.authorization_code',
};

/** The address of Amazon's sign-in page for one sign-in: it is told the secret's SHA-256, never the secret. */
export function amazonSignIn(made: MadeUp): string {
  const openid = 'http://specs.openid.net/auth/2.0';
  const url = new URL(AMAZON.signIn);
  for (const [name, value] of Object.entries({
    'openid.ns': openid,
    'openid.claimed_id': `${openid}/identifier_select`,
    'openid.identity': `${openid}/identifier_select`,
    'openid.mode': 'checkid_setup',
    'openid.oa2.scope': 'device_auth_access',
    'openid.ns.oa2': 'http://www.amazon.com/ap/ext/oauth/2',
    'openid.oa2.response_type': 'code',
    'openid.oa2.code_challenge_method': 'S256',
    'openid.oa2.client_id': `device:${Buffer.from(`${made.serial}#A2UMVHOX7UP4V7`).toString('hex')}`,
    language: 'en_US',
    marketPlaceId: 'ATVPDKIKX0DER',
    'openid.return_to': 'https://www.amazon.com',
    'openid.pape.max_auth_age': '0',
    'openid.assoc_handle': 'amzn_sonic_games_launcher',
    pageId: 'amzn_sonic_games_launcher',
    'openid.oa2.code_challenge': createHash('sha256').update(made.verifier).digest('base64url'),
  }))
    url.searchParams.set(name, value);
  return url.href;
}

/** Each request's own addresses. */
const ADDRESSES: Record<HandBackName, Addresses> = {
  'steam-library': STEAM,
  'gog-sign-in': GOG,
  'epic-sign-in': EPIC,
  'amazon-sign-in': AMAZON,
};

/**
 * The same three addresses on a stand-in for the site, for a scripted run:
 * only ever on this machine's own address, so the option cannot point the
 * question at another website. Null for anything else.
 */
export function standInAt(base: string | undefined): Addresses | null {
  if (!base || !/^http:\/\/127\.0\.0\.1:\d{2,5}(\/[A-Za-z0-9_-]+)*$/.test(base)) return null;
  return {
    signIn: `${base}/login/`,
    home: `${base}/`,
    owned: `${base}/dynamicstore/userdata/`,
    done: `${base}/on_login_success`,
  };
}

/**
 * The request on a command line: `--hand-back=<name> --hand-back-to=<file>`.
 * Null unless the name is one known here and the file is a whole path to a
 * .json file, so nothing can be asked for by a name Crumpet Browser does not know.
 */
export function handBackFrom(args: readonly string[], automation = false): HandBack | null {
  const what = args.find((a) => a.startsWith('--hand-back='))?.slice('--hand-back='.length);
  const to = args.find((a) => a.startsWith('--hand-back-to='))?.slice('--hand-back-to='.length);
  if (!what || !to || !Object.hasOwn(HAND_BACKS, what)) return null;
  if (!isAbsolute(to) || !to.endsWith('.json') || to.includes('\0')) return null;
  // `--hand-back-site=` counts only in a scripted run, like the other options that point one at a stand-in.
  const standIn = automation
    ? standInAt(args.find((a) => a.startsWith('--hand-back-site='))?.slice('--hand-back-site='.length))
    : null;
  const own = ADDRESSES[what as HandBackName];
  const at = standIn
    ? { ...standIn, ...(own.codeIn && { codeIn: own.codeIn }), ...(own.codeName && { codeName: own.codeName }) }
    : own;
  if (what !== 'amazon-sign-in') return { what: what as HandBackName, to, at };
  const made = { serial: randomBytes(16).toString('hex').toUpperCase(), verifier: randomBytes(32).toString('hex') };
  return { what, to, at: standIn ? at : { ...at, signIn: amazonSignIn(made) }, made };
}

/** Whether this address is one of Steam's store pages past its sign-in page: the moment to look at who is signed in. */
export function steamStorePage(url: string, at: Addresses = STEAM): boolean {
  try {
    const u = new URL(url);
    const home = new URL(at.home);
    return (
      u.origin === home.origin &&
      u.pathname.startsWith(home.pathname) &&
      !u.pathname.startsWith(`${home.pathname}login`)
    );
  } catch {
    return false;
  }
}

const unescapeAttribute = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * Who the store's front page, as Steam served it, says is signed in: the
 * account's number; "nobody"; or "unreadable" when the page no longer says
 * either in the way known here. The last matters: these pages are Steam's
 * own and it may change them, and then the person must be told that nothing
 * can be shared, not left looking at a store that never asks.
 * [verified 2026-11-21 against the live page, signed out: the page carries
 * `<div id="application_config" data-userinfo="{&quot;logged_in&quot;:false,...}">`.
 * The signed-in form (`logged_in: true` with `steamid`) is from the Playnite
 * project's Steam plugin, which reads the same attribute; not seen here.]
 */
export function steamWho(html: string): { steamid: string } | 'nobody' | 'unreadable' {
  const tag = /<div\s[^>]*id="application_config"[^>]*>/.exec(html)?.[0];
  const raw = tag ? /\sdata-userinfo="([^"]*)"/.exec(tag)?.[1] : undefined;
  if (raw === undefined) return 'unreadable';
  try {
    const info = JSON.parse(unescapeAttribute(raw)) as { logged_in?: unknown; steamid?: unknown };
    if (info.logged_in === false) return 'nobody';
    const id = typeof info.steamid === 'string' || typeof info.steamid === 'number' ? String(info.steamid) : '';
    return info.logged_in === true && /^\d{5,20}$/.test(id) ? { steamid: id } : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

/** The number of the account signed in, or null when nobody is or the page cannot be read. */
export function steamAccount(html: string): string | null {
  const who = steamWho(html);
  return typeof who === 'object' ? who.steamid : null;
}

/**
 * The line written for a yes: the account's number and the ids of what it
 * owns, and nothing else of what Steam said. Null when Steam's answer is not
 * a list of ids. [verified 2026-11-21, signed out: the address answers
 * `{"rgOwnedApps":[],...}`.]
 */
export function steamAnswer(steamid: string, userdata: unknown): string | null {
  if (!/^\d{5,20}$/.test(steamid) || typeof userdata !== 'object' || userdata === null) return null;
  const apps = (userdata as { rgOwnedApps?: unknown }).rgOwnedApps;
  if (!Array.isArray(apps)) return null;
  const owned = apps.filter((id): id is number => Number.isInteger(id) && id >= 0 && id <= 0xffffffff);
  return JSON.stringify({ steamid, owned });
}

/**
 * The one-time code in the address a sign-in ends at, or null: only at the
 * site's own "done" address (same origin, same path), and only a code of
 * the plain letters such codes are made of. An address that merely mentions
 * that one, or sits on a host that begins like it, yields nothing.
 */
export function signInCode(url: string, at: Addresses): string | null {
  if (at.codeIn === 'answer' || !atDone(url, at)) return null;
  const code = new URL(url).searchParams.get(at.codeName ?? 'code') ?? '';
  return /^[A-Za-z0-9_-]{8,400}$/.test(code) ? code : null;
}

/**
 * Whether this is the address a sign-in ends at: the same origin, the same path, and
 * asked for what was wanted (a code for another program is not the one to hand over).
 */
export function atDone(url: string, at: Addresses): boolean {
  if (!at.done) return false;
  try {
    const u = new URL(url);
    const done = new URL(at.done);
    const asked = [...done.searchParams].every(([name, value]) => u.searchParams.get(name) === value);
    return u.origin === done.origin && u.pathname === done.pathname && asked;
  } catch {
    return false;
  }
}

/** Whether a page at this address has a sign-in's code: in the address itself, or in what it shows. */
export function hasCode(url: string, at: Addresses): boolean {
  return at.codeIn === 'answer' ? atDone(url, at) : signInCode(url, at) !== null;
}

/** Whether this is the page signing in starts at, whatever it was told to go on to. */
export function atSignIn(url: string, at: Addresses): boolean {
  try {
    const u = new URL(url);
    const start = new URL(at.signIn);
    return u.origin === start.origin && u.pathname === start.pathname;
  } catch {
    return false;
  }
}

/**
 * The one-time code in what Epic's "done" address answers; "nobody" when it
 * says that nobody is signed in; "unreadable" for anything else. [The form is
 * the one Legendary reads: `authorizationCode`, 32 hexadecimal digits, null
 * when nobody is signed in. Seen by it, not here.]
 */
export function signInCodeInAnswer(body: string): { code: string } | 'nobody' | 'unreadable' {
  try {
    const said = JSON.parse(body) as { authorizationCode?: unknown } | null;
    if (said?.authorizationCode === null) return 'nobody';
    const code = said?.authorizationCode;
    return typeof code === 'string' && /^[0-9a-f]{32}$/i.test(code) ? { code } : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

/** The line written for a yes to a sign-in: the code, with what was made up for it if anything was, and nothing else. */
export function signInAnswer(code: string, made?: MadeUp): string | null {
  return /^[A-Za-z0-9_-]{8,400}$/.test(code) ? JSON.stringify({ code, ...made }) : null;
}

/** The line written for a no. */
export const DECLINED = JSON.stringify({ declined: true });
