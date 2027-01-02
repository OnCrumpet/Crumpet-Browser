// What becomes of a question that leaves the screen unanswered (dropQuestion),
// and handing an account back to the program that asked for it
// (main/handback.ts): nothing is shared before the person says yes. Also
// holds the reader view's article, and which panel the last layout showed.
import { renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { app, type Session, type WebContents } from 'electron';
import {
  afterAnswer,
  askedMark,
  atDone,
  atSignIn,
  HAND_BACK_WAIT_MS,
  handBackExpired,
  hasCode,
  LEAVE_DELAY_MS,
  markAllowedIn,
  secondRequest,
  DECLINED,
  HAND_BACKS,
  signInCode,
  signInCodeInAnswer,
  steamStorePage,
  steamWho,
  type Addresses,
  type HandBack,
} from '../handback';
import { type Panel } from '../../shared/chrome';
import { siteOf } from '../../shared/dnr';
import { type Article } from '../../shared/reader';
import type { Core } from './core';
import { l } from '../../shared/i18n';

/** How long a site has to answer when asked for a code, and the waits before each time it is asked. */
const ANSWER_WAIT_MS = 10_000;
const ASK_AGAIN_MS = [0, 1000, 3000];
/** How long the sign-in page has to come before the code for a phone is not offered by itself. */
const PAGE_WAIT_MS = 30_000;

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** What this part adds to the browser for the other parts to use. */
export interface HandBackPart {
  /** The article shown in the reader view, while it is open. */
  reading: (Article & { site: string }) | null;
  /** When the question now on screen was put there. */
  promptShownAt: number;
  /** The question of the first start made way for something else the person opened: the site that start was for is not opened over it. */
  startOvertaken: boolean;
  /** The tip about the menu is held back: the question of a first start is on screen, or what was said after it, which the tip would replace. */
  tipWaits: boolean;
  /** The panel as of the last layout, which is how layout tells that one has opened or closed. */
  shownPanel: Panel | null;
  /**
   * A question that is no longer on screen cannot be answered, so it is
   * answered "not now": the site is refused this once, the file is dropped,
   * the profile is asked about another time. Left waiting, it would refuse
   * every later question until Crumpet Browser was closed.
   */
  dropQuestion: () => void;
  /** Writes the answer where the asking program looks for it: whole or not at all, and for this user only. */
  writeHandBack: (ask: HandBack, line: string) => void;
  /** Opens the sign-in page for what was asked for. One request at a time: while one waits, a new one is told no. */
  handBack: (ask: HandBack) => void;
  /**
   * After the person's own answer, yes or no: Crumpet Browser gets out of the way,
   * so the program that asked is in front again (afterAnswer in main/handback.ts).
   */
  backToAsker: (ask: HandBack) => void;
  /**
   * Whether a page at this address has the code of a sign-in that was asked for, now or
   * earlier: a store that still knows the person makes a new one whenever its sign-in
   * page is opened again.
   */
  showsCode: (url: string) => boolean;
}

export function createHandBack(
  core: Core,
): Omit<HandBackPart, 'reading' | 'promptShownAt' | 'startOvertaken' | 'tipWaits' | 'shownPanel'> {
  /** The article shown in the reader view, while it is open. */
  core.reading = null;
  /** When the question now on screen was put there. */
  core.promptShownAt = 0;
  core.startOvertaken = false;
  core.tipWaits = core.deps.protectedVideo.ask;
  core.shownPanel = null;
  const dropQuestion = (): void => {
    const asked = core.pending;
    if (!asked) return;
    if (asked.what === 'login') core.signInRefused(asked.from);
    core.pending = null;
    if (asked.what === 'permission') for (const answer of asked.answer) answer(false);
    else if (asked.what === 'download') {
      if (!asked.download.arrived) asked.download.item.cancel();
      rmSync(asked.download.temp, { force: true });
    } else if (asked.what === 'extension') core.extensions.discard(asked.extension);
    // Not now: what waited for the answer goes on without the component.
    else if (asked.what === 'protectedVideo') {
      // A menu opened over it takes nobody anywhere: the site opens under it, as it would have. Behind the PIN, which
      // may be refused, is Home, and not a page that says "Starting" for good.
      core.startOvertaken = core.panel === null || core.panel === 'pin';
      if (core.panel === 'pin') core.surface = 'home';
      core.tipWaits = false;
      core.deps.protectedVideo.answer(null);
    }
    // A question that went unanswered is a no, and the program waiting is told.
    else if (asked.what === 'handBack') writeHandBack(asked.ask, DECLINED);
    else if (asked.what === 'window') core.windowRefused(asked.from);
    else if (asked.what === 'certificate' || asked.what === 'login') asked.answer(null);
  };

  const writeHandBack = (ask: HandBack, line: string): void => {
    if (core.wanted === ask) {
      core.wanted = null;
      core.endPhoneOffer();
    }
    const part = `${ask.to}.part`;
    try {
      // A new file each time: whatever sits at that name (a link another user
      // put there, to have the answer written somewhere else) is removed, and
      // the write fails rather than follow one that appears in between.
      rmSync(part, { force: true });
      writeFileSync(part, line, { mode: 0o600, flag: 'wx' });
      renameSync(part, ask.to);
      rmSync(askedMark(ask.to), { force: true });
    } catch (err) {
      console.error(`[longboard] the answer could not be written: ${String(err).slice(0, 200)}`);
    }
  };

  /**
   * A request that has waited too long is over: the program that asked is
   * told no, and a question still on screen for it goes. True when it was.
   */
  const expire = (ask: HandBack): boolean => {
    if (core.wanted !== ask || !handBackExpired(ask.askedAt, Date.now())) return false;
    if (core.pending?.what === 'handBack' && core.pending.ask === ask) {
      core.pending = null;
      if (core.panel === 'prompt') core.panel = null;
      if (!core.win.isDestroyed()) core.layout();
    }
    writeHandBack(ask, DECLINED);
    core.notify(
      l('Nothing was shared from {site}: the program that asked was not answered in {n} minutes', {
        site: HAND_BACKS[ask.what].site,
        n: HAND_BACK_WAIT_MS / 60_000,
      }),
    );
    return true;
  };

  /**
   * Once the person is past Steam's sign-in page: sees who is signed in, by
   * fetching Steam's front page as this browser, and asks whether to share.
   * Nothing is put into the page, and nothing leaves before the answer.
   */
  /**
   * A sign-in asked for: once the site has sent the browser to its "done"
   * address with the one-time code, the code is taken from the address and
   * held, the page is sent on to the site's front page (so the address with
   * the code in it is not what stays on screen), and the person is asked.
   * Nothing is written before the answer. Where the code is in what that
   * address answers instead (Epic), the address is asked once more, as this
   * browser, and the site makes a new code: nothing is put into its page.
   */
  const lookForSignIn = async (wc: WebContents, url: string): Promise<void> => {
    const ask = core.wanted;
    if (!ask || HAND_BACKS[ask.what].kind !== 'signIn' || !atDone(url, ask.at)) {
      // One that nobody waits for any more is not left on screen either.
      const at = signedInAt.find((one) => hasCode(url, one));
      if (at) void leave(at, wc);
      return;
    }
    const from = wc.session;
    const inAddress = signInCode(url, ask.at);
    if (ask.at.codeIn !== 'answer' && !inAddress) return;
    // First of all, and whatever else is going on: the page with the code is left.
    const left = leave(ask.at, wc);
    if (lookingFor.has(ask)) return;
    lookingFor.add(ask);
    try {
      // The person may have gone to Home or to another tab, or be answering something
      // else: looked up and asked once they are back, so that the code is a fresh one.
      if (!(await free(ask))) return;
      const code = inAddress ?? (await codeAnswered(ask, wc, from, left));
      if (!code || !(await free(ask))) return;
      core.pending = { what: 'handBack', ask, steamid: '', from, code };
      core.panel = 'prompt';
      core.layout();
    } finally {
      lookingFor.delete(ask);
    }
  };
  const lookingFor = new WeakSet<HandBack>();
  /** Where the sign-ins asked for so far are. */
  const signedInAt: Addresses[] = [];
  const showsCode = (url: string): boolean => signedInAt.some((at) => hasCode(url, at));

  /** Waits until the person can be asked; false once there is nothing to ask for any more. */
  const free = async (ask: HandBack): Promise<boolean> => {
    for (;;) {
      if (core.wanted !== ask || core.win.isDestroyed() || expire(ask)) return false;
      if (!core.pending && core.surface === 'page') return true;
      await pause(300);
    }
  };

  /**
   * On to the site's front page, and the page with the code out of what Back goes
   * through, with those of signing in before it: they would lead straight to a new code.
   * Fulfilled when the front page is there.
   */
  const leave = (at: Addresses, wc: WebContents): Promise<void> => {
    const there = new Promise<void>((done) => {
      // (Not the promise of loadURL: that one fails with the page that is being left.)
      wc.once('did-navigate', () => {
        const history = wc.navigationHistory;
        const entries = history.getAllEntries();
        const now = history.getActiveIndex();
        const start = entries.findIndex((entry, i) => i < now && atSignIn(entry.url, at));
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          const signingIn = start >= 0 && i >= start && i < now;
          if (i !== now && (signingIn || hasCode(entries[i]?.url ?? '', at))) history.removeEntryAtIndex(i);
        }
        wc.once('did-finish-load', () => done());
      });
    });
    void wc.loadURL(at.home).catch(() => undefined);
    return there;
  };

  /**
   * The code from what the "done" address answers, for a site that gives it there.
   * A site that does not answer is asked again before the person is told.
   */
  const codeAnswered = async (
    ask: HandBack,
    wc: WebContents,
    from: Session,
    left: Promise<void>,
  ): Promise<string | null> => {
    const site = HAND_BACKS[ask.what].site;
    for (const wait of ASK_AGAIN_MS) {
      await pause(wait);
      const answer = core.wanted === ask && ask.at.done ? await answerOf(from, ask.at.done) : null;
      if (core.wanted !== ask) return null;
      if (answer === null) continue;
      if (answer === 'refused') {
        refuse(ask, l('{site} refused to say who is signed in, so nothing was shared', { site }), left);
        return null;
      }
      const said = signInCodeInAnswer(answer.text);
      if (typeof said === 'object') return said.code;
      if (said === 'unreadable') cannotTell(ask, left);
      // Not signed in after all: back to where that is done, once. A sign-in page that
      // takes the person for signed in would send them straight here again, without end.
      // Nor is a page they have opened in the meantime taken away from them.
      else if (!sentBack.has(ask) && !wc.isDestroyed() && sameSite(wc.getURL(), ask.at.home)) {
        sentBack.add(ask);
        void wc.loadURL(ask.at.signIn).catch(() => undefined);
      } else refuse(ask, l('{site} says that nobody is signed in, so nothing was shared', { site }), left);
      return null;
    }
    refuse(ask, l('{site} did not answer, so nothing was shared. Try again in a moment', { site }), left);
    return null;
  };
  const sentBack = new WeakSet<HandBack>();

  const sameSite = (one: string, other: string): boolean => {
    try {
      return new URL(one).origin === new URL(other).origin;
    } catch {
      return false;
    }
  };

  /**
   * What an address answers this browser; 'refused' when it will not; null when it does
   * not in good time or at all, or says that it cannot just now.
   */
  const answerOf = async (from: Session, url: string): Promise<{ text: string } | 'refused' | null> => {
    try {
      const signal = AbortSignal.timeout(ANSWER_WAIT_MS);
      const response = await from.fetch(url, { credentials: 'include', cache: 'no-store', signal });
      if (response.status >= 500 || response.status === 408 || response.status === 429) return null;
      if (response.status === 401 || response.status === 403) return 'refused';
      // (Anything else that is no page is an address that is no longer there: read as nothing known.)
      return { text: response.ok ? await response.text() : '' };
    } catch {
      return null;
    }
  };

  /**
   * Nothing can be shared: the program waiting is told no, and the person why. The
   * words are drawn over the page, so where one is on its way they wait for it.
   */
  const refuse = (ask: HandBack, why: string, page?: Promise<void>): void => {
    writeHandBack(ask, DECLINED);
    void Promise.race([page, pause(page ? ANSWER_WAIT_MS : 0)]).then(() => {
      if (!core.win.isDestroyed()) core.notify(why);
    });
  };

  /**
   * The site's page no longer says who is signed in the way known here. Nothing
   * can be shared, and both the person and the program waiting are told so.
   */
  const cannotTell = (ask: HandBack, page?: Promise<void>): void => {
    refuse(
      ask,
      l("{site}'s pages have changed and {app} can no longer tell who is signed in, so nothing was shared", {
        site: HAND_BACKS[ask.what].site,
      }),
      page,
    );
  };

  const lookForHandBack = async (wc: WebContents, url: string): Promise<void> => {
    if (showsCode(url) || (core.wanted && HAND_BACKS[core.wanted.what].kind === 'signIn')) {
      await lookForSignIn(wc, url);
      return;
    }
    const ask = core.wanted;
    if (!ask || core.lookingForAccount || core.pending || wc !== core.page || !steamStorePage(url, ask.at)) return;
    if (expire(ask)) return;
    core.lookingForAccount = true;
    const site = HAND_BACKS[ask.what].site;
    try {
      const response = await wc.session.fetch(ask.at.home, { credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      const who = steamWho(await response.text());
      if (core.wanted !== ask) return;
      // Nobody yet: the person is still on their way through signing in.
      if (who === 'nobody') return;
      if (who === 'unreadable') {
        cannotTell(ask);
        return;
      }
      if (core.pending || core.win.isDestroyed() || wc !== core.page || core.surface !== 'page') return;
      core.pending = { what: 'handBack', ask, steamid: who.steamid, from: wc.session };
      core.panel = 'prompt';
      core.layout();
    } catch {
      // Not reachable just now. Said once; the next page the person opens there looks again.
      if (core.wanted === ask && !saidUnreachable.has(ask)) {
        saidUnreachable.add(ask);
        core.notify(
          l(
            '{site} did not answer when asked who is signed in. {app} will look again on the next {site} page you open',
            { site },
          ),
        );
      }
    } finally {
      core.lookingForAccount = false;
    }
  };
  const saidUnreachable = new WeakSet<HandBack>();
  // A page of the store reached either way: by a new page, or by the site changing the address of the one it is on.
  core.eachPage((wc) => wc.on('did-navigate', (_e, url) => void lookForHandBack(wc, url)));
  core.eachPage((wc) =>
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame) void lookForHandBack(wc, url);
    }),
  );

  /** One page of a shop's sign-in leads to another at the same site, as auth.gog.com does to login.gog.com. */
  const partOfSite = (one: string, other: string): boolean => {
    try {
      const [a, b] = [new URL(one), new URL(other)];
      return a.protocol === b.protocol && siteOf(a.hostname) === siteOf(b.hostname);
    } catch {
      return false;
    }
  };
  /**
   * Once the sign-in page is there, the code for typing from a phone comes up over it by
   * itself: that it is behind a key of the on-screen keyboard is not something a person who
   * is asked for a password would guess. Not where the site knew them already and is done.
   */
  const offerPhoneFor = async (ask: HandBack): Promise<void> => {
    const signingIn = (): boolean =>
      core.wanted === ask &&
      core.surface === 'page' &&
      !core.panel &&
      !core.keyboardUp.has(core.page) &&
      !core.frameField &&
      partOfSite(core.page.getURL(), ask.at.signIn) &&
      !core.pending &&
      !core.lookingForAccount &&
      !lookingFor.has(ask) &&
      !core.page.isDestroyed() &&
      !showsCode(core.page.getURL());
    // Somebody who is typing already, or has opened the keyboard, is not interrupted.
    const { page } = core;
    let typing = false;
    const pressed = (_event: unknown, input: Electron.Input): void => {
      if (input.type === 'keyDown' && (input.key.length === 1 || input.key === 'Enter')) typing = true;
    };
    page.on('before-input-event', pressed);
    try {
      await waitForSignInPage(ask, signingIn, () => typing);
    } finally {
      if (!page.isDestroyed()) page.off('before-input-event', pressed);
    }
  };
  const waitForSignInPage = async (ask: HandBack, signingIn: () => boolean, typing: () => boolean): Promise<void> => {
    let still = 0;
    for (const until = Date.now() + PAGE_WAIT_MS; Date.now() < until;) {
      await pause(250);
      if (core.win.isDestroyed() || core.wanted !== ask || typing()) return;
      // (For a second on end: a sign-in page is often come to by way of two or three others.)
      still = signingIn() && !core.page.isLoading() ? still + 1 : 0;
      if (still >= 4) {
        core.offerPhone(signingIn);
        return;
      }
    }
  };

  const handBack = (ask: HandBack): void => {
    const held = core.wanted;
    const second = secondRequest(held, ask, Date.now());
    if (held && second === 'refuse') {
      // One at a time, and the first keeps its turn (secondRequest in main/handback.ts).
      writeHandBack(ask, DECLINED);
      core.notify(
        l(
          'Another program asked {app} to share something while it was still waiting for your answer to the first. It was told no',
        ),
      );
      return;
    }
    if (held && second === 'same') {
      // The same program asking again: its sign-in page is opened again, and nothing else changes.
      core.open(held.at.signIn, false);
      return;
    }
    // Waited too long, and its timer has not said so yet (a machine that slept): told no before the new one is taken up.
    if (held) expire(held);
    ask.askedAt = Date.now();
    core.wanted = ask;
    if (HAND_BACKS[ask.what].kind === 'signIn' && !signedInAt.includes(ask.at)) signedInAt.push(ask.at);
    // (A timer may ring a moment early by the clock, or a machine that slept late: looked at until it is over.)
    const end = (): void => {
      if (!expire(ask) && core.wanted === ask) setTimeout(end, 1000).unref();
    };
    setTimeout(end, HAND_BACK_WAIT_MS).unref();
    // Said at once, beside where the answer will go: that this Crumpet Browser knows what
    // was asked for. A program asking an older one for something it does not know
    // would otherwise wait for an answer that never comes. The mark is empty, and
    // is made only in a folder that is the person's alone (markAllowedIn).
    try {
      if (markAllowedIn(statSync(dirname(ask.to)).mode)) {
        rmSync(askedMark(ask.to), { force: true });
        writeFileSync(askedMark(ask.to), '', { mode: 0o600, flag: 'wx' });
      }
    } catch {
      // The answer itself will fail the same way, and say so.
    }
    core.open(ask.at.signIn, false);
    void offerPhoneFor(ask);
  };

  const backToAsker = (ask: HandBack): void => {
    setTimeout(() => {
      // Another request has come in the meantime: the person is wanted here again.
      if (core.win.isDestroyed() || core.wanted || core.pending?.what === 'handBack') return;
      if (afterAnswer(ask) === 'close') app.quit();
      else core.win.minimize();
    }, LEAVE_DELAY_MS);
  };
  return { dropQuestion, writeHandBack, handBack, backToAsker, showsCode };
}
